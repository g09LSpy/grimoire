// Shared by scripts/fixtures.mjs and the upgrade tests: IndexedDB contents as JSON and back.
import {createHash} from 'node:crypto'

export const storeNames=['meta','records','assets','snapshots','raw']
const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})
const base64=async blob=>Buffer.from(await blob.arrayBuffer()).toString('base64')

export async function encode(value){
  if(value===undefined)return {$undefined:true}
  if(value instanceof Blob)return {$blob:await base64(value),type:value.type}
  if(Array.isArray(value))return Promise.all(value.map(encode))
  if(!value||typeof value!=='object')return value
  const pairs=await Promise.all(Object.entries(value).map(async([k,v])=>[k,await encode(v)]))
  return Object.fromEntries(pairs)
}
export function decode(value){
  if(Array.isArray(value))return value.map(decode)
  if(!value||typeof value!=='object')return value
  if(value.$undefined)return undefined
  if(typeof value.$blob==='string')return new Blob([Buffer.from(value.$blob,'base64')],{type:value.type})
  return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decode(v)]))
}

async function open(create){
  const req=indexedDB.open('grimoire-dm',1)
  if(create)req.onupgradeneeded=()=>{for(const name of storeNames)req.result.createObjectStore(name)}
  return request(req)
}
/** Every key and value of every store, exactly as they are on disk. */
export async function dump(){
  const db=await open(false),stores={}
  try{
    for(const name of storeNames){
      const store=db.transaction(name).objectStore(name)
      const [keys,values]=await Promise.all([request(store.getAllKeys()),request(store.getAll())])
      stores[name]=await Promise.all(keys.map(async(key,i)=>[key,await encode(values[i])]))
    }
  }finally{db.close()}
  return stores
}
/** Replace the database with a dump, without going through any vault code. */
export async function seed(stores){
  await request(indexedDB.deleteDatabase('grimoire-dm'))
  const db=await open(true)
  try{
    const tx=db.transaction(storeNames,'readwrite')
    for(const name of storeNames)for(const [key,value] of stores[name])tx.objectStore(name).put(decode(value),key)
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)})
  }finally{db.close()}
}
/** One hash over every record, note, history entry, their order, and every asset byte. */
export async function digest({records,assets}){
  const hash=createHash('sha256').update(JSON.stringify(records))
  for(const {id,blob} of assets)hash.update(JSON.stringify([id,blob.type,await base64(blob)]))
  return hash.digest('hex')
}
