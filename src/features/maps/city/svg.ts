// A town as plain shapes, for small previews and for pictures that leave the app as a drawing.
import {smoothPath} from '../geometry.ts'
import {escape} from '../../../core/journal.ts'
import type {Point} from '../model.ts'
import {picture} from '../pictures.ts'
import {corners,houseBox,lookOf,roofs,type Plan} from './plan.ts'

const flat:Record<string,string>={grass:'#8a9c55',meadow:'#93a557',heath:'#8d8a48',forest:'#6d6f42',dirt:'#b39468',mud:'#76603f',sand:'#dcc48c',gravel:'#a59b88',rock:'#8f8878',cave:'#6e665d',
  snow:'#e4eaee',ice:'#a9cedb',swamp:'#66703f',cobble:'#cbbd9d',flagstone:'#d3c6a6',marble:'#ddd6c8',planks:'#9b7046',brick:'#a5634a',lava:'#c4521f',water:'#4a8ea0',sea:'#4f7a86',deep:'#346278',
  field:'#b9a05a',garden:'#7f9450',plain:'#cbb98f'}
const n=(v:number)=>String(+v.toFixed(3)),at=(p:Point[])=>p.map(([x,y])=>n(x)+','+n(y)).join('L')
const curve=(p:Point[],closed=false)=>p.length>2?smoothPath(p,closed):'M'+at(p)+(closed?'Z':'')
const safe=(c:string|undefined,or:string)=>/^#[0-9a-f]{6}$/i.test(c??'')?c!:or

/** `names` is left out for a small preview. */
export function planSvg(plan:Plan,cols:number,rows:number,feet:number,names=true){
  const out:string[]=[`<rect width="${cols}" height="${rows}" fill="${safe(plan.tint,flat[plan.base]??'#8a9c55')}"/>`],ft=1/feet
  const line=(d:string,color:string,width:number)=>out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(width)}"/>`)
  for(const a of plan.areas)out.push(`<path d="${curve(a.p,true)}" fill="${safe(a.c,flat[a.k])}" fill-opacity="${Number(a.a??1)}"/>`)
  for(const c of plan.cliffs)line(curve(c.p),'#75694f',c.w)
  for(const r of plan.roads)line(curve(r.p),'#6f5136',r.w+4*ft)
  for(const r of plan.roads)line(curve(r.p),r.k==='path'?'#c5a878':'#e0d1aa',r.w)
  // Houses of one colour share a path, so that a city stays a small drawing.
  const shade=new Map<string,string[]>()
  for(const h of plan.houses){
    const {color:roof}=lookOf(plan,h)
    for(const b of h.b){
      const color=safe(roof,'#a5523c'),round=['cone','dome','spire'].includes(roofs[b[6]])
      if(!shade.has(color))shade.set(color,[])
      shade.get(color)!.push(round?`M${n(b[0]-b[2]/2)},${n(b[1])}a${n(b[2]/2)},${n(b[2]/2)} 0 1 0 ${n(b[2])},0a${n(b[2]/2)},${n(b[2]/2)} 0 1 0 ${n(-b[2])},0`:'M'+at(corners(b))+'Z')
    }
  }
  for(const [color,d] of shade)out.push(`<path d="${d.join('')}" fill="${color}" stroke="#3a241c" stroke-width="${n(2*ft)}"/>`)
  for(const w of plan.walls){const d='M'+at(w.p)+(w.closed?'Z':'');line(d,'#4b3b30',w.w+3*ft);line(d,'#c3b495',w.w)}
  // Each picture is there once, however many landmarks show it.
  for(const id of new Set(plan.stamps.map(s=>s.art))){
    const art=picture(id)
    if(art)out.push(`<defs><image id="town-${escape(id)}" href="${art}" x="-.5" y="-.5" width="1" height="1"/></defs>`)
  }
  for(const s of plan.stamps)if(picture(s.art))out.push(`<use href="#town-${escape(s.art)}" transform="translate(${n(s.x)} ${n(s.y)}) rotate(${n(s.a??0)}) scale(${n(s.w)})"/>`)
  let crowns=''
  for(let i=0;i<plan.trees.length;i+=4){const [x,y,w]=plan.trees.slice(i,i+3),r=n(w/2);crowns+=`M${n(x-w/2)},${n(y)}a${r},${r} 0 1 0 ${n(w)},0a${r},${r} 0 1 0 ${n(-w)},0`}
  if(crowns)out.push(`<path d="${crowns}" fill="#4f6b36" stroke="none"/>`)
  if(names){
    const size=Math.max(cols,rows)/95
    const word=(t:string,x:number,y:number,k:number)=>out.push(`<text x="${n(x)}" y="${n(y)}" font-size="${n(size*k)}" stroke="#faedc8" stroke-width="${n(size*k*.2)}" paint-order="stroke" fill="#3a1f16">${escape(t)}</text>`)
    for(const h of plan.houses)if(h.name&&h.big){const b=houseBox(h);word(h.name,(b[0]+b[2])/2,b[3]+size*.9,.8)}
    for(const s of plan.stamps)if(s.name)word(s.name,s.x,s.y+s.w/2+size*.9,.8)
    for(const o of plan.names){const p=o.p[Math.floor(o.p.length/2)];word(o.t,p[0],p[1],{city:3,district:1.5,water:1.2,place:.8,street:.6,small:.6}[o.k])}
  }
  return out.join('')
}
