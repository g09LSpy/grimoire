// A linked folder: files that something else keeps up to date come in by themselves. Windows only, and one way only.
// The app itself knows the path. What was last seen in the folder is kept on this device for each vault, so that another
// vault does not get the files, and a check of an unchanged folder reads no file.
import {escape as e} from '../core/journal.ts'
import * as storage from '../sync/storage.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import type {Answer} from '../features/maps/folder.ts'
import {closeDialog,dialog,error,modal,notify} from './dialog.ts'
import {$,btn} from './markup.ts'
import {campaign,selectVault,state,unsaved} from './state.ts'

type Entry={name:string,size:number,modified:number}
type Folder={path:string,missing:boolean,files:Entry[],data?:string}
type Seen={size:number,modified:number,hash:string,ids:string[]}
type Memory={path:string,campaign:string,files:Record<string,Seen>}

type Plan={changed:Map<string,Row>,added:Row[],asks:{id:string,title:string}[],titles:string[],known:Map<string,string[]>}
type Spec<Incoming>={
  /** The action of its buttons, and the start of the key it is remembered under. */
  id:string
  box:string
  command:string
  name:string
  thing:string
  yours:string
  versions:string
  hint:string
  about:string
  /** Shows what would come in before the first time. */
  confirmFirst?:boolean
  load:()=>Promise<{
    read:(file:File,known:string[])=>Promise<Incoming>
    plan:(records:Row[],incoming:Incoming[],campaign?:string,answers?:Map<string,Answer>,others?:string[])=>Promise<Plan>
  }>
  redraw:()=>Promise<void>
}

const pause=(ms:number)=>new Promise(done=>setTimeout(done,ms))

// Unsaved work, an open dialog and the player view all go first. The player view is a dialog too.
const free=()=>!state.busy&&!unsaved()&&!document.querySelector('dialog[open]')
async function untilFree(){while(!free())await pause(300)}

const choices:[Answer,string][]=[['mine','Keep mine'],['new','Take the new one'],['both','Keep both']]
/** Asks what to do with each one that changed on both sides. Nothing when the DM closes the dialog. */
function ask(rows:Plan['asks'],{name,thing,versions}:Pick<Spec<unknown>,'name'|'thing'|'versions'>){
  return new Promise<Map<string,Answer>|undefined>(resolve=>{
    const select=(attrs:string,first='')=>`<select ${attrs}>${first}${choices.map(([v,name])=>`<option value="${v}">${name}</option>`).join('')}</select>`
    modal('Changed here and in the '+name,`<p>${rows.length===1?'This '+thing+' is':'These '+rows.length+' are'} different in Grimoire and in the ${name}.</p>
      ${rows.length>1?`<label>All of these${select('data-every','<option value="">Choose for each one</option>')}</label>`:''}
      ${rows.map(r=>`<label>${e(r.title)}${select(`data-answer="${e(r.id)}"`)}</label>`).join('')}
      <p><small>Take the new one keeps yours under ${versions}. Keep both makes yours a separate ${thing}. Close this to decide later.</small></p>`,
      ()=>{
        resolve(new Map([...dialog().querySelectorAll<HTMLSelectElement>('[data-answer]')].map(s=>[s.dataset.answer!,s.value as Answer])))
        closeDialog()
      },'Continue',false)
    const every=dialog().querySelector<HTMLSelectElement>('[data-every]')
    if(every)every.onchange=()=>{if(every.value)dialog().querySelectorAll<HTMLSelectElement>('[data-answer]').forEach(s=>{s.value=every.value})}
    dialog().addEventListener('close',()=>resolve(undefined),{once:true})
  })
}

/** Shows the names before a folder comes in for the first time, because it can be the wrong one. */
function agree(name:string,titles:string[]){
  return new Promise<boolean>(resolve=>{
    modal('Bring in '+titles.length+(titles.length===1?' new entry?':' new entries?'),`<p>The ${name} has these, and Grimoire does not. After this, new ones come in without a question.</p>
      <div class="preview">${titles.map(t=>`<div>${e(t)}</div>`).join('')}</div>`,()=>{resolve(true);closeDialog()},'Bring in',false)
    dialog().addEventListener('close',()=>resolve(false),{once:true})
  })
}

export function linkedFolder<Incoming>(spec:Spec<Incoming>){
  const call=(op:string,name?:string):Promise<Folder>=>(window as any).__TAURI_INTERNALS__.invoke(spec.command,{op,name})
  const key=()=>spec.id+'-v1:'+storage.place()
  function memory():Memory|undefined{
    try{return JSON.parse(localStorage.getItem(key())??'null')??undefined}catch{return}
  }
  const remember=(m:Memory)=>localStorage.setItem(key(),JSON.stringify(m))

  const title=spec.name[0].toUpperCase()+spec.name.slice(1)
  let checking=false,last=0,note=''
  // The DM closed the question. It does not come back by itself before the next start.
  let later=false
  // Each broken file is reported once, however often the window comes to the front.
  const told=new Set<string>()

  function show(){
    const box=document.querySelector(spec.box)
    if(!box||!storage.windows)return
    const linked=memory()
    box.innerHTML=linked?`<p><strong>${title}</strong><br><small>${e(linked.path)}</small></p><p role="status">${e(note)}</p>
      <div class="actions">${btn(spec.id,'Check now','check')}${btn(spec.id,'Stop syncing','stop')}</div>
      <small>${e(spec.about)} Grimoire never writes there. ${spec.yours} when you stop.</small>`:
      `${btn(spec.id,'Link a '+spec.name,'link')}<small>${e(spec.hint)}</small>`
  }
  // Only the text, so that the keyboard stays on the button that was pressed.
  function say(text:string){
    note=text
    const line=document.querySelector(spec.box+' [role=status]')
    if(line)line.textContent=text
  }

  async function action(op:string){
    if(!storage.windows)return
    if(op==='check')return check(true)
    if(op==='stop'){
      localStorage.removeItem(key());note='';show()
      await call('unlink')
      return notify('The '+spec.name+' is no longer linked. '+spec.yours+'.')
    }
    if(!campaign()&&spec.confirmFirst)return notify('Make a campaign first. Your '+spec.name+' belongs to one.')
    const {path}=await call('pick')
    if(!path)return
    // Starts without a memory, so what was deleted before comes back.
    remember({path,campaign:state.active,files:{}})
    note='';show()
    return check(true)
  }

  type Found={incoming:Incoming[],/** What came from the files that are as they were, or cannot be read. */others:string[],seen:Record<string,Seen>,failed:boolean}
  /** Reads the files that are not as they were. Only a file with new contents is opened. */
  async function look({files}:Folder,known:Memory,asked:boolean):Promise<Found>{
    const found:Found={incoming:[],others:[],seen:{},failed:false}
    for(const {name,size,modified} of files){
      const old=Object.hasOwn(known.files,name)?known.files[name]:undefined
      if(old&&old.size===size&&old.modified===modified){found.others.push(...old.ids.slice(-1));continue}
      try{
        const {data}=await call('read',name)
        const [{digest},{read}]=await Promise.all([import('../features/maps/folder.ts'),spec.load()])
        const bytes=Uint8Array.from(atob(data!),c=>c.charCodeAt(0)),hash=await digest(bytes)
        if(old?.hash===hash)found.others.push(...old.ids.slice(-1))
        else found.incoming.push(await read(new File([bytes],name),old?.ids??[]))
        found.seen[name]={size,modified,hash,ids:old?.ids??[]}
      }catch(reason){
        console.warn(reason)
        found.failed=true
        found.others.push(...old?.ids.slice(-1)??[])
        const once=[name,size,modified].join('|')
        if(asked||!told.has(once))notify('“'+name+'” in the '+spec.name+' cannot be read. '+spec.yours+' as they are.')
        told.add(once)
      }
    }
    return found
  }

  /** Brings in what was found, in one save. Says whether it is done, or the DM decides later. */
  async function apply(found:Found,path:string):Promise<boolean>{
    const {plan:planUpdate}=await spec.load()
    let answers:Map<string,Answer>|undefined,sure=!spec.confirmFirst
    for(;;){
      await untilFree()
      // The DM can have stopped, or linked another folder, in the meantime.
      const now=memory()
      if(now?.path!==path)return false
      const {full,active}=state,page=$('#page')
      let asks:Plan['asks']=[],news:string[]=[]
      state.busy=true
      // No stroke may begin on a map that is about to be replaced.
      page.inert=true
      try{
        const campaign=full.records.some(r=>r.id===now.campaign)?now.campaign:active
        const plan=await planUpdate(full.records,found.incoming,campaign||undefined,answers,found.others)
        asks=plan.asks
        if(!sure&&!Object.keys(now.files).length)news=plan.added.map(r=>r.title)
        if(!asks.length&&!news.length){
          if(plan.changed.size||plan.added.length){
            const next={...full,records:[...full.records.map(r=>plan.changed.get(r.id)??r),...plan.added]}
            next.version=await storage.write(next,full)
            selectVault(next,active)
          }
          // Only now, so that a save that failed is tried again.
          for(const [name,seen] of Object.entries(found.seen))now.files[name]={...seen,ids:plan.known.get(name)??seen.ids}
          remember(now)
          const [first,...more]=plan.titles
          if(first)notify('Updated from the '+spec.name+': '+first+(more.length?' and '+more.length+' more':''))
          if(plan.changed.size||plan.added.length)await spec.redraw()
          return true
        }
      }finally{state.busy=false;page.inert=false}
      if(news.length){
        if(!await agree(spec.name,news)){later=true;return false}
        sure=true
        continue
      }
      const said=await ask(asks,spec)
      if(!said){later=true;return false}
      answers=new Map([...answers??[],...said])
    }
  }

  async function check(asked=false){
    const known=memory()
    if(!known)return
    if(checking){if(asked)notify('The '+spec.name+' is being checked already.');return}
    checking=true;later=false
    try{
      const folder=await call('list')
      if(folder.path!==known.path){say('This folder is no longer linked on this device. Stop syncing, then link it again.');return}
      if(folder.missing){say('This folder cannot be found now. '+spec.yours+' as they are.');return}
      const found=await look(folder,known,asked),news=Object.keys(found.seen).length>0
      const done=!news||await apply(found,known.path)
      if(!memory())return
      say(done&&!found.failed?'Last checked at '+new Date().toLocaleTimeString()+'.':found.failed?'A file could not be read. It is tried again at the next check.':'Changes are waiting. Press Check now to choose. You are also asked when Grimoire starts.')
      if(asked&&!found.failed&&!found.incoming.length)notify('The '+spec.name+' has nothing new.')
    }catch(reason){
      say('The last check did not work. '+spec.yours+' as they are.')
      error(title+': '+(reason instanceof Error?reason.message:String(reason)))
    }finally{checking=false;last=Date.now()}
  }

  /** After the first page is there, and each time the window comes to the front. */
  function watch(){
    if(!storage.windows)return
    setTimeout(()=>void check(),1000)
    window.addEventListener('focus',()=>{if(!later&&Date.now()-last>5000)void check()})
  }
  return {show,action,check,watch}
}
