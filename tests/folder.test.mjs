import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import {entry} from '../src/core/journal.ts'
import {importPack} from '../src/packs/pack.ts'
import {writeVault,readVault} from '../src/sync/vault.ts'

test('folder adapter migrates legacy vault, keeps opaque assets, rejects failed writes and restores on restart',async()=>{
 globalThis.location={hostname:'tauri.localhost',reload(){}}
 Object.defineProperty(globalThis.navigator,'userAgent',{value:'Windows NT'})
 globalThis.confirm=()=>true
 globalThis.FileReader=class{
   async readAsDataURL(blob){this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload()}
 }
 let available=true,folder=false
 const packs=[]
 const info=(version=packs.length)=>({path:folder?'Test':'',stamp:folder?String(version):'',version,data:packs[version-1],history:packs.map((_,i)=>i).slice(1).reverse()})
 globalThis.window={__TAURI_INTERNALS__:{async invoke(name,{op,stamp,version,data}){
   assert.equal(name,'vault_io')
   if(!available)throw Error('Disconnected')
   if(op==='read')return info()
   if(stamp!==info().stamp)throw Error('Stale')
   if(op==='pick')return {...info(),path:'Test'}
   if(op==='snapshot')return info(version)
   if(op==='migrate'||op==='write'){
     await importPack(new Blob([Buffer.from(data,'base64')]))
     folder=true;packs.push(data)
   }
   return info()
 }}}
 const v={records:[entry('Campaign','Legacy'),entry('Atlas','Opaque','',{hidden:'asset'})],assets:[{id:'asset',blob:new Blob(['demo'],{type:'image/png'})}],version:0}
 v.version=await writeVault(v)
 const storage=await import('../src/sync/storage.ts')
 await storage.action('folder',await storage.read(),()=>{})
 const reboot=await import('../src/sync/storage.ts?restart')
 const next=await reboot.read()
 assert.deepEqual(next.records,v.records)
 assert.equal(await next.assets[0].blob.text(),'demo')
 available=false
 await assert.rejects(reboot.write(next),/Disconnected/)
 await assert.rejects(reboot.read(),/Disconnected/)
 available=true
 next.records.push(entry('Sessions','Evening'))
 next.version=await reboot.write(next)
 assert.equal((await readVault()).records.length,2)
 assert.equal((await reboot.read()).records.length,3)
 await reboot.restore('1',next.version)
 assert.deepEqual((await reboot.read()).records,v.records)
 packs.push('corrupt')
 assert.deepEqual((await reboot.read()).records,v.records)
 assert.equal(packs.length,5)
})
