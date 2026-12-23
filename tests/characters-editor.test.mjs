import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {entry} from '../src/core/journal.ts'
import {blank,exportJson,heroRecord,importJson,read} from '../src/features/characters/draft.ts'
import {heroFromEntry,parseLevels} from '../src/features/characters/convert.ts'
import {addCampaignOptions,list,loadCatalog,referencesFor} from '../src/features/characters/lists.ts'
import {chooseClass,randomize,saveProblem,warnings} from '../src/features/characters/build.ts'
import {newBuilder} from '../src/features/characters/state.ts'
import {applyAction,applyInput} from '../src/features/characters/changes.ts'
import {derive,useHomebrew} from '../src/features/characters/engine.ts'
import {homebrewSource} from '../src/features/characters/homebrew.ts'
import {spellData} from '../src/features/characters/lists.ts'
import {steps} from '../src/features/characters/steps/index.ts'
import {sheetView} from '../src/features/characters/sheet.ts'
import {weaponLine} from '../src/features/characters/steps/equipment.ts'
import {store} from '../src/homebrew/convert.ts'
import {samples} from './homebrew-samples.mjs'

const reference=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))

async function builder(t){
  t.mock.method(globalThis,'fetch',reference)
  const b=newBuilder([])
  b.data=await loadCatalog([])
  return b
}

test('stored heroes keep known fields and reject the wrong shape',()=>{
  const c=read({player:'Sam',shield:'yes',unknown:1,overrides:{ac:12,hp:'9',constructor:3},scores:[8,8,8,8,8,8]})
  assert.equal(c.player,'Sam')
  assert.equal(c.shield,false)
  assert.equal('unknown' in c,false)
  assert.deepEqual(c.overrides,{ac:12})
  for(const bad of [null,{levels:[]},{levels:['constructor']},{scores:[1]},{brew:[{}]},{feats:[1]},{rolls:[.5]}]){
    assert.throws(()=>read(bad))
  }
  const file=exportJson({hero:c,title:'Ivo',body:'Notes'})
  assert.deepEqual(importJson(file),{format:'grimoire-hero-1',title:'Ivo',body:'Notes',hero:c})
  assert.throws(()=>importJson('{"format":"other"}'),/character JSON/)
})

test('a journal entry becomes a sheet without losing what it said',async t=>{
  await builder(t)
  assert.deepEqual(parseLevels('Cleric 3 / Fighter 1'),['Cleric','Cleric','Cleric','Fighter'])
  assert.deepEqual(parseLevels('Rogue'),['Rogue'])
  assert.equal(parseLevels('Wizard 99').length,20)
  const old=entry('NPCs','Ada','',{'Class and levels':'Cleric 3',AC:'18','Max HP':'','Current HP':'7',Background:'Acolyte'})
  const c=heroFromEntry(old)
  assert.equal(c.type,'NPC')
  assert.equal(c.casting,'WIS')
  assert.deepEqual(c.rolls,[0,0,0])
  assert.deepEqual(c.overrides,{ac:18})
  assert.equal(c.current,'7')
})

test('saving a converted entry keeps its original fields and links used references',async t=>{
  const {data}=await builder(t)
  const old=entry('Characters','Ada','',{Extra:'keep'})
  const hero=heroFromEntry(old)
  const row=heroRecord({hero,title:' Ada ',body:'b',existing:old,data})
  assert.equal(row.id,old.id)
  assert.equal(row.title,'Ada')
  assert.equal(row.fields.originalCharacter.Extra,'keep')
  assert.equal(row.fields.Extra,'keep')
  assert.ok(row.fields.references.some(x=>x.id==='classes/fighter'))
  assert.deepEqual(row.fields.references,referencesFor(data,hero))
  const fresh=heroRecord({hero:{...hero,type:'NPC'},title:'New',body:'',data})
  assert.equal(fresh.kind,'NPCs')
  assert.equal('originalCharacter' in fresh.fields,false)
})

test('campaign and character homebrew join the lists without shadowing official options',async t=>{
  const {data}=await builder(t)
  const rows=[entry('Homebrew','Glimmer Folk','Shine.',{group:'species'}),entry('Homebrew','Human','Mine.',{group:'species'})]
  addCampaignOptions(data,rows)
  const c=blank()
  c.brew=[{group:'species',title:'Own',body:'',parent:''}]
  const species=list(data,c,'species').map(x=>x.title)
  assert.equal(species.filter(x=>x==='Human').length,1)
  assert.deepEqual(species.slice(-2),['Glimmer Folk','Own'])
})

test('form input reports what to redraw and only counts real edits',async t=>{
  const b=await builder(t)
  assert.deepEqual(applyInput(b,'lock:Name','',true),{changed:false,redraw:'none'})
  assert.ok(b.locks.has('Name'))
  assert.deepEqual(applyInput(b,'group','feats',false),{changed:false,redraw:'draw'})
  assert.deepEqual(applyInput(b,'score:2','5000',false),{changed:true,redraw:'refresh'})
  assert.equal(b.hero.scores[2],1000)
  assert.deepEqual(applyInput(b,'class','Wizard',false),{changed:true,redraw:'draw'})
  assert.equal(b.nextClass,'Wizard')
  assert.equal(b.hero.casting,'INT')
  applyInput(b,'startLevel','3',false)
  assert.deepEqual(b.hero.levels,['Wizard','Wizard','Wizard'])
  applyInput(b,'override:ac','15',false)
  applyInput(b,'override:ac','',false)
  assert.deepEqual(b.hero.overrides,{})
  applyInput(b,'method','Point buy',false)
  assert.deepEqual(b.hero.scores,Array(6).fill(8))
})

test('builder buttons level up, undo and add unique rules',async t=>{
  const b=await builder(t)
  const none=()=>''
  b.nextClass='Fighter'
  for(let i=0;i<19;i++)assert.equal(applyAction(b,'level','',none),true)
  assert.equal(applyAction(b,'level','',none),false)
  assert.equal(applyAction(b,'undo','',none),true)
  assert.equal(b.hero.levels.length,19)
  assert.equal(applyAction(b,'nothing','',none),false)
  const field=key=>({brewName:'Tide',brewBody:'Waves',parent:''})[key]
  b.brewGroup='feats'
  applyAction(b,'addbrew','',field)
  assert.throws(()=>applyAction(b,'addbrew','',field),/unique/)
  applyAction(b,'remove','0',none)
  assert.deepEqual(b.hero.brew,[])
})

test('warnings and save checks explain what is wrong',async t=>{
  const {data}=await builder(t)
  const c=blank()
  chooseClass(c,'Fighter')
  assert.match(warnings(c,'',data).join(),/Enter a name/)
  c.method='Point buy';c.scores=Array(6).fill(15)
  assert.deepEqual(saveProblem(c,' '),{tab:0,message:'Enter a character name.'})
  assert.equal(saveProblem(c,'Ada').tab,2)
  c.method='Manual'
  assert.equal(saveProblem(c,'Ada'),undefined)
})

test('quick rolls respect locked choices',async t=>{
  const b=await builder(t)
  b.title='Kept';b.hero.species='Own species'
  b.hero.scores=[3,3,3,3,3,3]
  for(const lock of ['Name','Species','Scores'])b.locks.add(lock)
  randomize(b)
  assert.equal(b.title,'Kept')
  assert.equal(b.hero.species,'Own species')
  assert.deepEqual(b.hero.scores,[3,3,3,3,3,3])
})

const homebrew=(type,brew={},title=samples[type].title)=>{
  const saved=store(undefined,title,{...samples[type].brew,...brew})
  return entry(saved.kind,title,saved.body,saved.fields)
}
const armor=(title,part,more={})=>homebrew('item',{category:'Armor',base:undefined,rarity:undefined,bonus:undefined,weapon:undefined,armor:part,...more},title)
const count=(c,rows)=>{useHomebrew(homebrewSource(rows,[]));try{return derive(c)}finally{useHomebrew()}}

test('homebrew classes bring their hit die, saves, slots and casting ability',async t=>{
  await builder(t)
  const tide=homebrew('class'),third=homebrew('subclass',{parent:'Fighter'})
  const c={levels:Array(5).fill('Tidecaller'),scores:[10,10,14,10,16,10],casting:'WIS'}
  const d=count(c,[tide])
  assert.equal(d.hp,8+2+4*(5+2))
  assert.deepEqual([d.saves.CON,d.saves.WIS,d.saves.DEX,d.dc],[5,6,0,14])
  // Half caster of level 5: the slots of a level 3 full caster.
  assert.deepEqual(d.slots.slice(0,3),[4,2,0])
  assert.deepEqual(count({...c,levels:[...c.levels,'Wizard','Paladin']},[tide]).slots.slice(0,3),[4,3,0])
  const fighter={...c,levels:Array(7).fill('Fighter'),subclass:third.title}
  assert.deepEqual(count(fighter,[third]).slots.slice(0,3),[4,2,0])
  assert.deepEqual(count({...fighter,levels:['Fighter','Fighter']},[third]).slots[0],0)
  assert.deepEqual(count({...fighter,levels:[...fighter.levels,'Wizard']},[third]).slots.slice(0,2),[4,2])
  assert.match(count(c,[homebrew('class',{casting:{progression:'Pact',ability:'CHA'}})]).pact,/^2 × level 3$/)
  // Without the entry the class counts as an unknown one.
  assert.equal(derive(c).slots[0],0)
})

test('homebrew armor, shields and weapons give the right numbers',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const rows=[armor('Reed Mail',{category:'Medium',ac:14,dexCap:2},{bonus:1}),armor('Ferry Board',{category:'Shield',ac:2},{bonus:1}),
    armor('Silt Coat',{category:'Light',ac:11}),armor('Oathplate',undefined,{base:'Plate Armor',bonus:2}),
    homebrew('item'),homebrew('item',{base:undefined,weapon:{category:'Martial',kind:'Ranged',damage:[{dice:'1d10',type:'Piercing'}]}},'Harpoon Bow'),
    armor('Plate',{category:'Light',ac:30}),homebrew('item',{category:'Potion',weapon:undefined,base:undefined},'Silt Tonic')]
  const b=newBuilder(rows)
  b.data=await loadCatalog(rows)
  t.after(()=>useHomebrew())
  b.hero.scores=[16,18,10,10,10,10];b.hero.bonus=[0,0,0,0,0,0]
  const wear=(name,ac)=>{applyInput(b,'armor',name,false);assert.equal(derive(b.hero).ac,ac,name)}
  wear('Reed Mail',17);wear('Silt Coat',15);wear('Oathplate',20)
  const titles=list(b.data,b.hero,'equipment').map(x=>x.title)
  // The engine reads "Plate" as the SRD armor, so homebrew of that name is not offered.
  assert.equal(titles.includes('Plate'),false)
  assert.equal(titles.includes('Silt Tonic'),false)
  const board=rows[1].id
  applyAction(b,'shield',board,()=>'')
  assert.equal(derive(b.hero).ac,23)
  applyInput(b,'shield','',false)
  assert.equal(derive(b.hero).ac,20)
  applyInput(b,'shield','',true)
  assert.equal(derive(b.hero).ac,22)
  assert.equal(b.hero.shieldItem,'')
  applyInput(b,'weapon',"Ferrywoman's Gaff",false)
  assert.equal(b.hero.weaponAbility,'STR')
  assert.equal(derive(b.hero).attack,2+3+1)
  assert.match(weaponLine(b),/^\+6 to hit · 1d6 \+ 4 Piercing · 1d8 \+ 4 in two hands · Range 20\/60 ft\./)
  applyInput(b,'weapon','Harpoon Bow',false)
  assert.equal(b.hero.weaponAbility,'DEX')
  assert.equal(derive(b.hero).attack,2+4+1)
  applyInput(b,'weapon','Dagger',false)
  assert.match(weaponLine(b),/^\+6 to hit · 1d4 \+ 4 Piercing/)
})

test('a homebrew shield stays on the sheet by name, and older sheets keep their number',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const board=armor('Ferry Board',{category:'Shield',ac:2},{bonus:1}),b=newBuilder([board])
  b.data=await loadCatalog([board])
  t.after(()=>useHomebrew())
  b.hero.scores=Array(6).fill(10);b.hero.bonus=Array(6).fill(0);b.hero.equipment='Rope'
  applyAction(b,'shield',board.id,()=>'')
  assert.deepEqual([b.hero.shield,b.hero.shieldItem,b.hero.overrides,b.hero.equipment],[true,'Ferry Board',{},'Rope'])
  const again=read(JSON.parse(JSON.stringify(heroRecord({...b,title:'Ada'}).fields.hero)))
  assert.equal(derive(again).ac,13)
  // The number noted on the sheet holds when the library entry is gone. The library's own number wins when it is known.
  useHomebrew()
  assert.equal(derive(again).ac,13)
  useHomebrew({...homebrewSource([],[]),shieldOf:name=>name==='Ferry Board'?4:undefined})
  assert.equal(derive(again).ac,14)
  assert.equal(derive({...again,overrides:{shield:5}}).ac,15)
  applyInput(b,'shield','',false)
  assert.deepEqual([b.hero.shieldItem,derive(b.hero).ac],['',10])
  // The campaign's library is asked by itself, the printed sheet names the shield, and the entry links to it.
  useHomebrew(homebrewSource([armor('Ferry Board',{category:'Shield',ac:2},{bonus:3})],[]))
  assert.equal(derive(again).ac,15)
  assert.match(sheetView({...b,hero:again}),/<p>Unarmored · Ferry Board · /)
  assert.deepEqual(referencesFor(b.data,again).filter(x=>x.id===board.id).length,1)
  // Sheets from before the field, plain and with the bonus as a manual adjustment.
  const {shieldItem,shieldBonus,...older}=blank()
  const plain=read({...older,shield:true,scores:Array(6).fill(10),bonus:Array(6).fill(0)})
  assert.deepEqual([plain.shieldItem,derive(plain).ac],['',12])
  const adjusted=read({...plain,shieldItem:undefined,overrides:{shield:3}})
  assert.equal(derive(adjusted).ac,13)
  b.hero=adjusted
  useHomebrew()
  applyAction(b,'shield',board.id,()=>'')
  assert.deepEqual([derive(b.hero).ac,b.hero.overrides],[13,{}])
})

test('every homebrew option type can be chosen and is explained in its step',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const rows=['species','class','subclass','background','feat','spell','item'].map(type=>homebrew(type))
  const b=newBuilder(rows)
  b.data=await loadCatalog(rows)
  t.after(()=>useHomebrew())
  applyInput(b,'class','Tidecaller',false)
  assert.equal(b.hero.casting,'WIS')
  applyInput(b,'startLevel','7',false)
  applyInput(b,'subclass','Path of the Ebb',false)
  assert.equal(b.hero.casting,'WIS')
  applyInput(b,'species','Reedling',false)
  applyInput(b,'background','Ferry Hand',false)
  applyInput(b,'feats:Rope Dancer','',true)
  b.hero.spells.push('Lantern of Moths')
  assert.deepEqual(b.hero.bonus,[2,0,1,0,0,0])
  assert.ok(['Athletics','Survival'].every(k=>b.hero.proficient.includes(k)))
  assert.deepEqual(b.hero.feats,['Alert','Rope Dancer'])
  const warned=warnings(b.hero,'Ada',b.data).join()
  assert.doesNotMatch(warned,/Custom classes|subclass|increases/)
  const html=Object.fromEntries(steps.map(([name,view])=>[name,view(b)]))
  assert.match(html.Training,/Choose 2 skills: Athletics, Nature, Survival/)
  assert.match(html['Levels & choices'],/Features so far[\s\S]*Undertow[\s\S]*Tidecaller 1/)
  assert.match(html['Levels & choices'],/Slack Tide[\s\S]*Path of the Ebb 7/)
  const moths=spellData(b.data,b.hero).spells.find(s=>s.title==='Lantern of Moths')
  assert.deepEqual([moths.level,moths.school,moths.ritual,moths.concentration],[2,'Conjuration',true,true])
  // The class borrows the Druid list, so its name filters those spells too.
  assert.deepEqual(moths.classes,['Druid','Wizard','Tidecaller'])
  const used=referencesFor(b.data,b.hero).map(x=>x.id)
  for(const r of rows.slice(0,6))assert.ok(used.includes(r.id),r.title)
  assert.equal(read(heroRecord({...b,title:'Ada'}).fields.hero).species,'Reedling')
})
