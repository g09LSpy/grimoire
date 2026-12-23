// Time loading, searching and saving a vault of 10,000 invented records.
// Usage: node tests/benchmark-vault.mjs [--browser] [folder with another version's src]
// Node uses fake-indexeddb, which is slower than a real database. --browser runs the same work in Chromium.
import {pathToFileURL,fileURLToPath} from 'node:url'
import {resolve} from 'node:path'

const args=process.argv.slice(2)
const browser=args.includes('--browser')
const root=resolve(args.find(a=>!a.startsWith('--'))||fileURLToPath(new URL('..',import.meta.url)))

// Self-contained: this function is also sent to the browser.
async function measure(base){
  const load=p=>import(base+p)
  const {readVault,writeVault}=await load('src/sync/vault.ts')
  const {merge,project}=await load('src/core/scope.ts')
  const {entry,revise,buildIndex}=await load('src/core/journal.ts')
  const median=a=>+a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(1)
  const text='The keeper of the ruined tower counts the boats at dusk and trusts nobody from the river towns. '
  const campaign=entry('Campaign','Benchmark')
  let rows=[campaign,...Array.from({length:9999},(_,i)=>{
    let row=entry(['NPCs','Places','Notes','Gear'][i%4],'Record '+i,text.repeat(4),{detail:text,count:i,dossier:{Voice:'Low',Want:text}})
    row.tags.push('invented')
    row.notes.push({text:'Private note '+i,at:row.updatedAt,pinned:true})
    if(i%10===0)row=revise(revise(row,{title:row.title+' b'}),{title:row.title})
    return row
  })]
  const blank=await readVault()
  const first=merge({...blank,records:rows},'',rows,[])
  first.version=await writeVault(first)

  const out={records:rows.length}
  const time=async(name,work,runs=7)=>{
    const samples=[]
    let value
    for(let i=0;i<runs;i++){const start=performance.now();value=await work(i);samples.push(performance.now()-start)}
    out[name]=median(samples)
    return value
  }
  let full=await time('read',readVault)
  let view=project(full,campaign.id),search=buildIndex(view.records)
  await time('indexFresh',()=>buildIndex(structuredClone(view.records)),5)
  // The same steps as persist() in the app.
  const steps={merge:[],write:[],project:[],index:[]}
  const save=async(records)=>{
    let t=performance.now()
    const lap=name=>{const now=performance.now();steps[name].push(now-t);t=now}
    const next=merge(full,campaign.id,records,view.assets)
    lap('merge')
    next.version=await writeVault(next,full)
    lap('write')
    full=next;view=project(full,campaign.id)
    lap('project')
    search=buildIndex(view.records)
    lap('index')
  }
  await time('saveOneEdit',i=>save(view.records.map((r,n)=>n===100+i?revise(r,{body:'Edit '+i}):r)),15)
  for(const name in steps)out[' '+name]=median(steps[name])
  await time('save100Edits',i=>save(view.records.map((r,n)=>n%100===i?revise(r,{body:'Bulk '+i}):r)))
  await time('search',()=>search('keeper dusk 9998 private'),15)
  if((await readVault()).records.filter(r=>/^(Edit|Bulk)/.test(r.body)).length<700)throw Error('Edits are missing')
  return out
}

if(browser){
  const {modulePage}=await import('./module-page.mjs')
  const {page,base,close}=await modulePage(root)
  try{console.log('Chromium, ms',await page.evaluate(measure,base))}finally{await close()}
}else{
  await import('fake-indexeddb/auto')
  console.log('Node with fake-indexeddb, ms',await measure(pathToFileURL(root).href+'/'))
}
