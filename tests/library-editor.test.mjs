import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {entry} from '../src/core/journal.ts'
import {recordChanges} from '../src/features/library/actions.ts'
import {filterItems} from '../src/features/library/browse.ts'
import {copyDraft,draftRecord,editDraft,newDraft,recipeDraft,rescueDraft} from '../src/features/library/brew-draft.ts'
import {rowsView,sectionsView} from '../src/features/library/brew-form.ts'
import {changeRows,fieldAt,getAt,placeFor,readText,setAt,visibleIssues} from '../src/features/library/brew-values.ts'
import {brewOf,completeGear,lookup,structured,textOf} from '../src/features/library/catalog.ts'
import {custom,foe,hydrate} from '../src/features/library/data.ts'
import {textRecord} from '../src/features/library/form.ts'
import {rollOnce,rollView,tableFinder} from '../src/features/library/rolls.ts'
import {store} from '../src/homebrew/convert.ts'
import {brewTypes,descriptors} from '../src/homebrew/schema.ts'
import {validate} from '../src/homebrew/validate.ts'
import {linkedTable,samples} from './homebrew-samples.mjs'
import {magicEstimate,newRecipe} from '../src/features/library/recipes.ts'
import {favouritesOf,recentFoes} from '../src/features/library/shelf.ts'

const load=k=>JSON.parse(readFileSync(new URL('../src/data/rules/'+k+'.json',import.meta.url)))
const item=(id,title,more={})=>({id,title,body:'',group:'',...more})

test('filters search text, source and fields, and order recently used creatures',()=>{
  const all=[
    item('monsters/a','Aboleth',{cr:'10',body:'Cold damage. Multiattack'}),
    item('u1','Brine',{cr:'2',custom:true}),
    item('monsters/c','Cat',{cr:'0'})
  ]
  const titles=(filters,extra={})=>filterItems(all,{section:'',query:'',filters,...extra},['u1'],['monsters/c','monsters/a'])
    .map(x=>x.title)
  assert.deepEqual(titles({},{query:' ABO '}),['Aboleth'])
  assert.deepEqual(titles({source:'Homebrew'}),['Brine'])
  assert.deepEqual(titles({source:'SRD 5.2.1'}),['Aboleth','Cat'])
  assert.deepEqual(titles({source:'Favourites'}),['Brine'])
  assert.deepEqual(titles({source:'Recently used'}),['Cat','Aboleth'])
  assert.deepEqual(titles({cr:'2'}),['Brine'])
  assert.deepEqual(titles({damage:'Cold',ability:'Multiattack'}),['Aboleth'])
  assert.deepEqual(titles({},{section:'monsters'}),['Aboleth','Cat'])
})

test('recipe estimates follow price first, then rarity',()=>{
  const rules=[item('rules/crafting-magic-items','Crafting',{body:'| Rarity | Time | Cost |\n| Rare | 50 Days | 2,000 GP |'})]
  const ring=item('magic-items/ring','Ring',{rarity:'Rare'})
  assert.deepEqual(magicEstimate(ring,rules),{days:50,cost:200000})
  assert.equal(magicEstimate({...ring,group:'Scroll'},rules),null)
  assert.equal(magicEstimate({...ring,rarity:'Legendary'},rules),null)
  assert.deepEqual(newRecipe(item('equipment/x','X',{price:5000}),rules).fields.days,5)
  assert.equal(newRecipe(ring,rules).fields.item,'magic-items/ring')
  assert.match(newRecipe(item('u','Own'),rules).note,/DM-defined/)
  // A homebrew item without magic is made like any other that has a price.
  const own=newRecipe(item('u','Own',{price:5000,custom:true}),rules)
  assert.deepEqual([own.fields.days,own.fields.cost],[5,2500])
  assert.match(own.note,/SRD nonmagical/)
  assert.match(newRecipe(item('u','Own',{price:5000,custom:true,rarity:'Rare'}),rules).note,/DM-defined/)
})

const reference=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
const record=(type,extra={})=>{
  const {title,brew}=samples[type],saved=store(undefined,title,brew)
  return entry(saved.kind,title,saved.body,{...saved.fields,...extra})
}

test('rule text keeps unknown fields and needs a name',()=>{
  const val=values=>name=>values[name]??''
  const original=entry('Homebrew','Old','a',{group:'rules',extra:'keep'})
  const next=textRecord({original},val({title:' New ',body:'b',group:'glossary'}))
  assert.deepEqual([next.id,next.title,next.body,next.fields],[original.id,'New','b',{group:'glossary',extra:'keep'}])
  assert.equal(textRecord({derivedFrom:'rules/x'},val({title:'A'})).fields.derivedFrom,'rules/x')
  assert.throws(()=>textRecord({},val({title:' '})),/Enter a name/)
})

test('values are set by path, empty groups disappear and rows stay',()=>{
  const brew={schema:1,type:'monster'}
  setAt(brew,'actions[0].save.dc',14)
  setAt(brew,'scores.STR',12)
  assert.deepEqual(brew.actions,[{save:{dc:14}}])
  setAt(brew,'actions[0].save.dc',undefined)
  assert.deepEqual(brew.actions,[{}])
  setAt(brew,'scores.STR',undefined)
  setAt(brew,'legendary.uses',undefined)
  assert.deepEqual(brew,{schema:1,type:'monster',actions:[{}]})
  assert.equal(fieldAt(brew,'actions[3].attack.damage[0].dice').control,'dice')
  assert.equal(fieldAt(brew,'scores.DEX').control,'number')
  assert.equal(readText({control:'number'},''),undefined)
  assert.equal(readText({control:'number'},'0'),0)
  assert.deepEqual(readText({control:'levels'},'3, 7;10 x'),[3,7,10])
  assert.deepEqual(readText({control:'tags'},' Fire \n\nCold, wet'),['Fire','Cold, wet'])
})

test('rows can be added, copied, moved and removed',()=>{
  const brew=structuredClone(samples.table.brew)
  assert.equal(changeRows(brew,'rows','add'),3)
  assert.deepEqual(brew.rows[3],{min:7,max:7})
  assert.equal(changeRows(brew,'rows','up',3),2)
  assert.equal(brew.rows[3].text,'Roll for treasure')
  assert.equal(changeRows(brew,'rows','up',0),0)
  assert.equal(changeRows(brew,'rows','duplicate',0),1)
  brew.rows[1].text='Changed'
  assert.equal(brew.rows[0].text,'Nothing but frogs')
  while(brew.rows)changeRows(brew,'rows','remove',0)
  assert.equal(getAt(brew,'rows'),undefined)
})

test('issues are shown at the field, or the part around it, and only when due',()=>{
  const places=new Set(['','actions','actions[0].save.dc'])
  assert.equal(placeFor('actions[0].save.dc',places),'actions[0].save.dc')
  assert.equal(placeFor('actions[1].name',places),'actions')
  assert.equal(placeFor('unknown.x',places),'')
  const issues=[{path:'hp'},{path:'size[0]'},{path:'sizeNote'}]
  assert.deepEqual(visibleIssues(issues,new Set(['size']),false),[{path:'size[0]'}])
  assert.equal(visibleIssues(issues,new Set(),true).length,3)
})

test('the form shows every value of every type, escaped',()=>{
  for(const type of brewTypes){
    const brew=structuredClone(samples[type].brew)
    brew.extra=[{label:'<b>x',text:'"quoted" <img src=x>'}]
    const html=sectionsView(brew,()=>'Linked')
    assert.ok(!html.includes('<img')&&!html.includes('<b>x'),type)
    const missing=[]
    const walk=(value,path,field)=>{
      if(field.control==='list')return value.forEach((row,i)=>field.fields.forEach(f=>f.key in row&&walk(row[f.key],path+'['+i+'].'+f.key,f)))
      if(field.control==='group')return field.fields.forEach(f=>f.key in value&&walk(value[f.key],path+'.'+f.key,f))
      if(field.control==='scores')return Object.keys(value).forEach(k=>html.includes('name="'+path+'.'+k+'"')||missing.push(path+k))
      if(!html.includes('name="'+path+'"'))missing.push(path)
    }
    for(const f of descriptors[type].fields)if(f.key in brew)walk(brew[f.key],f.key,f)
    assert.deepEqual(missing,[],type)
  }
  assert.match(rowsView(fieldAt({type:'table'},'rows'),[{min:1,max:3,text:'Frogs'}],'rows',()=>undefined),/name="rows\[0\]\.text"/)
})

test('new, copied and edited entries become complete records',()=>{
  const club=hydrate(load('equipment')[0])
  const copy=copyDraft(club)
  assert.equal(copy.title,'Club (copy)')
  assert.equal(copy.brew.weapon.damage[0].dice,'1d4')
  const made=draftRecord(copy)
  assert.deepEqual([made.kind,made.fields.derivedFrom,made.fields.damage],['Gear',club.id,'1d4 Bludgeoning'])
  const own=copyDraft(custom(made),made)
  assert.equal(draftRecord(own).fields.derivedFrom,made.id)
  const edit=editDraft(made)
  edit.brew.bonus=1
  const next=draftRecord(edit)
  assert.deepEqual([next.id,next.revision,next.fields.brew.bonus],[made.id,2,1])
  assert.equal(made.fields.brew.bonus,undefined)
  assert.equal(copyDraft(hydrate(load('rules')[0])),undefined)
  assert.equal(newDraft('item').brew.category,'Adventuring Gear')
  assert.equal(recipeDraft(club,{days:2,cost:5}).brew.output,club.id)
})

test('every SRD entry that can be duplicated opens and saves',()=>{
  for(const k of ['monsters','equipment','magic-items','spells','conditions','classes','species','backgrounds','feats','tables']){
    for(const raw of load(k)){
      const draft=copyDraft(hydrate(raw))
      const errors=validate(draft.brew).filter(i=>i.level==='error'&&i.shape)
      assert.deepEqual(errors,[],raw.id)
      assert.ok(Object.keys(draftRecord(draft).fields.brew).length>2,raw.id)
    }
  }
})

test('older, changed, damaged and newer entries open with an explanation',()=>{
  const old=entry('Monsters','Bog Cat','It purrs.',{type:'Beast',HP:'22',AC:'13',CR:'1/2'})
  const lifted=editDraft(old)
  assert.equal(lifted.source,'It purrs.')
  assert.match(lifted.notes[0],/free text/)
  assert.deepEqual([foe(custom(old)).hp,foe(custom(old)).xp,foe(custom(old)).ac],[22,100,13])
  const edited=record('monster')
  edited.fields.hp=99
  assert.equal(brewOf(edited).hp,99)
  assert.match(editDraft(edited).notes[0],/older version.*hp/i)
  const newer=record('monster')
  newer.fields.brew={...newer.fields.brew,schema:2}
  assert.equal(structured(newer).status,'readonly')
  assert.throws(()=>editDraft(newer),/newer version/)
  const broken=record('monster')
  broken.fields.brew={schema:1,type:'monster',actions:'none'}
  assert.throws(()=>editDraft(broken),/damaged/)
  assert.equal(rescueDraft(broken).brew.hp,85)
})

test('one lookup finds homebrew and SRD entries, titles first and homebrew before equals',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const own=record('monster'),npc=entry('NPCs','Gloamfen guide')
  const twin=entry('Homebrew','Fireball','Mine',{group:'spells'})
  const text=entry('Homebrew','Zeal','A lantern of moths',{group:'rules'})
  const rows=[own,npc,twin,text,record('spell'),record('recipe')]
  assert.deepEqual((await lookup('gloamfen',rows)).map(x=>[x.tab,x.id,x.custom]),[['Monsters',own.id,true]])
  assert.deepEqual((await lookup('fireball',rows)).slice(0,2).map(x=>x.id),[twin.id,'spells/fireball'])
  assert.deepEqual((await lookup('lantern of moths',rows)).map(x=>x.title),['Lantern of Moths','Zeal'])
  assert.equal((await lookup('evoker'))[0].tab,'Rules')
  assert.equal((await lookup('brew marsh',rows))[0].tab,'Gear')
  assert.deepEqual(await lookup(' ',rows),[])
})

test('search stays under 100 ms with 10,000 homebrew records',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const base=record('monster')
  // Entries with a text of their own, as new objects like those a vault read returns: nothing is prepared yet.
  const vault=run=>JSON.parse(JSON.stringify(
    Array.from({length:10000},(_,i)=>({...base,id:'m'+i,title:'Lurker '+i,body:base.body+run+'.'+i}))))
  // A search never waits once the rule files are read, so processor time is what it costs. On a busy machine the
  // clock also counts the turns of other programs. Both are reported, processor time is judged.
  const time=async(q,rows)=>{
    const start=performance.now(),used=process.cpuUsage()
    await lookup(q,rows)
    const {user,system}=process.cpuUsage(used)
    return {clock:performance.now()-start,cpu:(user+system)/1000}
  }
  const median=times=>times.map(x=>x.cpu).sort((a,b)=>a-b)[times.length>>1]
  const report=(name,times)=>t.diagnostic(name+', ms by processor (clock): '+
    times.map(x=>x.cpu.toFixed(1)+' ('+x.clock.toFixed(1)+')').join(', '))
  const judge=(name,times)=>{
    report(name,times)
    assert.ok(median(times)<100,name+' '+JSON.stringify(times))
  }
  // Loading the rule files happens once per start and depends on the disk, so it is reported, not judged.
  report('first search of all, rule files included',[await time('lurker 1',vault('a'))])
  // What the first search in a loaded vault really costs, preparing 10,000 texts included.
  const first=[]
  for(let i=0;i<5;i++)first.push(await time('lurker 9999',vault('b'+i)))
  judge('first search in a fresh vault',first)
  const rows=vault('c')
  await lookup('warm up',rows)
  for(const q of ['lurker 9999','poison','l','no such words']){
    const times=[]
    for(let i=0;i<5;i++)times.push(await time(q,rows))
    judge('then "'+q+'"',times)
  }
  assert.equal(custom(rows[5]),custom(rows[5]))
  assert.equal(textOf(custom(rows[5])),textOf(custom(rows[5])))
})

test('magic gear takes missing numbers from the item it applies to',()=>{
  const equipment=load('equipment').map(hydrate)
  const mail=completeGear({schema:1,type:'item',category:'Armor',base:'Chain Mail',bonus:1},equipment)
  assert.deepEqual([mail.armor.ac,mail.armor.dexCap,mail.bonus],[16,0,1])
  const plate=completeGear({schema:1,type:'item',category:'Armor',base:'Plate'},equipment)
  assert.equal(plate.armor.ac,18)
  const own={schema:1,type:'item',category:'Weapon',base:'Club',weapon:{damage:[{dice:'1d12'}]}}
  assert.equal(completeGear(own,equipment),own)
  assert.equal(completeGear({schema:1,type:'item',category:'Weapon',base:'Any Sword'},equipment).weapon,undefined)
})

test('tables roll through links to homebrew and SRD tables',()=>{
  const second=entry('Homebrew','Treasure <b>','',{group:'tables',brew:linkedTable})
  const official=load('tables').map(hydrate),find=tableFinder([second],official)
  const table={...samples.table.brew,rows:[{min:1,max:6,text:'Look',table:second.id}]}
  const result=rollOnce(table,find,()=>0)
  assert.equal(result.next.text,'A silver hook')
  const html=rollView('Reeds',()=>'Treasure <b>',result)
  assert.match(html,/Reeds · 1[\s\S]*Look[\s\S]*Treasure &lt;b&gt; · 1[\s\S]*A silver hook/)
  assert.match(rollView('x',()=>undefined,rollOnce({...table,rows:[{min:1,max:6,text:'a',table:'gone'}]},find)),/missing/)
  assert.ok(official.some(x=>find(x.id)?.dice))
})

test('inventory and encounter buttons return the records to save',()=>{
  const hero=entry('Characters','Mira','',{purse:10,pack:[{id:'gone',title:'Lost',qty:1}]})
  const other=entry('Characters','Edric')
  const prep=entry('Prep','Ambush')
  const club=item('equipment/club','Club')
  const recipe=item('r','Recipe',{item:club.id,days:3,progress:1})
  const stored=entry('Recipes','Recipe','',{item:club.id,brew:{schema:1,type:'recipe',output:club.id,days:3,progress:1}})
  stored.id='r'
  const rows=[hero,other,prep,stored]
  const shelf={row:id=>rows.find(r=>r.id===id),find:id=>[club,recipe].find(x=>x.id===id),
    favourites:['a'],campaign:entry('Campaign','C')}
  const form=(values,answer='5',ok=true)=>({val:n=>values[n]??'',confirm:()=>ok,prompt:()=>answer})
  const run=(op,id,values={},answer,ok)=>recordChanges(shelf,op,id,form(values,answer,ok))
  assert.deepEqual(run('star','a')[0].fields.favourites,[])
  assert.equal(run('add',club.id,{prep:prep.id})[0].fields.foes.length,1)
  assert.equal(run('add',club.id)[0].title,'Club encounter')
  assert.equal(run('finish','r',{hero:hero.id},'',false),undefined)
  assert.equal(run('finish','r',{hero:hero.id})[1].fields.finished,hero.id)
  assert.equal(run('finish','r',{hero:hero.id})[1].fields.brew.progress,3)
  assert.equal(run('fund','',{owner:hero.id,funds:'7'})[0].fields.purse,7)
  assert.throws(()=>run('fund','',{owner:hero.id,funds:'-1'}),/whole copper/)
  assert.equal(run('buy',club.id,{hero:hero.id,qty:'2',amount:'3'})[0].fields.purse,4)
  assert.throws(()=>run('buy',club.id,{hero:hero.id,qty:'1'}),/valid price/)
  assert.equal(run('sell','gone',{owner:hero.id})[0].fields.purse,15)
  assert.equal(run('sell','gone',{owner:hero.id},null),undefined)
  assert.equal(run('move','gone',{owner:hero.id,other:other.id})[1].fields.pack[0].title,'Lost')
})

test('favourites and recent creatures are read defensively',()=>{
  assert.deepEqual(favouritesOf(undefined),[])
  const old={...entry('Prep','a','',{foes:[{id:'x'}]}),updatedAt:'2025'}
  const fresh={...entry('Prep','b','',{foes:[{id:'y'}]}),updatedAt:'2026'}
  assert.deepEqual(recentFoes([old,fresh,entry('Prep','c')]),['y','x'])
})
