// What nature and farmers leave around a town: living rock, water, cracks, and what stands in the fields.
import {dice} from '../plan.ts'
import {FLAT,LIGHT,type FaceStyle,type Mesh} from './mesh.ts'
import {between,box,down,leaves,pick,shade,stone,timber,walk,wood,type Built,type Frame,type Roll} from './solids.ts'
import {groundAt,levelAt,type Crack,type Ground,type Thing,type V3,type Water} from './town.ts'

/** A place along a terrace: `nx`, `ny` point to its low side. */
export type Post={x:number,y:number,nx:number,ny:number,foot:number}
const boulder:V3=[.62,.56,.47],crag:V3=[.84,.73,.57]

/** Which posts of a terrace are rock. Neighbours mostly agree, so that rock comes in stretches. */
export function rockAt(n:number,share:number,r:Roll){
  const knots=Array.from({length:(n>>3)+3},()=>r()),v=Array.from({length:n},(_,i)=>{const k=i>>3,t=i/8-k;return knots[k]*(1-t)+knots[k+1]*t}),limit=v.toSorted((a,b)=>a-b)[Math.min(n-1,Math.floor(n*share))]
  return v.map(a=>a<limit)
}
/** A broken face that bulges toward its foot, with loose stones under a high one. */
export function cliff(m:Mesh,posts:Post[],tops:number[],rock:boolean[],r:Roll){
  const n=posts.length,rise=tops.reduce((s,t,i)=>s+t-posts[i].foot,0)/n,high=rise>118,levels=high?7:5,reach=high?46:11,seed=Math.floor(r()*1e9)
  const bulge=Array.from({length:(n>>2)+3},()=>between(r,.35,1.15)),nudge=Array.from({length:n*(levels+1)*2},()=>between(r,-1,1))
  const at=(k:number,l:number):V3=>{
    const q=posts[k],t=l/levels,b=bulge[k>>2]+(bulge[(k>>2)+1]-bulge[k>>2])*(k%4)/4,j=(k*(levels+1)+l)*2,free=l>0&&l<levels,tall=tops[k]-q.foot
    const out=Math.max(2,4+reach*b*t**.75+(free?nudge[j]*(high?.15:.3)*reach:0));return [q.x+q.nx*out,q.y+q.ny*out,tops[k]+3-(tall+2)*t+(free?nudge[j+1]*.3*tall/levels:0)]
  }
  m.next();let face=++m.face
  for(let k=0;k<n-1;k++){
    if(!rock[k]||!rock[k+1])continue
    const color=shade(crag,between(r,.95,1.05)),a=posts[k],c=posts[k+1],along:V3=[c.x-a.x,c.y-a.y,0];if(r()<.12)face=++m.face
    for(let l=0;l<levels;l++){
      const [A,B,C,D]=[at(k,l),at(k+1,l),at(k+1,l+1),at(k,l+1)]
      for(const t of r()<.5?[[A,B,C],[A,C,D]]:[[A,B,D],[B,C,D]])m.poly(t,'cliff',shade(color,between(r,.95,1.05)),
        {uv:t.map(p=>[k*8+((p[0]-a.x)*along[0]+(p[1]-a.y)*along[1])/8,tops[0]-p[2]]),u:along,v:down,numbers:[l?.25:.9],face,seed},[a.nx,a.ny,.35])
    }
    if(high&&r()<.42)for(const [far,size] of [[between(r,0,14),between(r,5,13)],[between(r,10,34),between(r,3,7)]]){
      const [x,y,z]=at(k,levels);m.next();m.ball([x+a.nx*far+between(r,-8,8),y+a.ny*far,z+10],[size,size*.8,size*.75],'rock',shade(crag,.78),.2,between(r,0,3))
    }
    if(r()<.17){
      const [x,y,z]=at(k,1+Math.floor(r()*(levels-1))),green=shade(pick(r,leaves),.85);m.next()
      for(let e=0;e<4;e++){const v=between(r,3,6.5);m.ball([x+between(r,-7,7),y+between(r,-3,3),z+2],[v,v*.85,v*.8],'leaf',shade(green,between(r,.85,1.2)),.2)}
    }
  }
}

const beside=(p:number[],q:number[],s:number):[number,number]=>{const l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return [-(q[1]-p[1])/l*s,(q[0]-p[0])/l*s]}
export function water(m:Mesh,g:Ground,o:Water){
  const p=walk(o.line,10).map(q=>q.at),r=dice(Math.round(o.line[0][0]*3+o.line[0][1]*5)),h=o.w/2,seed=Math.floor(r()*1e9);if(p.length<2)return
  const level=p.map(([x,y])=>groundAt(g,x,y)),z=level.map((_,i)=>{const near=level.slice(Math.max(0,i-2),i+3);return near.reduce((s,v)=>s+v,0)/near.length+1.4})
  const edge=(i:number,s:number):V3=>{const [nx,ny]=beside(p[Math.max(0,i-1)],p[Math.min(p.length-1,i+1)],s*h);return [p[i][0]+nx,p[i][1]+ny,z[i]]}
  const style:FaceStyle={flags:FLAT|LIGHT,face:++m.face,seed,numbers:[h]}
  for(let i=0;i<p.length-1;i++){
    const c=[edge(i,-1),edge(i+1,-1),edge(i+1,1),edge(i,1)];m.poly(c,'water',[.27,.40,.42],{...style,u:[c[3][0]-c[0][0],c[3][1]-c[0][1],0],uv:[[-h,i*10],[-h,i*10+10],[h,i*10+10],[h,i*10]]})
    for(const s of [-1,1]){
      const [x,y,up]=edge(i,s*between(r,.96,1.1)),kind=r()
      if(kind<.34){m.next();const v=between(r,2,Math.min(6,h*.4));m.ball([x,y,up],[v,v*.8,v*.7],'rock',shade(boulder,between(r,.85,1.15)),.2,r()*3)}
      else if(kind<.6){m.next();const c=shade(pick(r,leaves),between(r,.75,1));for(let k=0;k<4;k++)m.ball([x+between(r,-4,4),y+between(r,-3,3),up+2],[1.5,1.4,between(r,4,8)],'leaf',shade(c,between(r,.8,1.25)),.1)}
    }
    if(i%24===23)m.cut()
  }
}
export function crack(m:Mesh,g:Ground,o:Crack){
  const p=walk(o.line,7).map(q=>q.at),n=p.length-1,r=dice(Math.round(o.line[0][0]*7+o.line[0][1]*3));if(n<2)return
  const row=p.map((q,i)=>{const [nx,ny]=beside(p[Math.max(0,i-1)],p[Math.min(n,i+1)],1),half=o.w/2*Math.max(.03,Math.sin(Math.PI*i/n))**.6*between(r,.55,1.25),off=between(r,-.2,.2)*o.w;return {x:q[0]+nx*off,y:q[1]+ny*off,nx,ny,half}})
  const at=(i:number,s:number,up:number):V3=>{const q=row[i],x=q.x+q.nx*q.half*s,y=q.y+q.ny*q.half*s;return [x,y,groundAt(g,q.x,q.y)+up]}
  const flat={flags:FLAT|LIGHT}
  for(let i=0;i<n;i++){
    m.poly([at(i,-1.35,.8),at(i+1,-1.35,.8),at(i+1,1.35,.8),at(i,1.35,.8)],'dark',[.33,.24,.15],flat);m.poly([at(i,-1,1),at(i+1,-1,1),at(i+1,1,1),at(i,1,1)],'dark',[.055,.04,.045],flat)
    // The far wall of the crack catches some light.
    const far=row[i].ny<0?1:-1;m.poly([at(i,far,1.2),at(i+1,far,1.2),at(i+1,far*.45,1.2),at(i,far*.6,1.2)],'cliff',shade(crag,.5),{...flat,numbers:[0]})
  }
  for(let i=1;i<n;i++)for(const s of [-1,1]){
    const [x,y,z]=at(i,s*1.5,0),kind=r()
    if(kind<.3){m.next();const v=between(r,1.6,3.6);m.ball([x,y,z],[v,v*.8,v*.7],'rock',shade(boulder,between(r,.9,1.2)),.2,r()*3)}
    else if(o.flowers&&kind<.85){
      m.next();for(let k=0;k<3;k++)m.ball([x+between(r,-4,4),y+between(r,-3,3),z+1],[2.6,2.3,1.8],'leaf',shade([.36,.46,.24],between(r,.8,1.2)),.2)
      for(let k=0;k<5;k++)m.ball([x+between(r,-5.5,5.5),y+between(r,-4,4),z+3.8],[2.1,2,1.5],'plain',shade(o.flowers,between(r,1,1.35)))
    }
  }
}

type Draw=(b:Built,F:Frame,o:Thing,r:Roll,g:Ground)=>void
export const country={
  rock({mesh:m},F,o,r){
    const R=o.size??22,c=shade(boulder,between(r,.85,1.1)),n=2+Math.floor(r()*4),turn=r()*3
    for(let i=0;i<n;i++){const a=r()*6.3,t=R*between(r,0,.9),q=R*between(r,.35,.75);m.ball(F(t*Math.cos(a),t*Math.sin(a)*.7,-q*.15),[q,q*between(r,.6,.9),q*between(r,.5,.95)],'rock',shade(c,between(r,.88,1.1)),.2,turn+between(r,-.4,.4))}
  },
  vine({mesh:m},F,_,r){for(const i of [-1,0,1])m.ball(F(i*6,0,5),[5.6,4.6,6],'leaf',shade([.46,.50,.18],between(r,.8,1.18)),.2)},
  hay({mesh:m},F,_,r){const R=between(r,11,16),c=shade([.84,.68,.34],between(r,.9,1.08)),face=++m.face;for(const [t,h] of [[1,0],[.86,7],[.6,14],[.3,20]])m.ball(F(0,0,h),[R*t,R*t,9],'plain',shade(c,between(r,.94,1.05)),.08,0,face)},
  sheep({mesh:m},F,o,r){const a=o.turn??0;m.ball(F(0,0,6),[7,5,4.6],'leaf',shade([.93,.90,.81],between(r,.88,1.03)),.12,a);m.ball(F(7.5,0,7),[2.6,2.1,2.3],'plain',[.22,.18,.16],0,a)},
  chair({mesh:m},F){
    box(m,F,[-5,5],[-5,5],[7,9],'wood',shade(wood,1.3),[3.4]);box(m,F,[-5,5],[-6,-4.4],[0,20],'wood',shade(wood,1.2),[3.4]);for(const x of [-4,4])box(m,F,[x-1,x+1],[3,5],[0,7],'plain',timber)
  },
  cats({mesh:m},F,o,r,g){
    const coats:V3[]=[[.66,.47,.28],[.33,.28,.24],[.56,.50,.42],[.76,.69,.57],[.60,.43,.28],[.46,.40,.33]]
    for(let i=0;i<Math.min(40,o.size??1);i++){
      const row=i>>2,[x,y]=F(i%4*17-27+between(r,-4,4)+row%2*6,row*13-24+between(r,-3,3),0),z=groundAt(g,x,y)+.8,a=r()*6.3,c=pick(r,coats),at=(t:number,d:number,h:number):V3=>[x+Math.cos(t)*d,y+Math.sin(t)*d,z+h]
      m.next();m.ball([x,y,z+1.4],[4.7,3.4,2.8],'fur',c,.04,a);const [hx,hy]=at(a,3.8,0);m.ball([hx,hy,z+2.4],[2.2,2,2],'plain',shade(c,1.06),0,a)
      for(const e of [-.6,.6])m.poly([[-.36,1.9,3.9],[0,3.9,4.2],[.4,1.9,3.9]].map(([t,d,h]):V3=>[hx+d*Math.cos(a+e+t),hy+d*Math.sin(a+e+t),z+h]),'plain',shade(c,.8))
      const face=++m.face;for(let t=0;t<5;t++)m.ball(at(a+Math.PI+t*.36,4.6+t*.35,1.2),[1-t*.09,.9-t*.08,.9],'plain',shade(c,.92),0,0,face)
    }
  },
  chalk({mesh:m},F,_o,_r,g){
    const [x0,y0]=F(0,0,0),at=(a:number,b:number):V3=>{const [x,y]=F(a,b,0);return [x,y,levelAt(g,x,y)+3.6]},face=++m.face
    for(let j=-3;j<3;j++)for(let i=-3;i<3;i++){const c=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]].map(([a,b]):[number,number]=>[a*8,b*8]);m.poly(c.map(q=>at(...q)),'chalk',[.86,.83,.76],{uv:c,face,seed:Math.abs(Math.round(x0+y0)),flags:FLAT|LIGHT})}
  },
  /** Where the cobbles are gone, a curve of old metal shows. */
  curve({mesh:m},F,o){const R=(o.size??14)+8;m.poly([F(-R,-R,.8),F(R,-R,.8),F(R,R,.8),F(-R,R,.8)],'hole',[.4,.4,.3],{origin:F(0,0,.8),numbers:[R-8],flags:FLAT|LIGHT})}
} satisfies Partial<Record<Thing['kind'],Draw>>
