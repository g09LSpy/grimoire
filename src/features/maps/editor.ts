import {entry,escape as e,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {generate,houses} from '../../data/maps.ts'
import {blank,chartOf,layers,levels,route,type Chart,type Shape,type Point} from './model.ts'
import {render} from './render.ts'
import {download} from './export.ts'

type Host={dirty:(v:boolean)=>void,notify:(s:string)=>void,show:(r:Row)=>void,navigate:(id:string)=>void,save:(rows:Row[],id:string)=>Promise<void>}
const uuid=()=>crypto.randomUUID()
const button=(key:string,name:string)=>`<button type="button" data-map="${key}">${name}</button>`
const options=(items:string[],value='')=>items.map(s=>`<option ${value===s?'selected':''}>${e(s)}</option>`).join('')
let clipboard:Shape[]=[]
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
    <div class="atlas-bar"><select id="tool" aria-label="Drawing tool">${options(['select','pan','ruler'])}
    ${Object.entries(layers).map(([k,v])=>`<optgroup label="${k}">${options(v.split(' '))}</optgroup>`).join('')}</select>
    ${button('undo','Undo')}${button('redo','Redo')}${button('out','−')}<output id="zoom">100%</output>${button('in','+')}
    <label><input id="grid" type="checkbox">Grid</label><label><input id="snap" type="checkbox" checked>Snap</label>
    <label><input id="multi" type="checkbox">Multi-select</label></div>
    <div class="atlas-layout"><div class="atlas-tools">
    <details open><summary>Map & scale</summary>
    <label>Name<input id="mapTitle" value="${e(row.title)}" maxlength="160"></label>
    <label>Level<select id="level">${options(levels,chart.level)}</select></label>
    <label>Parent<select id="parent">${choices(maps.filter(m=>!path(m).includes(row)),chart.parent)}</select></label>
    <label>One cell<input type="number" id="scale" min=".001" max="1000000" step="any"></label>
    <select aria-label="Units" id="unit">${options(['mi','ft','km','m'],chart.unit)}</select>
    <label>Columns<input type="number" id="cols" min="4" max="128"></label>
    <label>Rows<input type="number" id="rows" min="4" max="128"></label></details>
    <details open><summary>Cartographer</summary><select id="generator" aria-label="Generator">${options(['Continent','City','Town','Dungeon'])}</select>
    <label>Seed<input id="seed" value="Briar"></label>${button('generate','Generate')}<small> Adds to this map.</small></details>
    <details id="inspector"><summary>Selection</summary><div id="selection"></div>
    ${button('copy','Copy')}${button('paste','Paste')}${button('delete','Delete')}
    ${button('rotate','Rotate 15°')}${button('grow','Larger')}${button('shrink','Smaller')}</details>
    <details><summary>Map tree</summary><div class="atlas-tree">${tree.map(a=>`<div style="padding-left:${Math.min(5,a.length-1)*.65}rem">${go(a.at(-1)!)}</div>`).join('')}</div></details>
    <details><summary>Layers & symbols</summary>${Object.keys(layers).map(k=>`<label><input type="checkbox" checked data-layer="${k}">${k}</label>`).join('')}
    <label>Import symbol<input type="file" id="symbol" accept="image/png,image/jpeg,image/webp"></label>
    <label>Ink<input id="ink" type="color" value="#809961"></label>${button('paint','Apply colour')}</details>
    <details id="travel"><summary>Travel estimate</summary><small>Draw with the ruler. Adjust the pace and multipliers for your table.</small>
    <label>Pace (mph)<input type="number" id="pace" min=".1" step=".1" value="3"></label>
    ${['Terrain','Mount','Weather'].map(k=>`<label>${k} ×<input id="${k}" type="number" step=".1" min=".1" value="1"></label>`).join('')}
    <output id="estimate"></output></details>
    <details><summary>Export</summary><small>Public layers only. Fog is a DM reminder and will not obscure the exported map.</small>
    <select id="format" aria-label="Export format">${options(['png','svg','pdf','print','dvtt','uvtt'])}</select>${button('export','Export')}</details>
    </div><div class="atlas-stage atlas-enter"></div></div><div class="atlas-status" role="status"></div>`
  const el=<T extends HTMLElement=HTMLInputElement>(key:string)=>root.querySelector<T>('#'+key)!
  const stage=root.querySelector<HTMLElement>('.atlas-stage')!
  const status=root.querySelector<HTMLElement>('.atlas-status')!
  const tool=el('tool')
  let zoom=100,dirty=false,image='',saving=false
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
      ${button('journal','Pin journal')}${button('child','Link new child')}`:items.length+' selected'
    if(items.length){
      const panel=el<HTMLDetailsElement>('inspector')
      panel.open=true
    }
  }
  function highlight(){
    stage.querySelectorAll<SVGElement>('[data-id]').forEach(n=>{
      n.style.filter=selected.has(n.dataset.id!)?'drop-shadow(0 0 .11px #e93015)':''
    })
  }
  // Retain the mounted SVG while changing scale metadata or inspecting a mark.
  let previous:Chart|undefined,visibility=''
  // During pan, composite a single bitmap instead of repainting thousands of SVG nodes.
  // Never persist this private preview or pass it to the public export pipeline.
  let previewVersion=0
  async function panPreview(){
    const version=++previewVersion
    const svg=stage.querySelector('svg')!
    stage.querySelector('canvas')?.remove()
    svg.style.display='block'
    svg.style.touchAction=tool.value==='pan'?'auto':'none'
    if(tool.value!=='pan'||chart.shapes.length<500)return
    const src=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}))
    try{
      const image=new Image()
      image.src=src
      await image.decode()
      if(version!==previewVersion||!svg.isConnected)return
      const canvas=document.createElement('canvas')
      const ratio=Math.min(2,2048/Math.max(chart.cols*16,chart.rows*16))
      canvas.width=chart.cols*16*ratio;canvas.height=chart.rows*16*ratio
      const ctx=canvas.getContext('2d')
      if(!ctx)return
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      canvas.style.cssText='max-width:none;height:auto;will-change:transform;width:'+zoom+'%'
      svg.style.display='none'
      stage.append(canvas)
    }catch{/* Leave the interactive vector surface visible if decoding fails. */}
    finally{URL.revokeObjectURL(src)}
  }
  function paint(){
    for(const k of ['cols','rows','scale','level','unit','parent'] as const)el(k).value=String(chart[k]??'')
    el('grid').checked=chart.grid
    const mask=[...hidden].join(',')
    if(previous?.shapes!==chart.shapes||previous.grid!==chart.grid||previous.cols!==chart.cols||previous.rows!==chart.rows||visibility!==mask){
      const shapes=chart.shapes.filter(s=>!hidden.has(s.kind)&&!(hidden.has('pin')&&s.dm))
      stage.innerHTML=render({...chart,shapes})
      previous=chart;visibility=mask
    }
    const svg=stage.querySelector('svg')!
    svg.style.width=zoom+'%'
    svg.style.touchAction=tool.value==='pan'?'auto':'none'
    highlight();inspect();void panPreview()
    message(chart.level+' · '+chart.shapes.length+' marks · 1 cell = '+chart.scale+' '+chart.unit+' · Select to move, Shift to group, tap a link to descend.')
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
      await host.save(rows,destination)
      if(action==='notes')host.show(result)
      if(journal)host.show(journal)
    }finally{root.inert=false;saving=false}
  }
  function navigate(key:string){
    if(dirty)return host.notify('Save or discard map edits first.')
    host.navigate(key)
  }
  const fail=(err:unknown)=>host.notify(String(err))
  async function run(key:string){
    switch(key){
      case 'save':case 'notes':case 'child':case 'new':case 'journal':return save(key)
      case 'discard':host.dirty(false);host.navigate(row.id);return
      case 'undo':case 'redo':{
        const [from,to]=key==='undo'?[past,future]:[future,past]
        if(!from.length)return
        to.push(chart);chart=from.pop()!;selected.clear();mark();paint();return
      }
      case 'in':case 'out':
        zoom=Math.max(25,Math.min(600,zoom+(key==='in'?25:-25)))
        el('zoom').textContent=zoom+'%';stage.querySelectorAll('svg,canvas').forEach(n=>(n as SVGElement|HTMLCanvasElement).style.width=zoom+'%');return
      case 'generate':{
        const shapes=generate(el('generator').value,el('seed').value,chart.cols,chart.rows)
        add(shapes.map(s=>({...s,id:uuid()})));return
      }
      case 'export':return download(chart,el('format').value)
      case 'copy':clipboard=chosen().filter(s=>s.kind!=='party');message(clipboard.length+' copied');return
      case 'paste':if(clipboard.length)add(clipboard.map(s=>({...s,id:uuid(),pinId:undefined,link:undefined,points:s.points.map(([x,y])=>[x+1,y+1] as Point)})));return
      case 'delete':{
        const shapes=chart.shapes.filter(s=>!selected.has(s.id));selected.clear();change({shapes});return
      }
      case 'rotate':return edit(s=>({...s,angle:((s.angle||0)+15)%360}))
      case 'grow':case 'shrink':return edit(s=>({...s,size:Math.min(20,Math.max(.1,(s.size||1)*(key==='grow'?1.25:.8)))}))
      case 'paint':return edit(s=>({...s,color:el('ink').value}))
    }
  }
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b||saving)return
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
    image=canvas.toDataURL();tool.value='custom';void panPreview();message('Tap to place your symbol.')
  }
  root.onchange=ev=>{
    const field=ev.target as HTMLInputElement,k=field.id,v=field.value
    if(field.dataset.layer){
      for(const name of layers[field.dataset.layer as keyof typeof layers].split(' '))field.checked?hidden.delete(name):hidden.add(name)
      selected.clear();paint();return
    }
    switch(k){
      case 'tool':
        void panPreview()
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
      case 'target':edit(s=>({...s,link:v||undefined}));break
      case 'symbol':if(field.files?.[0])importSymbol(field.files[0]).catch(fail);break
      case 'Terrain':case 'Mount':case 'Weather':case 'pace':estimate()
    }
  }
  let trace:Point[]=[],hit='',pointer=-1
  const point=(ev:PointerEvent):Point=>{
    const svg=stage.querySelector('svg')!
    const {x,y}=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM()!.inverse())
    const step=el('snap').checked?1:100
    return [Math.round(x*step)/step,Math.round(y*step)/step]
  }
  let pan:{id:number,x:number,y:number}|undefined
  stage.onpointerdown=ev=>{
    if(tool.value==='pan'&&ev.pointerType==='mouse'&&!ev.button){
      pan={id:ev.pointerId,x:ev.clientX+stage.scrollLeft,y:ev.clientY+stage.scrollTop}
      stage.setPointerCapture(ev.pointerId);return
    }
    if(ev.button||pointer!==-1||tool.value==='pan'||!(ev.target as Element).closest('svg'))return
    hit=(ev.target as Element).closest<SVGElement>('[data-id]')?.dataset.id||''
    pointer=ev.pointerId;trace=[point(ev)]
    stage.setPointerCapture(pointer)
    const preview=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    preview.setAttribute('id','trace');preview.setAttribute('fill','none')
    preview.setAttribute('stroke','#9c351a');preview.setAttribute('stroke-width','.1')
    stage.querySelector('svg')!.append(preview)
  }
  stage.onpointermove=ev=>{
    if(pan?.id===ev.pointerId){
      stage.scrollTo(pan.x-ev.clientX,pan.y-ev.clientY);return
    }
    if(ev.pointerId!==pointer)return
    const p=point(ev),last=trace.at(-1)!
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<.08)return
    trace.push(p);el('trace').setAttribute('points',trace.join(' '))
  }
  stage.onpointercancel=()=>{pan=undefined;pointer=-1;el('trace')?.remove()}
  stage.onpointerup=ev=>{
    if(pan?.id===ev.pointerId){pan=undefined;return}
    if(pointer!==ev.pointerId)return
    pointer=-1;el('trace')?.remove()
    const kind=tool.value,p=trace[0],q=point(ev),dx=q[0]-p[0],dy=q[1]-p[1]
    if(String(q)!==String(trace.at(-1)))trace.push(q)
    if(kind==='select'){
      const group=ev.shiftKey||el('multi').checked
      const mark=chart.shapes.find(s=>s.id===hit)
      if(mark?.link&&!group&&!dx&&!dy&&children.some(m=>m.id===mark.link))return navigate(mark.link)
      if(!group&&!selected.has(hit))selected.clear()
      if(hit){
        if(group&&selected.has(hit)&&!dx&&!dy)selected.delete(hit);else selected.add(hit)
        if(dx||dy)return edit(s=>({...s,points:s.points.map(([x,y])=>[x+dx,y+dy])}))
      }
      highlight();inspect();return
    }
    if(kind==='ruler'){measured=trace.length>2&&!el('snap').checked?trace:[p,q];estimate();return}
    if(kind==='custom'&&!image)return message('Import a symbol in Layers & symbols first.')
    const free='land biome river road border street corridor label region'.split(' ').includes(kind)
    const two='room fog reveal cone sphere cube'.split(' ').includes(kind)
    if((free||two)&&trace.length===1)return message('Drag across the map to draw.')
    const points=free?trace:two?[p,q]:[p]
    const s:Shape={id:uuid(),kind,points,dm:layers.Private.split(' ').includes(kind)}
    if(kind==='label')s.label='Place'
    if(kind==='custom')s.image=image
    const extras=kind==='street'?houses(points).filter(h=>h.points.every(([x,y])=>x>=0&&y>=0&&x<=chart.cols&&y<=chart.rows)):[]
    add([s,...extras])
  }
  if(matchMedia('(max-width: 700px)').matches)root.querySelectorAll('details').forEach(d=>d.open=false)
  paint()
  if(row.fields.lines&&!row.fields.chart)message('Legacy overlay · marks are private. Unsupported symbols use pins. Original data retained.')
}
