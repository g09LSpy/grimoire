// A stand-in for the Windows folder command, so storage.ts runs its folder path under Node.
export function desktop(packs,{folder=true}={}){
  const state={packs,folder,ops:[],answer:true,asked:[]}
  const info=(version=packs.length)=>({
    path:state.folder?'Test':'',stamp:state.folder?String(packs.length):'',version,data:packs[version-1],
    history:packs.map((_,i)=>i).slice(1).reverse()
  })
  globalThis.location={hostname:'tauri.localhost',reload(){}}
  Object.defineProperty(globalThis.navigator,'userAgent',{value:'Windows NT',configurable:true})
  globalThis.confirm=text=>{state.asked.push(text);return state.answer}
  globalThis.FileReader=class{
    async readAsDataURL(blob){
      this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64')
      this.onload()
    }
  }
  globalThis.window={__TAURI_INTERNALS__:{async invoke(name,{op,stamp,version,data}){
    state.ops.push(op)
    if(op==='read')return info()
    if(stamp!==info().stamp)throw Error('Stale')
    if(op==='snapshot')return info(version)
    if(op==='pick')return {...info(),path:'Test'}
    if(op==='write'||op==='migrate'){state.folder=true;packs.push(data)}
    return info()
  }}}
  return state
}
