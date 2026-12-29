// The desk for drawing a town: streets that fill themselves with houses, single houses, squares, walls, trees and names.
import {escape as e} from '../../../core/journal.ts'
import {rawPoint} from '../editor/camera.ts'
import {change} from '../editor/edits.ts'
import {uuid,type Session} from '../editor/session.ts'
import {simplify} from '../geometry.ts'
import type {Point} from '../model.ts'
import {alongStreet,fillYards,ground,scatterTrees} from './build.ts'
import {farmland,found,habitOf,styles,withLook,type Wish} from './found.ts'
import {isPainted,lights,playLight,type Light,type Painted} from './painting.ts'
import {boxOf,dice,emptyPlan,feetPerCell,houseBox,meets,roofs,treeKinds,type Box,type Plan,type Road} from './plan.ts'

const tools=[['','Look'],['street','Street'],['house','House'],['area','Ground'],['quarter','Yards'],['fields','Fields'],['trees','Trees'],['wall','Wall'],['cliff','Cliff'],['name','Name'],['again','Build again'],['clear','Clear']] as const
type Tool=typeof tools[number][0]
const hints:Record<Tool,string>={'':'Click a house to open it. Drag to move the map.',street:'Draw the street. With a building style, houses follow it.',house:'Drag along the ridge of the roof.',
  area:'Draw the outline.',quarter:'Draw round a part of the town. Yards, sheds, trees and gardens fill what is empty.',fields:'Draw round the farmland.',trees:'Paint trees where nothing stands.',
  wall:'Draw the wall. Towers space themselves. End where you began to close it.',cliff:'Draw the edge. The low side is on your right hand.',name:'Click where the name goes, or draw the line it follows.',
  again:'Click a house. Its street is built again in the chosen style. Houses with a name stay.',clear:'Paint away houses, trees and small things. Click a street, wall or square to take that away.'}
const option=(v:string|number,t:string,on=false)=>`<option value="${e(String(v))}" ${on?'selected':''}>${e(t)}</option>`
const grounds:[string,string][]=[['flagstone','Paved square'],['cobble','Cobbles'],['water','Water'],['garden','Garden'],['field','Field'],['meadow','Meadow'],['forest','Forest floor'],['dirt','Earth'],['sand','Sand'],['rock','Rock'],['snow','Snow'],['marble','Marble'],['planks','Planks'],['swamp','Marsh']]
const roofNames:Record<string,string>={gable:'Gable',hip:'Hipped',cone:'Round tower',flat:'Flat',dome:'Dome',gambrel:'Broken gable',shed:'Lean-to',spire:'Spire'}

const start=()=>`<p>Found a town on this map. You can change every street and house after that.</p>
  <label>Size<select data-w="size">${option('village','Village')}${option('town','Town',true)}${option('city','City')}</select></label>
  <label><input data-w="river" type="checkbox" checked>River</label><label><input data-w="wall" type="checkbox" checked>Wall</label>
  <label>Seed<input data-w="seed" value="${Math.floor(Math.random()*1e6)}"></label>
  <div class="actions"><button type="button" data-town="found">Found the town</button><button type="button" data-town="empty">Start with bare land</button></div>`
const switches=(name:string,key:string,list:[string,string][])=>`<div class="town-tools" role="group" aria-label="${name}"><small>${name}</small>${list.map(([k,n])=>`<button type="button" data-${key}="${k}">${n}</button>`).join('')}</div>`
const desk=()=>`${switches('Look','look',[['drawn','Drawn'],['painted','Painted']])}
  <div data-lit>${switches('Light','light',lights.map(l=>[l,l[0].toUpperCase()+l.slice(1)]))}<small>Painted towns need a graphics card. Without one, and on a phone, the town stays drawn.</small></div>
  <div class="town-tools" role="group" aria-label="Town tools">${tools.map(([k,n])=>`<button type="button" data-tool="${k}" aria-pressed="${!k}">${n}</button>`).join('')}</div>
  <small data-hint>${hints['']}</small>
  <label data-for="street house again quarter">Building style<select data-w="style">${option('','No houses')}${Object.entries(styles).map(([k,s])=>option(k,s.name,k==='market')).join('')}</select></label>
  <label data-for="street">Kind of road<select data-w="road">${[['street','Street',18],['main','Main road',26],['lane','Lane',10],['path','Path',8],['stairs','Stairs',9],['bridge','Bridge',16]].map(([k,n,w])=>option(k+' '+w,n as string)).join('')}</select></label>
  <label data-for="house">Roof<select data-w="roof">${roofs.map((k,i)=>option(i,roofNames[k])).join('')}</select></label>
  <label data-for="house">Width · feet<input data-w="wide" type="number" min="6" max="400" value="28"></label>
  <label data-for="house">Height · feet<input data-w="high" type="number" min="6" max="600" value="28"></label>
  <label data-for="area">Ground<select data-w="ground">${grounds.map(([k,n])=>option(k,n)).join('')}</select></label>
  <label data-for="trees">Trees<select data-w="tree">${option('mix','Mixed wood')}${treeKinds.map((k,i)=>option(i,k[0].toUpperCase()+k.slice(1))).join('')}</select></label>
  <label data-for="trees clear">Brush · feet<input data-w="brush" type="number" min="10" max="2000" value="120"></label>
  <label data-for="cliff">Edge<select data-w="edge">${option('rock','Rock')}${option('terrace','Built terrace')}</select></label>
  <label data-for="name">Name<input data-w="text" maxlength="200"></label>
  <label data-for="name">Kind of name<select data-w="kind">${[['district','Quarter'],['place','Place'],['street','Street'],['water','Water'],['small','Small'],['city','Town']].map(([k,n])=>option(k,n)).join('')}</select></label>`

const near=(p:Point,line:Point[],d:number)=>line.some((b,i)=>{
  if(!i)return Math.hypot(p[0]-b[0],p[1]-b[1])<d
  const a=line[i-1],u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*u+(p[1]-a[1])*v)/(u*u+v*v||1)))
  return Math.hypot(p[0]-a[0]-u*t,p[1]-a[1]-v*t)<d
})
/** The plan without the small things near a line, or without the one large thing at a point. */
export function cleared(plan:Plan,line:Point[],reach:number):Plan{
  const [l,t,r,b]=boxOf(line),box:Box=[l-reach,t-reach,r+reach,b+reach]
  const houses=plan.houses.filter(h=>{const q=houseBox(h);return !meets(q,box)||!near([(q[0]+q[2])/2,(q[1]+q[3])/2],line,reach+Math.min(q[2]-q[0],q[3]-q[1])/2)})
  const four=(list:number[])=>{const out:number[]=[];for(let i=0;i<list.length;i+=4)if(!near([list[i],list[i+1]],line,reach))out.push(...list.slice(i,i+4));return out.length===list.length?list:out}
  const kept=<T extends {x:number,y:number}>(list?:T[])=>{const out=list?.filter(o=>!near([o.x,o.y],line,reach));return out?.length===list?.length?list:out},{things,slabs}=plan.painted??{}
  const less={...things&&{things:kept(things)},...slabs&&{slabs:kept(slabs)}},painted=less.things===things&&less.slabs===slabs?plan.painted:{...plan.painted,...less}
  const next={...plan,...painted&&{painted},houses:houses.length===plan.houses.length?plan.houses:houses,trees:four(plan.trees),props:four(plan.props)}
  if(line.length>1||next.houses!==plan.houses||next.trees!==plan.trees||next.props!==plan.props||next.painted!==plan.painted)return next
  const [p]=line
  for(const key of ['names','walls','cliffs','roads'] as const){
    const list=plan[key] as {id:string,p:Point[],w?:number}[],hit=list.findLast(o=>near(p,o.p,Math.max(reach*.3,(o.w??0)/2)))
    if(hit)return {...plan,[key]:list.filter(o=>o!==hit)}
  }
  const inRing=(ring:Point[])=>{let odd=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [x,y]=ring[i],[u,v]=ring[j];if((y>p[1])!==(v>p[1])&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)odd=!odd}return odd}
  const area=plan.areas.findLast(a=>inRing(a.p))
  return area?{...plan,areas:plan.areas.filter(a=>a!==area)}:plan
}
/** A street, with houses along it in this style. */
export function withStreet(plan:Plan,road:Road,style:string,feet:number,seed:string=road.id):Plan{
  const next=withLook({...plan,roads:plan.roads.some(o=>o.id===road.id)?plan.roads:[...plan.roads,road]},style||'market')
  // Houses that stand where the street goes make room for it.
  const houses=next.houses.filter(h=>h.keep||h.from!==road.id&&!h.b.some(b=>near([b[0],b[1]],road.p,road.w/2+Math.min(b[2],b[3])/2)))
  const clean={...next,houses}
  if(!style)return clean
  const made=alongStreet(road,habitOf(style),ground(clean,feet),feet,{seed}),used=new Set(houses.map(h=>h.id))
  return {...clean,houses:[...houses,...made.map(h=>({...h,id:used.has(h.id)?uuid():h.id}))]}
}

/** A sheet on which a town of this size fills the view, for a map that is still empty. */
const sheet={village:{cols:44,rows:28,scale:45},town:{cols:56,rows:36,scale:60},city:{cols:76,rows:50,scale:75}}
/** Streets need feet. On a map in miles a town is a dot. */
const fits=(feet:number)=>feet>=8&&feet<=300

export function installTownDesk(ed:Session){
  const {stage}=ed,panel=document.createElement('details')
  panel.id='townDesk';panel.open=!!ed.chart.city||['City','Town/Village','District'].includes(ed.chart.level)&&!ed.chart.shapes.length
  ed.root.querySelector('.atlas-tools')!.prepend(panel)
  let tool:Tool='',had:boolean|undefined,line:Point[]=[],pressed=-1,ghost:SVGPolylineElement|undefined
  const field=<T extends HTMLInputElement>(k:string)=>panel.querySelector<T>('[data-w='+k+']')!,feet=()=>feetPerCell(ed.chart)
  function draw(){
    const has=!!ed.chart.city
    if(had!==has){had=has;panel.innerHTML='<summary>Drawn town</summary>'+(has?desk():start());choose('')}
    // Undo can change the look too.
    const plan=ed.chart.city
    if(!plan)return
    const look=isPainted(plan)?'painted':'drawn',light=plan.painted?.light??'day'
    panel.querySelectorAll<HTMLElement>('[data-look]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.look===look)))
    panel.querySelectorAll<HTMLElement>('[data-light]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.light===light)))
    panel.querySelector<HTMLElement>('[data-lit]')!.hidden=look==='drawn'
  }
  // Whatever other tool is chosen takes the map over from this desk.
  let pen='',space=false
  function choose(next:Tool){
    tool=next;pen=ed.tool.value
    panel.querySelectorAll<HTMLElement>('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)))
    panel.querySelectorAll<HTMLElement>('[data-for]').forEach(l=>l.hidden=!l.dataset.for!.split(' ').includes(tool))
    const hint=panel.querySelector('[data-hint]')
    if(hint)hint.textContent=hints[tool]
    stage.classList.toggle('town-drawing',!!tool)
  }
  const put=(city:Plan,label:string)=>change(ed,{city},label)
  /** Drawn keeps the painted details, so that nothing is lost by looking at the other. */
  function paint(look:string|undefined,light:Light|undefined){
    const {painted,...plan}=ed.chart.city!,{off,...rest}:Painted=painted??{}
    if(light){playLight();if((rest.light??'day')!==light)put({...plan,painted:{...rest,light}},'Light of the town: '+light);return}
    if((look==='painted')===isPainted({painted}))return
    put(look==='painted'?{...plan,painted:rest}:Object.keys(rest).length?{...plan,painted:{...rest,off:true}}:plan,look==='painted'?'Paint the town':'Draw the town')
  }
  function finish(){
    const plan=ed.chart.city,f=feet(),ft=1/f
    if(!plan||!line.length)return
    const id=uuid(),p=simplify(line,1.5*ft).map(([x,y])=>[+x.toFixed(4),+y.toFixed(4)] as Point),long=p.length>1&&Math.hypot(p.at(-1)![0]-p[0][0],p.at(-1)![1]-p[0][1])>3*ft||p.length>2,style=field('style').value
    const copy=():Plan=>({...plan,areas:plan.areas.slice(),houses:plan.houses.slice(),trees:plan.trees.slice(),props:plan.props.slice()})
    if(tool==='street'&&long){const [k,w]=field('road').value.split(' ');return put(withStreet(plan,{id,k:k as Road['k'],p,w:+w*ft},['stairs','bridge','path'].includes(k)?'':style,f),'Draw a street')}
    if(tool==='house'&&long){
      const a=line[0],b=line.at(-1)!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),w=Math.max(6,Math.min(400,+field('wide').value||28))*ft,h=Math.max(6,Math.min(600,+field('high').value||28)),next=withLook(plan,style||'market')
      return put({...next,houses:[...next.houses,{id,d:style||'market',keep:true,b:[[(a[0]+b[0])/2,(a[1]+b[1])/2,w,Math.max(6*ft,l),Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,h,+field('roof').value]]}]},'Build a house')
    }
    if(tool==='area'&&p.length>2)return put({...plan,areas:[...plan.areas,{id,k:field('ground').value as Plan['base'],p}]},'Draw ground')
    if(tool==='wall'&&long){const closed=p.length>3&&Math.hypot(p[0][0]-p.at(-1)![0],p[0][1]-p.at(-1)![1])<60*ft;return put({...plan,walls:[...plan.walls,{id,p:closed?p.slice(0,-1):p,w:12*ft,h:30,tower:140*ft,...closed?{closed}:{}}]},'Draw a wall')}
    if(tool==='cliff'&&long)return put({...plan,cliffs:[...plan.cliffs,{id,k:field('edge').value as 'rock',p,w:(field('edge').value==='rock'?34:9)*ft}]},'Draw an edge')
    if(tool==='name'){
      const t=field('text').value.trim()
      if(!t)return ed.message('Write the name first.')
      return put({...plan,names:[...plan.names,{id,t,k:field('kind').value as 'place',p:long?p:[p[0]]}]},'Name '+t)
    }
    if((tool==='quarter'||tool==='fields')&&p.length>2){
      const next=withLook(copy(),style||'market'),land=ground(next,f)
      if(tool==='quarter')fillYards(next,p,habitOf(style||'market'),land,f,id)
      else{const [l,t,r,b]=boxOf(p);farmland(next,p,Math.max(1,Math.round((r-l)*(b-t)*f*f/43560/5)),land,f,dice(id),undefined,id)}
      return put(next,tool==='quarter'?'Fill yards':'Lay out fields')
    }
    if(tool==='trees'){
      const next=copy(),land=ground(next,f),r=dice(id),size=+field('brush').value*ft/2,kind=field('tree').value,count=Math.min(400,Math.ceil((size*f)**2/420))
      for(const q of simplify(line,size))scatterTrees(next,Array.from({length:10},(_,i)=>[q[0]+Math.cos(i*.628)*size,q[1]+Math.sin(i*.628)*size] as Point),count,kind==='mix'?[0,0,1,5,2]:[+kind],land,f,r,[14,34],.6)
      return put(next,'Plant trees')
    }
    if(tool==='clear')return put(cleared(plan,line.length>1?simplify(line,ft):line,+field('brush').value*ft/2),'Clear')
    if(tool==='again'){
      const from=ed.canvas.place(p[0],1),road=from?.kind==='house'&&plan.roads.find(o=>o.id===from.item.from)
      if(!road)return ed.message('That house does not belong to a street that can be built again.')
      return put(withStreet({...plan,houses:plan.houses.filter(h=>h.keep||h.from!==road.id)},road,style,f,uuid()),'Build a street again')
    }
  }
  panel.onclick=ev=>{
    const b=(ev.target as Element).closest<HTMLElement>('button')
    if(!b)return
    ev.stopPropagation()
    if(b.dataset.tool!==undefined)return choose(b.dataset.tool as Tool)
    if(b.dataset.look||b.dataset.light)return paint(b.dataset.look,b.dataset.light as Light)
    if(b.dataset.town!=='empty'&&b.dataset.town!=='found')return
    const size=field('size').value as Wish['size'],blank=!ed.chart.shapes.length&&!ed.children.length
    if(!blank&&!fits(feet()))return ed.message('A drawn town needs a map of 8 to 300 feet to a cell. Make a new map for it, or change the scale under Map.')
    // An empty map gets a size that suits the town. One with marks keeps its own.
    const page=blank&&(b.dataset.town==='found'||!fits(feet()))?{...sheet[size],unit:'ft',grid:false}:{},next={...ed.chart,...page}
    const city=b.dataset.town==='empty'?emptyPlan():found({seed:field('seed').value||'1',size,river:field('river').checked,wall:field('wall').checked},next.cols,next.rows,feetPerCell(next))
    change(ed,{...page,city},b.dataset.town==='empty'?'Start a drawn town':'Found a town')
    draw()
  }
  panel.onchange=panel.oninput=ev=>ev.stopPropagation()
  // While a town tool is in hand, a press on the map is for this desk. The wheel, the middle button and Alt still move the map.
  stage.addEventListener('pointerdown',ev=>{
    if(tool&&pen!==ed.tool.value)choose('')
    // A second finger is for the map, and ends what the first one drew.
    if(pressed!==-1){ghost?.remove();pressed=-1;line=[];return}
    if(!tool||!ed.chart.city||ev.button||ev.altKey||space||!(ev.target as Element).closest('svg'))return
    ev.stopImmediatePropagation();ev.preventDefault()
    pressed=ev.pointerId;stage.setPointerCapture(pressed);line=[rawPoint(ed,ev.clientX,ev.clientY)]
    ghost=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    const brush=tool==='trees'||tool==='clear'
    for(const [k,v] of Object.entries({fill:['area','quarter','fields'].includes(tool)?'#e9b64a33':'none',stroke:tool==='clear'?'#b8432f':'#e9b64a','stroke-width':String(brush?+field('brush').value/feet():2.5*ed.chart.cols/ed.zoom/Math.max(200,stage.clientWidth)),'stroke-opacity':brush?'.35':'.95','stroke-linecap':'round','stroke-linejoin':'round','pointer-events':'none'}))ghost.setAttribute(k,v)
    stage.querySelector('svg')!.append(ghost);ghost.setAttribute('points',[line[0],line[0]].join(' '))
  },true)
  stage.addEventListener('pointermove',ev=>{
    if(ev.pointerId!==pressed)return
    ev.stopImmediatePropagation()
    const q=rawPoint(ed,ev.clientX,ev.clientY)
    if(tool==='house')line=[line[0],q];else line.push(q)
    ghost?.setAttribute('points',line.join(' '))
  },true)
  const stop=(ev:PointerEvent)=>{
    if(ev.pointerId!==pressed)return
    ev.stopImmediatePropagation();pressed=-1;ghost?.remove()
    if(ev.type==='pointerup')try{finish()}catch(reason){ed.fail(reason)}
    line=[]
  }
  stage.addEventListener('pointerup',stop,true);stage.addEventListener('pointercancel',stop,true)
  stage.addEventListener('keydown',ev=>{if(ev.code==='Space')space=true},true)
  stage.addEventListener('keyup',ev=>{if(ev.code==='Space')space=false},true);stage.addEventListener('blur',()=>{space=false})
  ed.root.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&tool){choose('');ev.stopImmediatePropagation()}},true)
  draw()
  return {draw}
}
