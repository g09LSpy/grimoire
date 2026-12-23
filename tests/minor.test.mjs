// Small changes share one recovery snapshot, and undo stays exact.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {seed,dump} from './fixtures/codec.mjs'
import * as old from './fixtures/app-0.7.0/src/sync/vault.ts'
import {backups,minorMinutes,readVault,restore,writeVault} from '../src/sync/vault.ts'
import {entry,revise} from '../src/core/journal.ts'

const empty={meta:[],records:[],assets:[],snapshots:[],raw:[]}
const minute=60000
const minor={minor:true}
const row=id=>({...entry('Notes','Row '+id,'Text'),id,updatedAt:'2026-03-01T10:00:00Z'})
const edit=(vault,id,body)=>({...vault,records:vault.records.map(r=>r.id===id?revise(r,{body}):r)})
const points=async()=>(await backups()).filter(b=>b.id.startsWith('snapshot:'))

async function start(t,count=5){
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,2,1,20)})
  await seed(empty)
  const rows=Array.from({length:count},(_,i)=>row('r'+i))
  rows[1].imageId='p0'
  await writeVault({records:rows,assets:[{id:'p0',blob:new Blob(['zero'],{type:'image/png'})}],version:0})
  return readVault()
}
/** Saves like the app does and remembers what the vault looked like at every revision. */
function player(vault,quick=true){
  const states=new Map([[vault.version,vault.records]])
  return {
    states,
    get vault(){return vault},
    async save(next,options){
      next.version=await writeVault(next,quick?vault:undefined,options)
      vault=next
      states.set(vault.version,vault.records)
    }
  }
}
const numberOf=point=>Number(point.id.split(':')[1])
/** Restores every snapshot in turn, each time from the same stored vault. */
async function checkEveryPoint(states){
  const stored=await dump()
  for(const point of (await points()).filter(p=>numberOf(p))){
    await seed(stored)
    await restore(point.id)
    assert.deepEqual((await readVault()).records,states.get(numberOf(point)),point.label)
    // And the restore itself can be undone.
    const now=(await readVault()).version
    await restore('snapshot:'+(now-1),now)
    assert.deepEqual((await readVault()).records,[...states.values()].at(-1),'undo of '+point.label)
  }
  await seed(stored)
}

for(const quick of [true,false]){
  test('small changes share a snapshot that goes back to before the first one, '+(quick?'quick':'full')+' saves',async t=>{
    const p=player(await start(t),quick)
    await p.save(edit(p.vault,'r0','Major'))
    for(let i=0;i<30;i++){
      t.mock.timers.tick(10000)
      // Two characters at one table: the second joins the snapshot of the first.
      await p.save(edit(p.vault,i%3?'r0':'r3','Tap '+i),minor)
    }
    const list=await points()
    assert.deepEqual(list.map(x=>x.id),['snapshot:2','snapshot:1','snapshot:0'])
    assert.match(list[0].label,/^Before changes 3 to 32 · 5 entries/)
    assert.deepEqual((await readVault()).records,p.vault.records)
    assert.equal(p.vault.version,32)
    await checkEveryPoint(p.states)
  })
}

test('an ordinary change ends the shared snapshot, and so does time',async t=>{
  const p=player(await start(t))
  await p.save(edit(p.vault,'r0','a'),minor)
  await p.save(edit(p.vault,'r0','b'),minor)
  await p.save(edit(p.vault,'r0','Major'))
  await p.save(edit(p.vault,'r0','c'),minor)
  t.mock.timers.tick(minorMinutes*minute-1)
  await p.save(edit(p.vault,'r0','d'),minor)
  t.mock.timers.tick(1)
  await p.save(edit(p.vault,'r0','e'),minor)
  assert.deepEqual((await points()).map(numberOf),[6,4,3,1,0])
  // A clock that was set back must not keep a snapshot open for ever.
  t.mock.timers.setTime(Date.UTC(2026,2,1,8))
  await p.save(edit(p.vault,'r0','f'),minor)
  assert.equal((await points()).length,6)
  await checkEveryPoint(p.states)
})

test('adding, removing, moving and pictures always get their own snapshot',async t=>{
  const p=player(await start(t))
  const big=[
    v=>({...v,records:[...v.records,row('new')]}),
    v=>({...v,records:v.records.filter(r=>r.id!=='r4')}),
    v=>({...v,records:[...v.records].reverse()}),
    v=>({...v,assets:[...v.assets,{id:'p1',blob:new Blob(['one'],{type:'image/png'})}]}),
    v=>({...v,assets:v.assets.filter(a=>a.id!=='p1')})
  ]
  for(const change of big){
    await p.save(edit(p.vault,'r0','Tap'),minor)
    const before=(await points()).length
    await p.save(change(p.vault),minor)
    assert.equal((await points()).length,before+1)
    // Nor may a small change join a snapshot like that.
    await p.save(edit(p.vault,'r0','Tap again'),minor)
    assert.equal((await points()).length,before+2)
  }
  await checkEveryPoint(p.states)
})

test('random mixtures keep twenty snapshots and every one of them is exact',async t=>{
  for(let seedValue=1;seedValue<=6;seedValue++){
    let state=seedValue
    const pick=n=>{state=Math.imul(state,1103515245)+12345>>>0;return (state>>>8)%n}
    t.mock.timers.reset()
    const p=player(await start(t,6))
    for(let i=0;i<90;i++){
      t.mock.timers.tick(pick(4)*minute)
      let next=edit(p.vault,p.vault.records[pick(p.vault.records.length)].id,'Step '+i)
      if(!pick(3))next=edit(next,next.records[pick(next.records.length)].id,'Also '+i)
      if(!pick(9))next={...next,records:[...next.records,row('n'+i)]}
      if(!pick(9))next={...next,records:next.records.filter((r,at)=>at!==2)}
      await p.save(next,pick(3)?minor:undefined)
    }
    assert.equal((await points()).length,20)
    assert.equal((await dump()).snapshots.length,20)
    await checkEveryPoint(p.states)
  }
})

test('small changes do not push older snapshots out',async t=>{
  const p=player(await start(t))
  for(let i=0;i<25;i++)await p.save(edit(p.vault,'r2','Major '+i))
  const before=(await points()).map(x=>x.id)
  assert.equal(before.length,20)
  for(let i=0;i<40;i++)await p.save(edit(p.vault,'r0','Tap '+i),minor)
  assert.deepEqual((await points()).map(x=>x.id).slice(1),before.slice(0,19))
  await checkEveryPoint(p.states)
})

test('a small change that fails half-way leaves the shared snapshot as it was',async t=>{
  const p=player(await start(t))
  await p.save(edit(p.vault,'r0','a'),minor)
  const before=await dump()
  const {put}=IDBObjectStore.prototype
  // Once after the snapshot was extended, once after the entry was written, once at the very end.
  for(const step of ['snapshots','records','meta']){
    IDBObjectStore.prototype.put=function(value,key){
      const request=put.call(this,value,key)
      if(this.name===step)throw new DOMException('Out of space','QuotaExceededError')
      return request
    }
    try{await assert.rejects(p.save(edit(p.vault,'r3','lost'),minor),{name:'QuotaExceededError'},step)}
    finally{IDBObjectStore.prototype.put=put}
    assert.deepEqual(await dump(),before,step)
  }
  await p.save(edit(p.vault,'r3','kept'),minor)
  assert.equal((await points()).length,2)
  await checkEveryPoint(p.states)
})

test('a missing undo frame or a stale tab never merges',async t=>{
  const p=player(await start(t))
  const other=await readVault()
  await p.save(edit(p.vault,'r0','a'),minor)
  await assert.rejects(writeVault(edit(other,'r0','stale'),other,minor),/another tab/)
  const stores=await dump()
  await seed({...stores,snapshots:stores.snapshots.filter(([key])=>key!=='snapshot:1')})
  await p.save(edit(p.vault,'r0','b'),minor)
  assert.deepEqual((await points()).map(numberOf),[2,1,0])
})

test('0.7.0 restores a shared snapshot and its own saves end it',async t=>{
  const p=player(await start(t))
  for(const body of ['a','b','c'])await p.save(edit(p.vault,'r0',body),minor)
  await old.writeVault(edit(await old.readVault(),'r1','By 0.7.0'))
  await writeVault(edit(await readVault(),'r0','d'),undefined,minor)
  assert.deepEqual((await points()).map(numberOf),[5,4,1,0])
  await old.restore('snapshot:1',6)
  assert.deepEqual((await readVault()).records,p.states.get(1))
})
