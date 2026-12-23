import {brushShelf} from './brushShelf.ts'
import {textureShelf,type Shelf} from './textureShelf.ts'
import {button,grip,node,rail,shortcutHelp,type Widths} from './workspace/parts.ts'
import {toolProfile} from './workspace/toolProfile.ts'

// Whether the map covers the whole window. Kept while the app is open, so that the next map opens the same way.
let wholeWindow=false

type Editor={
  point:(x:number,y:number)=>[number,number],selected:()=>number,dirty:()=>boolean,library:Shelf,say:(text:string)=>void
}
export function enhanceWorkspace(root:HTMLElement,{point,selected,dirty,library,say}:Editor){
  if(/Android/i.test(navigator.userAgent))return
  const get=(q:string)=>root.querySelector<HTMLElement>(q)!
  const byId=(id:string)=>get('#'+id)
  const action=(id:string)=>get('[data-map="'+id+'"]')
  const layout=get('.atlas-layout'),stage=get('.atlas-stage'),top=get('.atlas-bar')
  const desk=byId('atlas-desk'),props=byId('atlas-properties'),rack=get('.atlas-docks')
  const tool=byId('tool') as HTMLSelectElement
  const options=tool.parentElement!,status=get('.atlas-status'),layer=get('.atlas-layer-readout')
  const desktop=matchMedia('(min-width: 930px)')
  const key='grimoire.studio.widths.1'
  let prefs:Widths={}
  try{const p=JSON.parse(localStorage.getItem(key)??'{}');if(p&&typeof p==='object')prefs=p}catch{}
  const savePrefs=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
  const tools=node('rail'),context=node('context'),footer=node('footer')
  const coords=node('coords','X —   Y —'),state=node('state'),count=node('count'),hint=node('hint')
  const preview=node('preview')
  // Actions that are not needed every minute share one menu, so that the map gets the room.
  const more=document.createElement('details'),menu=node('menu')
  more.className='studio-more'
  more.innerHTML='<summary>More</summary>'
  more.append(menu)
  menu.addEventListener('click',ev=>{
    if(!(ev.target as Element).closest('button'))return
    const inside=menu.contains(document.activeElement)
    more.open=false
    if(inside)more.querySelector('summary')!.focus()
  })
  more.addEventListener('focusout',ev=>{if(ev.relatedTarget&&!more.contains(ev.relatedTarget as Node))more.open=false})
  root.addEventListener('pointerdown',ev=>{if(!more.contains(ev.target as Node))more.open=false},true)
  more.addEventListener('keydown',ev=>{
    if(ev.key!=='Escape'||!more.open)return
    ev.stopPropagation();more.open=false;more.querySelector('summary')!.focus()
  })
  const nav=node('nav'),leftNav=node('nav')
  const help=shortcutHelp()
  const showHelp=()=>{if(!help.open)help.showModal()}
  const focus=()=>stage.focus({preventScroll:true})
  const toggle=()=>{root.classList.toggle('studio-clear');focus()}
  const restore=button('Show controls','Show workspace · Tab',toggle)
  restore.className='studio-restore'
  const full=button('Fullscreen','Toggle Windows fullscreen',async()=>{
    root.classList.add('atlas-wide')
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
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" '+
      'stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
    tools.append(b)
  }
  tools.setAttribute('role','group');tools.setAttribute('aria-label','Map tools')
  for(const [title,id] of [['Edit','inspector'],['Layers','sheets'],['Map','mapTitle'],['History','chronicle']])
    nav.append(button(title,'Show '+title.toLowerCase(),()=>jump(id)))
  for(const [title,id] of [['Tools','workshop'],['Stamps','stamps'],['Build','generator'],['Sites','seed']])
    leftNav.append(button(title,'Show '+title.toLowerCase(),()=>jump(id)))
  const a=grip('desk',desk,stage,prefs,savePrefs),b=grip('props',props,stage,prefs,savePrefs)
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
  const {book,draw}=textureShelf(root,library,say),brushes=brushShelf(root)
  get('#workshop .atlas-kit').after(brushes,book)
  draw()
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
    const {fields,hint:text,panel,textured,button:pressed}=toolProfile(id)
    for(const key of fields){
      const label=byId(key)?.closest('label')
      if(label)put(label,context,dynamic)
    }
    if(textured)draw()
    options.classList.toggle('studio-drawing',id!=='select')
    hint.textContent=text
    for(const b of tools.querySelectorAll<HTMLElement>('button'))
      b.setAttribute('aria-pressed',String(b.dataset.studioTool===pressed))
    if(!panel||!force&&layout.classList.contains('desk-off'))return
    // Leave the stamp library where it is scrolled if it is already open.
    if(panel!=='stamps'||!(byId(panel) as HTMLDetailsElement).open)jump(panel)
  }
  const details=new Map<HTMLDetailsElement,boolean>()
  function start(){
    active=true
    root.classList.add('atlas-studio')
    put(action('expand'),top)
    top.append(exporter)
    put(rack,top);top.append(more)
    for(const el of [action('child'),action('notes'),action('focus'),...rack.querySelectorAll<HTMLElement>('button:not([aria-controls])')])put(el,menu)
    menu.append(full,buttonKeys,clean)
    options.append(context)
    layout.prepend(tools);desk.after(a);props.before(b)
    props.prepend(nav);desk.prepend(leftNav)
    shelf.querySelector('.impressions')!.before(sizes)
    preview.hidden=true
    root.append(footer,restore,help,preview)
    footer.append(state,coords,count)
    for(const el of [layer,status,byId('resolution'),byId('grid').parentElement!,byId('snap').parentElement!,action('out'),byId('zoom'),action('in'),action('fit')])put(el,footer)
    options.append(hint)
    more.open=false
    for(const el of layout.querySelectorAll<HTMLDetailsElement>('.atlas-tools > details')){
      details.set(el,el.open)
      el.open=el===byId('workshop')||el.contains(byId('lookout'))||el===byId('sheets')||el.contains(byId('generator'))
    }
    syncTool(true)
    if(wholeWindow)focus()
  }
  // On a phone or a narrow window: one row of actions, one of drawing controls, and the map.
  const moved=new Map<HTMLElement,Comment>()
  let small=false
  function handheld(on:boolean){
    if(on===small)return
    small=on
    root.classList.toggle('atlas-hand',on)
    more.open=false
    if(!on){reset(moved);more.remove();return}
    top.append(more)
    const commands=Array.from(top.querySelectorAll<HTMLElement>(':scope>button')).filter(b=>!b.dataset.chart&&!b.dataset.map)
    for(const el of [action('wizard'),action('child'),action('notes'),action('present'),action('discard'),action('focus'),action('expand'),
      ...commands,...rack.querySelectorAll<HTMLElement>('button:not([aria-controls])'),
      byId('resolution'),byId('grid').parentElement!,byId('snap').parentElement!,byId('multi').parentElement!])put(el,menu,moved)
  }
  const buttonKeys=button('Keys','Keyboard shortcuts · ?',showHelp)
  const exporter=button('Export','Open private archive and public image settings',()=>jump('format'))
  const clean=button('Hide UI','Hide controls · Tab',toggle)
  function stop(){
    active=false
    root.classList.remove('atlas-studio','studio-clear')
    reset(dynamic);reset(fixed)
    options.classList.remove('studio-drawing')
    for(const el of [tools,nav,leftNav,a,b,context,footer,sizes,help,preview,restore,clean,exporter,hint,full,buttonKeys,more])el.remove()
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
    if(ev.key==='Tab'&&!ev.shiftKey&&wholeWindow){ev.preventDefault();toggle()}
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
    wholeWindow=root.classList.contains('atlas-wide')
    action('expand').textContent=wholeWindow?'Back to the page':'Whole window'
    if(desktop.matches===active)return
    if(active){stop();handheld(true)}
    else{handheld(false);start()}
  }
  const resize=new ResizeObserver(()=>{
    if(!root.isConnected||!root.contains(stage)){resize.disconnect();return}
    sync()
  })
  resize.observe(root)
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['class']})
  if(wholeWindow)root.classList.add('atlas-wide')
  if(!desktop.matches)handheld(true)
  sync()
}
