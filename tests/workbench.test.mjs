import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildIndex,entry,revise} from '../src/core/journal.ts'
import {alreadyImported,migrate} from '../src/core/migrate.ts'
import {formFields,inputHints,isLongField,viewFields} from '../src/app/fields.ts'
import {cards} from '../src/features/campaign/cards.ts'
import {filterEntries} from '../src/features/campaign/chapters.ts'
import {handoutHtml,handoutSources} from '../src/features/campaign/handout.ts'
import {filterGear,ledgerView} from '../src/features/campaign/ledger.ts'
import {missesPicture} from '../src/features/campaign/map-picture.ts'
import {facetsOf,statusBadge,statusOf,statusesIn,withStatus} from '../src/features/campaign/status.ts'
import {amount,coins,gearTotals,pounds,printSummary,printTotals} from '../src/features/campaign/totals.ts'
import {backgrounds,chartOf,migrateChart,underlay} from '../src/features/maps/model.ts'

const tagged=(kind,title,tags,fields={})=>({...entry(kind,title,'',fields),tags})

test('a status is a tag that can be set, changed and removed without touching other tags',()=>{
  assert.equal(statusOf(['sea','dm secret']),'DM secret')
  assert.deepEqual(withStatus(['sea','Canon','old'],'Mystery'),['sea','Mystery','old'])
  assert.deepEqual(withStatus(['sea'],'Canon'),['Canon','sea'])
  assert.deepEqual(withStatus(['Canon','sea'],''),['sea'])
  const same=['sea','Canon']
  assert.equal(withStatus(same,'Canon'),same)
  assert.equal(statusBadge(['<b>']),'')
  assert.deepEqual(statusesIn([{tags:['Future']},{tags:['Canon']},{tags:['x']}]),['Canon','Future'])
  const html=cards([tagged('NPCs','Ada',['Canon','sea'])])
  assert.match(html,/data-status>Canon</)
  assert.match(html,/<small>NPCs · sea<\/small>/)
})

test('chapter lists filter by status and by the fields their entries use',()=>{
  const rows=[tagged('NPCs','A',['Canon'],{Faction:'[[Tide Guild]]'}),tagged('NPCs','B',['Canon'],{Faction:'Tide Guild'}),
    tagged('NPCs','C',['Mystery'],{Faction:'Crows'}),tagged('NPCs','D',[])]
  assert.deepEqual(facetsOf(rows),[{key:'Faction',values:['Crows','Tide Guild']}])
  const search=buildIndex(rows),base={query:'',type:'All entries',collection:'',order:'Recent'}
  const names=patch=>filterEntries(rows,search,{...base,...patch}).map(r=>r.title)
  assert.deepEqual(names({status:'Canon'}),['A','B'])
  assert.deepEqual(names({facets:{Faction:'Tide Guild'}}),['A','B'])
  assert.deepEqual(names({status:'Mystery',facets:{Faction:'Tide Guild'}}),[])
  assert.deepEqual(names({}),['A','B','C','D'])
})

test('print totals treat blanks as zero and cost as euro per kilogram',()=>{
  const rows=[entry('Prep','Bell','',{'Print hours':'4.5','Filament g':'800','Cost per kg':'25'}),
    entry('Prep','Pier','',{'Print hours':'','Filament g':'450','Cost per kg':''}),
    entry('Prep','Hull','',{'Print hours':'1,5','Filament g':'about ten'}),entry('Prep','Talk','',{'Print hours':' '})]
  assert.deepEqual(printTotals(rows),{count:3,hours:6,grams:1250,cost:20})
  assert.match(printSummary(rows),/3 batches · 6 hours · 1,250 g \(1.25 kg\) filament · €20.00/)
  assert.equal(printSummary([entry('Prep','Talk')]),'')
  assert.deepEqual([amount('1,250'),amount('1,5'),amount('x'),amount(null),amount('-2')],[1250,1.5,0,0,-2])
})

test('coins and weights read as the books write them',()=>{
  assert.deepEqual([0,7,1234,100000,-15].map(coins),['0 cp','7 cp','12 gp 3 sp 4 cp','1,000 gp','−1 sp 5 cp'])
  assert.deepEqual(['2 lb.','1/2 lb.','58 1/2 lb.','5 lb. (full)','1.5',3,'—','Varies','',undefined].map(pounds),
    [2,.5,58.5,5,1.5,3,undefined,undefined,undefined,undefined])
})

test('gear totals join workbench gear, inventories and purses per owner without counting twice',()=>{
  const lantern=entry('Gear','Tide lantern','',{Owner:'[[Bram]]',Quantity:'2',Weight:'1.5',Value:'10'})
  const rope=entry('Gear','Rope','',{Owner:'Bram',Quantity:'',Weight:'10',Value:'1'})
  const zero=entry('Gear','Gone','',{Owner:'Bram',Quantity:'0',Weight:'99',Value:'99'})
  const loose=entry('Gear','Idol','',{Weight:'',Value:'0.55'})
  const brew=entry('Gear','Glass blade','',{price:1500,weight:'3 lb.',group:'Weapons'})
  const unused=entry('Gear','Unmade','',{price:9900,weight:'9 lb.'})
  const bram=entry('Characters','bram','',{purse:123,pack:[{id:brew.id,title:'Glass blade',qty:2},{id:'equipment/club',title:'Club',qty:1}]})
  const ada=entry('Characters','Ada','',{pack:[{id:lantern.id,title:'x',qty:1},{id:'gone',title:'Lost relic',qty:1}]})
  const totals=gearTotals([lantern,rope,zero,loose,brew,unused,bram,ada],id=>id==='equipment/club'?{title:'Club',weight:'2 lb.',price:10}:undefined)
  assert.deepEqual(totals.map(t=>[t.owner,t.items,t.weight,t.value,t.purse]),
    [['Ada',2,1.5,1000,0],['bram',4,18,3110,123],['No owner',1,0,55,0]])
  assert.deepEqual(totals[0].unknown,['Lost relic'])
  const rows=[lantern,rope,{...loose,title:'<img>',tags:['Mystery']}]
  assert.deepEqual(filterGear(rows,{owner:'Bram',status:''}).length,2)
  assert.deepEqual(filterGear(rows,{owner:'',status:'Mystery'}).length,1)
  const html=ledgerView(rows,()=>undefined)
  assert.doesNotMatch(html,/<img>/)
  assert.match(html,/Everyone/)
})

test('a handout offers no secrets, notes, tags or IDs and prints only what was chosen',()=>{
  const r={...entry('Places','Gull Rock','The keeper is a ghost.',{'Player handout':'A **lighthouse** at [[Gull Rock]].',Region:'North',
    Secrets:'He is dead','DM secrets':'x',derivedFrom:'some-id',Quantity:2,relations:[{id:'a',role:'Ally'}],dossier:{Ruler:'Ada',Secrets:'no','Current events':'Fog'}}),
    tags:['DM secret'],notes:[{text:'private',at:'',pinned:true}]}
  const sources=handoutSources(r)
  assert.deepEqual(sources.map(s=>[s.name,s.chosen]),[['Player handout',true],['Region',false],['Ruler',false],['Current events',false],['Description',false]])
  const html=handoutHtml({title:'Gull <Rock>',text:sources[0].text})
  assert.equal(html,'<h2>Gull &lt;Rock&gt;</h2><div class="writing">A <strong>lighthouse</strong> at Gull Rock.</div>')
  assert.equal(handoutHtml({title:'',text:'<script>x</script>',picture:'blob:1'}),
    '<img class="photo" src="blob:1" alt=""><div class="writing">&lt;script&gt;x&lt;/script&gt;</div>')
})

const journal=JSON.parse(readFileSync(new URL('./fixtures/journal-array.json',import.meta.url),'utf8'))
const load=async rows=>(await migrate(JSON.stringify(rows),async()=>{})).records
test('a journal that is imported again is recognised, also after edits, and only new entries stay ticked',async()=>{
  const first=await load(journal)
  assert.ok(first.length>8)
  // Edited, rebuilt and converted entries keep their first form in the history or beside the new one.
  let edited=revise(first[0],{body:'Changed here'})
  const hero=first.findIndex(r=>r.kind==='Characters'),map=first.findIndex(r=>r.kind==='Atlas')
  const vault=[...first]
  vault[0]=edited
  vault[hero]={...first[hero],body:'More',fields:{...first[hero].fields,AC:1,hero:{},originalCharacter:first[hero].fields,originalBody:first[hero].body}}
  vault[map]={...first[map],fields:{...first[map].fields,chart:{shapes:[]},checkpoints:[]}}
  const again=await load([...journal,['Notes','Canon','Brand new','x'],journal[1]])
  const known=alreadyImported(again,vault)
  assert.ok(known.slice(0,journal.length).every(k=>k==='Already in your grimoire'))
  assert.deepEqual(known.slice(journal.length),['',''])
  const moved=await load([['Guide','Mystery',journal[0][2],journal[0][3]]])
  assert.deepEqual(alreadyImported(moved,first),['Already in your grimoire, with another status'])
  assert.deepEqual(alreadyImported(moved,[]),[''])
})

test('long workbench fields are known by name and new ones have their own inputs',()=>{
  for(const k of ['Dutch narration','Boss phases','Loot','Read-aloud text','Player handout'])assert.ok(isLongField(k),k)
  assert.deepEqual(formFields('Sessions',{'Dutch narration':'Hallo'}),['Read-aloud text','Dutch narration'])
  assert.deepEqual(formFields('Prep',{}).slice(3),['Print hours','Filament g','Cost per kg'])
  assert.match(inputHints('Prep','Filament g'),/decimal/)
  assert.equal(inputHints('NPCs','constructor'),'')
  // Settings of the library stay out of the entry form.
  assert.deepEqual(formFields('Gear',{price:5,group:'x',Rarity:'Rare'}),['Owner','Quantity','Weight','Value','Rarity'])
  const rebuilt={hero:{},originalCharacter:{},STR:'9',AP:'1','Slots 1':'2',Alignment:'Neutral',originalBody:'x'}
  assert.deepEqual(formFields('Characters',rebuilt),['Ability increases','Origin feat','Alignment'])
  assert.ok(!viewFields(rebuilt).some(([k])=>k==='originalBody'))
})

test('an old background lies locked and private under the marks, and old maps without one are unchanged',()=>{
  const lines=[['Wall',[[64,64],[128,64]],'',64],['Label',[[64,128]],'Pier',64]]
  const map={...entry('Atlas','Pier','',{cols:10,rows:8,lines}),imageId:'plate'}
  const plain=chartOf(map,[map])
  assert.equal(plain.sheets,undefined)
  assert.deepEqual(plain.shapes.map(s=>s.kind),['wall','label'])
  backgrounds.set('plate','data:image/png;base64,QUJD')
  const chart=chartOf(map,[map])
  backgrounds.delete('plate')
  const [picture,...marks]=chart.shapes
  assert.deepEqual([picture.points,picture.imageWidth,picture.imageHeight,picture.dm],[[[5,4]],10,8,true])
  assert.deepEqual(chart.sheets.map(s=>[s.id,!!s.locked]),[['legacy-picture',true],['legacy-drawing',false]])
  assert.deepEqual(marks.map(({layer,...s})=>s),plain.shapes)
  assert.ok(marks.every(s=>s.layer==='legacy-drawing'))
  assert.deepEqual(migrateChart(chart),chart)
  assert.deepEqual(underlay({...chart,shapes:marks},picture.image),chart)
  assert.equal(missesPicture(map),false)
  assert.equal(missesPicture({...map,fields:{...map.fields,chart:plain}}),true)
  assert.equal(missesPicture({...map,fields:{...map.fields,chart}}),false)
})
