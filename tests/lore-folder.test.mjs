import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {releaseMaps} from '../src/app/remap.ts'
import {planLore,readLore} from '../src/features/lore/folder.ts'

const campaign=entry('Campaign','One'),id=campaign.id
const read=(text,name='people/ferryman.md',known=[])=>readLore(new File([text],name),known)
const put=(rows,plan)=>[...rows.map(r=>plan.changed.get(r.id)??r),...plan.added]
const man='# NPC: The ferryman\n\nHe rows.  \n'
const mine=(kind,title,body)=>({...entry(kind,title,body),campaignId:id})
const quiet=plan=>assert.deepEqual([plan.changed.size,plan.added.length,plan.asks.length],[0,0,0])

test('one file is one entry, also with headings and lines that look like entries inside',async()=>{
  const {lore}=await read('\uFEFF# Location: River gate\r\nOld stones.\r\n## Inside\r\nSession 4: they came here.\r\n')
  assert.deepEqual([lore.row.kind,lore.row.title,lore.row.body],['Places','River gate','Old stones.\n## Inside\nSession 4: they came here.'])
  assert.deepEqual([(await read('# Faction: The Reeds\nx')).lore.row].map(r=>[r.kind,r.title])[0],['Notes','Faction: The Reeds'])
  assert.deepEqual([(await read('No heading','a/odd.md')).lore.row].map(r=>[r.title,r.body])[0],['odd','No heading'])
  await assert.rejects(read(' \n'));await assert.rejects(read(new Uint8Array([0xff,0xfe,0x41])))
})
test('a new entry comes in once, and a changed file updates its text only',async()=>{
  let rows=put([campaign],await planLore([campaign],[await read(man)],id))
  assert.equal(rows[1].campaignId,id)
  quiet(await planLore(rows,[await read(man+'\n\n')],id))
  // The DM gives it another name and a tag. That is no change to the text.
  rows=[campaign,revise(rows[1],{title:'Old Tam',tags:['river'],notes:[{text:'n',at:'',pinned:false}]})]
  const plan=await planLore(rows,[await read(man+'He sings.')],id),row=plan.changed.get(rows[1].id)
  assert.equal(plan.asks.length,0)
  assert.deepEqual([row.title,row.tags,row.notes.length,row.body],['Old Tam',['river'],1,'He rows.\nHe sings.'])
  assert.equal(row.history[0].body,'He rows.')
})
test('an entry that was brought in by hand is recognised, and asked about only when it differs',async()=>{
  const same=mine('NPCs','The ferryman','He rows.'),map=mine('Atlas','The ferryman','He rows.')
  const plan=await planLore([campaign,map,same],[await read(man)],id)
  assert.deepEqual([[...plan.changed.keys()],plan.added.length,plan.titles],[[same.id],0,[]])
  assert.equal(plan.changed.get(same.id).history,undefined)
  assert.deepEqual((await planLore([campaign,{...same,body:'Mine'}],[await read(man)],id)).asks,[{id:same.id,title:'The ferryman'}])
  // A place with the same name is something else. A general note may have been given another type.
  assert.equal((await planLore([campaign,mine('Places','The ferryman','x')],[await read(man)],id)).added.length,1)
  assert.equal((await planLore([campaign,mine('Factions','Faction: Reeds','x')],[await read('# Faction: Reeds\nx')],id)).added.length,0)
  assert.equal((await planLore([campaign,{...same,campaignId:'other'}],[await read(man)],id)).added.length,1)
})
test('the three answers when both sides changed',async()=>{
  const start=put([campaign],await planLore([campaign],[await read(man)],id)),row=start[1]
  const rows=[campaign,revise(row,{body:'Mine'})],file=await read(man+'New.')
  assert.equal((await planLore(rows,[file],id)).asks.length,1)
  const answer=async a=>put(rows,await planLore(rows,[file],id,new Map([[row.id,a]])))
  const kept=await answer('mine');assert.equal(kept[1].body,'Mine');quiet(await planLore(kept,[file],id))
  assert.equal((await planLore(kept,[await read(man+'Newer.')],id)).asks.length,1)
  const taken=await answer('new');assert.match(taken[1].body,/New\./);assert.equal(taken[1].history[0].body,'Mine');quiet(await planLore(taken,[file],id))
  const both=await answer('both');assert.deepEqual([both.length,both[1].id,both[2].title,both[2].body,both[2].loreSource],[3,row.id,'The ferryman (mine)','Mine',undefined])
})
test('a deleted entry stays away, and an imported copy does not follow the folder',async()=>{
  const plan=await planLore([campaign],[await read(man)],id),known=plan.known.get('people/ferryman.md')
  quiet(await planLore([campaign],[await read(man+'New.','people/ferryman.md',known)],id))
  const copy=structuredClone(plan.added)
  releaseMaps(copy,[campaign]);assert.ok(copy[0].loreSource)
  releaseMaps(copy,plan.added);assert.equal(copy[0].loreSource,undefined)
})
