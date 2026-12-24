// Sync with the other device: when it happens, pairing, and the questions that only the DM can answer. How two campaigns
// become one is in src/sync/exchange.ts, the connection is in src-tauri/link.
import {display,escape as e} from '../core/journal.ts'
import {version} from '../core/version.ts'
import {bridge as sheets} from '../features/characters/tracker-bridge.ts'
import {ChangedMeanwhile,exchange,mark,nothing,type Channel,type Device,type Memory,type Question,type Side} from '../sync/exchange.ts'
import {backUp,readMemory,writeMemory} from '../sync/memory.ts'
import {clashes,resolve} from '../sync/merge.ts'
import * as storage from '../sync/storage.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {closeDialog,dialog,modal,notify} from './dialog.ts'
import {hooks} from './hooks.ts'
import {$,btn,panel} from './markup.ts'
import {selectVault,state,unsaved} from './state.ts'
import {bridge} from './updates.ts'

const side:Side=/Android/.test(navigator.userAgent)?'phone':'laptop',other:Side=side==='phone'?'laptop':'phone'
export const syncs=!!bridge?.invoke&&/Windows NT|Android/.test(navigator.userAgent)
const call=<T>(name:string,args:object={}):Promise<T>=>bridge.invoke('sync_'+name,args)
const lastKey='sync-last',wait=(ms:number)=>new Promise(done=>setTimeout(done,ms))

// What was the same at the last sync is as large as the vault, so it is only read during a sync.
let paired=false,open:Pick<Memory,'questions'|'answers'>=nothing(),status='',working=false
// The phone wants a sync when it is opened, and either device when the DM asks for one.
let wanted=side==='phone',pressed=false,again=false

/** Changes the line in the Vault without drawing the page again. */
function tell(text:string){
  status=text
  const line=document.getElementById('sync-status')
  if(line)line.textContent=text||lastTime()
}
const lastTime=()=>{
  const at=Number(localStorage.getItem(lastKey))
  return at?'Last synced '+new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+'.':'Not synced yet.'
}

export function syncPanel(){
  if(!syncs)return ''
  const n=open.questions.length
  const questions=n?`<p role="alert"><strong>${n===1?'One thing needs':n+' things need'} your choice.</strong> Until then each device keeps its own.</p>`:''
  const ways=side==='laptop'?'<p>Open Grimoire on your phone while it is open here. Both must be on the same Wi-Fi, or this laptop on the hotspot of the phone, or joined by a USB cable with USB tethering on. No internet is needed.</p>':
    '<p>Open Grimoire on your laptop. Both must be on the same Wi-Fi, or the laptop on the hotspot of this phone, or joined by a USB cable with USB tethering on. No internet is needed.</p>'
  const body=paired?`<p id="sync-status" role="status">${e(status||lastTime())}</p>${questions}
    <div class="actions">${n?btn('sync-choose','Choose now','','primary'):''}${btn('sync-now','Sync now','',n?'':'primary')}${btn('sync-forget','Unpair')}</div>
    <details><summary>How it finds the ${other}</summary>${ways}</details>`:
    `<p>Your campaigns on both devices, without an account or the cloud. Pair them once.</p>${ways}
    <div class="actions">${btn('sync-pair','Pair with your '+other,'','primary')}</div>`
  return panel('Sync with your '+other,body,'vault')
}
const redrawVault=async()=>{if(state.current==='Vault'&&!dialog().open&&!unsaved()&&!state.busy&&!typing())await hooks.render()}

// Saving would take the page from under the DM's hands, so a sync waits until nothing is open.
const typing=()=>{
  const el=document.activeElement
  return el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&!['checkbox','radio','button'].includes(el.type)&&!!el.value
}
const calm=(pairing=false)=>!state.busy&&!unsaved()&&(pairing?!document.querySelector('dialog[open]:not(#modal)'):!document.querySelector('dialog[open]')&&!typing())

function toText(data:Uint8Array){
  let raw=''
  for(let i=0;i<data.length;i+=32768)raw+=String.fromCharCode(...data.subarray(i,i+32768))
  return btoa(raw)
}
function toBytes(text:string){
  const raw=atob(text),out=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
  return out
}
const channel:Channel={send:data=>call('send',{data:toText(data)}),receive:async()=>toBytes(await call<string>('receive'))}

const device=(pairing:boolean):Device=>({
  side,version,
  async read(){
    const memory=await readMemory(storage.place())
    return {vault:state.full,memory}
  },
  hold(vault){
    if(vault!==state.full||!calm(pairing))return false
    state.busy=true
    return true
  },
  release(){state.busy=false},
  async save(vault,next){
    if(vault){
      await backUp(storage.place(),state.full)
      const saved={...vault,version:await storage.write(vault,state.full)}
      selectVault(saved,state.active)
    }
    // If this fails, the next sync starts from the point before. The vault is safe either way.
    await writeMemory(storage.place(),next)
    open={questions:next.questions,answers:next.answers}
    // Drawn before anybody can use the page again, so that nothing typed in between is lost.
    if(vault)await hooks.render()
  },
  progress:tell,
  // Pairing says that the two belong together.
  join:pairing
})

/** One sync over the connection that is open. */
async function talk(pairing=false){
  working=true
  tell('Syncing…')
  try{
    await sheets.settle()
    for(let attempt=1;;attempt++){
      try{
        const {received,sent,questions}=await exchange(channel,device(pairing))
        localStorage.setItem(lastKey,String(Date.now()))
        wanted=false
        tell('')
        const count=(n:number)=>n===1?'1 change':n+' changes'
        const news=received||sent?count(received)+' came in, '+count(sent)+' went to the '+other+'.':'Everything was the same already.'
        notify('Synced. '+(questions?(questions===1?'One thing needs':questions+' things need')+' your choice. Open Vault.':news))
        break
      }catch(err){
        if(!(err instanceof ChangedMeanwhile))throw err
        if(attempt===4)throw Error('Save or close what is open on both devices, then sync again.')
        await wait(500)
      }
    }
  }finally{
    working=false
    await call('close',{door:false}).catch(()=>{})
  }
  if(pairing)closeDialog()
  await redrawVault()
}

const words=(err:unknown)=>err instanceof Error?err.message:String(err)
let loop=0
/** Waits, but not when the DM asks for a sync. */
async function rest(ms:number){
  const mine=loop
  for(const end=Date.now()+ms;Date.now()<end&&!pressed&&mine===loop;)await wait(250)
}
/** Looks for the other device for as long as the app is in view. Only one of these runs at a time. */
async function follow(){
  const mine=++loop
  let missed=0,later=0
  while(mine===loop&&paired){
    if(document.hidden&&side==='phone'){await call('close',{door:true}).catch(()=>{});return}
    if(!calm()){await wait(1500);continue}
    try{
      const found=await call<boolean>('meet',side==='phone'?
        {code:null,address:null,eager:wanted&&(pressed||Date.now()>later),thorough:false,milliseconds:2500}:
        {code:null,address:null,eager:pressed,thorough:pressed&&missed>0,milliseconds:900})
      if(mine!==loop){if(found)await call('close',{door:false});return}
      if(found){
        pressed=false;missed=0
        await talk()
        if(again){again=false;syncNow()}
      }else if(pressed&&++missed>=(side==='phone'?8:6)){
        pressed=false;missed=0
        tell('The '+other+' was not found. Is Grimoire open there, and are both on the same Wi-Fi, hotspot or cable?')
      }
    }catch(err){
      pressed=again
      again=false
      // Whatever has no full sentence comes from the connection itself.
      const reason=words(err)
      tell('Not synced. '+(/[.?!]$/.test(reason)?reason:'The connection was lost.')+' Your entries are safe.')
      // The other end may ask again at once, so this one stays reachable.
      later=Date.now()+8000
      await wait(500)
    }
    if(side==='laptop')await rest(4000)
  }
}

export function syncNow(){
  // What was changed during a sync may have missed it, so then another one follows.
  if(working){again=true;return}
  pressed=wanted=true
  tell('Looking for the '+other+'…')
}

/** The laptop shows a code and looks for a phone that waits with the same one. */
export async function pairDevices(){
  if(working)return notify('Syncing. Try again in a moment.')
  loop++
  const phone=side==='phone'
  modal('Pair with your '+other,phone?
    `<p>On the laptop, open <strong>Vault</strong> and choose <strong>Pair with your phone</strong>. Type the code that it shows.</p>
    <label>Code<input id="pair-code" inputmode="numeric" autocomplete="off" maxlength="9" placeholder="1234 5678"></label>
    <div class="actions"><button type="button" class="primary" id="pair-go">Pair</button></div>
    <p id="pair-status" role="status"></p><p class="muted" id="pair-address"></p>`:
    `<p>On the phone, open <strong>Vault</strong> and choose <strong>Pair with your laptop</strong>. Then type this code:</p>
    <p class="pair-code" id="pair-code" aria-live="polite">…</p><p id="pair-status" role="status">Looking for the phone…</p>
    <details><summary>It is not found</summary><p>Put both on the same Wi-Fi. Or turn on the hotspot of the phone and connect the laptop to it. Or join them with a USB cable and turn on USB tethering on the phone. Some hotels keep devices apart on their Wi-Fi: use the hotspot or the cable there.</p>
    <label>Address that the phone shows<input id="pair-to" inputmode="decimal" autocomplete="off" placeholder="192.168.1.23"></label></details>`)
  const box=dialog(),line=box.querySelector<HTMLElement>('#pair-status')!,here=()=>line.isConnected&&box.open
  let code='',go=!phone
  if(phone){
    const [,addresses]=await call<[boolean,string[]]>('status')
    box.querySelector('#pair-address')!.textContent=addresses.length?'Address of this phone: '+addresses.join(' or '):''
    const field=box.querySelector<HTMLInputElement>('#pair-code')!
    const start=()=>{
      code=field.value.replace(/\D/g,'')
      go=code.length===8
      line.textContent=go?'Waiting for the laptop…':'The code has eight digits.'
      field.blur()
    }
    box.querySelector<HTMLElement>('#pair-go')!.onclick=start
    field.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();start()}}
  }
  const show=async()=>{
    code=await call<string>('code')
    box.querySelector('#pair-code')!.textContent=code.slice(0,4)+' '+code.slice(4)
  }
  if(!phone)await show()
  let wrong=0,tries=0,found=false
  while(here()&&!found){
    if(!go){await wait(200);continue}
    const address=phone?null:box.querySelector<HTMLInputElement>('#pair-to')!.value.trim()||null
    try{found=await call<boolean>('meet',{code,address,eager:true,thorough:!phone&&++tries%4===0,milliseconds:phone?1500:900})}catch(err){
      const text=words(err)
      if(phone)go=false
      // Whoever sits on the network gets no long row of guesses.
      else if(text==='code'&&++wrong%5===0)await show()
      line.textContent=text==='code'?(phone?'That is not the code on the laptop. Type it again.':'The phone has another code. Type this one there.'):text
      if(!phone)await wait(1500)
    }
  }
  if(!found){if(paired)void follow();else await call('close',{door:true}).catch(()=>{});return}
  paired=true
  line.textContent='Paired. The first sync can take a while. Keep both open.'
  try{
    await talk(true)
    if(box.open&&line.isConnected)closeDialog()
  }catch(err){
    if(here())line.textContent='Paired, but not synced yet: '+words(err)
    wanted=true
  }
  await redrawVault()
  void follow()
}

export function forgetDevice(){
  if(working)return notify('Syncing. Try again in a moment.')
  modal('Unpair the '+other+'?','<p>Both devices keep everything they have. They do not sync again until you pair them with a new code. Do this on the laptop when you lose the phone.</p>',async()=>{
    loop++
    await call('forget')
    await call('close',{door:true})
    paired=false
    status=''
    closeDialog()
    await hooks.render()
  },'Unpair')
}

// Questions.
const pathName=(key:string)=>key.replace(/^fields\./,'').split('.').map(p=>p.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase()).join(' › ').replace(/^./,c=>c.toUpperCase())
const at=(row:Row,key:string)=>key.split('.').reduce<unknown>((v,k)=>(v as Record<string,unknown>|undefined)?.[k],row)
function valueText(v:unknown):string{
  if(v===undefined||v===null||v==='')return 'Empty'
  if(typeof v==='boolean')return v?'Yes':'No'
  if(Array.isArray(v)&&v.some(x=>typeof x==='object')){
    const names=v.map(x=>x?.name??x?.title??x?.label).filter(Boolean)
    return v.length+' in the list'+(names.length?': '+names.slice(0,12).join(', ')+(names.length>12?', …':''):'')
  }
  if(typeof v==='object'&&!Array.isArray(v))return Object.entries(v).map(([k,x])=>pathName(k)+': '+(typeof x==='object'&&x?'…':display(x))).slice(0,12).join(', ')
  const text=Array.isArray(v)?v.join(', '):display(v)
  return text.length>900?text.slice(0,900)+' …':text
}
const when=(r:Row)=>new Date(r.updatedAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const option=(name:string,value:string,label:string,text:string)=>
  `<label class="sync-side"><input type="radio" name="${e(name)}" value="${value}" required><span><strong>${label}</strong><span>${e(text)}</span></span></label>`
const conflictOf=(q:Question)=>({base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]})

function askTwo(q:Question){
  const [l]=q.laptop,[p]=q.phone,keys=clashes(conflictOf(q))
  return `<p>This entry was changed on both devices. What only one of them changed is taken over already. The version that you do not choose stays in the history of the entry.</p>
    <div class="actions"><button type="button" data-all="laptop">All from the laptop</button><button type="button" data-all="phone">All from the phone</button></div>
    ${keys.map(key=>`<fieldset class="sync-choice"><legend>${e(pathName(key))}</legend>
      ${option(key,'laptop','Laptop · '+e(when(l)),valueText(at(l,key)))}${option(key,'phone','Phone · '+e(when(p)),valueText(at(p,key)))}</fieldset>`).join('')}`
}
function askOne(q:Question){
  const has:Side=q.laptop.length?'laptop':'phone',lacks=has==='laptop'?'phone':'laptop',rows=q[has]
  const names=rows.slice(0,10).map(r=>r.title||'Untitled').join(', ')+(rows.length>10?` and ${rows.length-10} more`:'')
  const story=q.many?`${rows.length} entries are on the ${has}, and no longer on the ${lacks}.`:
    rows.length>1?`These maps were deleted on the ${lacks}, but on the ${has} something in them changed.`:`This was deleted on the ${lacks}, and changed on the ${has}.`
  return `<p>${e(story)}</p><p><strong>${e(names)}</strong></p><fieldset class="sync-choice"><legend>What should happen?</legend>
    ${option('keep','yes','Keep','On both devices')}${option('keep','no','Delete','On both devices. The backup from before the sync still has it.')}</fieldset>`
}

/** Saves the choice here. The other device follows at the next sync. */
async function answer(q:Question,choice:(key:string)=>string){
  const mine=q[side],theirs=q[other],now=new Map(state.full.records.map(r=>[r.id,r]))
  const own=new Map(mine.map(r=>[r.id,r]))
  if(q.ids.some(id=>mark(now.get(id))!==mark(own.get(id))))throw Error('This changed again since the last sync. Sync first, then choose.')
  const put:Row[]=[],gone=new Set<string>()
  if(q.laptop.length&&q.phone.length)put.push(resolve(conflictOf(q),key=>choice(key)==='phone'?'incoming':'local'))
  else if(choice('keep')==='yes')put.push(...theirs)
  else for(const r of mine)gone.add(r.id)
  const fresh=new Map(put.map(r=>[r.id,r])),known=state.full.records.filter(r=>!gone.has(r.id)).map(r=>{
    const next=fresh.get(r.id)
    fresh.delete(r.id)
    return next??r
  })
  if(put.length||gone.size){
    const next={...state.full,records:[...known,...fresh.values()]}
    next.version=await storage.write(next,state.full)
    selectVault(next,state.active)
  }
  const seen=new Map(theirs.map(r=>[r.id,r])),stay=new Map(state.full.records.map(r=>[r.id,r]))
  const memory=await readMemory(storage.place())
  const next:Memory={...memory,questions:memory.questions.filter(x=>x.id!==q.id),
    answers:[...memory.answers.filter(a=>!q.ids.includes(a.id)),...q.ids.map(id=>({id,seen:mark(seen.get(id)),own:mark(stay.get(id))}))]}
  await writeMemory(storage.place(),next)
  open={questions:next.questions,answers:next.answers}
  wanted=true
}

export function chooseNext(){
  const [q]=open.questions
  if(!q){notify('Nothing is waiting for a choice.');return}
  const two=q.laptop.length&&q.phone.length,row=q.laptop.at(0)??q.phone[0],left=open.questions.length-1
  modal((q.many?'Entries that are gone':row.title||'Untitled')+(left?` · ${left} more after this`:''),two?askTwo(q):askOne(q),async()=>{
    const picked=new FormData(dialog().querySelector('form')!)
    await answer(q,key=>String(picked.get(key)))
    closeDialog()
    await hooks.render()
    if(open.questions.length)chooseNext()
    else{pressed=true;notify('Saved. The other device follows at the next sync.')}
  },'Save this choice',false)
  dialog().querySelectorAll<HTMLElement>('[data-all]').forEach(b=>{b.onclick=()=>{
    dialog().querySelectorAll<HTMLInputElement>(`input[value="${b.dataset.all}"]`).forEach(i=>{i.checked=true})
  }})
}

export async function startSync(){
  if(!syncs)return
  const {questions,answers}=await readMemory(storage.place())
  open={questions,answers}
  ;[paired]=await call<[boolean,string[]]>('status')
  document.addEventListener('visibilitychange',()=>{
    if(side!=='phone')return
    if(document.hidden){if(!working)void call('close',{door:true}).catch(()=>{})}
    // During a sync the loop is still there, and goes on after it.
    else{wanted=true;if(paired&&!working)void follow()}
  })
  await redrawVault()
  if(paired)void follow()
}
