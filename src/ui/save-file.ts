// Every file the DM takes out of the app goes through here.
const app=()=>(window as any).__TAURI_INTERNALS__
/** On Android maps are for looking only. */
export const viewsMaps=()=>/Android/.test(navigator.userAgent)
export const isAndroid=()=>!!app()&&/Android/.test(navigator.userAgent)
const step=1<<20

function base64(blob:Blob){
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(reader.error)
    reader.onload=()=>resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
}

/** Android greys out files whose type it does not know, such as .grimoirepack. There every file may be chosen, and
 * each import checks what it gets. Pictures are known, so those keep the picture chooser. */
export function allowEveryFile(ev:Event){
  const input=ev.composedPath()[0]
  if(!isAndroid()||!(input instanceof HTMLInputElement)||input.type!=='file')return
  if(input.accept.split(',').some(type=>!type.startsWith('image/')))input.removeAttribute('accept')
}

/** Returns what to tell the DM, if there is anything to tell. A browser shows its downloads itself. */
export async function saveFile(blob:Blob,name:string):Promise<string|undefined>{
  if(!isAndroid()){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    return
  }
  // The Android web view ignores downloads without a word. The app writes the file and reads it back.
  for(let at=0;at<blob.size;at+=step)
    await app().invoke('save_part',{start:at===0,data:await base64(blob.slice(at,at+step))})
  const saved=await app().invoke('save_finish',{name,size:blob.size}).catch((err:unknown)=>{
    throw Error('The file was not saved. '+String(err))
  })
  return saved?'Saved and checked '+name+'.':'Nothing was saved.'
}
