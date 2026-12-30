// The map folder: files that something else keeps up to date come in by themselves. Windows only, and one way only.
// The app itself knows the path. What was last seen in the folder is kept on this device for each vault, so that another
// vault does not get the maps, and a check of an unchanged folder reads no file.
import {escape as e} from '../core/journal.ts'
import * as storage from '../sync/storage.ts'
import type {Answer,Incoming} from '../features/maps/folder.ts'
import {closeDialog,dialog,error,modal,notify} from './dialog.ts'
import {hooks} from './hooks.ts'
import {$,btn} from './markup.ts'
import {selectVault,state,unsaved} from './state.ts'

type Entry={name:string,size:number,modified:number}
type Folder={path:string,missing:boolean,files:Entry[],data?:string}
type Seen={size:number,modified:number,hash:string,ids:string[]}
type Memory={path:string,campaign:string,files:Record<string,Seen>}

const call=(op:string,name?:string):Promise<Folder>=>(window as any).__TAURI_INTERNALS__.invoke('map_folder',{op,name})
const key=()=>'map-folder-v1:'+storage.place()
function memory():Memory|undefined{
  try{return JSON.parse(localStorage.getItem(key())??'null')??undefined}catch{return}
}
const remember=(m:Memory)=>localStorage.setItem(key(),JSON.stringify(m))
const pause=(ms:number)=>new Promise(done=>setTimeout(done,ms))

let checking=false,last=0,note=''
// The DM closed the question. It does not come back by itself before the next start.
let later=false
// Each broken file is reported once, however often the window comes to the front.
const told=new Set<string>()

export function showMapFolder(){
  const box=document.querySelector('#mapFolder')
  if(!box||!storage.windows)return
  const linked=memory()
  box.innerHTML=linked?`<p><strong>Map folder</strong><br><small>${e(linked.path)}</small></p><p role="status">${e(note)}</p>
    <div class="actions">${btn('map-folder','Check now','check')}${btn('map-folder','Stop syncing','stop')}</div>
    <small>New and changed map files in this folder come in by themselves. Grimoire never writes there. Your maps stay when you stop.</small>`:
    `${btn('map-folder','Link a map folder','link')}<small>Map files that you keep in a folder come in by themselves, and later changes update the same maps.</small>`
}
// Only the text, so that the keyboard stays on the button that was pressed.
function say(text:string){
  note=text
  const line=document.querySelector('#mapFolder [role=status]')
  if(line)line.textContent=text
}

export async function mapFolderAction(op:string){
  if(!storage.windows)return
  if(op==='check')return checkMapFolder(true)
  if(op==='stop'){
    localStorage.removeItem(key());note='';showMapFolder()
    await call('unlink')
    return notify('The map folder is no longer linked. Your maps stay.')
  }
  const {path}=await call('pick')
  if(!path)return
  // Starts without a memory, so maps that were deleted before come back.
  remember({path,campaign:state.active,files:{}})
  note='';showMapFolder()
  return checkMapFolder(true)
}

type Found={incoming:Incoming[],seen:Record<string,Seen>,failed:boolean}
/** Reads the files that are not as they were. Only a file with new contents is opened. */
async function look({files}:Folder,known:Memory,asked:boolean):Promise<Found>{
  const found:Found={incoming:[],seen:{},failed:false}
  for(const {name,size,modified} of files){
    const old=Object.hasOwn(known.files,name)?known.files[name]:undefined
    if(old&&old.size===size&&old.modified===modified)continue
    try{
      const {data}=await call('read',name)
      const {digest,readMaps}=await import('../features/maps/folder.ts')
      const bytes=Uint8Array.from(atob(data!),c=>c.charCodeAt(0)),hash=await digest(bytes)
      if(old?.hash!==hash)found.incoming.push(await readMaps(new File([bytes],name),old?.ids??[]))
      found.seen[name]={size,modified,hash,ids:old?.ids??[]}
    }catch(reason){
      console.warn(reason)
      found.failed=true
      const once=[name,size,modified].join('|')
      if(asked||!told.has(once))notify('“'+name+'” in the map folder cannot be read. Your maps stay as they are.')
      told.add(once)
    }
  }
  return found
}

// Unsaved work, an open dialog and the player view all go first. The player view is a dialog too.
const free=()=>!state.busy&&!unsaved()&&!document.querySelector('dialog[open]')
async function untilFree(){while(!free())await pause(300)}

const choices:[Answer,string][]=[['mine','Keep mine'],['new','Take the new one'],['both','Keep both']]
/** Asks what to do with each map that changed on both sides. Nothing when the DM closes the dialog. */
function ask(rows:{id:string,title:string}[]){
  return new Promise<Map<string,Answer>|undefined>(resolve=>{
    const select=(attrs:string,first='')=>`<select ${attrs}>${first}${choices.map(([v,name])=>`<option value="${v}">${name}</option>`).join('')}</select>`
    modal('Changed here and in the map folder',`<p>You changed ${rows.length===1?'this map':'these maps'} in Grimoire, and the map folder has a newer version.</p>
      ${rows.length>1?`<label>All of these${select('data-every','<option value="">Choose for each map</option>')}</label>`:''}
      ${rows.map(r=>`<label>${e(r.title)}${select(`data-answer="${e(r.id)}"`)}</label>`).join('')}
      <p><small>Take the new one keeps yours under the versions of the map. Keep both makes yours a separate map. Close this to decide later.</small></p>`,
      ()=>{
        resolve(new Map([...dialog().querySelectorAll<HTMLSelectElement>('[data-answer]')].map(s=>[s.dataset.answer!,s.value as Answer])))
        closeDialog()
      },'Continue',false)
    const every=dialog().querySelector<HTMLSelectElement>('[data-every]')
    if(every)every.onchange=()=>{if(every.value)dialog().querySelectorAll<HTMLSelectElement>('[data-answer]').forEach(s=>{s.value=every.value})}
    dialog().addEventListener('close',()=>resolve(undefined),{once:true})
  })
}

/** Brings in what was found, in one save. Says whether it is done, or the DM decides later. */
async function apply(found:Found,path:string):Promise<boolean>{
  const {planUpdate}=await import('../features/maps/folder.ts')
  let answers:Map<string,Answer>|undefined
  for(;;){
    await untilFree()
    // The DM can have stopped, or linked another folder, in the meantime.
    const now=memory()
    if(now?.path!==path)return false
    const {full,active}=state,page=$('#page')
    let asks:{id:string,title:string}[]=[]
    state.busy=true
    // No stroke may begin on a map that is about to be replaced.
    page.inert=true
    try{
      const campaign=full.records.some(r=>r.id===now.campaign)?now.campaign:active
      const plan=await planUpdate(full.records,found.incoming,campaign||undefined,answers)
      asks=plan.asks
      if(!asks.length){
        if(plan.changed.size||plan.added.length){
          const next={...full,records:[...full.records.map(r=>plan.changed.get(r.id)??r),...plan.added]}
          next.version=await storage.write(next,full)
          selectVault(next,active)
        }
        // Only now, so that a save that failed is tried again.
        for(const [name,seen] of Object.entries(found.seen))now.files[name]={...seen,ids:plan.known.get(name)??seen.ids}
        remember(now)
        const [first,...more]=plan.titles
        if(first)notify('Updated from the map folder: '+first+(more.length?' and '+more.length+' more':''))
        // Other pages take what they need from the vault, and a redraw would close what is open there.
        if((plan.changed.size||plan.added.length)&&state.current==='Maps'){hooks.keepView();await hooks.render()}
        return true
      }
    }finally{state.busy=false;page.inert=false}
    const said=await ask(asks)
    if(!said){later=true;return false}
    answers=new Map([...answers??[],...said])
  }
}

export async function checkMapFolder(asked=false){
  const known=memory()
  if(!known)return
  if(checking){if(asked)notify('The map folder is being checked already.');return}
  checking=true;later=false
  try{
    const folder=await call('list')
    if(folder.path!==known.path){say('This folder is no longer linked on this device. Stop syncing, then link it again.');return}
    if(folder.missing){say('This folder cannot be found now. Your maps stay as they are.');return}
    const found=await look(folder,known,asked),news=Object.keys(found.seen).length>0
    const done=!news||await apply(found,known.path)
    if(!memory())return
    say(done&&!found.failed?'Last checked at '+new Date().toLocaleTimeString()+'.':found.failed?'A file could not be read. It is tried again at the next check.':'Changes are waiting. Press Check now to choose. You are also asked when Grimoire starts.')
    if(asked&&!found.failed&&!found.incoming.length)notify('The map folder has nothing new.')
  }catch(reason){
    say('The last check did not work. Your maps stay as they are.')
    error('Map folder: '+(reason instanceof Error?reason.message:String(reason)))
  }finally{checking=false;last=Date.now()}
}

/** After the first page is there, and each time the window comes to the front. */
export function watchMapFolder(){
  if(!storage.windows)return
  setTimeout(()=>void checkMapFolder(),1000)
  window.addEventListener('focus',()=>{if(!later&&Date.now()-last>5000)void checkMapFolder()})
}
