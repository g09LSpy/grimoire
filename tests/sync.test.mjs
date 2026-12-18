import test from 'node:test'
import assert from 'node:assert/strict'
import { changes, rewind } from '../src/sync/history.ts'
import { mergeEdits } from '../src/sync/merge.ts'
import { writeVault, readVault, restore, backupRaw, getRaw, backups } from '../src/sync/vault.ts'

const base = {
  id:'a',kind:'Characters',title:'One',body:'',fields:{hp:30,ac:12},tags:[],
  revision:1,updatedAt:'2026-03-01T10:00:00Z',role:'dm',ownerId:'dm',notes:[],review:[]
}
const local = {...base,revision:2,fields:{...base.fields,hp:22}}
const incoming = {...base,revision:2,fields:{...base.fields,ac:15}}

test('record merge combines independent fields, retains unrelated rows and is replay-safe',()=>{
  const second = {...base,id:'b'}
  const edits = [{base,incoming}]
  const {records,conflicts} = mergeEdits([local,second],edits)
  assert.deepEqual(conflicts,[])
  assert.deepEqual(records[0].fields,{hp:22,ac:15})
  assert.equal(records[0].revision,3)
  assert.equal(records[1],second)
  assert.deepEqual(mergeEdits(records,edits).records,records)
})

test('overlapping edits preserve both sides, including private notes and same-ID collisions',()=>{
  const edit = {...incoming,fields:{hp:8},notes:[{text:'secret'}]}
  const result = mergeEdits([local],[{base,incoming:edit}])
  assert.deepEqual(result.records,[local])
  assert.deepEqual(result.conflicts,[{local,incoming:edit,base,keys:['fields.hp']}])
  assert.equal(mergeEdits([local],[{base:null,incoming:edit}]).conflicts.length,1)
  assert.equal(mergeEdits([],[{base,incoming}]).conflicts.length,1)
  assert.throws(()=>mergeEdits([local],[{base,incoming:base}]))
  assert.throws(()=>mergeEdits([local],[{base,incoming:{...incoming,role:'other'}}]))
})

test('undo frames reconstruct removed records, order and replaced assets across several writes',async()=>{
  const before = [base,{...base,id:'b'},{...base,id:'c'}]
  const after = [before[2],local,{...base,id:'d'}]
  const diff = (a,b)=>changes(a,b,(x,y)=>x===y)
  const delta = diff(before,after)
  assert.deepEqual(delta.put,[local,after[2]])
  assert.deepEqual(delta.remove,['b'])
  const last = diff(after,[]).frame
  assert.deepEqual(rewind(rewind([],last),delta.frame),before)
  const assets = [{id:'art',blob:new Blob(['original'])}]
  const next = [{id:'art',blob:new Blob(['new'])}]
  const recovered=rewind(next,diff(assets,next).frame)
  assert.equal(await recovered[0].blob.text(),'original')
  assert.throws(()=>diff(before,[local,base]))
  assert.throws(()=>rewind([],delta.frame))
})

// Minimal deterministic request stand-in to exercise the application transaction
// logic under Node. This does not simulate browser quota, scheduling or persistence.
function memoryDB() {
  let state = new Map()
  function result(value) {
    const req = {result:value}
    queueMicrotask(()=>req.onsuccess())
    return req
  }
  const db = {
    close(){},
    createObjectStore(name){state.set(name,new Map())},
    transaction() {
      const staged = structuredClone(state)
      const flush = setImmediate(()=>{ state=staged; tx.oncomplete() })
      const tx = {
        abort(){ clearImmediate(flush); tx.onabort() },
        objectStore(name){
          const table = staged.get(name)
          return {
            put(value,key){table.set(key,structuredClone(value))},
            add(value,key){assert(!table.has(key));this.put(value,key)},
            delete(key){table.delete(key)},
            get:key=>result(table.get(key)),
            getAll:()=>result([...table.values()])
          }
        }
      }
      return tx
    }
  }
  return {open(){
    const req={result:db}
    queueMicrotask(()=>{
      if (!state.size) req.onupgradeneeded()
      req.onsuccess()
    })
    return req
  }}
}

test('vault retains originals and restores recoverable revisions while rejecting stale writes',async t=>{
  globalThis.indexedDB = memoryDB()
  t.after(()=>delete globalThis.indexedDB)
  await backupRaw('\uFEFF{}\n')
  const [{id}] = await backups()
  const v = await readVault()
  v.records.push({...base,imageId:'portrait'})
  v.assets.push({id:'portrait',blob:new Blob(['original'])})
  assert.equal(await writeVault(v),1)
  await assert.rejects(writeVault(v),/another tab/)
  await assert.rejects(writeVault({...v,version:1,assets:[]}),/Missing attachment/)
  assert.equal((await readVault()).version,1)
  await writeVault({records:[incoming],assets:[],version:1})
  await assert.rejects(restore('snapshot:1',1),/another tab/)
  await restore('snapshot:1',2)
  const restored = await readVault()
  assert.deepEqual(restored.records,v.records)
  assert.equal(await restored.assets[0].blob.text(),'original')
  await restore('snapshot:2',3)
  const edited = await readVault()
  assert.deepEqual(edited.records,[incoming])
  for (let i=0;i<22;i++) {
    edited.records[0].title=String(i)
    edited.version=await writeVault(edited)
  }
  assert.equal((await backups()).length,21)
  assert.equal(await getRaw(id),'\uFEFF{}\n')
  await assert.rejects(restore('snapshot:1'),/not found/)
  await restore('snapshot:'+(edited.version-20))
  assert.equal((await readVault()).records[0].title,'1')
})
