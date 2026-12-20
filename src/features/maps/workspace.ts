import {repeatable} from './studio.ts'
import {stampKinds} from './palette.ts'
import {textureShelf} from './textureShelf.ts'

// Original 24-unit tool glyphs. Captions and shortcuts are available on hover.
const rail=[
  ['select','Select · V','M4 3l16 10-7 1 4 6-3 2-4-7-5 5z'],
  ['pan','Pan · hold Space','M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4'],
  ['nodes','Edit nodes','M3 16h5v5H3zM16 3h5v5h-5zM5 16C5 7 11 5 16 5M3 5h8M5 5v7'],
  ['coast','Add land · M · X to subtract','M2 17l7-13 5 9 3-5 5 9M6 10l3 2 2-3M2 20q4-2 9 0t11 0'],
  ['paint','Paint texture · B','M10 15l-2-2L18 2q4-2 3 3zM8 13q-4 0-5 5l-1 3q10 0 8-6'],
  ['erase','Erase paint','M11 20H7l-5-5L14 3l7 7zM7 10l7 7M11 20h10'],
  ['stamps','Stamp library · F','M4 18v-4q0-2 6-3L9 6a3 3 0 1 1 6 0l-1 5q6 1 6 3v4zM5 21h14'],
  ['road','Road','M3 21C3 10 18 15 13 3M14 21C14 14 22 13 16 3M8 20l1-2M13 14l2-2M16 8V7'],
  ['river','River','M9 2c14 8-11 6-3 12s9 4 4 8M14 2c13 10-9 7 1 12s4 6 3 8'],
  ['label','Lettering · T','M4 8V4h16v4M12 4v16M8 20h8'],
  ['room','Dungeon room','M10 20H3V4h18v16h-5M9 4v7H3M16 20v-6a6 6 0 0 0-6 6'],
  ['light','Light','M8 14a6 6 0 1 1 8 0l-1 3H9zM10 21h4M12 1V0M4 4 2 2M20 4l2-2M4 13l-2 1M20 13l2 1'],
  ['pin','Private pin','M12 22S4 14 4 10a8 8 0 1 1 16 0q0 4-8 12M9 10a3 3 0 1 1 6 0 3 3 0 1 1-6 0'],
  ['ruler','Measure travel','M2 16 16 2l6 6L8 22zM6 12l3 3M10 8l2 2M14 4l3 3']
]
const shortcuts=[
  ['V · B · M · T','Select, brush, land, text'],['F · O · X','Browse stamps, last stamp, swap land mode'],
  ['L · R · Enter','Plot road or region, finish'],
  ['Space + drag · middle drag','Pan'],['Wheel','Zoom at cursor'],['W / S · Shift + wheel','Adjust size'],
  ['E / D','Adjust opacity'],['Comma / period · Ctrl + wheel','Rotate, hold Alt for precision'],
  ['H / J','Mirror selection horizontally or vertically'],['Shift + click · drag empty space','Extend selection, select rectangle'],
  ['Arrows','Nudge · Shift ×10, Alt ×0.1'],['Ctrl + C / V / D','Copy, paste, duplicate'],
  ['Ctrl + G · Ctrl + Shift + G','Group, ungroup'],['Ctrl + Z / Y / S','Undo, redo, save'],
  ['Ctrl + K','Search commands or customize tool keys'],['Tab · ? · Escape','Toggle controls, show keys, cancel']
]
let studioOpen=false

export function enhanceWorkspace(root:HTMLElement,point:(x:number,y:number)=>[number,number],selected:()=>number,dirty:()=>boolean){
  if(/Android/i.test(navigator.userAgent))return
  const get=(q:string)=>root.querySelector<HTMLElement>(q)!
  const byId=(id:string)=>get('#'+id)
  const action=(id:string)=>get('[data-map="'+id+'"]')
  const layout=get('.atlas-layout'),stage=get('.atlas-stage'),top=get('.atlas-bar')
  const desk=byId('atlas-desk'),props=byId('atlas-properties'),rack=get('.atlas-docks')
  const tool=byId('tool') as HTMLSelectElement
  const options=tool.parentElement!,status=get('.atlas-status'),layer=get('.atlas-layer-readout')
  const node=(name:string,text='')=>{
    const d=document.createElement('div')
    d.className='studio-'+name;d.textContent=text
    return d
  }
  function button(text:string,title:string,run:()=>void){
    const b=document.createElement('button')
    b.type='button';b.textContent=text;b.title=title;b.onclick=run
    return b
  }
  const enter=button('Open studio','Expand to the desktop map editor',()=>action('expand').click())
  enter.className='studio-open primary'
  top.prepend(enter)
  const desktop=matchMedia('(min-width: 930px)')
  const key='grimoire.studio.widths.1'
  let prefs:Record<string,number>={}
  try{const p=JSON.parse(localStorage.getItem(key)??'{}');if(p&&typeof p==='object')prefs=p}catch{}
  const savePrefs=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
  const tools=node('rail'),context=node('context'),footer=node('footer')
  const coords=node('coords','X —   Y —'),state=node('state'),count=node('count'),hint=node('hint')
  const preview=node('preview'),brand=node('brand','Grimoire')
  const nav=node('nav'),leftNav=node('nav')
  const help=document.createElement('dialog')
  help.className='studio-help';help.setAttribute('aria-label','Studio shortcuts')
  help.append(node('brand','Studio shortcuts'),button('Close','Back to canvas',()=>help.close()))
  for(const [keys,description] of shortcuts)help.append(node('keys',keys),node('description',description))
  help.addEventListener('keydown',e=>e.stopPropagation())
  const showHelp=()=>{if(!help.open)help.showModal()}
  const focus=()=>stage.focus({preventScroll:true})
  const toggle=()=>{root.classList.toggle('studio-clear');focus()}
  const restore=button('Show controls','Show workspace · Tab',toggle)
  restore.className='studio-restore'
  const full=button('Fullscreen','Toggle Windows fullscreen',async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{status.textContent='Fullscreen is unavailable in this window. Use Tab to hide the controls.'}
    focus()
  })
  const jump=(field:string)=>{
    const target=byId(field)
    const panel=target.closest<HTMLElement>('.atlas-tools')!
    const toggle=get('[aria-controls="'+panel.id+'"]')
    if(toggle.getAttribute('aria-expanded')==='false')toggle.click()
    const section=target.closest('details')
    if(section){
      for(const d of panel.querySelectorAll<HTMLDetailsElement>(':scope > details'))d.open=d===section||d.contains(section)
      section.open=true
      panel.scrollTop+=section.getBoundingClientRect().top-panel.getBoundingClientRect().top-42
    }
  }
  for(const [id,title,path] of rail){
    const b=button('',title,()=>{
      if(id==='stamps'){jump(id);get('#stampShelf input').focus();return}
      tool.value=id;tool.dispatchEvent(new Event('change',{bubbles:true}))
      syncTool(true)
    })
    b.setAttribute('aria-label',title.split(' · ')[0]);b.dataset.studioTool=id
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
    tools.append(b)
  }
  tools.setAttribute('role','group');tools.setAttribute('aria-label','Map tools')
  for(const [title,id] of [['Edit','inspector'],['Layers','sheets'],['Map','mapTitle'],['History','chronicle']])
    nav.append(button(title,'Show '+title.toLowerCase(),()=>jump(id)))
  for(const [title,id] of [['Tools','workshop'],['Stamps','stamps'],['Build','generator'],['Sites','seed']])
    leftNav.append(button(title,'Show '+title.toLowerCase(),()=>jump(id)))
  function grip(side:string){
    const g=node('grip')
    const panel=side==='desk'?desk:props
    const resize=(w:number)=>{
      prefs[side]=Math.max(238,Math.min(460,w))
      panel.style.setProperty('--studio-width',prefs[side]+'px')
    }
    resize(Number.isFinite(prefs[side])?prefs[side]:side==='desk'?268:286)
    g.tabIndex=0;g.setAttribute('role','separator');g.setAttribute('aria-orientation','vertical')
    g.setAttribute('aria-label','Resize '+side+' with arrow keys')
    g.title='Drag to resize · double-click to reset'
    g.onpointerdown=e=>{
      if(e.button)return
      const start=e.clientX,w=panel.offsetWidth
      const sign=(panel.getBoundingClientRect().left<stage.getBoundingClientRect().left)?1:-1
      g.setPointerCapture(e.pointerId)
      g.onpointermove=e=>resize(w+(e.clientX-start)*sign)
    }
    g.onlostpointercapture=()=>{g.onpointermove=null;savePrefs()}
    g.ondblclick=()=>{resize(side==='desk'?268:286);savePrefs()}
    g.onkeydown=e=>{
      if(['ArrowRight','ArrowLeft'].includes(e.key)){
        e.preventDefault();e.stopPropagation()
        resize(prefs[side]+(e.key==='ArrowRight'?12:-12));savePrefs()
      }
    }
    return g
  }
  const a=grip('desk'),b=grip('props')
  a.classList.add('studio-left');b.classList.add('studio-right')
  const thumbs=document.createElement('input')
  thumbs.type='range';thumbs.min='48';thumbs.max='116';thumbs.step='2';thumbs.value=String(prefs.thumb||64)
  thumbs.setAttribute('aria-label','Thumbnail size')
  const size=()=>root.style.setProperty('--thumb',thumbs.value+'px')
  thumbs.oninput=size;thumbs.onchange=()=>{prefs.thumb=+thumbs.value;savePrefs()};size()
  const sizes=node('sizes','Thumbnails')
  sizes.append(thumbs)
  function showStamp(e:Event){
    const stamp=(e.target as Element).closest<HTMLElement>('[data-stamp]')
    if(!active||!stamp)return
    const rect=stamp.getBoundingClientRect(),dock=desk.getBoundingClientRect()
    preview.replaceChildren(stamp.querySelector('svg')!.cloneNode(true),document.createTextNode(stamp.title))
    preview.style.top=Math.max(5,Math.min(innerHeight-190,rect.top-55))+'px'
    preview.style.left=(rect.left<innerWidth/2?dock.right+9:dock.left-175)+'px'
    preview.hidden=false
  }
  const shelf=byId('stampShelf')
  const {book,draw}=textureShelf(root)
  shelf.addEventListener('pointerover',showStamp)
  shelf.addEventListener('focusin',showStamp)
  for(const event of ['pointerout','focusout','pointerdown','scroll'])shelf.addEventListener(event,()=>preview.hidden=true,true)

  // Move existing fields, preserving labels, listeners, and placement on return.
  const fixed=new Map<HTMLElement,Comment>(),dynamic=new Map<HTMLElement,Comment>()
  const put=(element:HTMLElement,into:HTMLElement,book=fixed)=>{
    const anchor=document.createComment('studio')
    element.before(anchor);book.set(element,anchor);into.append(element)
  }
  const reset=(book:typeof fixed)=>{
    for(const [element,anchor] of book)anchor.replaceWith(element)
    book.clear()
  }
  let active=false,last=''
  function syncTool(force=false){
    if(!active)return
    const id=tool.value
    state.textContent=dirty()?'Unsaved':'No changes'
    count.textContent=selected()+' selected'
    state.classList.toggle('dirty',dirty())
    if(id===last&&!force)return
    last=id
    reset(dynamic)
    const brush=['coast','cutout','paint','erase','fill','smooth','lake','raiseLand','lowerLand'].includes(id)
    const textured=['rectangle','circle','ellipse','paint','coast','fill','biome','land'].includes(id)
    const line=['road','street','river','border','rampart','region','corridor','wall','land','biome'].includes(id)
    const stamp=repeatable.includes(id)||stampKinds.includes(id)||id==='motif'
    const fields=id==='select'?'multi magnet':id==='nodes'?'magnet weight':id==='pan'||id==='ruler'||id==='smooth'?'':
      id==='label'?'inscription diameter ink typeScale':id==='light'?'lightType lightColor radius intensity':
      id==='room'?'themeRoom masonry ink':id==='lake'?'alpha':['rectangle','circle','ellipse','fill'].includes(id)?'ink texture alpha':
      id==='raiseLand'||id==='lowerLand'?'diameter':id==='erase'||id==='cutout'?'diameter alpha':
      line?'weight ink alpha routeStyle plotPath':
      brush?'diameter alpha ink texture':stamp?'diameter placement spacing spread rotation alpha':'diameter ink alpha'
    for(const key of fields.split(' ').filter(Boolean)){
      const label=byId(key)?.closest('label')
      if(label)put(label,context,dynamic)
    }
    book.hidden=!textured
    if(textured)draw()
    options.classList.toggle('studio-drawing',id!=='select')
    hint.textContent=id==='select'?'Drag to select · Shift adds · Right-click for actions':
      id==='pan'?'Drag to pan · Wheel to zoom':id==='ruler'?'Drag to measure a route':
      id==='nodes'?'Select a mark and drag a node':brush?'W/S size · E/D opacity · Shift for larger steps':
      stamp?'Click once or drag · F library · Shift-wheel size':line?'Drag a path · Nodes to refine':'Esc to return to select'
    for(const b of tools.querySelectorAll<HTMLElement>('button'))
      b.setAttribute('aria-pressed',String(b.dataset.studioTool===(stamp&&!['light','pin'].includes(id)?'stamps':id)))
    if(force||!layout.classList.contains('desk-off')){
      if(['room','wall','door','window','light','stairLink','cavern'].includes(id))jump('keep')
      else if(stamp){if(!(byId('stamps') as HTMLDetailsElement).open)jump('stamps')}
      else if(brush||textured)jump('workshop')
      else if(id==='label'||line)jump('tracking')
      else if(id==='ruler')jump('travel')
      else if(id==='nodes')jump('curves')
    }
  }
  const details=new Map<HTMLDetailsElement,boolean>()
  function start(){
    active=true
    root.classList.add('atlas-studio')
    top.prepend(brand)
    const add=top.querySelector('[data-map=new]')
    if(add)add.textContent='Blank map'
    put(action('expand'),top);action('expand').textContent='Exit studio'
    put(rack,top)
    top.append(full,buttonKeys)
    options.append(context)
    options.append(exporter,clean)
    layout.prepend(tools);desk.after(a);props.before(b)
    props.prepend(nav);desk.prepend(leftNav)
    shelf.querySelector('.impressions')!.before(sizes)
    get('#workshop .atlas-kit').after(book)
    preview.hidden=true
    root.append(footer,restore,help,preview)
    footer.append(state,coords,count)
    for(const el of [layer,status,byId('resolution'),byId('grid').parentElement!,byId('snap').parentElement!,action('out'),byId('zoom'),action('in'),action('fit')])put(el,footer)
    options.append(hint)
    for(const el of layout.querySelectorAll<HTMLDetailsElement>('.atlas-tools > details')){
      details.set(el,el.open)
      el.open=el===byId('workshop')||el.contains(byId('lookout'))||el===byId('sheets')||el.contains(byId('generator'))
    }
    syncTool(true);focus()
  }
  const buttonKeys=button('Keys','Keyboard shortcuts · ?',showHelp)
  const exporter=button('Export','Open private archive and public image settings',()=>jump('format'))
  const clean=button('Hide UI','Hide controls · Tab',toggle)
  function stop(){
    active=false
    root.classList.remove('atlas-studio','studio-clear')
    reset(dynamic);reset(fixed)
    action('expand').textContent='Full canvas'
    const add=top.querySelector('[data-map=new]')
    if(add)add.textContent='New world'
    options.classList.remove('studio-drawing')
    for(const el of [tools,nav,leftNav,a,b,brand,context,footer,sizes,book,help,preview,restore,clean,exporter,hint,full,buttonKeys])el.remove()
    for(const [el,open] of details)el.open=open
    details.clear()
    if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{})
  }
  stage.addEventListener('pointermove',ev=>{
    if(!active)return
    const [x,y]=point(ev.clientX,ev.clientY)
    coords.textContent='X '+x.toFixed(2)+'   Y '+y.toFixed(2)
  })
  stage.addEventListener('keydown',ev=>{
    if(!active||ev.ctrlKey||ev.altKey||ev.metaKey)return
    if(ev.key==='Tab'&&!ev.shiftKey){ev.preventDefault();toggle()}
    else if(ev.key==='?'){ev.preventDefault();showHelp()}
    else if(ev.key==='Escape')root.classList.remove('studio-clear')
    else if(ev.key.toLowerCase()==='f'){root.classList.remove('studio-clear');jump('stamps')}
  },true)
  new MutationObserver(()=>syncTool()).observe(status,{childList:true})
  new MutationObserver(()=>{
    if(active&&selected()&&!document.activeElement?.closest('[data-objects]')&&tool.value==='select'&&!layout.classList.contains('properties-off'))jump('inspector')
    syncTool()
  }).observe(byId('selection'),{childList:true})
  tool.addEventListener('change',()=>queueMicrotask(()=>syncTool()))
  const sync=()=>{
    studioOpen=root.classList.contains('atlas-wide')
    const on=studioOpen&&desktop.matches
    if(on!==active)on?start():stop()
  }
  const resize=new ResizeObserver(()=>{
    if(!root.isConnected||!root.contains(stage)){resize.disconnect();return}
    sync()
  })
  resize.observe(root)
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['class']})
  if(studioOpen&&desktop.matches)root.classList.add('atlas-wide')
  sync()
}
