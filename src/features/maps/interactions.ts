import {catalogue,engraving} from './catalogue.ts'
import {stampArt} from './palette.ts'
import {propArt,props} from './furnish.ts'
import {symbol} from '../../assets/symbols.ts'
import {bounds,smoothPath} from './geometry.ts'
import type {Shape,Point,Chart} from './model.ts'

type Context={
  root:HTMLElement,stage:HTMLElement,tool:{value:string},
  point:(ev:PointerEvent)=>Point,rawPoint:(x:number,y:number)=>Point,
  pickAt:(ev:MouseEvent)=>string,chosen:()=>Shape[],selected:Set<string>,
  step:()=>number,pen:()=>number,stamp:(kind:string)=>boolean,brush:()=>boolean,
  pick:(id:string)=>void,usePen:(kind:string)=>void,
  move:(x:number,y:number)=>void,panBy:(x:number,y:number)=>void,
  run:(action:string)=>Promise<unknown>,fail:(reason:unknown)=>void,
  edit:(change:(s:Shape)=>Shape)=>void,inspect:()=>void,highlight:()=>void,
  adjust:(key:string,d:number)=>void,message:(text:string)=>void,chart:()=>Chart,
  asset:()=>string,setAsset:(id:string)=>void,image:()=>string,
  busy:()=>boolean,canPaste:()=>boolean,addPath:(points:Point[],kind:string)=>void
}

type Frame={cx:number,cy:number,rx:number,ry:number,min:number,max:number}
export function frameFor(items:Shape[]):Frame{
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,min=0,max=Infinity
  for(const s of items){
    const [x,y,a,z]=bounds(s)
    l=Math.min(l,x);r=Math.max(r,a);t=Math.min(t,y);b=Math.max(b,z)
    min=Math.max(min,.01/(s.size??1));max=Math.min(max,100/(s.size??1))
  }
  return {cx:(l+r)/2,cy:(t+b)/2,rx:(r-l)/2,ry:(b-t)/2,min,max}
}

// Render transforms already apply size and angle around each mark's first
// point. Move its pivot about the common centre, preserving its local knots.
export function transformed(s:Shape,f:Frame,angle:number,scale:number):Shape{
  const k=Math.max(f.min,Math.min(f.max,scale)),a=angle*Math.PI/180
  const dx=s.points[0][0]-f.cx,dy=s.points[0][1]-f.cy
  const u=k*(dx*Math.cos(a)-dy*Math.sin(a))-dx
  const v=k*(dx*Math.sin(a)+dy*Math.cos(a))-dy
  return {...s,points:s.points.map(([x,y])=>[x+u,y+v] as Point),
    size:Math.max(.01,Math.min(100,(s.size??1)*k)),angle:((s.angle??0)+angle)%360}
}

function illustration(kind:string,id:string,image:string){
  if(kind==='custom')return /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(image)
    ?'<image href="'+image+'" x="-.5" y="-.5" width="1" height="1"/>':''
  if(kind==='motif')return engraving(id)
  return stampArt(kind)||(props.includes(kind)?propArt(kind):symbol(kind))
}

// Reuse the same engraving for every instance of a variant in a stroke.
// Only transforms and draw order change while the pointer moves.
export function previewStamps(target:SVGGElement){
  const ns='http://www.w3.org/2000/svg'
  const defs=document.createElementNS(ns,'defs'),ids=new Map<string,string>()
  const instances:SVGUseElement[]=[]
  target.append(defs)
  target.setAttribute('color','#b56341')
  return (batch:Shape[])=>{
    for(let i=0;i<batch.length;i++){
      const {kind,asset,image,points,angle,size,detail,opacity}=batch[i]
      const key=asset??kind
      let id=ids.get(key)
      if(!id){
        id='atlas-ghost-'+ids.size
        ids.set(key,id)
        const art=document.createElementNS(ns,'g')
        art.id=id;art.innerHTML=illustration(kind,asset??'',image??'')
        defs.append(art)
      }
      if(!instances[i]){
        instances.push(document.createElementNS(ns,'use'))
        target.append(instances[i])
      }
      const use=instances[i],[x,y]=points[0]
      const transform=`translate(${x} ${y}) rotate(${angle??0}) scale(${(size??1)*(detail??1)})`
      if(use.getAttribute('transform')!==transform)use.setAttribute('transform',transform)
      if(use.getAttribute('href')!=='#'+id)use.setAttribute('href','#'+id)
      use.setAttribute('opacity',String(.25+.65*(opacity??1)))
    }
    while(instances.length>batch.length)instances.pop()!.remove()
  }
}

function menu(c:Context,ev:MouseEvent){
  const id=c.pickAt(ev),d=document.createElement('dialog')
  if(!id||!c.selected.has(id)){c.selected.clear();if(id)c.pick(id)}
  if(id)c.usePen('select')
  c.highlight();c.inspect()
  d.setAttribute('aria-label','Canvas actions')
  d.style.cssText='position:fixed;inset:auto;margin:0;width:210px;padding:5px;border:1px solid #8e7754;border-radius:6px;background:#1a1b20;box-shadow:0 12px 30px #0007;max-height:90vh;overflow:auto'
  const buttons:HTMLButtonElement[]=[]
  const item=(text:string,key:string,hint='')=>{
    const button=document.createElement('button')
    button.type='button';button.textContent=text
    button.style.cssText='display:flex;justify-content:space-between;align-items:center;text-align:left;width:100%;margin:0;padding:5px 9px;border:none;border-radius:3px;color:#f2e8d5;font:13px system-ui;min-height:30px;background:transparent'
    button.onfocus=()=>button.style.background='#55452f'
    button.onblur=()=>button.style.background='transparent'
    button.onpointerenter=()=>button.focus({preventScroll:true})
    if(hint){
      const label=document.createElement('small')
      label.style.cssText='color:#dbc397;font-size:11px';label.textContent=hint
      button.append(label)
    }
    button.onclick=()=>{
      d.close()
      c.stage.focus({preventScroll:true})
      if(!c.busy())execute(c,key)
    }
    d.append(button);buttons.push(button)
  }
  if(id){
    item('Focus selection','focus')
    item('Duplicate','duplicate','Ctrl+D')
    item('Copy','copy','Ctrl+C')
    if(c.selected.size>1)item('Group','group','Ctrl+G')
    if(c.chosen().some(s=>s.group))item('Ungroup','ungroup','Ctrl+Shift+G')
    if(c.selected.size===1&&c.chosen()[0].points.length>1)item('Edit nodes','nodes')
    item('Move to active layer','assign')
    item('Bring to front','front','Ctrl+]');item('Send to back','back','Ctrl+[')
    item('Delete','delete','Del')
  }else{
    item('Fit map','fit');item('Undo','undo','Ctrl+Z');item('Redo','redo','Ctrl+Y')
  }
  if(c.canPaste())item('Paste','paste','Ctrl+V')
  d.onkeydown=e=>{
    e.stopPropagation()
    if(!['ArrowUp','ArrowDown'].includes(e.key))return
    e.preventDefault()
    const n=buttons.length
    buttons[(buttons.indexOf(document.activeElement as HTMLButtonElement)+(e.key==='ArrowDown'?1:-1)+n)%n].focus()
  }
  d.oncontextmenu=e=>e.preventDefault()
  d.onclick=e=>{if(e.target===d)d.close()}
  d.onclose=()=>d.remove()
  c.root.append(d);d.showModal()
  d.style.left=Math.max(0,Math.min(ev.clientX,innerWidth-d.offsetWidth-5))+'px'
  d.style.top=Math.max(0,Math.min(ev.clientY,innerHeight-d.offsetHeight-5))+'px'
}

function execute(c:Context,key:string){
  if(key==='duplicate'){
    if(c.selected.size)c.run('copy').then(()=>c.run('paste')).catch(c.fail)
  }else c.run(key).catch(c.fail)
}

type Drag={mode:string,id:number,start:Point,last:Point,angle:number,scale:number}
const lines=['road','street','river','border','rampart','region','corridor','wall','land','biome']
const polygons=['region','land','biome']
export function angleSnap([x,y]:Point,[u,v]:Point):Point{
  const d=Math.hypot(u-x,v-y),step=Math.PI/12
  const a=Math.round(Math.atan2(v-y,u-x)/step)*step
  return [x+Math.cos(a)*d,y+Math.sin(a)*d]
}
const ns='http://www.w3.org/2000/svg'
export function installInteractions(c:Context){
  if(/Android/i.test(navigator.userAgent))return {refresh(){}}
  const {root,stage,tool}=c
  const svg=stage.querySelector<SVGSVGElement>('svg.atlas-overlay')!
  const field=(id:string)=>root.querySelector<HTMLInputElement>('#'+id)!
  const group=(name:string)=>{
    const g=document.createElementNS(ns,'g')
    g.setAttribute('class',name);g.setAttribute('pointer-events','none')
    svg.append(g)
    return g
  }
  const cursor=group('atlas-cursor'),transform=group('atlas-transform'),path=group('atlas-path')
  const px=()=>svg.viewBox.baseVal.width/Math.max(1,svg.getBoundingClientRect().width)
  let frame:Frame|undefined,drag:Drag|undefined,hover:PointerEvent|undefined
  let lastStamp='motif',cursorKey='',cursorImage='',holdSpace=false,rightMoved=false,raf=0
  const label=document.createElement('label')
  const plot=document.createElement('input')
  plot.id='plotPath';plot.type='checkbox'
  label.append(plot,'Click nodes')
  label.title='Click each vertex · Enter or double-click to finish · Backspace to remove a vertex'
  field('curves').closest('label')!.after(label)
  let knots:Point[]=[],draft='',source=c.chart()
  function clearDraft(){draft='';knots=[];path.replaceChildren()}
  plot.onchange=()=>{clearDraft();stage.focus({preventScroll:true})}
  function vertex(ev:PointerEvent){
    const p=c.point(ev)
    return ev.ctrlKey&&knots.length?angleSnap(knots.at(-1)!,p):p
  }
  function finish(){
    if(knots.length<(polygons.includes(draft)?3:2)){
      c.message(polygons.includes(draft)?'Place at least three vertices.':'Place at least two vertices.')
      return
    }
    const points=knots,kind=draft
    clearDraft()
    c.addPath(points,kind)
  }
  function drawDraft(){
    if(!knots.length)return
    const pts=hover&&!drag&&!holdSpace?[...knots,vertex(hover)]:knots
    const area=polygons.includes(draft),u=px()
    const d=field('curves').checked?smoothPath(pts,area):'M'+pts.join('L')+(area?'Z':'')
    const dots=knots.map(([x,y])=>'M'+x+' '+y+'h'+u*.01).join('')
    path.innerHTML=`<path d="${d}" stroke="#422b1f" stroke-width="${4*u}" fill="${area?'#f7d67a':'none'}" fill-opacity=".26"/>
      <path d="${d}" fill="none" stroke="#ffe0a2" stroke-width="${2*u}" stroke-dasharray="${5*u} ${3*u}"/>
      <path d="${dots}" stroke="#1b6172" stroke-width="${9*u}" stroke-linecap="round"/>
      <path d="${dots}" stroke="#fff4d6" stroke-width="${5*u}" stroke-linecap="round"/>`
  }
  function redraw(){
    raf=0
    drawDraft()
    const ev=hover
    if(!ev||drag||holdSpace||ev.altKey||!svg.isConnected||tool.value==='pan'||tool.value==='nodes'){
      cursor.style.display='none';return
    }
    const kind=tool.value,stamp=c.stamp(kind),brush=c.brush()||['Forests','Mountains','raiseLand','lowerLand'].includes(kind)
    const snap=!brush&&!ev.ctrlKey&&(field('snap').checked&&(!stamp||c.chart().grid)||field('magnet').checked)
    if(stamp&&svg.querySelector('#trace')||!stamp&&!brush&&(!snap||kind==='select')){
      cursor.style.display='none';return
    }
    const [x,y]=c.point(ev),size=c.pen()*Math.min(30,Math.max(.1,+field('diameter').value))
    const angle=+field('rotation').value,opacity=+field('alpha').value/100
    cursor.style.display='';cursor.setAttribute('transform','translate('+x+' '+y+')')
    const band=stamp&&field('placement').value==='Brush'?Math.max(.1,Math.min(5,+field('spread').value)):0
    const key=[kind,c.asset(),size,angle,opacity,snap,px(),field('ink').value,field('squareBrush').checked,band].join('/')
    if(cursorKey===key&&cursorImage===c.image())return
    cursorKey=key;cursorImage=c.image()
    const r=px()*8
    const guides=snap?'<path d="M-'+r+' 0H'+r+'M0 -'+r+'V'+r+'" fill="none" stroke="#52e1ef" stroke-width="'+px()*1.7+'"/>':''
    let art=''
    if(stamp){
      art='<g color="#b56341" opacity="'+(.25+.6*opacity)+'" transform="rotate('+angle+') scale('+size+')">'+illustration(kind,c.asset(),c.image())+'</g>'
      if(band)art+='<circle r="'+size*band+'" fill="none" stroke="#382d23" stroke-width="'+px()*2.5+'"/><circle r="'+size*band+'" fill="none" stroke="#fff1d2" stroke-width="'+px()*1.25+'"/>'
    }else if(brush){
      const circle=c.brush()&&field('squareBrush').checked?`<rect x="${-size/2}" y="${-size/2}" width="${size}" height="${size}" `:'<circle r="'+size/2+'" '
      art=circle+'fill="'+field('ink').value+'" fill-opacity="'+.2*opacity+'" stroke="#2b2220" stroke-width="'+px()*3+'"/>'+circle+'fill="none" stroke="#fff1d2" stroke-width="'+px()*1.5+'"/>'
    }
    cursor.innerHTML=guides+art
  }
  function queue(){if(!raf)raf=requestAnimationFrame(redraw)}
  function reset(){
    transform.removeAttribute('transform')
    transform.querySelector('[data-ghost]')?.remove()
    drag=undefined
  }
  function handles(){
    transform.replaceChildren()
    if(!frame)return
    const {cx,cy,rx,ry}=frame,u=px(),r=6*u,y=cy-ry-23*u
    transform.innerHTML=`<path d="M${cx-rx} ${cy-ry}h${rx*2}v${ry*2}h${-rx*2}ZM${cx} ${cy-ry}V${y}" stroke="#18505f" stroke-width="${u*1.5}" stroke-dasharray="${u*4} ${u*3}" fill="none"/>
      <g fill="#ffe4a3" stroke="#34261a" stroke-width="${u*1.5}" pointer-events="all">
        <circle data-transform="rotate" cx="${cx}" cy="${y}" r="${r}" cursor="grab"><title>Rotate · Shift snaps to 15°</title></circle>
        <rect data-transform="scale" x="${cx+rx-r}" y="${cy+ry-r}" width="${2*r}" height="${2*r}" cursor="nwse-resize"><title>Resize selection</title></rect>
      </g>`
  }
  function refresh(){
    reset();queue()
    if(draft&&(draft!==tool.value||source!==c.chart()))clearDraft()
    frame=undefined
    if(c.stamp(tool.value))lastStamp=tool.value
    if(tool.value==='select'&&c.selected.size){
      const items=c.chosen()
      if(items.length&&items.every(s=>!s.until&&!['light','wall','window','door'].includes(s.kind)))frame=frameFor(items)
    }
    handles()
  }
  const observer=new MutationObserver(()=>{if(!drag&&frame)handles();queue()})
  observer.observe(svg,{attributes:true,attributeFilter:['viewBox']})
  function ghost(){
    const items=c.chosen(),s=items[0]
    if(items.length!==1||!c.stamp(s.kind))return
    const [x,y]=s.points[0],k=(s.size??1)*(s.detail??1)
    transform.insertAdjacentHTML('beforeend',`<g data-ghost="" opacity=".72" color="#b56341" transform="translate(${x} ${y}) rotate(${s.angle??0}) scale(${s.flipX?-k:k} ${s.flipY?-k:k})">${illustration(s.kind,s.asset??'',s.image??'')}</g>`)
  }
  function suppress(ev:Event){ev.preventDefault();ev.stopImmediatePropagation()}
  stage.addEventListener('pointerdown',ev=>{
    if(ev.pointerType!=='mouse'||c.busy()||holdSpace||ev.altKey||drag)return
    if(ev.button===0&&plot.checked&&lines.includes(tool.value)&&svg.contains(ev.target as Node)){
      suppress(ev);stage.focus({preventScroll:true})
      draft=tool.value;source=c.chart()
      const p=vertex(ev),last=knots.at(-1)
      if(!last||Math.hypot(last[0]-p[0],last[1]-p[1])>px())knots.push(p)
      c.message(knots.length+' nodes · Enter or double-click to finish · Ctrl snaps angles · Esc cancels')
      queue();return
    }
    const action=(ev.target as SVGElement).dataset.transform
    let mode=''
    if(ev.button===2){mode='pan';rightMoved=false}
    else if(ev.button===0&&frame){
      if(action)mode=action
      else if(c.selected.has(c.pickAt(ev)))mode='move'
    }
    if(!mode)return
    if(mode!=='move'){
      suppress(ev);stage.focus({preventScroll:true});stage.setPointerCapture(ev.pointerId)
    }
    const p=mode==='move'?c.point(ev):c.rawPoint(ev.clientX,ev.clientY)
    drag={mode,id:ev.pointerId,start:p,last:p,angle:0,scale:1}
    if(mode==='pan')drag.start=[ev.clientX,ev.clientY]
    else ghost()
    queue()
  },true)
  function update(ev:PointerEvent){
    if(!drag||drag.id!==ev.pointerId)return
    const {mode,start:[x,y],last}=drag
    if(mode==='move'){
      const [a,b]=c.point(ev)
      transform.setAttribute('transform','translate('+(a-x)+' '+(b-y)+')')
      return
    }
    suppress(ev)
    const p=c.rawPoint(ev.clientX,ev.clientY)
    if(mode==='pan'){
      if(Math.hypot(ev.clientX-x,ev.clientY-y)>4)rightMoved=true
      if(rightMoved)c.panBy(last[0]-p[0],last[1]-p[1])
      return
    }
    if(!frame)return
    const {cx,cy,min,max}=frame
    if(mode==='rotate'){
      const a=(Math.atan2(p[1]-cy,p[0]-cx)-Math.atan2(y-cy,x-cx))*180/Math.PI
      drag.angle=ev.shiftKey?Math.round(a/15)*15:Math.round(a)
    }else{
      const k=Math.hypot(p[0]-cx,p[1]-cy)/Math.max(1e-10,Math.hypot(x-cx,y-cy))
      drag.scale=Math.max(min,Math.min(max,k))
    }
    transform.setAttribute('transform',`translate(${cx} ${cy}) rotate(${drag.angle}) scale(${drag.scale}) translate(${-cx} ${-cy})`)
    c.message(mode==='rotate'?'Rotate · '+drag.angle+'°':'Resize · '+Math.round(drag.scale*100)+'%')
  }
  stage.addEventListener('pointermove',ev=>{
    if(ev.pointerType!=='mouse')return
    hover=svg.contains(ev.target as Node)||ev.buttons?ev:undefined
    if(drag)update(ev)
    queue()
  },true)
  stage.addEventListener('pointerup',ev=>{
    if(!drag||drag.id!==ev.pointerId)return
    update(ev)
    const {mode,angle,scale}=drag,f=frame
    reset()
    if(mode==='pan'){
      // Chromium dispatches contextmenu on press on Linux and on release on
      // Windows. Always distinguish a click from a pan here, after the drag.
      if(!rightMoved&&!c.busy()){
        if(draft)finish()
        else menu(c,ev)
      }
      rightMoved=false
    }else if(f&&!c.busy()&&(angle!==0||scale!==1)){
      const next=new Map(c.chosen().map(s=>[s.id,transformed(s,f,angle,scale)]))
      for(const s of next.values()){
        if(s.points.some(([x,y])=>Math.abs(x)>1e5||Math.abs(y)>1e5)){
          c.message('Selection would exceed the map coordinate limit.');return
        }
      }
      c.edit(s=>next.get(s.id)??s)
    }
    queue()
  },true)
  stage.addEventListener('pointercancel',reset)
  stage.addEventListener('pointerleave',()=>{hover=undefined;queue()})
  stage.addEventListener('blur',()=>{holdSpace=false;hover=undefined;queue()})
  stage.addEventListener('contextmenu',ev=>{
    suppress(ev)
    if(ev.button!==2&&!c.busy()&&!drag)menu(c,ev)
  },true)
  stage.addEventListener('dblclick',ev=>{
    if(draft&&!c.busy()){finish();return}
    if(tool.value==='select'&&c.selected.size&&c.selected.has(c.pickAt(ev))&&!c.busy())execute(c,'focus')
  })
  stage.addEventListener('wheel',ev=>{
    if(drag){suppress(ev);return}
    if(ev.altKey&&!ev.ctrlKey&&!ev.shiftKey&&tool.value==='motif'&&!c.busy()){
      suppress(ev)
      const current=catalogue.find(s=>s.id===c.asset())
      if(current){
        const list=catalogue.filter(s=>s.family===current.family&&s.category===current.category)
        const i=(list.indexOf(current)+list.length+(ev.deltaY<0?1:-1))%list.length
        c.setAsset(list[i].id);c.message('Stamp · '+list[i].name)
      }
    }
    queue()
  },{capture:true,passive:false})
  const arrows:Record<string,Point>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
  stage.addEventListener('keydown',ev=>{
    if(ev.isComposing||ev.defaultPrevented||ev.target!==stage)return
    if(drag){
      if(ev.key==='Escape'){
        const moving=drag.mode==='move'
        reset()
        if(moving)return
      }
      suppress(ev);return
    }
    queue()
    if(ev.code==='Space'){holdSpace=true;return}
    if(c.busy())return
    const ctrl=ev.ctrlKey||ev.metaKey,key=ev.key.toLowerCase()
    if(draft&&(key==='enter'||key==='escape'||key==='backspace'||ctrl&&key==='z')){
      if(key==='enter')finish()
      else if(key==='escape'||knots.length===1){clearDraft();c.message('Path cancelled')}
      else knots.pop()
    }else if(!ctrl&&!ev.altKey&&['l','r'].includes(key)){
      plot.checked=true;c.usePen(key==='l'?'road':'region')
      c.message('Click each node · Enter to finish · Esc cancels')
    }else if(Object.hasOwn(arrows,ev.key)&&c.selected.size&&tool.value==='select'){
      const [x,y]=arrows[ev.key],d=c.step()*(ev.shiftKey?10:ev.altKey?.1:1)
      c.move(x*d,y*d)
    }else if(ctrl&&['d','[',']'].includes(key)){
      if(!ev.repeat)execute(c,key==='d'?'duplicate':key==='['?'back':'front')
    }else if(!ctrl&&!ev.altKey&&key==='o')c.usePen(lastStamp)
    else if(!ctrl&&!ev.altKey&&key==='x'&&['coast','cutout'].includes(tool.value)){
      if(!ev.repeat)c.usePen(tool.value==='coast'?'cutout':'coast')
    }else return
    suppress(ev)
  },true)
  stage.addEventListener('keyup',ev=>{if(ev.code==='Space'){holdSpace=false;queue()}})
  refresh()
  return {refresh}
}
