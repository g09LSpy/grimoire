import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {releaseMaps} from '../src/app/remap.ts'
import {packSet} from '../src/features/maps/bundle.ts'
import {planUpdate,readMaps,stillInStep} from '../src/features/maps/folder.ts'
import {duplicateTree,reparent,unlinked} from '../src/features/maps/hierarchy.ts'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {openMaps} from '../src/features/maps/open-maps.ts'
import {emptyPlan} from '../src/features/maps/city/plan.ts'
import {mapFile} from './mapfile.mjs'
import {exportPack,importPack} from '../src/packs/pack.ts'

const mark=(id,link,more={})=>({id,kind:'city',points:[[5,5]],label:id,...(link?{link}:{}),...more})
const map=(id,title,parent,shapes=[],more={})=>({id,title,chart:{...blank('City',parent),...more,shapes}})
const first=()=>[map('t','Town',undefined,[mark('a','h'),mark('b','i')]),map('h','Hall','t',[mark('x')]),map('i','Inn','t')]
const name='invented.grimoiremaps'
const read=async(maps,known=[])=>readMaps(new File([await packSet(maps)],name),known)
const campaign=entry('Campaign','One')
const put=(rows,plan)=>[...rows.map(r=>plan.changed.get(r.id)??r),...plan.added]
const by=(rows,id)=>rows.find(r=>r.mapSource?.id===id)
async function synced(){
  const plan=await planUpdate([campaign],[await read(first())],campaign.id)
  return {rows:put([campaign],plan),known:plan.known.get(name)}
}
const edit=(rows,row,patch)=>rows.map(r=>r===row?revise(r,{fields:{...r.fields,chart:{...r.fields.chart,...patch}}}):r)

test('a new file makes linked maps, and the same file again changes nothing',async()=>{
  const {rows,known}=await synced(),town=by(rows,'t'),hall=by(rows,'h')
  assert.equal(rows.length,4)
  assert.deepEqual(town.fields.chart.shapes.map(s=>s.link),[hall.id,by(rows,'i').id])
  assert.equal(hall.fields.chart.parent,town.id)
  assert.ok(rows.slice(1).every(r=>r.campaignId===campaign.id&&r.fields.chart.campaignId===campaign.id&&chartOf(r,rows)))
  const again=await planUpdate(rows,[await read(first(),known)],campaign.id)
  assert.equal(again.changed.size+again.added.length+again.asks.length,0)
})
test('a changed file updates the same entries, adds new maps and keeps what the DM hung on them',async()=>{
  let {rows,known}=await synced()
  const world=entry('Atlas','World','',{chart:{...blank('World'),campaignId:campaign.id}})
  // The DM puts the town below a world, writes notes, and only looks at another floor.
  rows=reparent([...rows,world],by(rows,'t').id,world.id)
  rows=rows.map(r=>r.mapSource?.id==='h'?{...r,body:'Secret',fields:{...r.fields,chart:{...r.fields.chart,floor:0,ghost:.5},checkpoints:[]}}:r)
  const next=[map('t','Town',undefined,[mark('a','h'),mark('c','n')]),map('h','Great hall','t',[mark('y')]),map('n','Mill','t')]
  const plan=await planUpdate(rows,[await read(next,known)],campaign.id),after=put(rows,plan)
  assert.deepEqual(plan.asks,[])
  const town=by(after,'t'),hall=by(after,'h'),mill=by(after,'n')
  assert.equal(town.id,by(rows,'t').id);assert.equal(town.fields.chart.parent,world.id)
  assert.deepEqual(town.fields.chart.shapes.map(s=>[s.id,s.link]),[['a',hall.id],['c',mill.id]])
  assert.equal(mill.fields.chart.parent,town.id)
  assert.deepEqual([hall.id,hall.title,hall.body,hall.fields.chart.ghost],[by(rows,'h').id,'Great hall','Secret',.5])
  assert.equal(hall.history,undefined,'an untouched version is not kept')
  assert.equal(by(after,'i'),by(rows,'i'),'a map that left the file stays as it was')
  assert.deepEqual(plan.known.get(name),['t','h','i','n'])
})
test('a map that both sides changed is asked about, with three answers',async()=>{
  const start=await synced(),{known}=start,rows=edit(start.rows,by(start.rows,'h'),{shapes:[mark('own')]}),mine=by(rows,'h')
  const file=await read([map('t','Town',undefined,[mark('a','h')]),map('h','Hall','t',[mark('z')])],known)
  const open=await planUpdate(rows,[file],campaign.id)
  assert.deepEqual(open.asks.map(r=>r.id),[mine.id]);assert.equal(open.changed.size,0)
  const answer=async a=>{const plan=await planUpdate(rows,[file],campaign.id,new Map([[mine.id,a]]));return put(rows,plan)}

  const kept=await answer('mine')
  assert.equal(by(kept,'h').fields.chart,mine.fields.chart)
  assert.deepEqual(by(kept,'t').fields.chart.shapes.map(s=>s.id),['a'],'the others are up to date')
  assert.equal((await planUpdate(kept,[file],campaign.id)).asks.length,0,'not asked again')
  const later=await read([map('t','Town',undefined,[mark('a','h')]),map('h','Hall','t',[mark('zz')])],known)
  assert.equal((await planUpdate(kept,[later],campaign.id)).asks.length,1,'until the map changes again')

  const taken=by(await answer('new'),'h')
  assert.equal(taken.fields.chart.shapes[0].id,'z')
  assert.equal(taken.history[0].fields.chart.shapes[0].id,'own')

  const both=await answer('both'),copy=both.find(r=>r.title==='Hall (mine)')
  assert.equal(by(both,'h').id,mine.id);assert.equal(by(both,'h').fields.chart.shapes[0].id,'z')
  assert.equal(copy.fields.chart.shapes[0].id,'own')
  assert.ok(!copy.mapSource&&copy.id!==mine.id&&copy.campaignId===campaign.id)
})
test('a deleted map stays away with what is new below it, until the folder is linked anew',async()=>{
  const {rows,known}=await synced(),hall=by(rows,'h'),gone=new Set([hall.id]),opened=rows
  const cut=await stillInStep(opened,unlinked(rows,gone)),left=rows.filter(r=>r!==hall).map(r=>cut.find(c=>c.id===r.id)??r)
  const next=[map('t','Town',undefined,[mark('a','h'),mark('new')]),map('h','Hall','t',[mark('q')]),map('i','Inn','t'),map('c','Cellar','h')]
  const plan=await planUpdate(left,[await read(next,known)],campaign.id),after=put(left,plan)
  assert.deepEqual([plan.asks.length,plan.added.length],[0,0],'losing the link was no edit by the DM')
  assert.deepEqual(by(after,'t').fields.chart.shapes.map(s=>s.link),[undefined,undefined])
  const anew=await planUpdate(after,[await read(next)],campaign.id),back=put(after,anew)
  assert.deepEqual(anew.added.map(r=>r.title),['Hall','Cellar'])
  assert.equal(by(back,'t').fields.chart.shapes[0].link,by(back,'h').id)
  assert.equal(by(back,'c').fields.chart.parent,by(back,'h').id)
})
test('a parent from the file never makes a circle with what the DM moved',async()=>{
  const start=await synced(),{known}=start
  const rows=reparent(start.rows,by(start.rows,'h').id,by(start.rows,'i').id)
  const file=await read([map('t','Town',undefined,[mark('a','h')]),map('h','Hall','t',[mark('x')]),map('i','Inn','h')],known)
  const plan=await planUpdate(rows,[file],campaign.id,new Map(rows.map(r=>[r.id,'mine']))),after=put(rows,plan)
  for(const r of after)if(r.kind==='Atlas')chartOf(r,after)
  // Turned round in the file, both untouched.
  const turned=await planUpdate(start.rows,[await read([map('t','Town'),map('i','Inn','t'),map('h','Hall','i')],known)],campaign.id),all=put(start.rows,turned)
  assert.equal(by(all,'h').fields.chart.parent,by(all,'i').id)
})
test('copies and packs do not claim a map twice, and a damaged file is refused',async()=>{
  const {rows,known}=await synced()
  assert.ok(duplicateTree(rows,by(rows,'t').id).every(r=>!r.mapSource))
  const {records}=await importPack(await exportPack({records:rows,assets:[]}))
  assert.deepEqual(by(records,'h').mapSource,by(rows,'h').mapSource)
  const plan=await planUpdate(records,[await read(first().map(m=>({...m,title:m.title+'!'})),known)],campaign.id)
  assert.deepEqual([plan.asks.length,plan.changed.size],[0,3],'a pack brings maps back untouched')
  releaseMaps(records,[])
  assert.ok(by(records,'h'),'a pack on a new device stays linked')
  releaseMaps(records,rows)
  assert.ok(records.every(r=>!r.mapSource))
  const bytes=await (await packSet(first())).arrayBuffer()
  await assert.rejects(readMaps(new File([bytes.slice(0,bytes.byteLength/2)],name),[]))
})

// A province in one file, with a mark and a house that lead to a city in another.
const house=link=>({id:'gate',b:[[3,4,.3,.4,20,25,0]],d:'plain',c:0,link})
const land=(marks=[mark('m','big'),mark('own','p2')])=>[map('p','Province',undefined,marks,{city:{...emptyPlan(),houses:[house('big')]}}),map('p2','Village','p')]
const big=(title='Big city')=>[map('big',title,undefined,[mark('x','sub')]),map('sub','Cellar','big')]
const loose=(file,maps,known=[])=>readMaps(new File([mapFile(maps)],file),known)
const leads=rows=>{const {shapes,city}=by(rows,'p').fields.chart;return [shapes[0].link,city.houses[0].link]}
const sync=async(rows,...files)=>{const plan=await planUpdate(rows,files,campaign.id);assert.deepEqual(plan.asks,[]);return {plan,rows:put(rows,plan)}}
const quiet=async(rows,...files)=>{const {plan}=await sync(rows,...files);assert.equal(plan.changed.size+plan.added.length,0)}

test('a link to a map in another file works in any order of the files',async()=>{
  const province=()=>loose('a-land',land()),city=()=>loose('b-city',big())
  for(const files of [[await province(),await city()],[await city(),await province()]]){
    const {rows}=await sync([campaign],...files),id=by(rows,'big').id
    assert.deepEqual(leads(rows),[id,id])
    assert.equal(by(rows,'p').fields.chart.shapes[1].link,by(rows,'p2').id)
    assert.equal(by(rows,'big').fields.chart.parent,undefined,'the city stays where it is in the tree')
    await quiet(rows,await loose('a-land',land(),['p','p2']),await loose('b-city',big(),['big','sub']))
  }
  // The city is there already, and nothing about it changes.
  const old=await sync([campaign],await city()),next=await sync(old.rows,await province())
  assert.deepEqual(leads(next.rows),[by(old.rows,'big').id,by(old.rows,'big').id])
  assert.equal(by(next.rows,'big'),by(old.rows,'big'));assert.equal(next.plan.changed.size,0)
})
test('a link waits for its map, and that is no edit by the DM',async()=>{
  const {rows}=await sync([campaign],await loose('a-land',land()))
  const missing=leads(rows)
  assert.ok(missing.every(l=>l&&!rows.some(r=>r.id===l)));for(const r of rows.slice(1))chartOf(r,rows)
  await quiet(rows,await loose('a-land',land(),['p','p2']))
  // A pack holds the waiting link too.
  const {records}=await importPack(await exportPack({records:rows,assets:[]}))
  assert.deepEqual(leads(records),missing)

  const {rows:after,plan}=await sync(rows,await loose('b-city',big())),id=by(after,'big').id
  assert.deepEqual(leads(after),[id,id]);assert.deepEqual(plan.titles,['Big city','Cellar'])
  assert.equal(by(after,'p').history,undefined)
  // The province changes later, and the city too: no questions.
  const later=await sync(after,await loose('a-land',land([mark('new','big')]),['p','p2']),await loose('b-city',big('Bigger'),['big','sub']))
  assert.deepEqual(leads(later.rows),[id,id]);assert.equal(by(later.rows,'big').id,id)
})
test('a link waits again when its map is deleted',async()=>{
  const {rows}=await sync([campaign],await loose('a-land',land()),await loose('b-city',big()))
  const gone=new Set([by(rows,'big').id,by(rows,'sub').id]),cut=await stillInStep(rows,unlinked(rows,gone))
  const left=rows.filter(r=>!gone.has(r.id)).map(r=>cut.find(c=>c.id===r.id)??r)
  assert.ok(leads(left).every(l=>l&&!gone.has(l)))
  const back=await sync(left,await loose('c-city',big())),id=by(back.rows,'big').id
  assert.deepEqual(leads(back.rows),[id,id])
  await sync(back.rows,await loose('a-land',land([mark('new','big')]),['p','p2']))
})
test('an edit by the DM is still seen as one when a link starts to work',async()=>{
  const start=await sync([campaign],await loose('a-land',land()))
  const mine=edit(start.rows,by(start.rows,'p'),{shapes:[mark('m',leads(start.rows)[0]),mark('mine')]})
  const {rows}=await sync(mine,await loose('b-city',big()))
  assert.equal(leads(rows)[0],by(rows,'big').id);assert.equal(by(rows,'p').fields.chart.shapes[1].id,'mine')
  const asked=await planUpdate(rows,[await loose('a-land',land([mark('z','big')]),['p','p2'])],campaign.id)
  assert.deepEqual(asked.asks.map(r=>r.id),[by(rows,'p').id])
})
test('two files with the same map id: the own file first, then the first by name',async()=>{
  const files=[await loose('c-city',big('Third')),await loose('b-city',big('Second')),await loose('a-land',land())]
  for(const list of [files,files.toReversed()]){
    const {rows}=await sync([campaign],...list)
    assert.equal(rows.find(r=>r.id===leads(rows)[0]).title,'Second')
  }
  const {rows}=await sync([campaign],files[1],await loose('z-land',[...land(),map('big','Own','p')]))
  assert.equal(rows.find(r=>r.id===leads(rows)[0]).title,'Own')
})
test('opened by hand, a link to another file is left out, and a damaged link is refused',async()=>{
  const hand=maps=>openMaps(new File([mapFile(maps)],'hand.grimoiremaps'),campaign.id),[province,village]=await hand(land())
  assert.deepEqual(province.fields.chart.shapes.map(s=>s.link),[undefined,village.id])
  assert.equal(province.fields.chart.city.houses[0].link,undefined)
  for(const link of [5,null,'',{},['big']]){
    await assert.rejects(hand(land([mark('m'),{...mark('n'),link}])))
    await assert.rejects(hand([map('p','Province',undefined,[],{city:{...emptyPlan(),houses:[house(link)]}})]))
  }
})
