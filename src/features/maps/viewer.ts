// Maps on a phone: look, zoom, follow links, read what is pinned and show the table. Nothing here changes a map.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {hitShape,surface} from './canvas.ts'
import {describe} from './city/card.ts'
import type {Hit} from './city/layer.ts'
import {houseBox,type Stamp} from './city/plan.ts'
import {matchesCommand} from './commands.ts'
import {childMaps,openAtlas,wayUp,type Atlas} from './editor/atlas.ts'
import {cameras,coverWhole,dragCamera,focusOn,followRoom,glide,magnify,moveCamera,rawPoint} from './editor/camera.ts'
import {mapTree} from './editor/mapPanels.ts'
import {arrival,frameOf,headFor,placesOf,type Place} from './editor/places.ts'
import {createSession,type Host,type Session} from './editor/session.ts'
import {floorScene} from './floors.ts'
import type {Chart,Point,Shape} from './model.ts'
import {openMaps} from './open-maps.ts'
import {tableView,visible} from './table.ts'

// Kept while the app is open, so that the next map opens the same way.
let wholeWindow=false
const doubleTap=300,wobble=8

const button=(key:string,name:string,value='')=>
  `<button type="button" data-view="${key}" data-value="${e(value)}">${name}</button>`
const mapLink=(r:Row,current?:Row)=>
  `<button type="button" data-view="map" data-value="${e(r.id)}" ${r===current?'aria-current="page"':''}>${e(r.title)}</button>`
const zoomButtons=()=>button('out','−').replace('>',' aria-label="Zoom out">')+
  '<output data-zoom>100%</output>'+button('in','+').replace('>',' aria-label="Zoom in">')+button('fit','Fit')

/** Set what the camera needs to know, and draw. */
function show(ed:Session,chart:Chart,scene:Chart){
  ed.chart=chart;ed.floorView=scene
  ed.revision++;ed.culling.box=undefined
  moveCamera(ed,ed.cx,ed.cy,ed.zoom,true)
  // Without it the map still works, only a quick move may show bare paper for a moment.
  if(ed.zoom>1)coverWhole(ed).catch(()=>{})
}

/** The browser sends a click after most taps, to what is under the finger by then. That can be a button of the card that the
 *  tap has just opened. Right after a swipe it sends none, so waiting for the click would lose taps. */
function dropClick(){
  const drop=(ev:Event)=>{ev.preventDefault();ev.stopPropagation()},options={capture:true,once:true}
  const done=()=>removeEventListener('click',drop,options)
  addEventListener('click',drop,options)
  addEventListener('pointerdown',done,options)
  setTimeout(done,350)
}

/** One finger moves the map, two zoom it, a tap points at something and a double tap zooms in. */
function gestures(ed:Session,tap:(at:Point)=>void,rest=()=>{}){
  const {stage}=ed,touches=new Map<number,Point>()
  let start:Point|undefined,last=-Infinity
  const middle=([a,b]:Point,[c,d]:Point):Point=>[(a+c)/2,(b+d)/2]
  stage.onpointerdown=ev=>{
    if(ev.button)return
    stage.setPointerCapture(ev.pointerId)
    touches.set(ev.pointerId,[ev.clientX,ev.clientY])
    start=touches.size===1?[ev.clientX,ev.clientY]:undefined
  }
  stage.onpointermove=ev=>{
    const before=touches.get(ev.pointerId),now:Point=[ev.clientX,ev.clientY]
    if(!before||start&&Math.hypot(now[0]-start[0],now[1]-start[1])<wobble)return
    start=undefined
    touches.set(ev.pointerId,now)
    const other=[...touches].find(([id])=>id!==ev.pointerId)?.[1]
    if(!other)return dragCamera(ed,before,now)
    const span=(p:Point)=>Math.max(1,Math.hypot(p[0]-other[0],p[1]-other[1])),mid=middle(now,other)
    dragCamera(ed,middle(before,other),mid)
    magnify(ed,...mid,span(now)/span(before))
  }
  stage.onpointerup=stage.onpointercancel=ev=>{
    if(!touches.delete(ev.pointerId))return
    const at=start
    start=undefined
    if(at&&ev.type==='pointerup'){
      dropClick()
      if(ev.timeStamp-last<doubleTap){last=-Infinity;magnify(ed,...at,2)}
      else{last=ev.timeStamp;tap(at)}
    }
    rest()
  }
  stage.onwheel=ev=>{
    ev.preventDefault()
    glide(ed,ev.clientX,ev.clientY,Math.exp(Math.max(-1,Math.min(1,-ev.deltaY*.0025))),rest)
  }
}

/** A camera and a canvas in `root`, without any of the tools of the editor. */
function look(root:HTMLElement,atlas:Atlas,host:Host,paints=false){
  const ed=createSession(root,atlas,host),{stage}=ed
  const spare=document.createElement('input')
  const parts:Record<string,Element>={zoom:root.querySelector('[data-zoom]')!,resolution:root.querySelector('[data-scale]')??document.createElement('small')}
  ed.el=<T extends HTMLElement>(id:string)=>(parts[id]??spare) as T
  ed.tool=ed.solo=spare
  ed.overview=()=>{}
  stage.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" class="atlas-overlay"></svg>'
  ed.canvas=surface(stage,true,paints)
  followRoom(ed)
  return ed
}
function zoomAction(ed:Session,key?:string){
  if(key==='fit')moveCamera(ed,ed.chart.cols/2,ed.chart.rows/2,1)
  else if(key==='in'||key==='out')moveCamera(ed,ed.cx,ed.cy,ed.zoom*(key==='in'?1.5:1/1.5))
}

/** What the players may see, over the whole screen. With a token, only what that token sees. */
export function openTable(from:Session,token?:Shape){
  const dialog=document.createElement('dialog')
  dialog.className='atlas-presentation map-table atlas'
  dialog.setAttribute('aria-label','Player view')
  dialog.innerHTML=`<div class="atlas-stage" aria-label="Map for the players"></div>
    <div class="map-table-bar">${zoomButtons()}${button('close','Back to DM view')}</div>`
  document.body.append(dialog)
  dialog.showModal()
  const ed=look(dialog,from.atlas,from.host,from.canvas.paints),{stage}=ed
  ed.cx=from.cx;ed.cy=from.cy;ed.zoom=from.zoom
  // The whole map goes in: a mark on this floor can be private because of one on another floor.
  const chart=tableView(from.chart,token)
  show(ed,chart,chart)
  gestures(ed,([x,y])=>{
    const pulse=document.createElement('span'),box=stage.getBoundingClientRect()
    pulse.style.left=x-box.left+'px';pulse.style.top=y-box.top+'px'
    dialog.append(pulse);setTimeout(()=>pulse.remove(),1600)
  })
  dialog.onclick=ev=>{
    const key=(ev.target as Element).closest<HTMLElement>('[data-view]')?.dataset.view
    if(key==='close')dialog.close()
    else zoomAction(ed,key)
  }
  dialog.onclose=()=>dialog.remove()
}

/** What the DM reads about a mark, and where it leads. */
function card(ed:Session,s:Shape,records:Map<string,Row>,open:boolean){
  const {index}=ed.atlas,lines:string[]=[],go:string[]=[]
  const linked=index.get(s.link??''),record=records.get(s.entityId??'')??records.get(s.pinId??'')
  const line=(name:string,text?:string|number)=>{if(text!==undefined&&text!=='')lines.push(`<p><small>${name}</small> ${e(text)}</p>`)}
  if(linked)go.push(button('map','Open map · '+e(linked.title),linked.id))
  if(s.until)go.push(button('enter','Zoom into',s.id))
  if(s.destinationFloor!==undefined&&(ed.chart.floors??[0]).includes(s.destinationFloor))
    go.push(button('floor','Go to floor '+s.destinationFloor,String(s.destinationFloor)))
  if(record)go.push(button('record','Open · '+e(record.title),record.id))
  else if(s.entityId?.startsWith('monsters/'))lines.push('<p>SRD creature. Open it from Monsters.</p>')
  if(s.encounters?.trim())go.push(button('roll','Roll encounter',s.id))
  if(s.kind==='token'&&open)go.push(button('sight','What this token sees',s.id))
  line('For players',s.description);line('DM notes',s.note)
  line('Population',s.population);line('Ruler',s.ruler);line('Faction',s.faction);line('Tags',s.regionTags);line('First session',s.sessionTag)
  return `<header><strong>${e(s.label||record?.title||linked?.title||s.kind)}</strong><small>${open?'Players can see this':'DM only'}</small>
    ${button('shut','×').replace('>',' aria-label="Close">')}</header>
    ${lines.join('')}<div class="actions">${go.join('')}</div><p data-roll role="status"></p>`
}
const tells=(s:Shape)=>!!(s.link||s.entityId||s.pinId||s.label||s.note||s.description||s.until||s.encounters?.trim()||
  s.destinationFloor!==undefined||s.population!==undefined||s.kind==='token')

const wholeName=()=>wholeWindow?'Back to the page':'Whole screen'
const fullButton=()=>`<button type="button" data-view="whole" aria-label="${wholeName()}" title="${wholeName()}">⛶</button>`
const openFile='<label>Open a map or a set of maps<input data-open type="file" accept=".grimoiremap,.grimoiremaps,.zip"></label>'
const tree=(atlas:Atlas)=>mapTree(atlas,(_,map)=>mapLink(map,atlas.row))
function template(atlas:Atlas){
  const {row,chart}=atlas,above=wayUp(atlas,row).at(-2),floors=[...chart.floors??[0]].sort((a,b)=>a-b)
  return `<div class="atlas-bar">
    <details class="map-list"><summary>${e(row.title)}</summary><div class="map-drop">
      <label>Find a place<input data-find type="search" autocomplete="off"></label><div class="atlas-tree" data-found aria-live="polite" hidden></div><div class="atlas-tree">${tree(atlas)}</div>${button('record','Map notes',row.id)}${openFile}</div></details>
    ${above?button('map','↑ '+e(above.title),above.id):''}${childMaps(atlas).length===1?mapLink(childMaps(atlas)[0]):''}
    ${button('table','Player view')}${fullButton()}</div>
    <div class="atlas-bar map-camera">${zoomButtons()}
    ${floors.length>1?`<label>Floor<select data-floor>${floors.map(f=>`<option ${f===(chart.floor??0)?'selected':''}>${f}</option>`).join('')}</select></label>`:''}
    ${chart.shapes.some(s=>s.kind==='roof')?`<label><input data-roofs type="checkbox" ${chart.hideRoofs?'':'checked'}>Roofs</label>`:''}
    <small data-scale></small></div>
    <div class="map-room"><div class="atlas-stage" aria-label="Map"></div><section class="map-card" aria-live="polite" hidden></section></div>`
}

export function mount(root:HTMLElement,records:Row[],id:string,host:Host){
  const atlas=openAtlas(records,id),{row,maps,index}=atlas
  root.className='atlas map-viewer'
  const open=async(field:HTMLInputElement)=>{
    const file=field.files?.[0]
    if(!file)return
    root.inert=true
    try{
      const rows=await openMaps(file,atlas.chart.campaignId??records.find(r=>r.kind==='Campaign')?.id)
      await host.save(records.concat(rows),rows[0].id)
    }catch(reason){host.notify(String(reason))}finally{root.inert=false;field.value=''}
  }
  if(!maps.length||!atlas.readable){
    root.innerHTML=`<div class="map-empty">${maps.length?'<p>This map cannot be read. It is kept as it was.</p>'+tree(atlas):
      '<p><strong>No maps on this phone yet.</strong></p><p>Maps are made on the laptop. Bring them over with a full pack in Vault, or open a map file here.</p>'}${openFile}</div>`
    root.onclick=ev=>{
      const b=(ev.target as Element).closest<HTMLElement>('[data-view=map]')
      if(b)host.navigate(b.dataset.value!)
    }
    root.querySelector<HTMLInputElement>('[data-open]')!.onchange=ev=>{void open(ev.target as HTMLInputElement)}
    return
  }
  root.innerHTML=template(atlas)
  if(wholeWindow)root.classList.add('atlas-wide')
  const ed=look(root,atlas,host),byRecord=new Map(records.map(r=>[r.id,r])),marks=new Map(atlas.chart.shapes.map(s=>[s.id,s]))
  const info=root.querySelector<HTMLElement>('.map-card')!,list=root.querySelector<HTMLDetailsElement>('.map-list')!
  let ring:SVGElement|undefined,ringed:Shape|undefined,shown=new Set<string>()
  const last=cameras.get(row.id)
  if(last)[ed.cx,ed.cy,ed.zoom]=last
  const keep=()=>{cameras.set(row.id,[ed.cx,ed.cy,ed.zoom])}
  const change=(patch:Partial<Chart>)=>{
    select()
    const chart={...ed.chart,...patch}
    shown=new Set(visible(chart).map(s=>s.id))
    show(ed,chart,floorScene(chart,true))
  }
  // Around the symbol at any zoom, and never smaller than a finger.
  function sizeRing(){
    if(!ringed||!ring)return
    const svg=ed.stage.querySelector('svg')!,pixel=svg.viewBox.baseVal.width/Math.max(1,svg.clientWidth)
    ring.setAttribute('r',String(Math.max(20*pixel,.75*(ringed.size??1)*(ringed.detail??1))))
  }
  ed.overview=sizeRing
  const fogged=(p:Point)=>{
    const over=(kind:string)=>ed.floorView.shapes.some(s=>s.kind===kind&&hitShape(s,p))
    return over('fog')&&!over('reveal')
  }
  function select(s?:Shape,placed=false){
    ring?.remove()
    // A symbol gets a ring that a finger does not cover, an area its outline.
    const point=!placed&&s?.points.length===1&&s.points[0]
    if(s&&point){
      ring=document.createElementNS('http://www.w3.org/2000/svg','circle')
      const [cx,cy]=point
      for(const [name,value] of Object.entries({class:'map-ring',cx,cy}))ring.setAttribute(name,String(value))
      ed.stage.querySelector('svg')!.append(ring)
      ringed=s;sizeRing()
    }else ringed=undefined
    ed.selected=new Set(s&&!point&&!placed?[s.id]:[])
    ed.canvas.highlight(ed.selected)
    info.hidden=!s
    info.innerHTML=s?card(ed,s,byRecord,placed?!s.dm&&!fogged(s.points[0]):shown.has(s.id)):''
  }
  change({})
  const house=(hit?:Hit):Shape|undefined=>{
    const plan=ed.chart.city
    if(!hit||!plan)return
    const {item}=hit,{title}=describe(plan,hit),box=hit.kind==='house'?houseBox(hit.item):undefined
    ed.canvas.choose([item.id])
    return {id:item.id,kind:'house',points:[box?[(box[0]+box[2])/2,(box[1]+box[3])/2]:[(item as Stamp).x,(item as Stamp).y]],label:title,description:item.info,note:item.note,link:item.link,entityId:item.entityId,dm:item.dm}
  }
  gestures(ed,at=>{
    list.open=false
    const point=rawPoint(ed,...at),allow=({id}:Shape)=>{
      const s=marks.get(id)
      return !!s&&tells(s)&&(s.floor??0)===(ed.chart.floor??0)
    }
    // What lies exactly under the finger goes first, then what is close to it.
    ed.canvas.choose([])
    const mark=marks.get(ed.canvas.pick(point,allow)||ed.canvas.pick(point,allow,6)),place=mark?undefined:house(ed.canvas.place(point,3))
    select(mark??place,!!place)
  },keep)

  function visit(id:string){
    const mark=marks.get(id),{city}=ed.chart,frame=frameOf(ed.chart,id)
    if(!frame)return
    if(mark&&(mark.floor??0)!==(ed.chart.floor??0))actions.floor(String(mark.floor??0))
    // A town is drawn on the ground floor only.
    if(!mark&&ed.chart.floor&&(ed.chart.floors??[0]).includes(0))actions.floor('0')
    focusOn(ed,frame);keep()
    const item=city?.houses.find(h=>h.id===id),stamp=city?.stamps.find(s=>s.id===id)
    const place=mark?undefined:house(item?{kind:'house',item}:stamp&&{kind:'stamp',item:stamp})
    select(mark??place,!!place)
  }
  let places:Place[]|undefined
  function find(field:HTMLInputElement){
    const box=root.querySelector<HTMLElement>('[data-found]')!,query=field.value.trim()
    places??=placesOf(atlas)
    box.hidden=!query
    box.innerHTML=query?places.map((p,i)=>({p,i})).filter(({p})=>matchesCommand(p.name,query)).slice(0,30)
      .map(({p,i})=>button('place',e(p.name)+' · '+e(p.map.title),String(i))).join('')||'<p>No place with that name.</p>':''
  }
  const actions:Record<string,(value:string)=>void>={
    place(i){
      const {map,id}=places![+i]
      list.open=false
      if(map===row)return visit(id)
      keep();headFor(map.id,id);host.navigate(map.id)
    },
    map(id){if(index.has(id)){keep();host.navigate(id)}},
    record(id){const r=byRecord.get(id);if(r)host.show(r)},
    enter(id){focusOn(ed,marks.get(id)!);select();keep()},
    floor(floor){
      change({floor:+floor})
      root.querySelector<HTMLSelectElement>('[data-floor]')!.value=floor
    },
    roll(id){
      const outcomes=(marks.get(id)?.encounters??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean),n=Math.floor(Math.random()*outcomes.length)
      info.querySelector('[data-roll]')!.textContent='Encounter '+(n+1)+' of '+outcomes.length+' · '+outcomes[n]
    },
    table(){openTable(ed)},
    sight(id){openTable(ed,marks.get(id))},
    whole(){
      wholeWindow=root.classList.toggle('atlas-wide')
      root.querySelector('[data-view=whole]')!.setAttribute('aria-label',wholeName())
    },
    shut(){ed.canvas.choose([]);select()}
  }
  root.onclick=ev=>{
    const {view,value}=(ev.target as Element).closest<HTMLElement>('[data-view]')?.dataset??{}
    if(!view)return
    if(Object.hasOwn(actions,view))actions[view](value??'')
    else{zoomAction(ed,view);keep()}
  }
  root.oninput=ev=>{const field=ev.target as HTMLInputElement;if('find' in field.dataset)find(field)}
  const to=arrival(row.id)
  if(to)visit(to)
  root.onchange=ev=>{
    const field=ev.target as HTMLInputElement
    if('open' in field.dataset)void open(field)
    else if('floor' in field.dataset)change({floor:+field.value})
    else if('roofs' in field.dataset)change({hideRoofs:!field.checked})
  }
}
