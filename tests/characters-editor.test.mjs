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
