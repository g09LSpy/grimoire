// What everything in a painted town is made of: boxes, drums, rows of loose stones, colours and the frames they stand in.
import {dice} from '../plan.ts'
import {sub,type FaceStyle,type Material,Mesh} from './mesh.ts'
import type {Cover,Facing,House,Light,V3} from './town.ts'

/** From the measures of a part to a place in the town: along, across (toward its front) and up. */
export type Frame=(a:number,b:number,h:number)=>V3
export type Roll=()=>number
/** A wisp of smoke starts here. */
export type Built={mesh:Mesh,lights:Light[],smoke:{x:number,y:number,z:number,seed:number}[]}

export const covers:Record<Cover,[V3,V3][]>={
  slate:[[[.36,.44,.55],[.47,.50,.54]],[[.31,.38,.50],[.41,.46,.54]],[[.42,.48,.56],[.52,.51,.51]]],
  clay:[[[.67,.31,.22],[.74,.43,.29]],[[.70,.37,.25],[.58,.28,.21]],[[.61,.27,.20],[.70,.41,.29]]],
  shingle:[[[.50,.37,.24],[.62,.49,.34]],[[.45,.33,.23],[.56,.44,.31]],[[.56,.43,.28],[.46,.36,.27]]],
  copper:[[[.42,.60,.50],[.30,.50,.40]]],wood:[[[.52,.38,.24],[.50,.36,.22]]]}
export const stone:V3=[.74,.65,.51],plaster:V3=[.86,.79,.65],coping:V3=[.78,.71,.58],timber:V3=[.38,.26,.16],wood:V3=[.62,.45,.27],iron:V3=[.16,.16,.19]
export const cloths:[V3,V3][]=[[[.90,.84,.68],[.78,.36,.24]],[[.92,.87,.74],[.33,.46,.58]],[[.90,.83,.64],[.90,.83,.64]],[[.80,.42,.28],[.80,.42,.28]],[[.88,.84,.70],[.42,.56,.46]],[[.42,.52,.62],[.42,.52,.62]],[[.86,.70,.38],[.90,.85,.70]]]
export const washing:V3[]=[[.92,.90,.82],[.55,.66,.76],[.84,.48,.40],[.90,.78,.48],[.60,.52,.66]]
export const leaves:V3[]=[[.47,.50,.22],[.56,.54,.24],[.38,.44,.21],[.50,.47,.21]]
export const fruit:V3[]=[[.80,.32,.18],[.88,.64,.24],[.52,.60,.24],[.84,.74,.50]]
export const down:V3=[0,0,-1]

export const shade=(c:V3,t:number):V3=>[c[0]*t,c[1]*t,c[2]*t]
export const between=(r:Roll,a:number,b:number)=>a+(b-a)*r()
export const pick=<T>(r:Roll,list:readonly T[])=>list[Math.min(list.length-1,Math.floor(r()*list.length))]
export const frame=(x:number,y:number,z:number,turn=0):Frame=>{const c=Math.cos(turn),s=Math.sin(turn);return (a,b,h)=>[x+c*a-s*b,y+s*a+c*b,z+h]}
export const within=(F:Frame,x:number,y:number,turn=0):Frame=>{const c=Math.cos(turn),s=Math.sin(turn);return (a,b,h)=>F(x+c*a-s*b,y+s*a+c*b,h)}
export const way=(F:Frame,a:number,b:number,h=0)=>sub(F(a,b,h),F(0,0,0))
export const wallNumbers=(w:Facing,h:number)=>w==='wood'?[7]:[7.5,h]

export function box(m:Mesh,F:Frame,[x0,x1]:[number,number],[y0,y1]:[number,number],[z0,z1]:[number,number],material:Material,color:V3,numbers:number[]=[],top:{material?:Material,color?:V3}={}){
  m.poly([F(x0,y0,z1),F(x1,y0,z1),F(x1,y1,z1),F(x0,y1,z1)],top.material??material,top.color??color,{numbers})
  for(const [a,b,c,d,nx,ny] of [[x0,y1,x1,y1,0,1],[x1,y0,x0,y0,0,-1],[x1,y1,x1,y0,1,0],[x0,y0,x0,y1,-1,0]])
    m.poly([F(a,b,z1),F(c,d,z1),F(c,d,z0),F(a,b,z0)],material,color,{v:down,numbers},way(F,nx,ny))
}
export function disc(m:Mesh,[x,y,z]:V3,r:number,material:Material,color:V3,s:FaceStyle={}){
  m.poly(Array.from({length:14},(_,k):V3=>[x+r*Math.cos(k*Math.PI/7),y+r*Math.sin(k*Math.PI/7),z]),material,color,{origin:[x,y,z],u:[1,0,0],...s})
}
export function drum(m:Mesh,[x,y,z]:V3,r:number,h:number,material:Material,color:V3,numbers:number[]=[],foot=r,top?:[Material,V3]){
  const n=16,face=++m.face,seed=(x*31^y*17)>>>0
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n,at=(t:number,q:number,up:number):V3=>[x+q*Math.cos(t),y+q*Math.sin(t),z+up],s=r*2*Math.PI/n
    m.poly([at(a,r,h),at(b,r,h),at(b,foot,0),at(a,foot,0)],material,color,{u:sub(at(b,r,h),at(a,r,h)),v:down,uv:[[k*s,0],[(k+1)*s,0],[(k+1)*s,h],[k*s,h]],numbers,face,seed},[Math.cos((a+b)/2),Math.sin((a+b)/2),0])
  }
  disc(m,[x,y,z+h],r,top?.[0]??material,top?.[1]??color,{numbers})
}
/** Loose stones along a ridge, one after the other. */
export function ridge(m:Mesh,a:V3,b:V3,color:V3,r:Roll,wide=4.6,step=12.5){
  const d=sub(b,a),l=Math.hypot(...d),n=Math.max(1,Math.floor(l/step)),flat=Math.hypot(d[0],d[1])||1,side:V3=[d[1]/flat,-d[0]/flat,0]
  const at=(t:number,out:number,up:number):V3=>[a[0]+d[0]*t+side[0]*out,a[1]+d[1]*t+side[1]*out,a[2]+d[2]*t+up]
  for(let k=0;k<n;k++){
    const t=k/n+.5/l,e=(k+1)/n-.2/l,w=wide*between(r,.88,1.15),up=between(r,1.3,2.3),c=shade(color,between(r,.84,1.14)),off=between(r,-.7,.7),face=++m.face
    for(const s of [1,-1])m.poly([at(t,off,up),at(e,off,up),at(e,off+s*w,up-w*.62),at(t,off+s*w,up-w*.62)],'block',c,{face})
  }
}

export type Skin={cover:Cover,wall:Facing,moss:number,seed:number,color:V3,color2:V3,wallColor:V3}
export function skin(h:Pick<House,'cover'|'wall'|'moss'|'roof'>,seed:number,wallTone=1):Skin{
  const r=dice(seed),own=pick(r,covers[h.cover]),t=between(r,.92,1.08),[a,b]=h.roof?[h.roof,shade(h.roof,between(r,.84,1.14))]:own
  return {cover:h.cover,wall:h.wall,moss:h.moss,seed,color:shade(a,t),color2:b,wallColor:shade(h.wall==='plaster'?plaster:h.wall==='wood'?wood:stone,wallTone)}
}
export const roofNumbers=(s:Skin,eave:number,moss=s.moss,patch=[0,0])=>s.cover==='wood'?[6.5]:[moss,...patch,eave]

/** Points at an even distance along a line, with how far each is from the start. */
export function walk<T extends number[]>(line:T[],step:number):{at:T,from:number}[]{
  const out:{at:T,from:number}[]=[];let done=0,next=0
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])
    for(;next<=done+l&&l>0;next+=step)out.push({at:a.map((v,k)=>v+(b[k]-v)*(next-done)/l) as T,from:next})
    done+=l
  }
  return out
}
/** The flat stones on top of a wall. */
export function copings(m:Mesh,line:V3[],r:Roll,wide:number,thick:number,step:number){
  const p=walk(line,2);let i=0
  while(i<p.length-3){
    const j=Math.min(p.length-1,i+Math.max(3,Math.round(between(r,.75,1.3)*step/2))),a=p[i].at,b=p[j].at,dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);i=j
    if(l<2)continue
    const w=wide*between(r,.88,1.12),nx=-dy/l*w,ny=dx/l*w,gx=dx/l*.4,gy=dy/l*.4,c=shade(coping,between(r,.86,1.08))
    const at=(q:V3,s:number,g:number,h:number):V3=>[q[0]+nx*s+gx*g,q[1]+ny*s+gy*g,q[2]+h]
    m.poly([at(a,1,1,thick),at(b,1,-1,thick),at(b,-1,-1,thick),at(a,-1,1,thick)],'block',c)
    const s=ny>0?1:-1;m.poly([at(a,s,1,thick),at(b,s,-1,thick),at(b,s,-1,-1),at(a,s,1,-1)],'block',shade(c,.86),{v:down},[nx*s,ny*s,0])
  }
}