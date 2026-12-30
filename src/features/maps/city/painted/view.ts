// The painted look for one open map: a painter of its own, the town that it holds, and what a click in the picture meets.
// It comes in with the first painted town, so that maps without one do not carry it.
import {type Box,type House as Drawn,type Plan} from '../plan.ts'
import type {Light} from '../painting.ts'
import type {Point} from '../../model.ts'
import {FACE_WORDS,LEAN,type Mesh} from './mesh.ts'
import {buildTown} from './shapes.ts'
import {TownPainter} from './painter.ts'
import type {Built} from './solids.ts'
import type {Town} from './town.ts'
import {lift,mostHouses,relief,townOf,UNITS,type Relief} from './survey.ts'

/** The faces of a town as one sees them, to find what lies under a point. Places are in units of the painter. */
export function sights(m:Mesh,land:Relief){
  const at=new Float32Array(m.faces.n/FACE_WORDS*3),f=m.faces.f,index=m.index,cell=128,cells=new Map<string,number[]>()
  for(let i=0,k=0;k<m.faces.n;k+=FACE_WORDS){at[i++]=f[k];at[i++]=f[k+1]-LEAN*f[k+2];at[i++]=f[k+2]}
  const parts=m.parts.filter(p=>p.of!==undefined&&p.faces[1]>p.faces[0])
  parts.forEach(({box:[l,t,r,b]},i)=>{for(let y=Math.floor(t/cell);y<=Math.floor(b/cell);y++)for(let x=Math.floor(l/cell);x<=Math.floor(r/cell);x++){const k=x+'/'+y,list=cells.get(k);if(list)list.push(i);else cells.set(k,[i])}})
  /** Whose wall or roof is the nearest to the eye at this place in the picture. What nobody owns does not count, but the
   *  ground does: it can hide what stands behind a hill. */
  return (x:number,y:number):string|undefined=>{
    let best=lift(land,x,y)[2]-6,owner:string|undefined
    for(const i of cells.get(Math.floor(x/cell)+'/'+Math.floor(y/cell))??[]){
      const {box:[l,t,r,b],faces:[from,to],of}=parts[i]
      if(x<l||x>r||y<t||y>b)continue
      for(let k=from;k<to;k+=3){
        const a=index[k]*3,p=index[k+1]*3,q=index[k+2]*3,ux=at[p]-at[a],uy=at[p+1]-at[a+1],vx=at[q]-at[a],vy=at[q+1]-at[a+1],area=ux*vy-uy*vx
        if(!area)continue
        const px=x-at[a],py=y-at[a+1],s=(px*vy-py*vx)/area,e=(ux*py-uy*px)/area
        if(s<0||e<0||s+e>1)continue
        // Along one line of sight, what is higher is nearer.
        const z=at[a+2]+s*(at[p+2]-at[a+2])+e*(at[q+2]-at[a+2])
        if(z>best){best=z;owner=of}
      }
    }
    return owner
  }
}

/** Two plans that look the same when painted: a name or a note does not change a house. */
export function alike(a:Plan,b:Plan){
  if((['base','looks','areas','cliffs','roads','walls','trees','props'] as const).some(k=>a[k]!==b[k])||a.houses.length!==b.houses.length)return false
  if(a.painted?.land!==b.painted?.land||a.painted?.things!==b.painted?.things||a.painted?.slabs!==b.painted?.slabs)return false
  return a.houses.every((h,i)=>{const o=b.houses[i];return h===o||h.id===o.id&&h.b===o.b&&h.d===o.d&&h.c===o.c&&h.paint===o.paint})
}

const slow=/swiftshader|llvmpipe|software|basic render/i
/** `changed` is called when the painter falls out, and again when it is back. Throws where a town cannot be painted. */
export function openView(changed:()=>void){
  const canvas=document.createElement('canvas')
  let painter:TownPainter|undefined,plan:Plan|undefined,unit=1,size='',find:((x:number,y:number)=>string|undefined)|undefined,houses=new Map<string,Drawn>()
  // A town made while the shaders were still being compiled.
  let early:{plan:Plan,size:string,town:Town,built:Built,find:ReturnType<typeof sights>}|undefined
  const make=(next:Plan,feet:number,cols:number,rows:number)=>{
    const size=[feet,cols,rows].join();if(early?.plan===next&&early.size===size)return early
    const town=townOf(next,feet,cols,rows),built=buildTown(town);return early={plan:next,size,town,built,find:sights(built.mesh,relief(town.ground))}
  }
  const start=()=>{
    painter=new TownPainter(canvas)
    const gl=painter.gl,info=gl.getExtension('WEBGL_debug_renderer_info')
    if(info&&slow.test(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))){painter.free();throw Error('No graphics card')}
  }
  start()
  const lost=(ev:Event)=>{ev.preventDefault();painter=plan=find=early=undefined;changed()},back=()=>{try{start()}catch{painter=undefined}changed()}
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',back)
  return {
    /** Whether this plan can be painted now. While the shaders are being compiled the answer is `wait`. */
    state:(next:Plan,light:Light):'ready'|'wait'|'no'=>!painter||next.houses.length>mostHouses?'no':painter.warm(light)?'ready':'wait',
    /** Makes a town ahead of `load`, which needs the shaders too. */
    prepare(next:Plan,feet:number,cols:number,rows:number){if(!plan)make(next,feet,cols,rows)},
    /** Takes in a plan. Says whether anything looks different. */
    load(next:Plan,feet:number,cols:number,rows:number):boolean{
      const now=[feet,cols,rows].join()
      if(plan&&size===now&&alike(plan,next)){plan=next;houses=new Map(next.houses.map(h=>[h.id,h]));return false}
      plan=next;size=now;unit=feet*UNITS;houses=new Map(next.houses.map(h=>[h.id,h]))
      const {town,built,find:see}=make(next,feet,cols,rows);early=undefined
      painter!.load(town,built);find=see;built.mesh.shed()
      return true
    },
    paint(x:CanvasRenderingContext2D,box:Box,pixels:number,style:Light){
      painter!.paint({x:box[0]*unit,y:box[1]*unit,width:pixels,height:pixels,scale:pixels/(box[2]-box[0])/unit,style});x.drawImage(canvas,0,0)
    },
    /** The house whose wall or roof one sees there. */
    pick([x,y]:Point,slack:number):Drawn|undefined{
      const at=(u:number,v:number)=>{const of=find?.((x+u)*unit,(y+v)*unit);return of===undefined?undefined:houses.get(of)}
      const hit=at(0,0);if(hit||!slack)return hit
      for(let k=0;k<8;k++){const near=at(Math.cos(k*Math.PI/4)*slack,Math.sin(k*Math.PI/4)*slack);if(near)return near}
    },
    get live(){return !!painter&&!!plan},
    free(){canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',back);painter?.free();painter=plan=find=early=undefined;houses.clear()}
  }
}
export type View=ReturnType<typeof openView>
