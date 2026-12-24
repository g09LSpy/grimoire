import * as db from './vault.ts'
import type {SaveOptions,Vault} from './vault.ts'
import {copyMemory} from './memory.ts'
import {NewerFormatError} from './format.ts'
import {version as release} from '../core/version.ts'
import {exportPack,importPack,maxPack,packSize} from '../packs/pack.ts'

const windows=location.hostname==='tauri.localhost'&&navigator.userAgent.includes('Windows NT')
// A folder revision travels as one base64 string, and no string is longer than 512 MiB. Also in folders.rs.
const maxFolder=320*1024*1024
let folder='',stamp=''
/** Tells the default vault and every data folder apart, for notes kept on this device. */
export const place=()=>folder||'default'
type Info={path:string,version:number,stamp:string,data?:string,history:number[]}
async function call(op:string,extra:Record<string,unknown>={}):Promise<Info>{
  try{return await (window as any).__TAURI_INTERNALS__.invoke('vault_io',{op,stamp,...extra})}
  catch(err){throw Error('Folder operation failed. Reconnect the drive or reload before retrying. '+String(err))}
}
async function decode(info:Info):Promise<Vault>{
  if(!info.data)throw Error('Missing vault data')
  const raw=atob(info.data),bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return {...await importPack(new Blob([bytes])),version:info.version}
}
async function encode(v:Vault){
  const blob=await exportPack(v,true,maxFolder)
  await importPack(blob)
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(reader.error)
    reader.onload=()=>resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
}
export async function verify(v:Vault){
  const blob=await exportPack(v,true)
  const copy=await importPack(blob)
  // Row by row: a whole vault can be longer than the longest string.
  if(copy.records.length!==v.records.length||copy.records.some((r,i)=>JSON.stringify(r)!==JSON.stringify(v.records[i])))throw Error('Record verification failed.')
  if(copy.assets.length!==v.assets.length||copy.assets.some((a,i)=>a.id!==v.assets[i].id||a.blob.size!==v.assets[i].blob.size))throw Error('Asset verification failed.')
  return 'Verified '+copy.records.length+' entries and '+copy.assets.length+' linked images.'
}
export async function read(){
  if(!windows)return db.readVault()
  const info=await call('read')
  folder=info.path;stamp=info.stamp
  if(!folder)return db.readVault()
  try{return await decode(info)}catch(err){
    // Newer data is not damaged data. Never offer to replace it with an older revision.
    if(err instanceof NewerFormatError)throw err
    for(const version of info.history){
      let backup:Vault
      try{backup=await decode(await call('snapshot',{version}))}catch{continue}
      if(!confirm('The latest folder pack failed validation. Restore verified revision '+version+' as a new revision?'))break
      backup.version=await write({...backup,version:info.version})
      return backup
    }
    throw err
  }
}
// `previous`, the vault last read or saved, makes a save in IndexedDB quick, and `minor` lets small changes share a
// snapshot there. A folder revision is always a whole pack, and each one stays a restore point of its own.
export async function write(v:Vault,previous?:Vault,options?:SaveOptions){
  if(!folder){
    if(windows)await call('check')
    return db.writeVault(v,previous,options)
  }
  const info=await call('write',{stamp,data:await encode(v),version:v.version})
  stamp=info.stamp
  return info.version
}
export async function history(){
  if(!folder)return db.backups()
  return (await call('check')).history.map(n=>({id:String(n),label:'Folder snapshot · '+n}))
}
export async function restore(id:string,version:number){
  if(!folder){if(windows)await call('check');return db.restore(id,version)}
  const restored=await decode(await call('snapshot',{version:Number(id)}))
  await write({...restored,version})
}
export function panel(button:(a:string,label:string)=>string,e:(v:unknown)=>string,v:Vault){
  // The page with the recovery list must open whatever is in the vault.
  let bytes=Infinity
  try{bytes=packSize(v)}catch(err){console.warn(err)}
  const room=folder?maxFolder:maxPack,mib=(n:number)=>(n/1048576).toFixed(n<1048576?2:0)
  const full=bytes>room*.75?'<p role="alert" id="nearly-full"><strong>Nearly full.</strong> '+(folder
    ?'When the limit is reached, this data folder refuses new changes.'
    :'When the limit is reached, a full pack can no longer be made. Export one campaign at a time from then on.')+
    ' Large map pictures use the most room.</p>':''
  return '<section class="panel"><h3>Storage · Grimoire '+release+'</h3><p>'+e(folder||'Default storage · IndexedDB')+' · '+(bytes<Infinity?mib(bytes):'More than '+mib(room))+' of '+mib(room)+' MiB used</p>'+full+'<div class="actions">'+
    (windows?button('folder',folder?'Change or open folder':'Choose or open data folder'):'')+
    (folder?button('explore','Open data folder')+button('default','Use default storage'):'')+
    button('backup','Create backup')+button('integrity','Check integrity')+'</div></section>'
}
export async function action(op:string,v:Vault,notify:(s:string)=>void){
  if(op==='explore'){await call('explore');return}
  if(op==='backup'){
    await write(v);location.reload();return
  }
  if(op==='default'){
    if(!confirm('Reopen the original default vault? Your selected folder stays intact. Changes are not copied back.'))return
    await db.readVault();await call('default');location.reload();return
  }
  const info=await call('pick')
  if(!info.path)return
  if(info.version){
    const value=await decode(info)
    if(!confirm('Open '+info.path+' with '+value.records.length+' entries? Cancel to choose a different folder for migration.'))return
    await call('activate',{candidate:info.stamp})
  }else{
    if(!confirm('Copy all '+v.records.length+' entries to '+info.path+' and use it for future saves? Your current vault stays intact.'))return
    await verify(v)
    const data=await encode(v)
    if(!folder&&(await db.readVault()).version!==v.version)throw Error('Default storage changed. Reload before copying.')
    await call('migrate',{data,version:v.version})
    // Without it sync would see two vaults that never met, and bring back what was deleted since.
    await copyMemory(place(),info.path).catch(err=>console.warn('Sync starts anew',err))
  }
  notify('Opening verified vault…')
  location.reload()
}
