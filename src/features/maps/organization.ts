import type {Chart,Point,Shape} from './model.ts'
import {worldPoints} from './geometry.ts'

export function connectPaths(scene:Chart,items:Shape[]){
  const [a,b]=items
  if(items.length!==2||!['road','river','wall','border','rampart','corridor'].includes(a.kind)||a.kind!==b.kind||
    a.floor!==b.floor||a.layer!==b.layer||a.site!==b.site||a.group!==b.group||!!a.dm!==!!b.dm||
    b.label||b.note||b.link||b.pinId||b.entityId||b.description||b.encounters||b.sessionTag||b.ruler||b.faction||b.regionTags||b.population!==undefined||b.tokenSize||b.batch!==a.batch||b.destinationFloor!==undefined||scene.shapes.some(s=>s.site===b.id))
    throw Error('Select two matching lines on one layer. Keep links, notes and labels on separate marks.')
  const p=worldPoints(a),q=worldPoints(b)
  const distance=(x:Point,y:Point)=>Math.hypot(x[0]-y[0],x[1]-y[1])
  const ends=[0,p.length-1].flatMap(i=>[0,q.length-1].map(j=>({i,j,d:distance(p[i],q[j])}))).sort((x,y)=>x.d-y.d)[0]
  if(!ends.i)p.reverse()
  if(ends.j)q.reverse()
  if(!ends.d)q.shift()
  return scene.shapes.filter(s=>s!==b).map(s=>s===a?{...a,points:p.concat(q),size:1,angle:0}:s)
}

export function organize(root:HTMLElement,scene:()=>Chart,current:()=>string,set:(id:string)=>void,
  reorder:(sheets:Chart['sheets'])=>void,select:(s:Shape,extend:boolean)=>void,disabled:(s:Shape)=>boolean){
  const host=root.querySelector('#sheets')!
  const panel=document.createElement('details')
  panel.innerHTML=`<summary>Objects & stacking</summary>
    <div data-stack style="display:grid;max-height:9rem;overflow:auto"></div>
    <label>Search active layer<input type="search" placeholder="Label, stamp or kind"></label>
    <small>Drag layers to reorder. Ctrl-click to extend selection.</small>
    <div data-objects style="display:grid;max-height:13rem;overflow:auto"></div>
    <div><button type="button">Previous</button> <output></output> <button type="button">Next</button></div>`
  host.after(panel)
  const input=panel.querySelector('input')!,list=panel.querySelector('[data-objects]')!,stack=panel.querySelector('[data-stack]')!
  const [prev,next]=Array.from(panel.querySelectorAll('button'))
  let page=0,source=''
  function draw(){
    if(!panel.open)return
    const c=scene(),sheets=c.sheets??[],needle=input.value.trim().toLowerCase()
    const matches=c.shapes.filter(s=>(s.floor??0)===(c.floor??0)&&(s.layer??'')===current()&&
      (!needle||[s.kind,s.asset,s.label].join(' ').toLowerCase().includes(needle))).reverse()
    const pages=Math.max(1,Math.ceil(matches.length/40))
    page=Math.max(0,Math.min(pages-1,page))
    prev.disabled=!page;next.disabled=page+1>=pages
    panel.querySelector('output')!.textContent=(page+1)+'/'+pages+' · '+matches.length
    stack.replaceChildren(...[...sheets].reverse().map(l=>{
      const b=document.createElement('button')
      b.type='button';b.draggable=true;b.textContent='⠿ '+l.name+(l.locked?' · Locked':'')+(l.hidden?' · Hidden':'')
      b.setAttribute('aria-pressed',String(l.id===current()))
      b.onclick=()=>set(l.id)
      b.ondragstart=ev=>{source=l.id;ev.dataTransfer?.setData('application/x-atlas-layer',source)}
      b.ondragend=()=>{source=''}
      b.ondragover=ev=>{if(source)ev.preventDefault()}
      b.ondrop=ev=>{
        ev.preventDefault();ev.stopPropagation()
        const from=sheets.findIndex(s=>s.id===source)
        if(from<0||source===l.id)return
        const order=sheets.slice()
        order.splice(sheets.indexOf(l),0,...order.splice(from,1))
        source='';reorder(order)
      }
      return b
    }))
    list.replaceChildren(...matches.slice(page*40,page*40+40).map(s=>{
      const b=document.createElement('button')
      b.type='button';b.textContent=(s.label||s.asset||s.kind)+' · '+s.points[0].map(Math.round).join(', ')
      b.style.cssText='text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'
      b.disabled=disabled(s);b.onclick=ev=>select(s,ev.ctrlKey||ev.shiftKey)
      return b
    }))
  }
  input.oninput=()=>{page=0;draw()}
  prev.onclick=()=>{page--;draw()};next.onclick=()=>{page++;draw()}
  panel.ontoggle=draw
  return draw
}
