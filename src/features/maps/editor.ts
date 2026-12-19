import {entry,escape as e,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {generate,houses} from '../../data/maps.ts'
import {blank,chartOf,layers,levels,route,type Chart,type Shape,type Point} from './model.ts'
import {render,publicShapes} from './render.ts'
import {settlement,interior} from '../../data/settlement.ts'
import {makeIndex,simplify,bounds,worldPoints} from './geometry.ts'
import {download} from './export.ts'

type Host={dirty:(v:boolean)=>void,notify:(s:string)=>void,show:(r:Row)=>void,navigate:(id:string)=>void,save:(rows:Row[],id:string)=>Promise<void>}
const uuid=()=>crypto.randomUUID()
const button=(key:string,name:string)=>`<button type="button" data-map="${key}">${name}</button>`
const options=(items:string[],value='')=>items.map(s=>`<option ${value===s?'selected':''}>${e(s)}</option>`).join('')
let clipboard:Shape[]=[]
const cameras=new Map<string,[number,number,number]>()
export function mount(root:HTMLElement,records:Row[],id:string,host:Host){
  const maps=records.filter(r=>r.kind==='Atlas')
  const index=new Map(maps.map(r=>[r.id,r]))
  const row=index.get(id)??maps[0]??entry('Atlas','New world')
  const go=(r:Row)=>`<button data-chart="${e(r.id)}" ${r===row?'aria-current="page"':''}>${e(r.title)}</button>`
  const charts=new Map<string,Chart>()
  for(const m of maps){
    try{charts.set(m.id,chartOf(m,maps))}catch{/* Keep unreadable originals accessible in the journal. */}
  }
  if(index.has(row.id)&&!charts.has(row.id)){
    root.innerHTML='<p>Cannot edit this map safely. Original retained in journal.</p>'+maps.filter(m=>charts.has(m.id)).map(go).join('')
    root.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>host.navigate(b.dataset.chart!))
    return
  }
  let chart=charts.get(row.id)??blank()
  const path=(r:Row)=>{
    const seen=new Set<Row>()
    let next:Row|undefined=r
    while(next&&!seen.has(next)){seen.add(next);next=index.get(charts.get(next.id)?.parent??'')}
    return [...seen].reverse()
  }
  const children=maps.filter(m=>charts.get(m.id)?.parent===row.id)
  const choices=(rows:Row[],selected?:string)=>'<option value="">None</option>'+rows.map(r=>`<option value="${e(r.id)}" ${selected===r.id?'selected':''}>${e(r.title)}</option>`).join('')
  const tree=maps.map(m=>path(m)).sort((a,b)=>a.map(r=>r.title).join('/').localeCompare(b.map(r=>r.title).join('/')))
  root.className='atlas'
  root.innerHTML=`<div class="atlas-bar">${path(row).map(go).join(' › ')}
    ${button('new','New world')}${button('child','New child')}${button('notes','Map notes')}
    <button class="primary" data-map="save">Save map</button>${button('discard','Discard')}</div>
    <div class="atlas-bar"><select id="tool" aria-label="Drawing tool">${options(['select','pan','nodes','ruler','settlement','building'])}
    ${Object.entries(layers).map(([k,v])=>`<optgroup label="${k}">${options(v.split(' '))}</optgroup>`).join('')}</select>
    ${button('undo','Undo')}${button('redo','Redo')}${button('out','−')}<output id="zoom">100%</output>${button('in','+')}${button('fit','Fit')}${button('focus','Zoom to selection')}${button('expand','Full canvas')}<small id="resolution"></small>
    <label><input id="grid" type="checkbox">Grid</label><label><input id="snap" type="checkbox" checked>Snap</label>
    <label><input id="multi" type="checkbox">Multi-select</label></div>
    <div class="atlas-layout"><div class="atlas-tools">
    <details open><summary>Living atlas</summary>
    <label>Settlement style<select id="style">${options(['Citadel','Harbour','Village'])}</select></label>
    <label>Name & seed<input id="seed" value="Briar"></label>
    ${button('settle','Place settlement')}${button('inside','Add interior')}
    <small>Choose a tool, then tap the map. Zoom out to see the landmark again.</small>
    <div id="landmarks" class="atlas-tree"></div></details>
    <details open><summary>Map & scale</summary>
    <label>Name<input id="mapTitle" value="${e(row.title)}" maxlength="160"></label>
    <label>Level<select id="level">${options(levels,chart.level)}</select></label>
    <label>Parent<select id="parent">${choices(maps.filter(m=>!path(m).includes(row)),chart.parent)}</select></label>
    <label>One cell<input type="number" id="scale" min=".001" max="1000000" step="any"></label>
    <select aria-label="Units" id="unit">${options(['mi','ft','km','m'],chart.unit)}</select>
    <label>Columns<input type="number" id="cols" min="4" max="128"></label>
    <label>Rows<input type="number" id="rows" min="4" max="128"></label></details>
    <details open><summary>Cartographer</summary><select id="generator" aria-label="Generator">${options(['Continent','City','Town','Dungeon'])}</select>
    ${button('generate','Generate')}<small> Adds to this map.</small></details>
    <details open><summary>Pen & precision</summary>
      <label><input id="adaptive" type="checkbox" checked>Scale tools with zoom</label>
      <label><input id="curves" type="checkbox" checked>Smooth new paths</label>
      <label><input id="magnet" type="checkbox">Snap to nearby nodes</label>
      <label>Stroke width<input type="number" value="1" id="weight" min=".05" max="30" step=".05"></label>
      <label>Show new marks from zoom ×<input type="number" min="1" max="65536" id="minimum" placeholder="Auto"></label>
      <small>Use Nodes to drag a vertex. Select one to insert or delete a point.</small>
    </details>
    <details id="inspector"><summary>Selection</summary><div id="selection"></div>
    ${button('copy','Copy')}${button('paste','Paste')}${button('delete','Delete')}
    ${button('rotate','Rotate 15°')}${button('grow','Larger')}${button('shrink','Smaller')}</details>
    <details><summary>Map tree</summary><div class="atlas-tree">${tree.map(a=>`<div style="padding-left:${Math.min(5,a.length-1)*.65}rem">${go(a.at(-1)!)}</div>`).join('')}</div></details>
    <details><summary>Layers & symbols</summary>${Object.keys(layers).map(k=>`<label><input type="checkbox" checked data-layer="${k}">${k}</label><label><input type="checkbox" data-lock="${k}">Lock ${k}</label>`).join('')}
    <label>Import symbol<input type="file" id="symbol" accept="image/png,image/jpeg,image/webp"></label>
    <label>Ink<input id="ink" type="color" value="#809961"></label>${button('paint','Apply colour')}</details>
    <details id="travel"><summary>Travel estimate</summary><small>Draw with the ruler. Adjust the pace and multipliers for your table.</small>
    <label>Pace (mph)<input type="number" id="pace" min=".1" step=".1" value="3"></label>
    ${['Terrain','Mount','Weather'].map(k=>`<label>${k} ×<input id="${k}" type="number" step=".1" min=".1" value="1"></label>`).join('')}
    <output id="estimate"></output></details>
    <details><summary>Export</summary><small>Public layers at current detail, full map. Fog is a DM reminder and will not obscure the exported map.</small>
    <select id="format" aria-label="Export format">${options(['png','svg','pdf','print','dvtt','uvtt'])}</select>${button('export','Export')}</details>
    </div><div class="atlas-stage atlas-enter"></div></div><div class="atlas-status" role="status"></div>`
  const el=<T extends HTMLElement=HTMLInputElement>(key:string)=>root.querySelector<T>('#'+key)!
  const stage=root.querySelector<HTMLElement>('.atlas-stage')!
  const status=root.querySelector<HTMLElement>('.atlas-status')!
  const tool=el('tool')
  let dirty=false,image='',saving=false
  const selected=new Set<string>(),hidden=new Set<string>()
  const past:Chart[]=[],future:Chart[]=[]
  const chosen=()=>chart.shapes.filter(s=>selected.has(s.id))
  const message=(s:string)=>{status.textContent=(dirty?'Unsaved · ':'')+s}
  function mark(){dirty=true;host.dirty(true)}
  function inspect(){
    const items=chosen(),s=items[0]
    el('selection').innerHTML=items.length===1?`<strong>${e(s.kind)}</strong>
      <label>Label<input id="caption" value="${e(s.label??'')}"></label>
      <label>Private note<textarea id="annotation">${e(s.note??'')}</textarea></label>
      <label><input id="private" type="checkbox" ${s.dm?'checked':''}>DM only</label>
      <label>Zoom into<select id="target">${choices(children,s.link)}</select></label>
      <label>Visible from ×<input type="number" min="1" max="65536" step="any" id="threshold" value="${s.reveal||1}"></label>
      ${s.until?button('focus','Enter detail'):button('develop','Build settlement here')+button('floor','Build interior here')}
      ${s.points.length>1?button('nodes','Edit nodes')+button('insert','Insert node')+button('removeNode','Delete node')+button('curve',s.smooth?'Straighten':'Smooth')+button('applyWidth','Apply stroke width'):''}
      ${button('journal','Pin journal')}${button('child','Link new child')}`:items.length+' selected'
    if(items.length){
      const panel=el<HTMLDetailsElement>('inspector')
      panel.open=true
    }
  }
  type Box=[number,number,number,number]
  let cx=chart.cols/2,cy=chart.rows/2,zoom=1
  const locked=new Set<string>()
  let indexed:Shape[]|undefined,query:ReturnType<typeof makeIndex>,cache:Box|undefined,previous='',background='',thresholds:number[]=[]
  const view=():Box=>[cx-chart.cols/(2*zoom),cy-chart.rows/(2*zoom),cx+chart.cols/(2*zoom),cy+chart.rows/(2*zoom)]
  const step=()=>2**-Math.max(0,Math.floor(Math.log2(zoom)))
  const pen=()=>el('adaptive').checked?step():1
  const nodeMode=()=>tool.value==='nodes'
  let activeNode=-1
  function highlight(){
    stage.querySelectorAll<SVGElement>('[data-id]').forEach(n=>{
      n.classList.toggle('picked',selected.has(n.dataset.id!))
    })
    stage.querySelector('#handles')?.remove()
    if(!nodeMode()||selected.size!==1)return
    const s=chosen()[0]
    if(!s||s.points.length<2)return
    const pts=worldPoints(s),r=chart.cols/zoom*8/Math.max(150,stage.querySelector("svg")!.getBoundingClientRect().width)
    stage.querySelector('svg')!.insertAdjacentHTML('beforeend','<g id="handles" stroke-width="'+r*.24+'"><polyline points="'+pts.join(' ')+'" fill="none" stroke="#1b7180" pointer-events="none"/>'+pts.map(([x,y],i)=>'<circle data-node="'+i+'" r="'+r+'" fill="'+(activeNode===i?'#e98b39':'#fff3c9')+'" stroke="#2b4856" cx="'+x+'" cy="'+y+'"/>').join('')+'</g>')
  }
  function frame(force=false){
    if(indexed!==chart.shapes){
      indexed=chart.shapes;query=makeIndex(indexed);cache=undefined
      thresholds=[...new Set(indexed.flatMap(s=>[s.reveal||0,s.until||Infinity]))].sort((a,b)=>a-b)
      background=indexed.some(s=>s.kind==='land')?'#98b6b0':indexed.some(s=>s.kind==='room'&&!s.site)?'#9c8565':'#e7d199'
    }
    const box=view(),w=chart.cols/zoom,h=chart.rows/zoom
    const key=[chart.cols,chart.rows,chart.grid?step():0,thresholds.findIndex(z=>z>zoom),...hidden,'/',...locked].join('|')
    if(force||previous!==key||!cache||box[0]<cache[0]||box[1]<cache[1]||box[2]>cache[2]||box[3]>cache[3]){
      cache=[box[0]-w*.38,box[1]-h*.38,box[2]+w*.38,box[3]+h*.38]
      const shapes=query(cache,zoom).filter(s=>!hidden.has(s.kind)&&!(hidden.has('pin')&&s.dm))
      stage.innerHTML=render({...chart,shapes},true,background,step())
      previous=key
      if(locked.size){
        const ids=new Set(shapes.filter(s=>locked.has(s.kind)||s.dm&&locked.has('pin')).map(s=>s.id))
        stage.querySelectorAll<SVGElement>('[data-id]').forEach(n=>{if(ids.has(n.dataset.id!))n.style.pointerEvents='none'})
      }
      highlight()
    }
    const svg=stage.querySelector('svg')!
    svg.style.width='min(100cqw, '+(100*chart.cols/chart.rows)+'cqh)'
    svg.setAttribute('viewBox',[box[0],box[1],w,h].join(' '))
    svg.style.cursor=tool.value==='pan'?'grab':'crosshair'
    el('zoom').textContent=(zoom>=100?Math.round(zoom)+'×':Math.round(zoom*100)+'%')
    el('resolution').textContent='Grid · '+Number((chart.scale*step()).toPrecision(4))+' '+chart.unit
    if(nodeMode()&&stage.querySelector('#handles'))highlight()
  }
  let raf=0
  function camera(x:number,y:number,z:number,now=false){
    zoom=Math.max(1,Math.min(65536,z))
    const clamp=(n:number,size:number)=>Math.max(size/zoom/2,Math.min(size-size/zoom/2,n))
    cx=clamp(x,chart.cols);cy=clamp(y,chart.rows)
    if(now){cancelAnimationFrame(raf);raf=0;frame()}
    else if(!raf)raf=requestAnimationFrame(()=>{raf=0;frame()})
  }
  const rawPoint=(x:number,y:number):Point=>{
    const b=stage.querySelector('svg')!.getBoundingClientRect()
    return [cx+(x-b.left-b.width/2)*chart.cols/(zoom*b.width),cy+(y-b.top-b.height/2)*chart.rows/(zoom*b.height)]
  }
  function magnify(x:number,y:number,factor:number){
    const [u,v]=rawPoint(x,y),z=Math.min(65536,Math.max(1,zoom*factor))
    camera(u+(cx-u)*zoom/z,v+(cy-v)*zoom/z,z)
  }
  stage.onwheel=ev=>{
    ev.preventDefault()
    if(pointer!==-1)return
    magnify(ev.clientX,ev.clientY,Math.exp(Math.max(-1,Math.min(1,-ev.deltaY*(ev.deltaMode?0.04:.0025)))))
  }
  function focus(s:Shape){
    const [x,y]=s.points[0]
    if(s.until)return camera(x,y,Math.min(65536,s.until*3.3),true)
    const b=bounds(s)
    camera((b[0]+b[2])/2,(b[1]+b[3])/2,Math.max(s.reveal||1,Math.min(chart.cols/(b[2]-b[0]),chart.rows/(b[3]-b[1]))*.7),true)
  }
  function paint(){
    for(const k of ['cols','rows','scale','level','unit','parent'] as const)el(k).value=String(chart[k]??'')
    el('grid').checked=chart.grid
    camera(cx,cy,zoom,true)
    highlight();inspect()
    const sites=chart.shapes.filter(s=>s.until)
    el('landmarks').innerHTML=sites.map(s=>'<button data-site="'+e(s.id)+'">'+e(s.label||s.kind)+' · '+Math.round(s.until!*3.3)+'×</button>').join('')||'<small>Place a settlement or add detail to a selected mark.</small>'
    message(chart.level+' · '+chart.shapes.length+' marks · Wheel or pinch to zoom · Middle drag to pan · Fit to return')
  }
  function change(patch:Partial<Chart>){
    past.push(chart);if(past.length>50)past.shift()
    future.length=0;chart={...chart,...patch};mark();paint()
  }
  function edit(fn:(s:Shape)=>Shape){
    if(selected.size)change({shapes:chart.shapes.map(s=>selected.has(s.id)?fn(s):s)})
  }
  function add(items:Shape[]){
    selected.clear()
    if(items.length===1)selected.add(items[0].id)
    const rest=items.some(s=>s.kind==='party')?chart.shapes.filter(s=>s.kind!=='party'):chart.shapes
    change({shapes:rest.concat(items)})
  }
  async function save(action:string){
    const title=el('mapTitle').value.trim()
    if(!title)throw Error('Name this map first.')
    let rows=records.slice(),destination=row.id,updated=chart
    const insert=(r:Row)=>{
      const i=rows.findIndex(x=>x.id===r.id)
      if(i<0)rows.push(r);else rows[i]=r
    }
    const selectedMark=chosen().length===1?chosen()[0]:undefined
    if(action==='new'&&!maps.length)action='save'
    const attach=(patch:Partial<Shape>)=>{
      if(selectedMark)updated={...updated,shapes:updated.shapes.map(s=>s===selectedMark?{...s,...patch}:s)}
    }
    let journal:Row|undefined
    if(action==='child'||action==='new'){
      const child=action==='child'
      const level=child?levels[Math.min(levels.indexOf(chart.level)+1,levels.length-1)]:levels[0]
      const next=entry('Atlas',child&&selectedMark?.label||'New '+level,'',{chart:blank(level,child?row.id:undefined)})
      insert(next);destination=next.id
      if(child)attach({link:next.id})
    }
    if(action==='journal'&&selectedMark){
      journal=rows.find(r=>r.kind==='Pins'&&r.id===selectedMark.pinId)
      if(!journal){
        journal=entry('Pins',selectedMark.label||title+' · '+selectedMark.kind,selectedMark.note||'')
        insert(journal);attach({pinId:journal.id})
      }
    }
    const fields={...row.fields,chart:updated}
    const result=index.has(row.id)?revise(row,{title,fields}):{...row,title,fields}
    chartOf(result,maps)
    const changed=dirty||updated!==chart||!index.has(row.id)
    if(changed)insert(result)
    else if(rows.length===records.length){
      if(action==='notes')host.show(row)
      else if(journal)host.show(journal)
      else host.notify('Atlas saved')
      return
    }
    const marker=updated.shapes.find(s=>s.kind==='party')
    const campaign=rows.find(r=>r.kind==='Campaign')
    const prior=charts.get(row.id)?.shapes.find(s=>s.kind==='party')
    const moved=prior?.label!==marker?.label||JSON.stringify(prior?.points)!==JSON.stringify(marker?.points)
    if(marker&&(moved||title!==row.title&&campaign?.fields.partyMap===row.id)){
      const location=title+(marker.label?' · '+marker.label:'')
      const patch={...campaign?.fields,Location:location,partyMap:row.id}
      insert(campaign?revise(campaign,{fields:patch}):entry('Campaign','Campaign','',patch))
      for(const m of maps){
        const c=charts.get(m.id)
        if(m!==row&&c?.shapes.some(s=>s.kind==='party'))insert(revise(m,{fields:{...m.fields,chart:{...c,shapes:c.shapes.filter(s=>s.kind!=='party')}}}))
      }
    }else if(prior&&!marker&&campaign?.fields.partyMap===row.id){
      insert(revise(campaign,{fields:{...campaign.fields,Location:'',partyMap:''}}))
    }
    saving=true;root.inert=true
    try{
      cameras.set(row.id,[cx,cy,zoom]);await host.save(rows,destination)
      if(action==='notes')host.show(result)
      if(journal)host.show(journal)
    }finally{root.inert=false;saving=false}
  }
  function navigate(key:string){
    if(dirty)return host.notify('Save or discard map edits first.')
    host.navigate(key)
  }
  const fail=(err:unknown)=>host.notify(String(err))
  function develop(center:Point,inside:boolean,base?:Shape){
    const seed=el('seed').value.trim()||'Briar'
    if(base?.until){focus(base);return}
    const size=base?(base.detail||1)*(base.size||1):pen()
    const detail=size/(inside?30:24)
    if(detail<.00002)return message('This is the finest detail level.')
    const until=Math.max((base?.reveal||1)*1.1,.24/detail)
    const anchor:Shape={...(base||{id:uuid(),kind:inside?'roof':'city',points:[center],label:seed,detail:size,reveal:Math.max(1,.2/size)}),until}
    const items=inside?interior(seed):settlement(seed,el('style').value)
    const transform=(p:Point):Point=>[center[0]+p[0]*detail,center[1]+p[1]*detail]
    const children=items.map(s=>({...s,points:s.points.map(transform),id:uuid(),site:anchor.id,detail,reveal:until,dm:anchor.dm||s.dm}))
    const shapes=base?chart.shapes.map(s=>s===base?anchor:s):[...chart.shapes,anchor]
    selected.clear();tool.value='select';change({shapes:shapes.concat(children)})
    focus(anchor);message('Detail added · '+items.length+' editable marks. Zoom out for the overview.')
  }
  function family(){
    const ids=new Set(selected)
    for(const s of chart.shapes)if(s.site&&ids.has(s.site))ids.add(s.id)
    return ids
  }
  function move(dx:number,dy:number){
    const ids=family()
    change({shapes:chart.shapes.map(s=>ids.has(s.id)?{...s,points:s.points.map(([x,y])=>[x+dx,y+dy] as Point)}:s)})
  }
  async function run(key:string){
    switch(key){
      case 'save':case 'notes':case 'child':case 'new':case 'journal':return save(key)
      case 'discard':host.dirty(false);host.navigate(row.id);return
      case 'undo':case 'redo':{
        const [from,to]=key==='undo'?[past,future]:[future,past]
        if(!from.length)return
        to.push(chart);chart=from.pop()!;selected.clear();mark();paint();return
      }
      case 'fit':return camera(chart.cols/2,chart.rows/2,1,true)
      case 'in':case 'out':return camera(cx,cy,zoom*(key==='in'?1.5:1/1.5),true)
      case 'expand':root.classList.toggle('atlas-wide');return
      case 'focus':if(chosen()[0])focus(chosen()[0]);else message('Select a mark first.');return
      case 'settle':case 'inside':tool.value=key==='inside'?'building':'settlement';message('Tap the map to place '+tool.value+'.');return
      case 'develop':case 'floor':{
        const s=chosen()[0]
        if(s&&s.points.length===1)return develop(s.points[0],key==='floor',s)
        return message('Choose a single symbol for this action.')
      }
      case 'curve':return edit(s=>({...s,smooth:!s.smooth}))
      case 'applyWidth':return edit(s=>({...s,weight:Math.max(.05,Math.min(30,+el('weight').value||1))}))
      case 'nodes':tool.value='nodes';activeNode=-1;highlight();return
      case 'insert':case 'removeNode':{
        const s=chosen()[0]
        if(!s||activeNode<0||!s.points[activeNode])return message('Select a node first.')
        const points=[...s.points],i=Math.min(activeNode,points.length-2)
        if(key==='insert'){
          const [x,y]=points[i],[u,v]=points[i+1]
          points.splice(i+1,0,[(x+u)/2,(y+v)/2]);activeNode=i+1
        }else if(points.length>2){points.splice(activeNode,1);activeNode=-1}
        else return message('Keep at least two nodes.')
        return edit(s=>({...s,points}))
      }
      case 'generate':{
        const shapes=generate(el('generator').value,el('seed').value,chart.cols,chart.rows)
        add(shapes.map(s=>({...s,id:uuid()})));return
      }
      case 'export':return download({...chart,shapes:publicShapes(chart.shapes).filter(s=>zoom>=(s.reveal||0)&&zoom<(s.until||Infinity))},el('format').value)
      case 'copy':{const ids=family();clipboard=chart.shapes.filter(s=>ids.has(s.id)&&s.kind!=='party');message(clipboard.length+' copied');return}
      case 'paste':{
        const ids=new Map(clipboard.map(s=>[s.id,uuid()]))
        if(clipboard.length)add(clipboard.map(s=>({...s,id:ids.get(s.id)!,site:ids.get(s.site||''),pinId:undefined,link:undefined,points:s.points.map(([x,y])=>[x+step(),y+step()] as Point)})))
        return
      }
      case 'delete':{
        const ids=family()
        if(ids.size>selected.size&&!confirm('Delete this landmark and all its detail?'))return
        const shapes=chart.shapes.filter(s=>!ids.has(s.id));selected.clear();change({shapes});return
      }
      case 'rotate':return edit(s=>({...s,angle:((s.angle||0)+15)%360}))
      case 'grow':case 'shrink':return edit(s=>({...s,size:Math.min(20,Math.max(.1,(s.size||1)*(key==='grow'?1.25:.8)))}))
      case 'paint':return edit(s=>({...s,color:el('ink').value}))
    }
  }
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b||saving)return
    if(b.dataset.site){const s=chart.shapes.find(s=>s.id===b.dataset.site);if(s)focus(s);return}
    if(b.dataset.chart)navigate(b.dataset.chart)
    if(b.dataset.map)run(b.dataset.map).catch(fail)
  }
  root.oninput=ev=>{
    if((ev.target as HTMLElement).id==='mapTitle'){
      mark();message('Editing map name')
      root.querySelectorAll('[data-chart][aria-current]').forEach(n=>n.textContent=el('mapTitle').value)
    }
  }
  let measured:Point[]=[]
  function estimate(){
    const {distance,hours}=route(measured,chart,+el('pace').value,+el('Terrain').value*+el('Mount').value*+el('Weather').value)
    const text=Number.isFinite(hours)&&hours>=0?`${distance.toFixed(2)} ${chart.unit} · ${(hours*60).toFixed(1)} min (${hours.toFixed(2)} h)`:'Enter positive speeds.'
    el('estimate').textContent=text;message(text)
  }
  async function importSymbol(file:File){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4000000)throw Error('Choose a PNG, JPEG or WebP under 4 MB.')
    const bitmap=await createImageBitmap(file)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    canvas.getContext('2d')!.drawImage(bitmap,0,0,128,128);bitmap.close()
    image=canvas.toDataURL();tool.value='custom';highlight();message('Tap to place your symbol.')
  }
  root.onchange=ev=>{
    const field=ev.target as HTMLInputElement,k=field.id,v=field.value
    if(field.dataset.lock){
      for(const name of layers[field.dataset.lock as keyof typeof layers].split(' '))field.checked?locked.add(name):locked.delete(name)
      selected.clear();paint();return
    }
    if(field.dataset.layer){
      for(const name of layers[field.dataset.layer as keyof typeof layers].split(' '))field.checked?hidden.delete(name):hidden.add(name)
      selected.clear();paint();return
    }
    switch(k){
      case 'tool':
        highlight()
        if(v==='ruler')el<HTMLDetailsElement>('travel').open=true
        message('select pan'.split(' ').includes(v)?'Drag to '+v:'Tap for symbols, drag for shapes and paths.');break
      case 'level':{const {scale,unit}=blank(v);change({level:v,scale,unit});break}
      case 'unit':change({unit:v});break
      case 'parent':change({parent:v||undefined});break
      case 'cols':case 'rows':case 'scale':if(v&&field.validity.valid)change({[k]:+v});else paint();break
      case 'grid':change({grid:field.checked});break
      case 'caption':edit(s=>({...s,label:v}));break
      case 'annotation':edit(s=>({...s,note:v}));break
      case 'private':edit(s=>({...s,dm:field.checked}));break
      case 'threshold':if(v&&field.validity.valid)edit(s=>({...s,reveal:+v}));break
      case 'target':edit(s=>({...s,link:v||undefined}));break
      case 'symbol':if(field.files?.[0])importSymbol(field.files[0]).catch(fail);break
      case 'Terrain':case 'Mount':case 'Weather':case 'pace':estimate()
    }
  }
  let trace:Point[]=[],hit='',pointer=-1
  const point=(ev:PointerEvent):Point=>{
    const [x,y]=rawPoint(ev.clientX,ev.clientY)
    if(el('magnet').checked){
      let best=chart.cols/zoom/80,target:Point|undefined
      for(const s of query([x-best,y-best,x+best,y+best],zoom)){
        if(hidden.has(s.kind)||selected.has(s.id))continue
        for(const p of worldPoints(s)){
          const d=Math.hypot(x-p[0],y-p[1])
          if(d<best){best=d;target=p}
        }
      }
      if(target)return target
    }
    const grid=el('snap').checked?step():step()/1000
    return [Math.round(x/grid)*grid,Math.round(y/grid)*grid]
  }
  let pan:{id:number,x:number,y:number}|undefined,dragNode=-1
  const touches=new Map<number,Point>()
  let pinch=0
  const span=()=>{const [a,b]=[...touches.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
  stage.onpointerdown=ev=>{
    if(ev.button>1)return
    stage.setPointerCapture(ev.pointerId)
    if(ev.pointerType==='touch'){
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size>=2){pointer=-1;pan=undefined;pinch=span();el('trace')?.remove();return}
    }
    if(tool.value==='pan'||ev.button===1||ev.altKey){
      pan={id:ev.pointerId,x:ev.clientX,y:ev.clientY};return
    }
    if(pointer!==-1||!(ev.target as Element).closest('svg'))return
    dragNode=Number((ev.target as SVGElement).dataset.node??-1)
    hit=(ev.target as Element).closest<SVGElement>('[data-id]')?.dataset.id||''
    pointer=ev.pointerId;trace=[point(ev)]
    const preview=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    preview.setAttribute('id','trace');preview.setAttribute('fill','none')
    preview.setAttribute('stroke','#9c351a');preview.setAttribute('stroke-width',String(.1/zoom))
    stage.querySelector('svg')!.append(preview)
  }
  stage.onpointermove=ev=>{
    if(touches.has(ev.pointerId)){
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size>=2){
        const [a,b]=[...touches.values()],next=span()
        if(pinch&&next)magnify((a[0]+b[0])/2,(a[1]+b[1])/2,next/pinch)
        pinch=next;return
      }
    }
    if(pan?.id===ev.pointerId){
      const [x,y]=rawPoint(pan.x,pan.y),[u,v]=rawPoint(ev.clientX,ev.clientY)
      camera(cx+x-u,cy+y-v,zoom);pan.x=ev.clientX;pan.y=ev.clientY;return
    }
    if(ev.pointerId!==pointer)return
    const p=point(ev),last=trace.at(-1)!
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<.08/zoom)return
    if(dragNode>=0){
      const handle=stage.querySelector('[data-node="'+dragNode+'"]')
      handle?.setAttribute('cx',String(p[0]));handle?.setAttribute('cy',String(p[1]))
    }
    trace.push(p);el('trace')?.setAttribute('points',trace.join(' '))
  }
  stage.onpointercancel=ev=>{touches.delete(ev.pointerId);pan=undefined;pointer=-1;el('trace')?.remove();highlight()}
  stage.onpointerup=ev=>{
    touches.delete(ev.pointerId)
    if(pan?.id===ev.pointerId){pan=undefined;return}
    if(pointer!==ev.pointerId)return
    pointer=-1;el('trace')?.remove()
    const kind=tool.value,p=trace[0],q=point(ev),dx=q[0]-p[0],dy=q[1]-p[1]
    if(String(q)!==String(trace.at(-1)))trace.push(q)
    if(kind==='settlement')return develop(p,false)
    if(kind==='building'){
      const base=chart.shapes.find(s=>s.id===hit&&s.points.length===1&&
        ['house','roof','tower','temple','stall','ship','shrine','ruin','gate','custom'].includes(s.kind))
      return develop(base?.points[0]??p,true,base)
    }
    if(nodeMode()){
      if(dragNode>=0&&selected.size===1){
        activeNode=dragNode
        if(!dx&&!dy){highlight();return}
        return edit(s=>{
          const pts=worldPoints(s);pts[dragNode]=q
          return {...s,points:pts,size:1,angle:0}
        })
      }
      selected.clear();activeNode=-1;if(hit)selected.add(hit);highlight();inspect();return
    }
    if(kind==='select'){
      const group=ev.shiftKey||el('multi').checked
      const mark=chart.shapes.find(s=>s.id===hit)
      if(mark?.link&&!group&&!dx&&!dy&&children.some(m=>m.id===mark.link))return navigate(mark.link)
      if(!group&&!selected.has(hit))selected.clear()
      if(hit){
        if(group&&selected.has(hit)&&!dx&&!dy)selected.delete(hit);else selected.add(hit)
        if(dx||dy)return move(dx,dy)
      }
      highlight();inspect();return
    }
    if(kind==='ruler'){measured=trace.length>2&&!el('snap').checked?trace:[p,q];estimate();return}
    if(kind==='custom'&&!image)return message('Import a symbol in Layers & symbols first.')
    const free='land biome river road border street rampart corridor label region'.split(' ').includes(kind)
    const two='room fog reveal cone sphere cube'.split(' ').includes(kind)
    if((free||two)&&trace.length===1)return message('Drag across the map to draw.')
    const points=free?simplify(trace,.05/zoom):two?[p,q]:[p]
    const detail=pen(),reveal=Math.max(1,Math.min(65536,+el('minimum').value||.25/detail))
    const s:Shape={id:uuid(),kind,points,detail,reveal,weight:Math.max(.05,Math.min(30,+el('weight').value||1)),smooth:free&&el('curves').checked,dm:layers.Private.split(' ').includes(kind)}
    if(kind==='label')s.label='Place'
    if(kind==='custom')s.image=image
    const extras=kind==='street'?houses(points.map(([x,y])=>[x/detail,y/detail])).map(h=>({...h,kind:'roof',detail,reveal,points:h.points.map(([x,y])=>[x*detail,y*detail] as Point)})).filter(h=>h.points.every(([x,y])=>x>=0&&y>=0&&x<=chart.cols&&y<=chart.rows)):[]
    add([s,...extras])
  }
  if(matchMedia('(max-width: 700px)').matches)root.querySelectorAll('details').forEach(d=>d.open=false)
  const last=cameras.get(row.id);if(last)[cx,cy,zoom]=last
  paint()
  if(row.fields.lines&&!row.fields.chart)message('Legacy overlay · marks are private. Unsupported symbols use pins. Original data retained.')
}
