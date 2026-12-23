// Quick saves: only changed rows are read and written, with the same result as a full comparison.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,dump} from './fixtures/codec.mjs'
import {readVault,writeVault,restore,freezeSaved} from '../src/sync/vault.ts'
import {merge,project} from '../src/core/scope.ts'
import {buildIndex,entry,revise} from '../src/core/journal.ts'

const empty={meta:[],records:[],assets:[],snapshots:[],raw:[]}
const picture=text=>new Blob([text],{type:'image/png'})
const row=(id,title='Row '+id)=>({...entry('Notes',title,'Text',{detail:{deep:1},n:0}),id,updatedAt:'2026-03-01T10:00:00Z'})

async function start(count=6){
  await seed(empty)
  const rows=Array.from({length:count},(_,i)=>row('r'+i))
  rows[1].imageId='p0'
  await writeVault({records:rows,assets:[{id:'p0',blob:picture('zero')}],version:0})
  return readVault()
}
async function watch(work){
  const calls={get:0,getAll:0,put:0,delete:0},saved={}
  for(const name in calls){
    saved[name]=IDBObjectStore.prototype[name]
    IDBObjectStore.prototype[name]=function(...args){
      if(['records','assets'].includes(this.name))calls[name]++
      return saved[name].apply(this,args)
    }
  }
  try{await work()}finally{Object.assign(IDBObjectStore.prototype,saved)}
  return calls
}

test('one edit reads and writes one record, and an unchanged save none',async()=>{
  const vault=await start(500)
  const next={...vault,records:vault.records.map((r,i)=>i===7?revise(r,{body:'New'}):r)}
  assert.deepEqual(await watch(async()=>{next.version=await writeVault(next,vault)}),{get:1,getAll:0,put:1,delete:0})
  const removed={...next,records:next.records.filter(r=>r.id!=='r9')}
  assert.deepEqual(await watch(async()=>{removed.version=await writeVault(removed,next)}),{get:1,getAll:0,put:0,delete:1})
  const same={...removed,records:removed.records.slice()}
  assert.deepEqual(await watch(async()=>{same.version=await writeVault(same,removed)}),{get:0,getAll:0,put:0,delete:0})
  const stored=await readVault()
  assert.deepEqual(stored.records,same.records)
  assert.equal(stored.version,4)
  assert.equal((await watch(()=>writeVault({...stored,records:stored.records.slice()}))).getAll,2)
})

/** Repeatable random edits: replace, touch without changing, add, remove, reorder, swap and drop pictures. */
function edits(seedValue,count){
  let state=seedValue,made=0
  const pick=n=>{state=Math.imul(state,1103515245)+12345>>>0;return (state>>>8)%n}
  return Array.from({length:count},(_,step)=>vault=>{
    let records=vault.records.slice(),assets=vault.assets.slice()
    for(let n=pick(4);n>=0;n--){
      const i=pick(records.length)
      switch(pick(7)){
        case 0:case 1:records[i]={...records[i],body:'Step '+step+'.'+n,revision:records[i].revision+1};break
        case 2:records[i]={...records[i]};break
        case 3:records.splice(i,0,row('n'+made++));break
        case 4:if(records.length>3)records.splice(i,1);break
        case 5:records.push(...records.splice(0,i));break
        case 6:{
          const id='p'+(1+pick(3)),old=assets.findIndex(a=>a.id===id)
          if(old<0)assets.push({id,blob:picture('step '+step)})
          else assets[old]={id,blob:picture('changed '+step)}
          records[i]={...records[i],imageId:id}
        }
      }
    }
    if(!pick(3)){
      const used=new Set(records.map(r=>r.imageId))
      assets=assets.filter(a=>used.has(a.id))
    }
    return {...vault,records,assets}
  })
}
async function play(seedValue,quick){
  let vault=await start(8)
  for(const edit of edits(seedValue,24)){
    const next=edit(vault)
    next.version=await writeVault(next,quick?vault:undefined)
    vault=next
  }
  const stores=await dump()
  // Labels hold the time. Everything else must match.
  const meta=Object.fromEntries(stores.meta)
  return {vault,stores:{...stores,meta:{...meta.head,history:meta.head.history.map(h=>h.id)}}}
}
test('quick saves leave the same records, pictures and undo frames as full saves',async()=>{
  for(let n=1;n<=12;n++){
    const full=await play(n,false),quick=await play(n,true)
    assert.deepEqual(quick.stores,full.stores,'seed '+n)
    assert.deepEqual((await readVault()).records,quick.vault.records)
    const version=quick.vault.version
    await restore('snapshot:'+(version-20),version)
    const back=await readVault()
    await restore('snapshot:'+version,back.version)
    assert.deepEqual((await readVault()).records,quick.vault.records)
  }
})

test('stale, replaced and unknown earlier vaults never lose data',async()=>{
  const vault=await start()
  const other=await readVault()
  const change=(v,body)=>({...v,records:v.records.map((r,i)=>i?r:revise(r,{body}))})
  await writeVault(change(vault,'First'),vault)
  await assert.rejects(writeVault(change(other,'Second'),other),/another tab/)
  // The same revision number, but another history: browser data was cleared and filled again.
  await start()
  await writeVault({...await readVault(),records:[row('r0','Other vault')]})
  const again={...change(vault,'Third'),version:2}
  const known={...vault,records:vault.records.slice()}
  const before=await dump()
  await start()
  const first=await readVault()
  const next=change(first,'Mine')
  next.version=await writeVault(next,first)
  await seed(before)
  await assert.rejects(writeVault(change(next,'Lost?'),next),/another tab/)
  assert.deepEqual(await dump(),before)
  // A vault this module never saved gets the full comparison.
  const calls=await watch(()=>writeVault({...again,assets:[{id:'p0',blob:picture('zero')}]},known))
  assert.equal(calls.getAll,2)
  assert.equal((await readVault()).records[0].body,'Third')
})

test('a failed quick save changes nothing and can be repeated',async()=>{
  const vault=await start()
  const before=await dump()
  const next={...vault,records:vault.records.map((r,i)=>i===2?revise(r,{body:'New'}):r)}
  await assert.rejects(writeVault({...next,assets:[]},vault),/Missing attachment/)
  await assert.rejects(writeVault({...next,records:[...next.records,next.records[0]]},vault),/duplicate/)
  await assert.rejects(writeVault({...next,records:[...next.records,{...row('x'),role:'player'}]},vault),/owner/)
  const put=IDBObjectStore.prototype.put
  IDBObjectStore.prototype.put=function(value,key){
    if(key==='head')throw new DOMException('Out of space','QuotaExceededError')
    return put.call(this,value,key)
  }
  try{await assert.rejects(writeVault(next,vault),{name:'QuotaExceededError'})}finally{IDBObjectStore.prototype.put=put}
  assert.deepEqual(await dump(),before)
  assert.equal(await writeVault(next,vault),2)
  assert.deepEqual((await readVault()).records,next.records)
})

test('changes made while a save is running are not mistaken for saved ones',async()=>{
  const vault=await start()
  const next={...vault,records:vault.records.map((r,i)=>i===2?revise(r,{body:'Saved'}):r)}
  const running=writeVault(next,vault)
  next.records[2].body='Too late'
  next.records[3].title='Too late'
  next.records.push(row('late'))
  next.version=await running
  const stored=await readVault()
  assert.deepEqual([stored.records.length,stored.records[2].body,stored.records[3].title],[6,'Saved','Row r3'])
  await writeVault({...next},next)
  const after=await readVault()
  assert.deepEqual([after.records.length,after.records[2].body,after.records[3].title],[7,'Too late','Too late'])
})

test('rows changed in place are noticed near the surface, and frozen in tests',async t=>{
  const vault=await start()
  vault.records[0].title='In place'
  vault.records[1].fields.n=5
  vault.records[2].tags.push('new')
  vault.records[3].notes.push({text:'Note',at:'2026-03-01T10:00:00Z',pinned:false})
  delete vault.records[4].fields.n
  vault.version=await writeVault({...vault},vault)
  assert.deepEqual((await readVault()).records,vault.records)
  // The documented limit: deeper changes need a new row, or a save without `previous`.
  vault.records[0].fields.detail.deep=2
  vault.version=await writeVault(vault,vault)
  assert.equal((await readVault()).records[0].fields.detail.deep,1)
  vault.version=await writeVault(vault)
  assert.equal((await readVault()).records[0].fields.detail.deep,2)

  freezeSaved(true)
  t.after(()=>freezeSaved(false))
  const frozen=await readVault()
  assert.throws(()=>{frozen.records[0].fields.detail.deep=3},TypeError)
  const next={...frozen,records:frozen.records.map((r,i)=>i?r:revise(r,{fields:{...r.fields,detail:{deep:3}}}))}
  await writeVault(next,frozen)
  assert.throws(()=>{next.records[0].fields.detail.deep=4},TypeError)
  assert.equal((await readVault()).records[0].fields.detail.deep,3)
})

test('campaign scoping keeps unchanged rows and pictures as the same objects',async()=>{
  await seed(empty)
  const a={...row('a','A'),kind:'Campaign'},b={...row('b','B'),kind:'Campaign'}
  const picked={id:'p',blob:picture('p')}
  const first=merge({records:[a],assets:[],version:0},'a',[a,{...row('n'),imageId:'p'}],[picked])
  const both=merge(first,'a',[...project(first,'a').records,b],first.assets)
  const view=project(both,'a')
  const edited=view.records.map(r=>r.id==='n'?revise(r,{body:'x'}):r)
  const next=merge(both,'a',edited,view.assets)
  for(const r of both.records)assert.equal(next.records.find(x=>x.id===r.id)===r,r.id!=='n',r.id)
  assert.equal(next.assets[0],both.assets[0])
  assert.deepEqual(next.records.map(r=>[r.id,r.campaignId]),[['a','a'],['n','a'],['b','b']])
  // Through the same steps as the app: one edit in one campaign, one row on disk.
  both.version=await writeVault(both)
  const calls=await watch(async()=>{await writeVault({...next,version:both.version},both)})
  assert.deepEqual(calls,{get:1,getAll:0,put:1,delete:0})
})

test('the search text is reused for the same row and renewed after a change',()=>{
  const r=row('a','Lantern')
  assert.equal(buildIndex([r])('lantern').length,1)
  const {stringify}=JSON
  let made=0
  JSON.stringify=(...args)=>{made++;return stringify(...args)}
  try{buildIndex([r]);buildIndex([r,row('b')])}finally{JSON.stringify=stringify}
  assert.equal(made,1)
  assert.equal(buildIndex([revise(r,{title:'Beacon'})])('lantern').length,0)
  r.title='Beacon'
  r.tags.push('coast')
  assert.equal(buildIndex([r])('beacon coast').length,1)
})
