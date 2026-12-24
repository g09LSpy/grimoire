import type {Point,Shape} from './model.ts'
import {strokeOutline} from './shore.ts'

// The marks a brush can leave. Every tip is drawn as plain paths from the stroke itself and a seed, so a stroke
// looks the same at any zoom, in any tile and in an export.
export type Tip={id:string,name:string,hint:string,cuts?:boolean,land?:boolean,only?:string[]}
export const tips:Tip[]=[
  {id:'shore',name:'Coast',hint:'Land with bays and points, light and ripples in the sea',land:true,only:['coast','cutout']},
  {id:'round',name:'Round',hint:'A clean, even line',cuts:true,land:true},
  {id:'square',name:'Square',hint:'Straight edges for floors and walls',cuts:true,land:true},
  {id:'soft',name:'Airbrush',hint:'Fades out to nothing at the edge',cuts:true},
  {id:'rough',name:'Rough edge',hint:'A broken, natural edge for ground and coasts',cuts:true,land:true},
  {id:'wash',name:'Watercolour',hint:'See-through colour with a darker wet edge'},
  {id:'nib',name:'Ink pen',hint:'Thick and thin like a broad pen'},
  {id:'bristle',name:'Dry brush',hint:'Separate hairs that run out of paint'},
  {id:'chalk',name:'Chalk',hint:'Grainy, with the paper showing through',cuts:true},
  {id:'spray',name:'Spray',hint:'Fine dots, dense in the middle',cuts:true},
  {id:'hatch',name:'Hatching',hint:'Slanted pen lines, for shade and cliffs'},
  {id:'leaves',name:'Leaves',hint:'Scattered leaves in three shades'},
  {id:'pebbles',name:'Pebbles',hint:'Scattered stones with a little shade'}
]
const known=new Map(tips.map(t=>[t.id,t]))
/** The tip that this kind of stroke can use. Land and erasers take only those that make sense for them. */
export function tipFor(id:string,kind:string){
  const tip=known.get(id)
  if(!tip||id==='round'||kind==='erase'&&!tip.cuts||['coast','cutout'].includes(kind)&&!tip.land||tip.only&&!tip.only.includes(kind))return undefined
  return id
}

const f=(n:number)=>Number(n.toFixed(3))
function dice(seed:string){
  let state=2166136261
  for(const c of seed)state=Math.imul(state^c.charCodeAt(0),16777619)
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
}
type Step={x:number,y:number,nx:number,ny:number,at:number}
/** Even steps along the stroke with the direction across it. A tap gives one step. */
function walk(points:Point[],gap:number,limit:number):Step[]{
  let total=0
  for(let i=1;i<points.length;i++)total+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
  if(!total)return [{x:points[0][0],y:points[0][1],nx:0,ny:1,at:0}]
  const n=Math.max(1,Math.min(limit,Math.ceil(total/gap))),out:Step[]=[]
  let i=1,before=0
  for(let k=0;k<=n;k++){
    const at=total*k/n
    let length=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
    while(i<points.length-1&&before+length<at){
      before+=length;i++
      length=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
    }
    const [x,y]=points[i-1],[u,v]=points[i],t=length?Math.min(1,(at-before)/length):0,d=length||1
    out.push({x:x+(u-x)*t,y:y+(v-y)*t,nx:-(v-y)/d,ny:(u-x)/d,at})
  }
  return out
}
// A wavering number between -1 and 1 along the stroke, with a new value every `wave` units.
function waver(rand:()=>number,wave:number){
  const values:number[]=[]
  const value=(i:number)=>{while(values.length<=i)values.push(rand()*2-1);return values[i]}
  return (at:number)=>{
    const p=Math.max(0,at/wave),i=Math.floor(p),t=p-i,e=t*t*(3-2*t)
    return value(i)*(1-e)+value(i+1)*e
  }
}
/** The outline of a stroke with an uneven edge. */
function outline(points:Point[],w:number,rand:()=>number,amount:number,wave:number){
  const steps=walk(points,Math.max(w*.1,1e-6),420),r=w/2
  const a=waver(rand,wave),b=waver(rand,wave),fine=waver(rand,wave*.31)
  const side=(sign:number,noise:(at:number)=>number)=>steps.map(p=>{
    const d=r*(1+amount*(noise(p.at)*.7+fine(p.at*1.7+(sign>0?0:91*wave))*.5))
    return [p.x+sign*p.nx*d,p.y+sign*p.ny*d] as Point
  })
  const cap=(p:Step,start:number,noise:(at:number)=>number)=>Array.from({length:9},(_,i)=>{
    const t=start+(i+1)*Math.PI/10,d=r*(1+amount*noise((i+3)*wave*.6)*.8)
    return [p.x+Math.cos(t)*d,p.y+Math.sin(t)*d] as Point
  })
  const first=steps[0],last=steps.at(-1)!,angle=(p:Step)=>Math.atan2(p.ny,p.nx)
  const ring=[...side(1,a),...cap(last,angle(last),b).reverse().map(([x,y])=>[2*last.x-x,2*last.y-y] as Point),
    ...side(-1,b).reverse(),...cap(first,angle(first),a).reverse()]
  return 'M'+ring.map(([x,y])=>f(x)+' '+f(y)).join('L')+'Z'
}
const line=(points:Point[])=>points.length===1?`M${points[0]}h0`:'M'+points.join('L')

function hatchPattern(id:string,ink:string,w:number){
  const gap=f(w/7)
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${gap}" height="${gap*9}" patternTransform="rotate(38)">
    <path d="M${gap/2} 0V${gap*9}" fill="none" stroke="${ink}" stroke-width="${f(gap*.3)}" stroke-linecap="butt" stroke-dasharray="${f(gap*8.3)} ${f(gap*.7)}"/></pattern>`
}
function chalkPattern(id:string,ink:string,w:number){
  const rand=dice('chalk'),size=f(w*1.3)
  // Flecks that cross an edge of the tile are drawn again on the other side, so that no seam shows.
  let flecks=''
  for(let i=0;i<520;i++){
    const x=rand()*100,y=rand()*100,r=1.1+rand()*2.7,h=r*(.4+rand()*.7),skew=rand()*2-1
    for(const dx of x<6?[0,100]:x>94?[0,-100]:[0])for(const dy of y<6?[0,100]:y>94?[0,-100]:[0])
      flecks+=`M${f(x+dx-r)} ${f(y+dy)}l${f(r+skew)} ${f(-h)} ${f(r)} ${f(h*.8)} ${f(-r*.8)} ${f(h*.9)}Z`
  }
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${size}" height="${size}" viewBox="0 0 100 100"><path d="${flecks}" fill="${ink}"/></pattern>`
}

/** The stroke in its own tip. `ink` is a colour or a texture; `cut` marks an eraser, which has no shading. */
export function tipStroke(s:Shape,ink:string,w:number,defs:Map<string,string>,cut=false):string{
  const key=ink+'|'+w+'|'+cut
  let known=drawn.get(s)
  if(known?.key!==key){
    const own=new Map<string,string>()
    known={key,art:leave(s,ink,w,own,cut),own}
    drawn.set(s,known)
  }
  for(const [id,def] of known.own)defs.set(id,def)
  return known.art
}
// Every tile of the canvas asks for the strokes it shows. A mark is replaced when it changes, so it can carry its drawing.
const drawn=new WeakMap<Shape,{key:string,art:string,own:Map<string,string>}>()
function leave(s:Shape,ink:string,w:number,defs:Map<string,string>,cut:boolean):string{
  const p=s.points,rand=dice(s.id),seedKey=ink.replace(/[^a-z0-9]/gi,'')
  const path=(d:string,extra:string)=>`<path d="${d}" ${extra}/>`
  const stroke=(paint:string,width:number,extra='')=>path(line(p),`fill="none" stroke="${paint}" stroke-width="${f(width)}" ${extra}`)
  switch(s.tip){
    case 'shore':
      return path(strokeOutline(s),`fill="${ink}"`+(cut?'':` stroke="#33301a" stroke-width="${f(Math.min(.05,w*.05))}"`))
    case 'soft':{
      // Thin layers add up to a smooth falloff. A blur would have to be computed for every tile.
      let out=''
      for(let i=0;i<14;i++)out+=stroke(ink,w*(1.12-i*.075),`opacity="${f(.055+i*.017)}"`)
      return out
    }
    case 'rough':
      return stroke(ink,w*.8)+path(outline(p,w*.98,rand,.2,w*.34),`fill="${ink}"`)
    case 'wash':{
      const edge=outline(p,w*.94,dice(s.id+'edge'),.1,w*.8)
      return '<g opacity=".78">'+stroke(ink,w*.76,'opacity=".6"')+
        path(outline(p,w*.96,rand,.16,w*.9),`fill="${ink}" opacity=".5"`)+
        path(outline(p,w*.8,rand,.2,w*.7),`fill="${ink}" opacity=".4"`)+
        path(edge,`fill="none" stroke="${ink}" stroke-width="${f(w*.05)}" opacity=".7"`)+
        path(edge,`fill="none" stroke="#2c1d12" stroke-width="${f(w*.028)}" opacity=".34"`)+'</g>'
    }
    case 'nib':{
      const nx=w*.46*Math.cos(-.7),ny=w*.46*Math.sin(-.7)
      let d=''
      const steps=walk(p,w*.12,900)
      if(steps.length===1){const {x,y}=steps[0];steps.push({...steps[0],x:x+w*.12,y:y+w*.12})}
      for(let i=1;i<steps.length;i++){
        const a=steps[i-1],b=steps[i],turn=(b.x-a.x)*ny-(b.y-a.y)*nx>0?1:-1
        // Every piece runs the same way round, so that overlapping pieces never cancel out.
        const ux=nx*turn,uy=ny*turn
        d+=`M${f(a.x+ux)} ${f(a.y+uy)}L${f(b.x+ux)} ${f(b.y+uy)} ${f(b.x-ux)} ${f(b.y-uy)} ${f(a.x-ux)} ${f(a.y-uy)}Z`
      }
      return path(d,`fill="${ink}" stroke="${ink}" stroke-width="${f(w*.07)}"`)
    }
    case 'bristle':{
      const steps=walk(p,w*.16,360),hairs=15
      if(steps.length===1){
        const one=steps[0]
        steps[0]={...one,x:one.x-w*.3};steps.push({...one,x:one.x+w*.3})
      }
      let out=stroke(ink,w*.42,'opacity=".3"')
      for(let i=0;i<hairs;i++){
        const off=((i+.5)/hairs-.5)*w*.96+(rand()-.5)*w*.05,drift=waver(rand,w*1.4)
        const d='M'+steps.map(q=>{const o=off+drift(q.at)*w*.035;return f(q.x+q.nx*o)+' '+f(q.y+q.ny*o)}).join('L')
        const edge=Math.abs(off)/w*2,run=w*(1.6+rand()*3.4)*(1.15-edge*.6),gap=w*(.08+rand()*.7)*(.35+edge)
        out+=path(d,`fill="none" stroke="${ink}" stroke-width="${f(w*(.045+rand()*.05))}" opacity="${f(.55+rand()*.45)}" stroke-dasharray="${f(run)} ${f(gap)} ${f(run*.45)} ${f(gap*.6)}" stroke-dashoffset="${f(i%3?rand()*run:0)}"`)
      }
      return out
    }
    case 'chalk':{
      const id='chalk-'+seedKey+'-'+f(w)
      if(!defs.has(id))defs.set(id,chalkPattern(id,ink,w))
      return stroke(ink,w*.6,'opacity=".28"')+path(outline(p,w*.95,rand,.12,w*.16),`fill="url(#${id})"`)+
        stroke(`url(#${id})`,w*.7)
    }
    case 'spray':{
      const steps=walk(p,w*.22,160),per=Math.max(4,Math.min(40,Math.round(1100/steps.length))),sizes=['','','']
      for(const q of steps)for(let i=0;i<per;i++){
        const t=rand()*Math.PI*2,r=w*.54*Math.pow(rand(),.8)
        sizes[i%3]+=`M${f(q.x+Math.cos(t)*r)} ${f(q.y+Math.sin(t)*r)}h0`
      }
      return sizes.map((d,i)=>path(d,`fill="none" stroke="${ink}" stroke-width="${f(w*[.018,.03,.046][i])}"`)).join('')
    }
    case 'hatch':{
      const id='hatch-'+seedKey+'-'+f(w)
      if(!defs.has(id))defs.set(id,hatchPattern(id,ink,w))
      return path(outline(p,w*.96,rand,.16,w*.2),`fill="url(#${id})"`)+stroke(`url(#${id})`,w*.72)
    }
    case 'leaves':case 'pebbles':{
      const leaf=s.tip==='leaves',steps=walk(p,w*.3,90),per=Math.max(2,Math.min(leaf?15:11,Math.round(280/steps.length)))
      const shades=['','',''],under:string[]=[]
      for(const q of steps)for(let i=0;i<per;i++){
        const t=rand()*Math.PI*2,r=w*.47*Math.sqrt(rand()),x=q.x+Math.cos(t)*r,y=q.y+Math.sin(t)*r
        const size=w*(leaf?.05+rand()*.045:.025+rand()*.05),a=rand()*Math.PI*2,c=Math.cos(a)*size,d=Math.sin(a)*size
        if(leaf)shades[i%3]+=`M${f(x-c)} ${f(y-d)}Q${f(x-d*.75)} ${f(y+c*.75)} ${f(x+c)} ${f(y+d)}Q${f(x+d*.75)} ${f(y-c*.75)} ${f(x-c)} ${f(y-d)}Z`
        else{
          const k=.62+rand()*.3,blob=(dx:number,dy:number)=>`M${f(x-c+dx)} ${f(y-d+dy)}C${f(x-c-d*k+dx)} ${f(y-d+c*k+dy)} ${f(x+c-d*k+dx)} ${f(y+d+c*k+dy)} ${f(x+c+dx)} ${f(y+d+dy)}S${f(x-c+d*k+dx)} ${f(y-d-c*k+dy)} ${f(x-c+dx)} ${f(y-d+dy)}Z`
          shades[i%3]+=blob(0,0);under.push(blob(size*.22,size*.3))
        }
      }
      const tone=cut?['','']:['#fff2cc','#20150c']
      return (under.length&&!cut?path(under.join(''),'fill="#20150c" opacity=".4"'):'')+shades.map((d,i)=>path(d,`fill="${ink}"`)+
        (i&&tone[0]?path(d,`fill="${tone[i-1]}" opacity=".26"`):'')).join('')
    }
  }
  return ''
}
