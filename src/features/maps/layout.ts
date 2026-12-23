// Reparent the existing controls so that listeners, values and accessible
// names survive a change of dock. No duplicate inspector or mobile state.
export function installLayout(root:HTMLElement){
  const layout=root.querySelector<HTMLElement>('.atlas-layout')
  const left=layout?.querySelector<HTMLElement>('.atlas-tools')
  const stage=layout?.querySelector<HTMLElement>('.atlas-stage')
  if(!layout||!left||!stage||layout.querySelector('.atlas-properties'))return
  const right=document.createElement('aside')
  right.id='atlas-properties'
  right.className='atlas-tools atlas-properties'
  right.setAttribute('aria-label','Properties and layers')
  left.id='atlas-desk'
  left.setAttribute('role','region')
  left.setAttribute('aria-label','Drawing tools')
  layout.append(right)
  // Use permanent field IDs, independent of display language and captions.
  for(const id of ['inspector','entityPanel','sheets','lookout','mapTitle','binding',
    'gridType','frame','chronicle','travel','format']){
    const section=root.querySelector('#'+id)?.closest('details')
    if(section?.parentElement===left)right.append(section)
  }
  const rack=document.createElement('div')
  rack.className='atlas-docks'
  rack.setAttribute('role','group')
  rack.setAttribute('aria-label','Workspace layout')
  layout.before(rack)
  const storage='grimoire.atlas.layout.1'
  let saved:Record<string,boolean>={}
  try{
    const value=JSON.parse(localStorage.getItem(storage)??'{}')
    if(value&&typeof value==='object')saved=value
  }catch{/* An unavailable storage area must not block editing. */}
  const remember=()=>{try{localStorage.setItem(storage,JSON.stringify(saved))}catch{/* Session only */}}
  function button(label:string,title:string){
    const b=document.createElement('button')
    b.type='button';b.textContent=label;b.title=title
    rack.append(b)
    return b
  }
  const tools=button('Tools','Show or hide drawing tools')
  const props=button('Properties','Show or hide selection, layers and map settings')
  const swap=button('Swap sides','Swap the left and right docks')
  const contrast=button('Contrast','Increase contrast in map controls')
  const larger=button('Larger controls','Enlarge the tools and labels')
  tools.setAttribute('aria-controls',left.id)
  props.setAttribute('aria-controls',right.id)
  const compact=()=>getComputedStyle(layout).getPropertyValue('--atlas-sheet').trim()==='1'
  // On a phone the map comes first. A sheet opens when it is asked for.
  let sheet=''
  const sync=()=>{
    const mobile=compact()
    const a=mobile?sheet==='tools':!saved.hideTools
    const b=mobile?sheet==='properties':!saved.hideProperties
    layout.classList.toggle('desk-off',!a)
    layout.classList.toggle('properties-off',!b)
    layout.classList.toggle('atlas-reverse',!!saved.swap&&!mobile)
    tools.setAttribute('aria-expanded',String(a))
    props.setAttribute('aria-expanded',String(b))
    for(const [key,control] of [['swap',swap],['contrast',contrast],['large',larger]] as const){
      control.setAttribute('aria-pressed',String(!!saved[key]))
      root.classList.toggle('atlas-'+key,!!saved[key])
    }
  }
  function show(which:string,toggle=false){
    if(compact())sheet=toggle&&sheet===which?'':which
    else{
      const key=which==='tools'?'hideTools':'hideProperties'
      saved[key]=toggle&&!saved[key]
      remember()
    }
    sync()
  }
  tools.onclick=()=>show('tools',true)
  props.onclick=()=>show('properties',true)
  for(const [key,control] of [['swap',swap],['contrast',contrast],['large',larger]] as const)
    control.onclick=()=>{saved[key]=!saved[key];remember();sync()}
  const adjust=new ResizeObserver(()=>{
    if(!root.isConnected||!root.contains(layout)){adjust.disconnect();return}
    sync()
  })
  adjust.observe(root)
  sync()
  const shortcuts:Record<string,string>={undo:'Control+Z',redo:'Control+Y',save:'Control+S',copy:'Control+C',paste:'Control+V',delete:'Delete'}
  for(const [id,key] of Object.entries(shortcuts))root.querySelector('[data-map="'+id+'"]')?.setAttribute('aria-keyshortcuts',key)
  for(const [id,title] of [['in','Zoom in'],['out','Zoom out']])
    root.querySelector('[data-map="'+id+'"]')?.setAttribute('aria-label',title)
  stage.addEventListener('contextmenu',()=>show('properties'),true)
  layout.addEventListener('keydown',ev=>{
    if(ev.key.toLowerCase()==='f'&&!ev.ctrlKey&&!ev.metaKey&&!(ev.target as Element).closest('input,textarea,select,[contenteditable]'))
      show('tools')
  },true)
  // Activating a drawing tool must not pull the canvas away on a phone.
  // Keep the user's current sheet until they request the inspector.
  const inspector=root.querySelector<HTMLDetailsElement>('#inspector')
  inspector?.addEventListener('toggle',()=>{
    if(inspector.open&&!compact()&&!saved.hideProperties)right.scrollTop=0
  })
  const foot=root.querySelector<HTMLElement>('.atlas-status')
  if(foot){
    const info=document.createElement('small')
    info.className='atlas-layer-readout'
    foot.after(info)
    const layer=root.querySelector<HTMLSelectElement>('#sheet')
    const tool=root.querySelector<HTMLSelectElement>('#tool')
    const refresh=()=>{
      const current=layer?.selectedOptions[0]?.textContent??'Base map'
      info.textContent=(tool?.value??'select')+'  ·  '+current
    }
    new MutationObserver(refresh).observe(foot,{childList:true})
    layout.addEventListener('change',refresh)
    refresh()
  }
}
