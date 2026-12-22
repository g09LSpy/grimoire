// The vault against a real IndexedDB: 0.7.0 writes, this version upgrades, both keep working on it.
import assert from 'node:assert/strict'
import {modulePage} from './module-page.mjs'

const {page,open,close}=await modulePage()
try{
  const result=await page.evaluate(async()=>{
    const old=await import('/tests/fixtures/app-0.7.0/src/sync/vault.ts')
    const now=await import('/src/sync/vault.ts')
    const {entry,revise}=await import('/src/core/journal.ts')
    const bytes=async v=>Promise.all(v.assets.map(async a=>[a.id,a.blob.type,[...new Uint8Array(await a.blob.arrayBuffer())]]))
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
    const blob=n=>new Blob([new Uint8Array(200000).fill(n)],{type:'image/png'})
    const first={records:[entry('Campaign','Old'),{...entry('NPCs','Face'),imageId:'one'}],assets:[{id:'one',blob:blob(1)}],version:0}
    await old.writeVault(first)
    let v=await old.readVault()
    await old.writeVault({...v,records:v.records.map(r=>r.imageId?revise(r,{imageId:'two'}):r),assets:[...v.assets,{id:'two',blob:blob(2)}]})
    const before=await old.readVault(),pictures=await bytes(before)
    const checks={}

    const vault=await now.readVault()
    checks.opened=same(vault.records,before.records)&&same(await bytes(vault),pictures)
    const backup=(await now.backups()).find(b=>b.id.startsWith('backup:')).id
    // Drop every picture and record, then bring them back out of the backup.
    await now.writeVault({records:[vault.records[0]],assets:[],version:vault.version},vault)
    await now.restore(backup)
    const back=await now.readVault()
    checks.backup=same(back.records,before.records)&&same(await bytes(back),pictures)
    await now.restore(backup+'/snapshot:1')
    checks.older=same((await now.readVault()).records,first.records)

    v=await old.readVault()
    await old.writeVault({...v,records:v.records.map(r=>revise(r,{body:'By 0.7.0'}))})
    const again=await now.readVault()
    checks.oldSaved=again.records.every(r=>r.body==='By 0.7.0')&&(await bytes(again))[0][2].length===200000
    const next={...again,records:again.records.map((r,i)=>i?r:revise(r,{body:'Quick'}))}
    next.version=await now.writeVault(next,again)
    checks.quick=same((await old.readVault()).records,next.records)&&(await bytes(await now.readVault())).length===1
    await now.restore('snapshot:'+again.version,next.version)
    checks.undone=same((await now.readVault()).records,again.records)
    return checks
  })
  assert.deepEqual(result,{opened:true,backup:true,older:true,oldSaved:true,quick:true,undone:true})

  // Two tabs that read the same revision: one save wins, the other is told.
  const tabs=[page,await open()]
  for(const tab of tabs)await tab.evaluate(async()=>{
    window.vaults=await import('/src/sync/vault.ts')
    window.mine=await window.vaults.readVault()
  })
  const saves=await Promise.all(tabs.map((tab,i)=>tab.evaluate(async i=>{
    const next={...window.mine,records:window.mine.records.map(r=>({...r,title:'Tab '+i}))}
    try{await window.vaults.writeVault(next,window.mine);return 'saved'}catch(err){return err.message}
  },i)))
  assert.equal(saves.filter(s=>s==='saved').length,1)
  assert.match(saves.find(s=>s!=='saved'),/another tab/)
  const title=await page.evaluate(async()=>(await window.vaults.readVault()).records[0].title)
  assert.equal(title,'Tab '+saves.indexOf('saved'))
  console.log('PASS real IndexedDB upgrade, backup, quick saves and tab conflicts')
}finally{await close()}
