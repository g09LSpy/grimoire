// Windows self-update through the Tauri bridge.
import {escape as e} from '../core/journal.ts'
import {dialog,modal,notify} from './dialog.ts'
import {$,btn} from './markup.ts'

export const bridge=(window as any).__TAURI_INTERNALS__
export const nativeUpdates=!!bridge?.invoke && navigator.userAgent.includes('Windows NT')
export const autoKey='windows-check-on-launch'
let checking=false
let available=''
let status='Checks include GitHub previews.'

export function updateControls(){
  const install=available?btn('install','Update to '+e(available),'','primary'):''
  return `<p role="status">${e(status)}</p>
    <div class="actions">${checking?'':install+btn('check','Check for updates')}</div>
    <label class="row"><input type="checkbox" id="auto-check" ${localStorage.getItem(autoKey)==='yes'?'checked':''}> Check on launch</label>`
}

function refresh(){
  const controls=document.getElementById('updates')
  if(controls)controls.innerHTML=updateControls()
}

export async function checkUpdates(onLaunch=false){
  if(!nativeUpdates||checking)return
  checking=true
  status='Checking GitHub for updates…'
  refresh()
  try{
    available=await bridge.invoke('check_update')||''
    status=available?'Grimoire '+available+' is available.':'Grimoire is up to date.'
    if(onLaunch&&available)notify(status+' Open Vault to install.')
  }catch(err){
    available=''
    status='Could not check for updates. '+String(err)
  }finally{
    checking=false
    refresh()
  }
}

// Escape must not close the dialog while the installer is downloading.
async function install(version:string){
  const box=dialog()
  const submit=box.querySelector<HTMLButtonElement>('button[type=submit]')!
  const prevent=(ev:Event)=>ev.preventDefault()
  box.addEventListener('cancel',prevent)
  submit.disabled=true
  $('#error').textContent=''
  $('#progress').textContent='Downloading and verifying the installer…'
  try{
    await bridge.invoke('install_update',{version})
    $('#progress').textContent='Setup started.'
  }catch(err){
    $('#progress').textContent=''
    submit.disabled=false
    throw err
  }finally{box.removeEventListener('cancel',prevent)}
}

export function confirmUpdate(){
  const version=available
  if(!nativeUpdates||checking||!version)return
  modal('Install Grimoire '+version+'?',
    '<p>Grimoire will download and verify the Windows installer, then close. Follow the setup prompts. '+
    `If you use the portable copy, this installs a separate app.</p>
    <p>Save a full pack from Vault first if you need a backup.</p><p id="progress" role="status"></p>`,
    ()=>install(version),'Install update')
}
