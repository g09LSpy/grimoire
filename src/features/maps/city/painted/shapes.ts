// Turns a town into faces: roofs with dormers and chimneys, walls with windows, terraces, stairs and what stands in the street.
import {dice} from '../plan.ts'
import {FLAT,LEAN,LIGHT,Mesh,sub,type FaceStyle,type Material} from './mesh.ts'
import {groundAt,type Bay,type Cover,type Facing,type Ground,type House,type Light,type Slab,type Stair,type Thing,type Tower,type Town,type Treads,type V3,type WallLine} from './town.ts'

/** From the measures of a part to a place in the town: along, across (toward its front) and up. */
type Frame=(a:number,b:number,h:number)=>V3
type Roll=()=>number
/** A wisp of smoke starts here. */
export type Built={mesh:Mesh,lights:Light[],smoke:{x:number,y:number,z:number,seed:number}[]}

const covers:Record<Cover,[V3,V3][]>={
  slate:[[[.36,.44,.55],[.47,.50,.54]],[[.31,.38,.50],[.41,.46,.54]],[[.42,.48,.56],[.52,.51,.51]]],
  clay:[[[.67,.31,.22],[.74,.43,.29]],[[.70,.37,.25],[.58,.28,.21]],[[.61,.27,.20],[.70,.41,.29]]],
  shingle:[[[.50,.37,.24],[.62,.49,.34]],[[.45,.33,.23],[.56,.44,.31]],[[.56,.43,.28],[.46,.36,.27]]],
  copper:[[[.42,.60,.50],[.30,.50,.40]]],wood:[[[.52,.38,.24],[.50,.36,.22]]]}
const stone:V3=[.74,.65,.51],plaster:V3=[.86,.79,.65],coping:V3=[.78,.71,.58],timber:V3=[.38,.26,.16],wood:V3=[.62,.45,.27],iron:V3=[.16,.16,.19]
export const cloths:[V3,V3][]=[[[.90,.84,.68],[.78,.36,.24]],[[.92,.87,.74],[.33,.46,.58]],[[.90,.83,.64],[.90,.83,.64]],[[.80,.42,.28],[.80,.42,.28]],[[.88,.84,.70],[.42,.56,.46]],[[.42,.52,.62],[.42,.52,.62]],[[.86,.70,.38],[.90,.85,.70]]]
const washing:V3[]=[[.92,.90,.82],[.55,.66,.76],[.84,.48,.40],[.90,.78,.48],[.60,.52,.66]]
const leaves:V3[]=[[.47,.50,.22],[.56,.54,.24],[.38,.44,.21],[.50,.47,.21]]
const fruit:V3[]=[[.80,.32,.18],[.88,.64,.24],[.52,.60,.24],[.84,.74,.50]]
const down:V3=[0,0,-1]

const shade=(c:V3,t:number):V3=>[c[0]*t,c[1]*t,c[2]*t]
const between=(r:Roll,a:number,b:number)=>a+(b-a)*r()
const pick=<T>(r:Roll,list:readonly T[])=>list[Math.min(list.length-1,Math.floor(r()*list.length))]
const frame=(x:number,y:number,z:number,turn=0):Frame=>{const c=Math.cos(turn),s=Math.sin(turn);return (a,b,h)=>[x+c*a-s*b,y+s*a+c*b,z+h]}
const within=(F:Frame,x:number,y:number,turn=0):Frame=>{const c=Math.cos(turn),s=Math.sin(turn);return (a,b,h)=>F(x+c*a-s*b,y+s*a+c*b,h)}
const way=(F:Frame,a:number,b:number,h=0)=>sub(F(a,b,h),F(0,0,0))
const wallNumbers=(w:Facing,h:number)=>w==='wood'?[7]:[7.5,h]

function box(m:Mesh,F:Frame,[x0,x1]:[number,number],[y0,y1]:[number,number],[z0,z1]:[number,number],material:Material,color:V3,numbers:number[]=[],top:{material?:Material,color?:V3}={}){
  m.poly([F(x0,y0,z1),F(x1,y0,z1),F(x1,y1,z1),F(x0,y1,z1)],top.material??material,top.color??color,{numbers})
  for(const [a,b,c,d,nx,ny] of [[x0,y1,x1,y1,0,1],[x1,y0,x0,y0,0,-1],[x1,y1,x1,y0,1,0],[x0,y0,x0,y1,-1,0]])
    m.poly([F(a,b,z1),F(c,d,z1),F(c,d,z0),F(a,b,z0)],material,color,{v:down,numbers},way(F,nx,ny))
}
function disc(m:Mesh,[x,y,z]:V3,r:number,material:Material,color:V3,s:FaceStyle={}){
  m.poly(Array.from({length:14},(_,k):V3=>[x+r*Math.cos(k*Math.PI/7),y+r*Math.sin(k*Math.PI/7),z]),material,color,{origin:[x,y,z],u:[1,0,0],...s})
}
function drum(m:Mesh,[x,y,z]:V3,r:number,h:number,material:Material,color:V3,numbers:number[]=[],foot=r,top?:[Material,V3]){
  const n=16,face=++m.face,seed=(x*31^y*17)>>>0
  for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n,at=(t:number,q:number,up:number):V3=>[x+q*Math.cos(t),y+q*Math.sin(t),z+up],s=r*2*Math.PI/n
    m.poly([at(a,r,h),at(b,r,h),at(b,foot,0),at(a,foot,0)],material,color,{u:sub(at(b,r,h),at(a,r,h)),v:down,uv:[[k*s,0],[(k+1)*s,0],[(k+1)*s,h],[k*s,h]],numbers,face,seed},[Math.cos((a+b)/2),Math.sin((a+b)/2),0])
  }
  disc(m,[x,y,z+h],r,top?.[0]??material,top?.[1]??color,{numbers})
}
/** Loose stones along a ridge, one after the other. */
function ridge(m:Mesh,a:V3,b:V3,color:V3,r:Roll,wide=4.6,step=12.5){
  const d=sub(b,a),l=Math.hypot(...d),n=Math.max(1,Math.floor(l/step)),flat=Math.hypot(d[0],d[1])||1,side:V3=[d[1]/flat,-d[0]/flat,0]
  const at=(t:number,out:number,up:number):V3=>[a[0]+d[0]*t+side[0]*out,a[1]+d[1]*t+side[1]*out,a[2]+d[2]*t+up]
  for(let k=0;k<n;k++){
    const t=k/n+.5/l,e=(k+1)/n-.2/l,w=wide*between(r,.88,1.15),up=between(r,1.3,2.3),c=shade(color,between(r,.84,1.14)),off=between(r,-.7,.7),face=++m.face
    for(const s of [1,-1])m.poly([at(t,off,up),at(e,off,up),at(e,off+s*w,up-w*.62),at(t,off+s*w,up-w*.62)],'block',c,{face})
  }
}

type Skin={cover:Cover,wall:Facing,moss:number,seed:number,color:V3,color2:V3,wallColor:V3}
function skin(h:Pick<House,'cover'|'wall'|'moss'>,seed:number,wallTone=1):Skin{
  const r=dice(seed),[a,b]=pick(r,covers[h.cover]),t=between(r,.92,1.08)
  return {cover:h.cover,wall:h.wall,moss:h.moss,seed,color:shade(a,t),color2:b,wallColor:shade(h.wall==='plaster'?plaster:h.wall==='wood'?wood:stone,wallTone)}
}
const roofNumbers=(s:Skin,eave:number,moss=s.moss,patch=[0,0])=>s.cover==='wood'?[6.5]:[moss,...patch,eave]

function window(m:Mesh,F:Frame,x:number,y:number,top:number,w:number,h:number,lit:boolean,shutter?:V3){
  const u=way(F,1,0),out=way(F,0,1)
  m.poly([F(x-w/2,y,top),F(x+w/2,y,top),F(x+w/2,y,top-h),F(x-w/2,y,top-h)],'window',[.62,.52,.38],{u,v:down,numbers:[lit?1:0,w,h]},out)
  if(shutter)for(const s of [-1,1]){
    const a=x+s*(w/2+2.8);m.poly([F(a-2.5,y,top),F(a+2.5,y,top),F(a+2.5,y,top-h),F(a-2.5,y,top-h)],'wood',shutter,{u,v:down,numbers:[2.6]},out)
  }
}
/** Windows in rows, and the door, on the wall at `y` of a frame whose +y points outward. */
function front(b:Built,F:Frame,half:number,y:number,h:number,foot:number,lit:number,r:Roll,door?:number){
  const {mesh:m}=b;if(half<12)return
  const seen=way(F,0,1)[1]>.06,shutter=pick(r,[[.36,.44,.50],[.45,.30,.20],[.42,.46,.30],undefined] as (V3|undefined)[]),gap=between(r,27,35)
  const rows=[25,53,81,109].map(d=>h-d).filter(z=>z>Math.max(18,foot+16))
  rows.forEach((top,row)=>{
    for(let x=-half+17;x<half-12;x+=gap){
      const roll=[r(),r(),r(),r()]
      if(roll[0]<.14||door!==undefined&&row===rows.length-1&&Math.abs(x-door)<17)continue
      const light=roll[1]<lit
      if(seen)window(m,F,x,y+.5,top,12,15.5,light,roll[2]<.7?shutter:undefined)
      if(light&&roll[3]<.42){const [lx,ly,lz]=F(x,y+15,top-8);b.lights.push({x:lx,y:ly,z:lz,reach:74,power:.75})}
    }
  })
  if(door===undefined)return
  const w=14,tall=25,color=pick(r,[[.42,.27,.16],[.28,.36,.38],[.45,.20,.15],[.33,.36,.22]] as V3[])
  m.poly([F(door-w/2,y+.6,tall),F(door+w/2,y+.6,tall),F(door+w/2,y+.6,0),F(door-w/2,y+.6,0)],'door',color,{u:way(F,1,0),v:down,numbers:[0,w,tall]},way(F,0,1))
  for(const k of [0,1])box(m,F,[door-10+k*2,door+10-k*2],[y,y+9-k*4],[-2,1.8+k*1.8],'block',coping)
  if(r()<.6){const [x,yy,z]=F(door,y+17,26);b.lights.push({x,y:yy,z,reach:105,power:1.1})}
}
function chimney(b:Built,F:Frame,x:number,y:number,from:number,to:number,w:number,d:number,pots:number){
  const {mesh:m}=b
  box(m,F,[x-w/2,x+w/2],[y-d/2,y+d/2],[from,to],'stone',[.78,.70,.57],[5.5])
  box(m,F,[x-w/2-1.6,x+w/2+1.6],[y-d/2-1.6,y+d/2+1.6],[to,to+3],'block',[.90,.83,.70])
  for(let k=0;k<pots;k++){
    const p=F(x+(k-(pots-1)/2)*(w>d?w/pots:0),y+(k-(pots-1)/2)*(w>d?0:d/pots),to+3.1)
    disc(m,p,3.1,'block',[.60,.52,.42]);disc(m,[p[0],p[1],p[2]+.1],2.1,'dark',[.07,.05,.05])
  }
  const [sx,sy,sz]=F(x,y,to+4);b.smoke.push({x:sx,y:sy,z:sz,seed:Math.abs(Math.round(sx*13+sy*7))})
}
/** `side` is the slope it stands on, `out` how far its front is from the ridge. */
function dormer(b:Built,F:Frame,x:number,side:number,out:number,top:number,pitch:number,s:Skin,lit:boolean,w:number){
  const {mesh:m}=b,G:Frame=(a,c,h)=>F(x+a*side,c*side,h),z=top-out*pitch,wall=14,slope=.75,peak=z+wall+slope*w/2,back=Math.max(0,out-(wall+slope*w/2)/pitch-3),tip=out+4.5
  for(const k of [1,-1]){
    const e=w/2+3.5,low=peak-slope*e
    m.poly([G(0,back,peak),G(0,tip,peak),G(k*e,tip,low),G(k*e,back,low)],s.cover,s.color,{u:way(G,0,1),v:way(G,k,0,-slope),color2:s.color2,numbers:roofNumbers(s,Math.hypot(e,slope*e),.2)})
    m.poly([G(k*w/2,back,z+wall),G(k*w/2,out,z+wall),G(k*w/2,out,z-2),G(k*w/2,back,z-2)],'wood',shade(wood,.9),{v:down,numbers:[6]},way(G,k,0))
  }
  ridge(m,G(0,back,peak),G(0,tip,peak),shade(coping,.78),dice(s.seed+Math.round(x)),2.6,9)
  m.poly([G(-w/2,out,z-2),G(-w/2,out,z+wall),G(0,out,peak-1),G(w/2,out,z+wall),G(w/2,out,z-2)],s.wall,s.wall==='stone'?shade(plaster,.97):s.wallColor,{u:way(G,1,0),v:down,numbers:[6]},way(G,0,1))
  if(way(G,0,1)[1]>.03)window(m,G,0,out+.5,z+wall+1,11,13,lit)
}

function bay(b:Built,H:Frame,o:Bay,h:House,s:Skin,seed:number){
  const {mesh:m}=b,r=dice(seed),F=within(H,o.x,o.y,o.turn),W=o.w/2,D=o.d/2,foot=o.foot??-22,over=8,end=5
  const mid=between(r,-1.5,1.5),top=o.h+o.pitch*D,eave=o.h-o.pitch*over,[ja,jb]=o.hip?[0,0]:[between(r,-2.2,2.2),between(r,-2.2,2.2)]
  const inset=o.hip?Math.min(W-2,D*.92):-end,ra=F(-W+inset,mid,top+ja),rb=F(W-inset,mid,top+jb),reach=W+(o.hip?over:end)
  const used:{x:number,r:number,side:number}[]=[]
  for(const side of [1,-1]){
    const y=side*(D+over),long=Math.hypot(y-mid,top-eave),patch=o.patch&&r()<.55?[W+between(r,-W*.6,W*.6),long*between(r,.25,.7)]:[0,0]
    const style={u:way(F,1,0),v:sub(F(0,y,eave),F(0,mid,top)),origin:F(-reach,mid,top),color2:s.color2,numbers:roofNumbers(s,long,s.moss*(side<0?1:.8),patch),seed:Math.floor(r()*1e9),face:++m.face}
    const ea=F(-reach,y,eave+between(r,-1.2,1.2)),eb=F(reach,y,eave+between(r,-1.2,1.2))
    m.poly([ra,rb,eb],s.cover,s.color,style);m.poly([ra,eb,ea],s.cover,s.color,style)
    m.poly([F(-reach,y,eave-.3),F(reach,y,eave-.3),F(reach,y,eave-4.5),F(-reach,y,eave-4.5)],'plain',timber,{v:down},way(F,0,side))
  }
  // Walls stop a little under the roof, so that they never show through it.
  const wall:Material=s.wall,numbers=wallNumbers(s.wall,o.h-foot)
  for(const side of [-1,1]){
    const out=way(F,side,0),x=side*W
    if(o.hip){
      const tip=side<0?ra:rb,e=side*reach
      m.poly([tip,F(e,-D-over,eave),F(e,D+over,eave)],s.cover,s.color,{origin:tip,u:way(F,0,1),v:sub(F(e,mid,eave),tip),color2:s.color2,numbers:roofNumbers(s,Math.hypot(e-side*(W-inset),top-eave))})
      m.poly([F(e,-D-over,eave),F(e,D+over,eave),F(e,D+over,eave-4.5),F(e,-D-over,eave-4.5)],'plain',timber,{v:down},out)
      for(const y of [-D-over,D+over])ridge(m,tip,F(e,y,eave),shade(coping,.82),r,3.4,11)
    }else{
      m.poly([F(x,-D,o.h-2),F(x,mid,top-2),F(x,D,o.h-2)],wall,s.wallColor,{u:way(F,0,1),v:down,origin:F(x,-D,top),numbers},out)
      const e=side*reach;for(const y of [-D-over,D+over])m.poly([F(e,mid,top),F(e,y,eave),F(e,y,eave-4.5),F(e,mid,top-4.5)],'plain',timber,{},out)
    }
  }
  ridge(m,ra,rb,s.cover==='shingle'||s.cover==='wood'?[.66,.55,.40]:shade(coping,.88),r)
  for(const [a,c,d,e,nx,ny] of [[-W,D,W,D,0,1],[W,-D,-W,-D,0,-1],[W,D,W,-D,1,0],[-W,-D,-W,D,-1,0]])
    m.poly([F(a,c,o.h-2),F(d,e,o.h-2),F(d,e,foot),F(a,c,foot)],wall,s.wallColor,{v:down,numbers},way(F,nx,ny))
  front(b,F,W,D,o.h,foot,h.lit,r,o.door);front(b,within(F,0,0,Math.PI),W,D,o.h,foot,h.lit*.7,r)
  front(b,within(F,0,0,-Math.PI/2),D,W,o.h,foot,h.lit,r,o.gableDoor);front(b,within(F,0,0,Math.PI/2),D,W,o.h,foot,h.lit,r)
  if(!o.hip&&D>24)for(const side of [-1,1])window(m,within(F,0,0,-side*Math.PI/2),0,W+.6,o.h+Math.min(12,o.pitch*D*.45),10,13,r()<h.lit)
  if(o.timber)for(const side of [-1,1]){
    const G=within(F,0,0,-side*Math.PI/2);if(way(G,0,1)[1]<=0)continue
    for(const x of [-.68,0,.68])box(m,G,[x*D-1.8,x*D+1.8],[W,W+1.6],[Math.max(0,o.h-64),o.h],'plain',timber)
    for(const z of [o.h-32,o.h])box(m,G,[-D,D],[W,W+1.8],[z,z+3.4],'plain',timber)
  }
  if(o.coping&&!o.hip)for(const side of [-1,1])for(const y of [-D-over-1,D+over+1]){
    const x=side*(W+2),n=Math.max(3,Math.floor(Math.abs(y-mid)/13)),up=(q:number)=>top-Math.abs(q-mid)*o.pitch+5
    for(let k=0;k<n;k++){
      const a=mid+(y-mid)*k/n,c=mid+(y-mid)*(k+1)/n-Math.sign(y-mid)*.4,face=++m.face
      m.poly([F(x-5,a,up(a)),F(x+5,a,up(a)),F(x+5,c,up(c)),F(x-5,c,up(c))],'block',shade(coping,between(r,.86,1.08)),{face})
      for(const e of [-1,1])m.poly([F(x+e*5,a,up(a)),F(x+e*5,c,up(c)),F(x+e*5,c,up(c)-7),F(x+e*5,a,up(a)-7)],'stone',shade(stone,.9),{numbers:[6]},way(F,e,0))
    }
  }
  const free=(x:number,room:number,side:number)=>!used.some(u=>Math.abs(x-u.x)<u.r+room&&(u.side===side||!side||!u.side))
  const n=o.dormers??0,side=r()<.72?1:-1,R=within(F,0,mid)
  for(let k=0;k<n;k++){
    const x=(k-(n-1)/2)*Math.min(50,(o.w-46)/n)+between(r,-4,4),lit=r()<.5
    if(Math.abs(x)>W-(o.hip?34:14))continue
    dormer(b,R,x,side,(D-mid*side)*.62,top,o.pitch,s,lit,between(r,21,27));used.push({x,r:14,side})
  }
  for(let k=0;k<(o.chimneys??0);k++)for(let tries=0;tries<8;tries++){
    const x=o.hip?between(r,-.3,.3)*o.w:k===0?-W+9:k===1?W-9:between(r,-.3,.3)*o.w,y=r()<.5?0:between(r,-.3,.3)*o.d,twin=r()<.5
    if(!free(x,11,y?Math.sign(y):0)&&tries<7)continue
    chimney(b,R,x,y,top-Math.abs(y)*o.pitch-14,top+between(r,5,13),twin?18:12,twin?11:18,twin?2:1);used.push({x,r:11,side:y?Math.sign(y):0});break
  }
  if(r()<.35){
    const x=between(r,-.35,.35)*o.w,sky=r()<.5?1:-1,y=sky*D*.5,lit=r()<.5
    if(free(x,9,sky)&&Math.abs(x)<W-(o.hip?D:8)){
      const q=(a:number,c:number)=>F(x+a,mid+y+c,top-Math.abs(y+c)*o.pitch+1.6)
      m.poly([q(-7,-5),q(7,-5),q(7,5),q(-7,5)],'window',[.42,.32,.22],{numbers:[lit?1:0,14,10*Math.hypot(1,o.pitch)]})
    }
  }
}

function tower(b:Built,H:Frame,t:Tower,h:House,s:Skin,seed:number){
  const {mesh:m}=b,r=dice(seed),[x,y,z]=H(t.x,t.y,0),lean=t.lean??[0,0],n=16,R=t.r+7,long=Math.hypot(R,t.cap)
  m.next();drum(m,[x,y,z-22],t.r,t.h+22,'stone',shade(stone,1.02),[7.2,t.h+10])
  m.next();drum(m,[x,y,z+t.h-5],t.r+2.5,5,'block',coping);m.next()
  // The cap swells a little under its point, and the point may hang to one side.
  const rings:[number,number][]=[[1,0],[.86,.22],[.62,.5],[.32,.77],[0,1]],face=++m.face
  const at=(k:number,l:number):V3=>{const [q,up]=rings[l],a=k*2*Math.PI/n;return [x+lean[0]*up**1.6+R*q*Math.cos(a),y+lean[1]*up**1.6+R*q*Math.sin(a),z+t.h-3+t.cap*up]}
  for(let k=0;k<n;k++)for(let l=0;l<4;l++){
    const a=(k+.5)*2*Math.PI/n,p=l===3?[at(k,4),at(k+1,3),at(k,3)]:[at(k,l+1),at(k+1,l+1),at(k+1,l),at(k,l)],u=R*2*Math.PI/n*.8
    const high=long*rings[l+1][0],low=long*rings[l][0],uv:[number,number][]=l===3?[[(k+.5)*u,0],[(k+1)*u,low],[k*u,low]]:[[k*u,high],[(k+1)*u,high],[(k+1)*u,low],[k*u,low]]
    m.poly(p,s.cover,s.color,{u:[-Math.sin(a),Math.cos(a),0],v:sub(p[p.length-1],p[0]),uv,color2:s.color2,numbers:roofNumbers(s,l===0?long:0,.25),seed,face},[Math.cos(a),Math.sin(a),.6])
  }
  const tip=at(0,4);m.next();m.ball([tip[0],tip[1],tip[2]+1],[2.6,2.6,3.4],'plain',[.80,.62,.28]);m.ball([tip[0],tip[1],tip[2]+6],[1.4,1.4,4],'plain',[.80,.62,.28])
  if(t.flag){
    const F=frame(...tip,.12);box(m,F,[-.9,.9],[-.9,.9],[0,40],'plain',iron);m.next()
    m.poly([F(0,0,39),F(30,3,36),F(23,9,30),F(31,14,24),F(0,11,23)],'cloth',[.86,.30,.20],{flags:LIGHT})
  }
  for(let top=t.h-22;top>30;top-=34)for(const a of [.9,1.75,2.5])if(r()<.75)
    window(m,frame(x,y,z,a-Math.PI/2),0,t.r+.8,top,7.5,12,r()<h.lit)
}
function awning(m:Mesh,F:Frame,x:number,y:number,w:number,d:number,h:number,cloth:number){
  const [a,c]=cloths[cloth%cloths.length],low=h-d*.42,stripe=a[1]===c[1]?0:7.5,face=++m.face,u=way(F,1,0)
  m.poly([F(x-w/2,y,h),F(x+w/2,y,h),F(x+w/2,y+d,low),F(x-w/2,y+d,low)],'cloth',a,{u,v:way(F,0,d,low-h),color2:c,numbers:[stripe],face})
  m.poly([F(x-w/2,y+d,low),F(x+w/2,y+d,low),F(x+w/2,y+d+.5,low-6),F(x-w/2,y+d+.5,low-6)],'cloth',shade(a,.92),{u,v:down,color2:shade(c,.92),numbers:[stripe,6.5]},way(F,0,1))
  for(const s of [-1,1])box(m,F,[x+s*(w/2-1.5)-1,x+s*(w/2-1.5)+1],[y+d-2,y+d],[0,low],'plain',timber)
}
function house(b:Built,h:House){
  const {mesh:m}=b,H=frame(h.x,h.y,h.z,h.turn),r=dice(h.seed),tone=between(r,.9,1.08)
  h.bays.forEach((o,i)=>bay(b,H,o,h,skin({cover:o.cover??h.cover,wall:o.wall??h.wall,moss:h.moss},h.seed+(o.cover&&o.cover!==h.cover?i+1:0),tone),h.seed+i*101+1))
  h.towers?.forEach((t,i)=>tower(b,H,t,h,skin({...h,cover:t.cover??h.cover},h.seed+40+i,tone),h.seed+40+i))
  for(const o of h.leanTos??[]){
    const F=within(H,o.x,o.y,o.turn),s=skin({...h,cover:o.cover},h.seed+3),w=o.w/2,d=o.d/2,top=o.h+16
    m.poly([F(w+4,d,top),F(-w-4,d,top),F(-w-4,-d-5,o.h),F(w+4,-d-5,o.h)],s.cover,s.color,{color2:s.color2,u:way(F,-1,0),v:way(F,0,-o.d,-16),numbers:roofNumbers(s,Math.hypot(o.d+5,16),.3)})
    box(m,F,[-w,w],[-d,d],[-14,o.h-2],r()<.5?'wood':'stone',r()<.5?wood:stone,[7])
  }
  for(const o of h.piers??[])box(m,H,[o.x-o.w/2,o.x+o.w/2],[o.y-o.d/2,o.y+o.d/2],[-22,o.h],'stone',stone,[7.5,60])
  for(const o of h.awnings??[])awning(m,H,o.x,o.y,o.w,o.d,o.h,o.cloth)
}

/** Points at an even distance along a line, with how far each is from the start. */
function walk<T extends number[]>(line:T[],step:number):{at:T,from:number}[]{
  const out:{at:T,from:number}[]=[];let done=0,next=0
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1])
    for(;next<=done+l&&l>0;next+=step)out.push({at:a.map((v,k)=>v+(b[k]-v)*(next-done)/l) as T,from:next})
    done+=l
  }
  return out
}
/** The flat stones on top of a wall. */
function copings(m:Mesh,line:V3[],r:Roll,wide:number,thick:number,step:number){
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
function wall(m:Mesh,g:Ground,o:WallLine,stairs:Stair[]){
  const r=dice(Math.round(o.line[0][0]*7+o.line[0][1]*13)),p=walk(o.line,8),n=p.length;if(n<3)return
  const corridor=(x:number,y:number)=>stairs.some(s=>{const dx=s.to[0]-s.from[0],dy=s.to[1]-s.from[1],l=Math.hypot(dx,dy),u=((x-s.from[0])*dx+(y-s.from[1])*dy)/l,v=((y-s.from[1])*dx-(x-s.from[0])*dy)/l;return u>-2&&u<l+2&&Math.abs(v)<s.w})
  const posts=p.map(({at:[x,y]},i)=>{
    const a=p[Math.max(0,i-1)].at,b=p[Math.min(n-1,i+1)].at,l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,nx=-(b[1]-a[1])/l,ny=(b[0]-a[0])/l
    if(o.rise!==undefined){const z=groundAt(g,x,y),s=ny>0?1:-1;return {x,y,nx:nx*s,ny:ny*s,top:z+o.rise,foot:z-3,keep:true}}
    const left=groundAt(g,x+nx*9,y+ny*9),right=groundAt(g,x-nx*9,y-ny*9),s=left<right?1:-1
    return {x,y,nx:nx*s,ny:ny*s,top:Math.max(left,right),foot:Math.min(left,right)-8,keep:Math.abs(left-right)>13&&!corridor(x,y)}
  })
  const smooth=posts.map((q,i)=>{const near=posts.slice(Math.max(0,i-3),i+4).filter(t=>t.keep);return near.length?near.reduce((s,t)=>s+t.top,0)/near.length:q.top})
  for(let i=0;i<n;){
    if(!posts[i].keep){i++;continue}
    let j=i;while(j<n&&posts[j].keep)j++
    if(j-i>3||o.rise!==undefined&&j-i>1){
      const seed=Math.floor(r()*1e9),out=o.rise===undefined?6:3,thin=o.rise!==undefined
      if(!thin)for(let k=i+4;k<j-3;k+=17){
        const q=posts[k],high=smooth[k]-q.foot
        if(high>48&&q.ny>.15){m.next();box(m,frame(q.x+q.nx*10,q.y+q.ny*10,q.foot,Math.atan2(q.ny,q.nx)-Math.PI/2),[-7,7],[-6,7],[0,high*.8],'stone',shade(stone,1.02),[8,90])}
      }
      m.next();const face=++m.face
      for(let k=i;k<j-1;k++){
        const a=posts[k],c=posts[k+1],A=[a.x+a.nx*out,a.y+a.ny*out],C=[c.x+c.nx*out,c.y+c.ny*out],ha=smooth[k],hc=smooth[k+1],u0=p[k].from,u1=p[k+1].from
        m.poly([[A[0],A[1],ha+2],[C[0],C[1],hc+2],[C[0],C[1],c.foot],[A[0],A[1],a.foot]],'stone',shade(stone,.97),
          {u:[C[0]-A[0],C[1]-A[1],0],v:down,uv:[[u0,0],[u1,0],[u1,hc-c.foot],[u0,ha-a.foot]],numbers:[thin?6.5:8.6,ha-a.foot],face,seed},[a.nx+c.nx,a.ny+c.ny,0])
      }
      copings(m,posts.slice(i,j).map((q,k):V3=>[q.x,q.y,smooth[i+k]]),r,thin?3.9:6.6,thin?3:5.5,thin?11:15)
      // Green that creeps over the foot of the wall.
      if(!thin)for(let k=i;k<j;k++)if(r()<.3&&posts[k].ny>-.2){
        m.next();const q=posts[k],c=shade(pick(r,leaves),between(r,.7,1.05)),d=between(r,9,14),hang=r()<.2
        for(let e=0;e<4;e++){const v=between(r,3,hang?4.5:7);m.ball([q.x+q.nx*(hang?8:d)+between(r,-6,6),q.y+q.ny*(hang?8:d)+between(r,-4,4),hang?smooth[k]-between(r,0,24):q.foot+9],[v,v*.85,v*.8],'leaf',shade(c,between(r,.85,1.2)),.2)}
      }
    }
    i=j
  }
}
function stair(m:Mesh,g:Ground,s:Stair){
  const [ax,ay,az]=s.from,[bx,by,bz]=s.to,l=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/l,dy=(by-ay)/l,[u0,u1]=s.steps,r=dice(Math.round(ax*5+ay)),w=s.w
  const at=(u:number,v:number,z:number):V3=>[ax+dx*u-dy*v,ay+dy*u+dx*v,z],height=(u:number)=>az+(bz-az)*Math.max(0,Math.min(1,(u-u0)/(u1-u0)))
  const n=Math.max(3,Math.floor((u1-u0)/8.6)),across:V3=[-dy,dx,0]
  for(let i=0;i<n;i++){
    const a=u0+(u1-u0)*i/n,b=u0+(u1-u0)*(i+1)/n;if(b<0||a>l)continue
    const z=Math.max(height(a),height(b))+.8,low=Math.min(height(a),height(b))-3,c=shade([.84,.77,.64],between(r,.9,1.07)),split=between(r,-.4,.4)*w,edge=height(b)<height(a)?b:a
    for(const [p,q] of [[-w+3,split],[split,w-3]])m.poly([at(a,p,z),at(b,p,z),at(b,q,z),at(a,q,z)],'block',shade(c,between(r,.94,1.05)),{u:across})
    m.poly([at(edge,-w+3,z),at(edge,w-3,z),at(edge,w-3,low),at(edge,-w+3,low)],'plain',shade(c,.55),{u:across},edge===b?[dx,dy,0]:[-dx,-dy,0])
  }
  for(const side of [-1,1]){
    m.next();const line:V3[]=[],feet:[number,number][]=[]
    for(let u=Math.max(6,u0-26);u<=Math.min(l-6,u1+26);u+=6){
      const beside=groundAt(g,...at(u,side*(w+10),0).slice(0,2) as [number,number]),own=height(u);line.push([...at(u,side*(w+2),0).slice(0,2),Math.max(own,beside)+6] as V3);feet.push([own,beside])
    }
    for(const inner of [-1,1]){
      const face=++m.face,seed=Math.floor(r()*1e9),base=inner===-side?0:1,o=(q:V3,z:number):V3=>[q[0]-dy*inner*4.5,q[1]+dx*inner*4.5,z]
      for(let k=1;k<line.length;k++)m.poly([o(line[k-1],line[k-1][2]),o(line[k],line[k][2]),o(line[k],feet[k][base]-6),o(line[k-1],feet[k-1][base]-6)],'stone',shade(stone,.97),
        {u:[dx,dy,0],v:down,uv:[[k*6-6,0],[k*6,0],[k*6,line[k][2]-feet[k][base]+6],[k*6-6,line[k-1][2]-feet[k-1][base]+6]],numbers:[7.6,40],face,seed},[-dy*inner,dx*inner,0])
    }
    if(line.length>2)copings(m,line,r,5.2,4,15)
  }
}
function treads(m:Mesh,g:Ground,o:Treads){
  const p=walk(o.line,2),r=dice(Math.round(o.line[0][0]*3+o.line[0][1]));let next=26
  for(let i=3;i<p.length-15;i++){
    if(p[i].from<next)continue
    const a=p[i-3].at,b=p[i+3].at,l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,rise=(b[2]-a[2])/l;next=p[i].from+Math.max(14,Math.min(34,4.2/Math.max(Math.abs(rise),.1)))
    if(Math.abs(rise)<=.1)continue
    const s=rise<0?1:-1,dx=(b[0]-a[0])/l*s,dy=(b[1]-a[1])/l*s,[x,y]=p[i].at,F:Frame=(u,v,h)=>[x+dx*u-dy*v,y+dy*u+dx*v,groundAt(g,x,y)+h],split=between(r,-.5,.5)*o.w,c=shade([.80,.73,.60],between(r,.88,1.06));m.next()
    for(const [q,t] of [[-o.w,split],[split,o.w]])m.poly([F(-5,q,3),F(-5,t,3),F(5,t,3),F(5,q,3)],'block',shade(c,between(r,.95,1.05)))
    m.poly([F(5,-o.w,3),F(5,o.w,3),F(5,o.w,-3),F(5,-o.w,-3)],'plain',shade(c,.55),{},[dx,dy,0])
  }
}
function slab(m:Mesh,g:Ground,o:Slab){
  const F=frame(o.x,o.y,groundAt(g,o.x,o.y)+.8,o.turn),w=o.w/2,d=o.d/2,nx=Math.ceil(o.w/8),ny=Math.ceil(o.d/8),face=++m.face,seed=Math.abs(Math.round(o.x*7+o.y*3))
  // Small pieces, so that it follows the slope.
  const at=(i:number,j:number)=>{const uv:[number,number]=[-w+o.w*i/nx,-d+o.d*j/ny],[x,y]=F(...uv,0);return {uv,p:[x,y,groundAt(g,x,y)+3] as V3}}
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const c=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)]
    m.poly(c.map(q=>q.p),o.kind,o.kind==='flag'?[.76,.69,.56]:[.45,.30,.18],{uv:c.map(q=>q.uv),u:way(F,1,0),v:way(F,0,1),numbers:[w,d],flags:FLAT|LIGHT,face,seed})
  }
  if(o.kind!=='soil')return
  const r=dice(Math.round(o.x*3+o.y)),rows=Math.max(2,Math.floor(o.d/10.5)),wide:[number,number]=[-w-1,w+1]
  for(const s of [-1,1]){box(m,F,wide,[s*d-1.1,s*d+1.1],[0,3.6],'plain',shade(wood,.9));box(m,F,[s*w-1.1,s*w+1.1],[-d,d],[0,3.6],'plain',shade(wood,.9))}
  for(let i=0;i<rows;i++){
    const c=pick(r,[[.40,.50,.20],[.52,.58,.24],[.32,.44,.22],[.58,.56,.22]] as V3[]),y=-d+(i+.5)*o.d/rows,bloom=r()<.5?pick(r,fruit):undefined;m.next()
    for(let x=-w+6;x<w-4;x+=7){
      const q=between(r,2.5,4.2),at=F(x+between(r,-1,1),y+between(r,-1,1),3.5);m.ball(at,[q,q*.85,q*.9],'leaf',shade(c,between(r,.8,1.25)),.22)
      if(bloom&&r()<.5)m.ball([at[0],at[1],at[2]+q],[1.3,1.3,1.1],'plain',bloom)
    }
  }
}

function tree(m:Mesh,[x,y,z]:V3,R:number,r:Roll){
  const c=shade(pick(r,leaves),between(r,.85,1.1)),up=z+R*1.15,n=Math.floor(16+R*.62)
  box(m,frame(x,y,z,.3),[-R*.08,R*.08],[-R*.08,R*.08],[0,R*.6],'plain',timber)
  const face=++m.face;m.ball([x,y,up],[R*.8,R*.8,R*.62],'leaf',shade(c,.66),.1,0,face)
  for(let k=0;k<n;k++){
    const t=Math.sqrt((k+.5)/n),a=k*2.39996+between(r,-.3,.3),out=R*t*.86,q=between(r,.25,.36)*R*(1.05-.25*t)
    m.ball([x+out*Math.cos(a),y+out*Math.sin(a),up+R*.59*Math.sqrt(1-t*t)],[q,q*.9,q*.8],'leaf',shade(c,between(r,.84,1.2)),.16)
  }
}
const things:Record<ThingKindOf,(b:Built,F:Frame,o:Thing,r:Roll)=>void>={
  barrel({mesh:m},F,_,r){const R=between(r,5.8,7.8),c=shade(wood,between(r,.85,1.2)),p=F(0,0,0);drum(m,p,R,R*2.1,'wood',c,[3.4],R*.92,['wood',shade(c,1.08)]);disc(m,F(0,0,R*2.1+.2),R*.74,'wood',shade(c,.86),{numbers:[3.4]})},
  sack({mesh:m},F,_,r){const c=shade([.80,.70,.50],between(r,.85,1.12)),a=r()*3;m.ball(F(0,0,2),[6.4,4.6,6],'plain',c,.1,a);m.ball(F(Math.cos(a)*5,Math.sin(a)*5,4),[1.9,1.7,2],'plain',shade(c,.8),.1)},
  basket({mesh:m},F,_,r){drum(m,F(0,0,0),5.4,6,'wood',[.72,.54,.30],[2.2],4.2);const c=pick(r,fruit);for(let i=0;i<6;i++){const a=i*2.4,t=3.4*Math.sqrt(i/6);m.ball(F(t*Math.cos(a),t*Math.sin(a),6.2),[1.9,1.8,1.7],'plain',shade(c,between(r,.85,1.15)))}},
  crate({mesh:m},F,_,r){
    const w=between(r,5.2,6.6),c=shade([.58,.42,.25],between(r,.85,1.15));box(m,F,[-w,w],[-w*.8,w*.8],[0,9],'wood',c,[4]);if(r()>.4)return
    const food=pick(r,fruit),q=w-1.6,d=w*.8-1.6;m.poly([F(-q,-d,9.3),F(q,-d,9.3),F(q,d,9.3),F(-q,d,9.3)],'dark',[.20,.13,.08])
    for(let i=0;i<6;i++)m.ball(F((i%3-1)*w*.5+between(r,-.6,.6),((i/3|0)-.5)*w*.66,9.4),[2.5,2.4,2.1],'plain',shade(food,between(r,.85,1.2)),.05)
  },
  pot({mesh:m},F,_,r){drum(m,F(0,0,0),3.6,6,'plain',[.68,.38,.24],[],2.8);m.ball(F(0,0,7),[4,3.8,3.6],'leaf',shade([.45,.54,.22],between(r,.85,1.2)),.2)},
  planter({mesh:m},F,_,r){
    box(m,F,[-15,15],[-4,4],[0,7],'wood',shade(wood,.95),[5]);const bloom=pick(r,[[.86,.34,.26],[.92,.78,.40],[.70,.50,.72],[.93,.90,.82]] as V3[])
    for(let i=0;i<7;i++){m.ball(F(-12+i*4,between(r,-1.5,1.5),7),[3.4,3.2,3],'leaf',shade([.42,.52,.22],between(r,.8,1.2)),.2);m.ball(F(-12+i*4+between(r,-1,1),0,9.8),[1.4,1.4,1.1],'plain',bloom)}
  },
  bench({mesh:m},F){box(m,F,[-15,15],[-4,3],[6,8],'wood',shade(wood,1.12),[3.6]);for(const x of [-12,12])box(m,F,[x-1,x+1],[-3,2],[0,6],'plain',timber)},
  table(b,F,_,r){
    const {mesh:m}=b;box(m,F,[-17,17],[-7,7],[11,13.5],'wood',shade(wood,1.2),[4.8]);for(const x of [-11.5,11.5])box(m,F,[x-1.5,x+1.5],[-5,5],[0,11],'plain',timber)
    for(const s of [-1,1]){m.next();box(m,F,[-16,16],[s*14-2.8,s*14+2.8],[5,7],'wood',wood,[3])}
    for(let i=0;i<5;i++){m.next();const p=F(between(r,-14,14),between(r,-4.5,4.5),13.6);if(r()<.6)drum(m,p,1.7,3,'plain',[.78,.66,.44]);else disc(m,[p[0],p[1],p[2]+.3],2.9,'block',[.86,.80,.68])}
    m.next();drum(m,F(0,0,13),1.3,4,'plain',[.95,.90,.74]);disc(m,F(0,0,17.3),1.5,'glow',[1,.85,.45]);const [x,y,z]=F(0,0,32);b.lights.push({x,y,z,reach:80,power:.75})
  },
  logs({mesh:m},F,_,r){for(const [y,z] of [[-5,0],[0,0],[5,0],[0,4.4]])box(m,within(F,between(r,-1.5,1.5),y,between(r,-.05,.05)),[-17,17],[-2.2,2.2],[z,z+4.2],'wood',shade([.54,.39,.24],between(r,.8,1.2)),[2.4])},
  cart({mesh:m},F,_,r){
    const c=shade(wood,between(r,.95,1.2)),load=r();box(m,F,[-21,17],[-11,11],[9,12],'wood',c,[5.5])
    for(const s of [-1,1]){box(m,F,[-21,17],[s*11-1,s*11+1],[11,18],'plain',shade(c,.86));box(m,F,[17,38],[s*9-1.2,s*9+1.2],[10,12],'plain',shade(c,.8));box(m,F,[-11,9],[s*14.5-1.6,s*14.5+1.6],[0,17],'plain',timber)}
    box(m,F,[-22,-20],[-11,11],[11,18],'plain',shade(c,.8))
    for(let i=0;i<7&&load<.7;i++)m.ball(F(-15+i*4.6,between(r,-6,6),13),[6.4,4.8,5],'plain',shade(load<.35?[.82,.66,.32]:[.76,.66,.47],between(r,.85,1.12)),.12,r()*3)
  },
  stall(b,F,o,r){
    const {mesh:m}=b,[a,c]=cloths[(o.cloth??0)%cloths.length],w=27,d=15;box(m,F,[-w+3,w-3],[4,19],[0,13],'wood',shade(wood,1.1),[6])
    for(let i=0;i<11;i++)m.ball(F(-21+i*4.2,14+between(r,-2.5,2.5),13),[2.9,2.7,2.4],'plain',fruit[(i/3|0)%4],.05)
    for(const x of [-w,w])for(const y of [-d,d])box(m,F,[x-1.2,x+1.2],[y-1.2,y+1.2],[0,33],'plain',timber)
    for(const s of [-1,1])m.poly([F(-w-3,0,41),F(w+3,0,41),F(w+3,s*18,31),F(-w-3,s*18,31)],'cloth',a,{u:way(F,1,0),v:way(F,0,s*18,-10),color2:c,numbers:[a[1]===c[1]?0:7.5,20.6]})
    const [x,y,z]=F(0,20,26);b.lights.push({x,y,z,reach:88,power:.9})
  },
  coop({mesh:m},F,_,r){
    for(const s of [-1,1])m.poly([F(-17,0,20),F(17,0,20),F(17,s*13,11),F(-17,s*13,11)],'wood',covers.wood[0][0],{u:way(F,0,1),numbers:[5]});box(m,F,[-14,14],[-9,9],[0,13],'wood',wood,[5])
    for(let i=0;i<4;i++){m.next();const x=between(r,-18,18),y=between(r,12,20),a=r()*6.3,c=pick(r,[[.92,.88,.78],[.66,.36,.20],[.30,.24,.20]] as V3[]);m.ball(F(x,y,2.5),[3.2,2.2,2.4],'plain',c,.05,a);m.ball(F(x+Math.cos(a)*3,y+Math.sin(a)*3,4.5),[1.3,1.3,1.3],'plain',c)}
  },
  /** A big board that hangs from a beam, tipped toward the reader as sign painters do. */
  sign(b,F0,o){
    const {mesh:m}=b,s=o.size??1,F:Frame=(x,y,h)=>F0(x*s,y*s,h*s);box(m,F,[-29,-26],[-1.5,1.5],[0,92],'plain',timber);box(m,F,[-31,32],[-1.4,1.4],[88,92],'plain',timber)
    const at=(x:number,y:number,out=0)=>F(x,2+y*.62+out*.6,84-y*.75+out)
    m.next();m.poly([at(-25,0),at(29,0),at(29,48),at(25,53),at(-21,53),at(-25,48)],'plain',[.27,.13,.08])
    m.next();m.poly([at(-20,4,1),at(24,4,1),at(24,48,1),at(-20,48,1)],'wood',[.93,.80,.48],{u:way(F,1,0),numbers:[10]})
    o.picture?.forEach((q,i,all)=>{if(all[i-1]?.color!==q.color)m.next();m.poly(q.shape.map(([x,y])=>at(2+x*22,4+y*44,2+i*.4)),'plain',q.color,{face:1})})
    const [x,y,z]=F(0,40,70);b.lights.push({x,y,z,reach:120,power:1.5})
  },
  washing({mesh:m},F,o,r){
    const L=o.size??60,h=(x:number)=>27-5*(1-(2*x/L)**2),s=way(F,0,1)[1]>0?1:-1;for(const x of [-L/2,L/2])box(m,F,[x-1.3,x+1.3],[-1.3,1.3],[0,29],'plain',timber)
    rope(m,F,L,h);for(let x=-L/2+5;x<L/2-12;){const w=between(r,6,14),d=between(r,9,17),z=h(x+w/2);m.next();m.poly([F(x,0,z),F(x+w,0,z),F(x+w+between(r,-1,1),s*d*.75,z-d*.6),F(x,s*d*.75,z-d*.6)],'cloth',pick(r,washing));x+=w+between(r,1.5,5)}
  },
  bunting({mesh:m},F,o){
    const L=o.size??100,h=(x:number)=>72-13*(1-(2*x/L)**2),s=way(F,0,1)[1]>0?1:-1;rope(m,F,L,h)
    for(let x=-L/2+6,i=0;x<L/2-6;x+=10.5,i++){m.next();m.poly([F(x-4.6,0,h(x)),F(x+4.6,0,h(x)),F(x,s*13,h(x)-4)],'cloth',washing[i%5],{flags:LIGHT})}
  },
  lamp(b,F){
    const {mesh:m}=b;box(m,F,[-1.4,1.4],[-1.4,1.4],[0,34],'plain',iron);box(m,F,[-3,3],[-3,3],[0,3],'block',[.5,.46,.4])
    m.next();box(m,F,[-3.6,3.6],[-3.6,3.6],[34,42],'glow',[.95,.80,.50]);box(m,F,[-2.1,2.1],[-2.1,2.1],[42,45],'plain',iron);const [x,y,z]=F(0,0,44);b.lights.push({x,y,z,reach:190,power:1.7})
  },
  well({mesh:m},F){
    drum(m,F(0,0,-2),30,5,'block',coping);m.next();drum(m,F(0,0,3),20,12,'stone',stone,[5.5,20],20,['block',coping]);disc(m,F(0,0,15.2),14,'water',[.20,.34,.38]);m.next()
    for(const s of [-1,1])box(m,F,[s*18-1.8,s*18+1.8],[-1.8,1.8],[14,42],'plain',timber);box(m,F,[-21,21],[-1.4,1.4],[41,44],'plain',wood);m.next();drum(m,F(5,0,22),3.6,6,'wood',shade(wood,1.1),[2.4])
  },
  tree({mesh:m},F,o,r){tree(m,F(0,0,0),o.size??34,r)},
  bush({mesh:m},F,_,r){
    const c=shade(pick(r,leaves),between(r,.8,1.05)),R=between(r,8,13),bloom=r()<.5?pick(r,[[.86,.42,.30],[.90,.82,.60],[.72,.55,.72]] as V3[]):undefined;m.ball(F(0,0,0),[R,R*.9,R*.8],'leaf',shade(c,.72),.1)
    for(let i=0;i<8;i++){const a=i*2.4,t=Math.sqrt((i+.5)/8)*.75;m.ball(F(R*t*Math.cos(a),R*t*Math.sin(a),R*.75*(1-t*t)+1),[R*.42,R*.38,R*.36],'leaf',shade(c,between(r,.9,1.2)),.15)}
    if(bloom)for(let i=0;i<6;i++){const a=r()*6.3,t=R*between(r,.1,.85);m.ball(F(t*Math.cos(a),t*Math.sin(a),R*.95),[1.5,1.5,1.2],'plain',bloom)}
  }}
type ThingKindOf=Thing['kind']
function rope(m:Mesh,F:Frame,L:number,h:(x:number)=>number){
  m.next();const face=++m.face
  for(let i=0;i<12;i++){const a=-L/2+L*i/12,b=a+L/12;m.poly([F(a,-.45,h(a)),F(b,-.45,h(b)),F(b,.45,h(b)),F(a,.45,h(a))],'dark',[.25,.19,.13],{face,flags:LIGHT})}
}

/** The whole town as faces. What lies close together in the town lies close together in the lists. */
export function buildTown(town:Town):Built{
  const b:Built={mesh:new Mesh,lights:[...town.lights],smoke:[]},m=b.mesh,g=town.ground,jobs:{x:number,y:number,draw:()=>void}[]=[]
  for(const h of town.houses)jobs.push({x:h.x,y:h.y-h.z*LEAN,draw:()=>house(b,h)})
  for(const o of town.walls)if(o.line.length>1)jobs.push({x:o.line[0][0],y:o.line[0][1],draw:()=>wall(m,g,o,town.stairs)})
  for(const s of town.stairs)jobs.push({x:s.from[0],y:s.from[1],draw:()=>stair(m,g,s)})
  for(const o of town.treads)jobs.push({x:o.line[0][0],y:o.line[0][1],draw:()=>treads(m,g,o)})
  for(const o of town.slabs)jobs.push({x:o.x,y:o.y,draw:()=>slab(m,g,o)})
  for(const o of town.things){
    const z=groundAt(g,o.x,o.y);jobs.push({x:o.x,y:o.y-z*LEAN,draw:()=>things[o.kind](b,frame(o.x,o.y,z,o.turn??0),o,dice(Math.round(o.x*31+o.y*17)))})
  }
  const cell=(j:{x:number,y:number})=>Math.floor(j.y/256)*4096+Math.floor(j.x/256)
  for(const j of jobs.sort((p,q)=>cell(p)-cell(q)))m.part(Math.imul(Math.round(j.x*8),0x9e3779b1)^Math.round(j.y*8),j.draw)
  return b
}
