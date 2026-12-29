// The parts of great buildings and yards: arches, columns, steps, battlements, doors, ovens, cranes and the like.
import {FLAT,LEAN,LIGHT,sub,type Material,type Mesh} from './mesh.ts'
import {between,box,coping,copings,disc,down,drum,iron,shade,stone,timber,way,within,wood,type Built,type Frame,type Roll} from './solids.ts'
import type {Arches,Thing,V3} from './town.ts'

const bronze:V3=[.55,.43,.22],plate:V3=[.80,.74,.62]

/** A straight beam between two places. */
export function beam(m:Mesh,a:V3,b:V3,half:number,material:Material,color:V3){
  const d=sub(b,a),flat=Math.hypot(d[0],d[1]),l=Math.hypot(flat,d[2])||1,s:V3=flat>.01?[-d[1]/flat,d[0]/flat,0]:[1,0,0],u:V3=flat>.01?[-d[0]*d[2]/flat/l,-d[1]*d[2]/flat/l,flat/l]:[0,1,0]
  const at=(p:V3,i:number,j:number):V3=>[0,1,2].map(k=>p[k]+(s[k]*i+u[k]*j)*half) as V3
  for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]){const e=[i-j,j+i],f=[i+j,j-i];m.poly([at(a,e[0],e[1]),at(b,e[0],e[1]),at(b,f[0],f[1]),at(a,f[0],f[1])],material,color,{u:d,numbers:[4]},[s[0]*i+u[0]*j,s[1]*i+u[1]*j,s[2]*i+u[2]*j])}
}
/** The outline of a round-headed opening on the wall at `y`: `z` is its sill. */
const arch=(F:Frame,x:number,y:number,z:number,w:number,h:number)=>[F(x+w/2,y,z),F(x-w/2,y,z),...Array.from({length:9},(_,k)=>{const a=Math.PI*(1-k/8);return F(x+w/2*Math.cos(a),y,z+h-w/2+w/2*Math.sin(a))})]
export function opening(m:Mesh,F:Frame,x:number,y:number,z:number,w:number,h:number,inside:Material='dark',color:V3=[.09,.07,.07]){
  const out=way(F,0,1);m.poly(arch(F,x,y+.4,z-1,w+5,h+3.5),'block',shade(coping,1.04),{},out);m.poly(arch(F,x,y+.8,z,w,h),inside,color,{},out)
}
export function arches(m:Mesh,H:Frame,o:Arches){
  const F=within(H,o.x,o.y,o.turn),W=o.w/2,D=o.d/2,foot=o.foot??-22,span=o.w/o.n,pier=Math.min(span*.3,26),R=(span-pier)/2,hump=o.hump??0
  const top=(x:number)=>o.h-hump*(x/W)**2,spring=Math.max(foot,o.h-hump*.3-R-9),seed=Math.abs(Math.round(o.w*7+o.d*13)),steps=10
  const under=(c:number,x:number)=>Math.abs(x-c)>=R?foot:spring+Math.sqrt(R*R-(x-c)**2)*Math.min(1,(o.h-hump*.3-7-spring)/R)
  const cuts=[-W];for(let i=0;i<o.n;i++){const c=-W+span*(i+.5);for(let k=0;k<=steps;k++)cuts.push(c-R*Math.cos(Math.PI*k/steps))}cuts.push(W)
  const middle=(x:number)=>-W+span*(Math.min(o.n-1,Math.floor((x+W)/span))+.5)
  for(const s of [-1,1]){
    const face=++m.face,out=way(F,0,s),y=s*D
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i],mid=(a+b)/2,c=middle(mid),solid=Math.abs(mid-c)>=R,za=solid?foot:Math.max(spring,under(c,a)),zb=solid?foot:Math.max(spring,under(c,b))
      m.poly([F(a,y,top(a)),F(b,y,top(b)),F(b,y,zb),F(a,y,za)],'stone',shade(stone,.98),{u:way(F,1,0),v:down,origin:F(0,y,o.h),numbers:[8,o.h-foot],face,seed},out)
      if(!solid)m.poly([F(a,y+s*.8,za+5.5),F(b,y+s*.8,zb+5.5),F(b,y+s*.8,zb),F(a,y+s*.8,za)],'block',shade(coping,i%2?1.05:.94),{},out)
    }
  }
  // What shows of the piers through the openings, and both ends.
  const ends=[[-W,-1],[W,1]];for(let i=0;i<o.n;i++){const c=-W+span*(i+.5);ends.push([c-R,1],[c+R,-1])}
  ends.forEach(([x,s],i)=>m.poly([F(x,-D,i<2?top(x):spring),F(x,D,i<2?top(x):spring),F(x,D,foot),F(x,-D,foot)],'stone',shade(stone,.9),{u:way(F,0,1),v:down,numbers:[8,o.h-foot]},way(F,s,0)))
  const n=Math.max(4,Math.round(o.w/13)),at=(i:number)=>-W+o.w*i/n
  for(let i=0;i<n;i++){const a=at(i),b=at(i+1);m.poly([F(a,-D,top(a)),F(b,-D,top(b)),F(b,D,top(b)),F(a,D,top(a))],'block',shade(plate,.92+.05*(i%3)))}
  if(o.parapet)for(const s of [-1,1]){
    const y=s*(D-2.5),r=((k:number)=>()=>(k=(k*16807)%2147483647)/2147483647)(seed+3)
    for(const e of [-1,1]){const face=++m.face;for(let i=0;i<n;i++){const a=at(i),b=at(i+1),q=y+e*3;m.poly([F(a,q,top(a)+9),F(b,q,top(b)+9),F(b,q,top(b)-1),F(a,q,top(a)-1)],'stone',stone,{u:way(F,1,0),v:down,origin:F(0,q,0),numbers:[6],face,seed},way(F,0,e))}}
    copings(m,Array.from({length:n+1},(_,i)=>F(at(i),y,top(at(i))+9)),r,4.4,3,13)
  }
}
export function columns(m:Mesh,H:Frame,o:{x:number,y:number,turn?:number,w:number,n:number,r:number,h:number}){
  const F=within(H,o.x,o.y,o.turn),R=o.r
  for(let i=0;i<o.n;i++){
    const x=o.n<2?0:-o.w/2+o.w*i/(o.n-1);m.next();box(m,F,[x-R-2,x+R+2],[-R-2,R+2],[-2,4],'block',coping);drum(m,F(x,0,4),R*.86,o.h-8,'block',[.90,.84,.72],[],R)
    box(m,F,[x-R-1.5,x+R+1.5],[-R-1.5,R+1.5],[o.h-4,o.h],'block',[.92,.86,.73])
  }
}
export function steps(m:Mesh,H:Frame,o:{x:number,y:number,turn?:number,w:number,n:number,h:number}){
  const F=within(H,o.x,o.y,o.turn);m.next()
  for(let k=0;k<o.n;k++){const w=o.w/2+k*3;box(m,F,[-w,w],[0,(k+1)*7],[-o.h-6,-o.h*k/o.n],'block',shade(plate,k%2?1.04:.97))}
}
/** Merlons around the top of a tower of radius `r`. */
export function crown(m:Mesh,F:Frame,r:number,h:number,square:boolean){
  const color=shade(coping,1.02),tooth=(G:Frame,x:number,y:number)=>{m.next();box(m,G,[x-4,x+4],[y-3,y+3],[h-1,h+9],'stone',shade(stone,1.05),[5.5],{material:'block',color})}
  if(square)for(let s=0;s<4;s++){const G=within(F,0,0,s*Math.PI/2),n=Math.max(2,Math.round(r*2/17));for(let i=0;i<n;i++)tooth(G,-r+4+(r*2-8)*i/n,r-3)}
  else{const n=Math.max(6,Math.round(r*6.28/16));for(let i=0;i<n;i++)tooth(within(F,0,0,i*2*Math.PI/n),0,r-2)}
}
/** Arches with a bell in them, on all four sides under the top. */
export function belfry(m:Mesh,F:Frame,r:number,h:number){
  for(let s=0;s<4;s++){
    const G=within(F,0,0,s*Math.PI/2);if(way(G,0,1)[1]<.05)continue
    m.next();opening(m,G,0,r+.5,h-44,r*1.1,36);m.next();const q=r*.33
    m.ball(G(0,r+1,h-24),[q,q,q*1.05],'bronze',[.78,.60,.26]);drum(m,G(0,r+1,h-33),q*1.05,5,'bronze',[.78,.60,.26],[],q*1.4);m.ball(G(0,r+3,h-34),[1.8,1.8,2.4],'plain',iron)
  }
}
export function doors(m:Mesh,H:Frame,o:{x:number,y:number,turn?:number,w:number,h:number,open:number,wall?:boolean}){
  if(o.wall){const F=within(H,o.x,o.y,o.turn),w=o.w/2;m.next();m.poly([F(-w,0,o.h),F(w,0,o.h),F(w,0,0),F(-w,0,0)],'dark',[.10,.07,.06],{},way(F,0,1))}
  for(const s of [-1,1]){
    const F=within(H,o.x,o.y,o.turn),G0=within(F,s*o.w/2,0,s*o.open),G:Frame=(a,b,h)=>G0(-s*a,b,h),w=o.w/2-.5;m.next();box(m,G,[0,w],[-2,2],[0,o.h],'wood',shade(wood,.92),[7])
    for(const z of [.16,.5,.84])for(const y of [-1,1])m.poly([G(1,y*2.4,o.h*z+2),G(w-1,y*2.4,o.h*z+2),G(w-1,y*2.4,o.h*z-2),G(1,y*2.4,o.h*z-2)],'plain',iron,{},sub(G(0,y,0),G(0,0,0)))
  }
}

type Draw=(b:Built,F:Frame,o:Thing,r:Roll)=>void
const light=(b:Built,[x,y,z]:V3,reach:number,power:number)=>{b.lights.push({x,y,z,reach,power})}
const smoke=(b:Built,[x,y,z]:V3)=>{b.smoke.push({x,y,z,seed:Math.abs(Math.round(x*13+y*7))*100})}
/** Tipped toward the reader, as sign painters do: across, and down from a height. */
const tipped=(F:Frame,y:number,up:number):((u:number,v:number,out?:number)=>V3)=>(u,v,out=0)=>F(u,y+v*.5+out*.5,up-v*.8+out)
const round=(q:(u:number,v:number,out?:number)=>V3,R:number,out:number)=>Array.from({length:18},(_,k)=>q(R*Math.cos(k*Math.PI/9),R*Math.sin(k*Math.PI/9),out))
export const works={
  crane({mesh:m},F,o,r){
    const h=o.size??110,l=h*.62,wood1=shade(wood,.92),tip=F(l,0,h);for(const [x,y] of [[-26,0],[26,0],[0,-20],[0,20]])beam(m,F(x,y,1.5),F(0,0,1.5),2.6,'wood',shade(timber,1.2))
    box(m,F,[-3.4,3.4],[-3.4,3.4],[0,h*.8],'wood',wood1,[3.5]);for(const y of [-14,14])beam(m,F(0,y,2),F(0,0,h*.34),1.7,'wood',timber)
    m.next();beam(m,F(-h*.2,0,h*.62),tip,2.7,'wood',shade(wood,1.1));beam(m,F(0,0,h*.42),F(l*.55,0,h*.86),1.9,'wood',wood1);beam(m,F(0,0,h*.8),tip,.6,'dark',[.2,.15,.1])
    m.next();beam(m,F(l,0,h),F(l,0,h*.3),.55,'dark',[.2,.15,.1]);box(m,F,[l-8,l+8],[-6,6],[h*.3-12,h*.3],'wood',shade(wood,between(r,1,1.2)),[4])
    // The wheel that winds the rope.
    m.next();const wheel=within(F,-h*.2,0);for(let k=0;k<12;k++){const a=k*Math.PI/6,b=a+Math.PI/6,q=(t:number,y:number)=>wheel(15*Math.cos(t),y,17+15*Math.sin(t));for(const y of [-5,5])beam(m,q(a,y),q(b,y),1.2,'wood',timber);if(k%2===0)beam(m,q(a,-5),q(a,5),1,'wood',wood)}
  },
  /** Stands upright across the way, its foot under the ground; the street runs through it along x. */
  ring({mesh:m},F,o){
    const R=o.size??120,t=R*.17,up=R*.42,deep=-R*.36,n=64,k=10,face=++m.face,at=(i:number,j:number):V3=>{const a=i*2*Math.PI/n,b=j*2*Math.PI/k,q=R+t*Math.cos(b),x=t*1.35*Math.sin(b),y=q*Math.cos(a),z=up+q*Math.sin(a)
      // What lies under the ground is laid flat in the pits, there where one would see it.
      if(z>=0)return F(x,y,z);const [u,v,g]=F(x,y,0);return [u,v-LEAN*z,g+1.6+(z-deep*1.6)*.02]}
    for(const s of [-1,1]){
      const y0=s*Math.sqrt(R*R-up*up)*.93,[u,v,g]=F(0,y0,0),wide=R*.36,high=R*.27,edge=(k:number,q:number,z:number):V3=>{const a=k*Math.PI/9,w=q*(1+.10*Math.sin(k*2.7+s));return [u+wide*w*Math.cos(a),v+R*.07+high*w*Math.sin(a),g+z]}
      const pit=(q:number,z:number,material:Material,color:V3)=>m.poly(Array.from({length:18},(_,k)=>edge(k,q,z)),material,color,{flags:FLAT|LIGHT});m.next();pit(1.14,.8,'dark',[.42,.31,.20]);pit(1,1.1,'dark',[.10,.07,.06])
      for(let k=0;k<18;k++)if(k%4!==3){m.next();const [a,b,c]=edge(k,1.12,0);m.ball([a,b,c+1],[R*.055,R*.045,R*.04],'rock',shade(stone,.86+.05*(k%5)),.2,k)}
    }
    for(let i=0;i<n;i++){
      const a=(i+.5)*2*Math.PI/n,low=up+R*Math.sin(a);if(low<deep)continue
      for(let j=0;j<k;j++){const b=(j+.5)*2*Math.PI/k,u=2*Math.PI*R/n,v=2*Math.PI*t*1.35/k;m.poly([at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],'bronze',low<0?shade(bronze,1+low/-deep*.7):bronze,{u:sub(at(i+1,j),at(i,j)),v:sub(at(i,j+1),at(i,j)),uv:[[i*u,j*v],[i*u+u,j*v],[i*u+u,j*v+v],[i*u,j*v+v]],numbers:[2*Math.PI*R/24,v*k],face,seed:7},way(F,Math.sin(b),Math.cos(b)*Math.cos(a),Math.cos(b)*Math.sin(a)))}
    }
    // The great seal on its crown: a disc with a star in it, turned to the reader.
    const [cu,cv,cg]=F(0,0,up+R),seal=(u:number,v:number,out=0):V3=>[cu+u,cv+t*1.4+v*.5+out*.5,cg-v*.8+out],S=R*.36
    ;([[1,[.38,.30,.17]],[.88,[.74,.58,.28]],[.70,[.42,.33,.18]],[.62,[.62,.48,.23]]] as [number,V3][]).forEach(([q,c],i)=>{if(!i)m.next();m.poly(round(seal,S*q,i*1.2),'bronze',c)})
    for(let k=0;k<8;k++){const a=k*Math.PI/4,r=S*(k%2?.34:.56),at=(q:number,d:number)=>seal(q*Math.cos(a+d),q*Math.sin(a+d),6);m.poly([at(0,0),at(S*.2,-.5),at(r,0),at(S*.2,.5)],'plain',shade([.93,.77,.42],k%2?.82:1))}
    m.ball(seal(0,0,7),[S*.13,S*.13,S*.13],'plain',[.30,.42,.40])
  },
  oven(b,F,o){
    const {mesh:m}=b,R=o.size??22;drum(m,F(0,0,-3),R+3,13,'stone',stone,[6,20],R+4,['block',coping]);m.next();m.ball(F(0,0,10),[R,R,R*.95],'plaster',[.84,.60,.42],.03)
    m.next();box(m,F,[-9,9],[R*.55,R+3],[8,26],'stone',shade(stone,1.04),[5]);opening(m,F,0,R+3,10,10,13,'glow',[1,.62,.25]);m.next();drum(m,F(0,-R*.45,20),4.4,17,'block',shade(coping,.9));disc(m,F(0,-R*.45,37.2),2.8,'dark',[.07,.05,.05])
    light(b,F(0,R+20,18),110,1.3);smoke(b,F(0,-R*.45,38))
  },
  hearth(b,F){
    const {mesh:m}=b;box(m,F,[-19,19],[-12,12],[-4,17],'stone',shade(stone,.9),[6]);box(m,F,[-15,15],[-8.5,8.5],[17,17.6],'glow',[1,.52,.18],[1]);for(let i=0;i<9;i++)m.ball(F(i%3*8-8,(i/3|0)*5-5,17.8),[2.6,2.3,1.7],i%2?'glow':'dark',i%2?[1,.70,.30]:[.14,.09,.08],.1)
    m.next();drum(m,F(31,10,-2),6,11,'wood',timber,[3]);box(m,F,[24,39],[6.5,13.5],[11,15.5],'plain',[.30,.31,.35]);box(m,F,[21,24],[8,12],[12,15],'plain',[.30,.31,.35]);light(b,F(0,14,32),175,2)
  },
  stack(b,F,o){
    const {mesh:m}=b,h=o.size??120;for(const [a,z,w] of [[-4,.45,15],[.45,.78,12],[.78,1,9.5]])box(m,F,[-w,w],[-w,w],[a<0?a:a*h,z*h],'stone',[.76,.62,.48],[6,h],{material:'block',color:coping})
    box(m,F,[-12,12],[-12,12],[h,h+4.5],'block',[.90,.83,.70]);const p=F(0,0,h+4.7);disc(m,p,6.2,'dark',[.07,.05,.05]);smoke(b,p)
  },
  sails({mesh:m},F,o){
    const R=o.size??80,q=tipped(F,0,0);m.next()
    for(let k=0;k<4;k++){
      const a=.45+k*Math.PI/2,c=Math.cos(a),s=Math.sin(a),at=(t:number,w:number,out=0)=>q(c*t-s*w,s*t+c*w,out);m.next();m.poly([at(R*.2,1),at(R,1),at(R,R*.25),at(R*.2,R*.2)],'cloth',[.92,.87,.74],{u:sub(at(1,0),at(0,0))})
      for(let i=0;i<6;i++){const t=R*(.2+.8*i/5);beam(m,at(t,0,1),at(t,R*(.2+.05*i/5),1),.7,'plain',timber)}beam(m,at(R*.2,R*.1,1),at(R,R*.125,1),.6,'plain',timber);beam(m,at(R*.2,R*.2,1),at(R,R*.25,1),.7,'plain',timber);beam(m,at(0,0,2),at(R*1.03,0,2),1.7,'wood',shade(timber,1.15))
    }
    m.next();m.ball(q(0,0,4),[5,5,5],'plain',timber)
  },
  boat({mesh:m},F){
    const rim=[[-27,-9],[-10,-11],[12,-9],[30,0],[12,9],[-10,11],[-27,9]],at=(q:number,z:number)=>rim.map(([x,y])=>F(x*q,y*q,z)),top=at(1,11),low=at(.8,0);m.next()
    rim.forEach((_,i)=>{const j=(i+1)%7;m.poly([top[i],top[j],low[j],low[i]],'wood',shade(wood,1.05),{numbers:[4]})});m.poly(at(1,11),'wood',shade(wood,1.25),{numbers:[4]});m.poly(at(.82,11.4),'wood',shade(wood,.6),{numbers:[5]})
    for(const x of [-14,4])box(m,F,[x-3,x+3],[-9,9],[8,12],'wood',shade(wood,1.2),[4])
  },
  statue({mesh:m},F){
    const c=shade(coping,.86);box(m,F,[-11,11],[-11,11],[0,12],'block',coping);box(m,F,[-7,7],[-7,7],[12,20],'block',shade(coping,.94));m.next()
    m.ball(F(0,0,30),[6,5,12],'plain',c,.06);m.ball(F(0,0,45),[3.4,3.2,4],'plain',shade(c,1.08));beam(m,F(4,1,36),F(14,3,48),1.6,'plain',c)
  },
  anvil({mesh:m},F){box(m,F,[-6,6],[-5,5],[0,9],'wood',timber,[4]);m.next();box(m,F,[-8,6],[-3,3],[9,14],'plain',iron);m.poly([F(6,-3,14),F(6,3,14),F(13,0,14)],'plain',shade(iron,1.3))},
  /** A mill wheel, turned to the reader like the sails. Its lowest boards hang in the water. */
  wheel({mesh:m},F,o){
    const R=o.size??50,front=tipped(F,0,0),back=tipped(F,-15,0),n=16;m.next();const dark=shade(timber,1.1),light1=shade(wood,1.12)
    const at=(q:typeof front,k:number,r:number,out=0)=>q(r*Math.cos(k*2*Math.PI/n),r*Math.sin(k*2*Math.PI/n),out)
    for(let k=0;k<n;k++){beam(m,at(back,k,R*.94),at(back,k+1,R*.94),2.2,'wood',dark);m.poly([at(back,k,R*.74),at(back,k,R*1.08),at(front,k,R*1.08),at(front,k,R*.74)],'wood',shade(wood,k%2?.95:.82),{numbers:[5]})}
    m.next();for(let k=0;k<n;k+=2)beam(m,front(0,0,1),at(front,k,R*.92,1),1.9,'wood',light1)
    for(const r of [.92,.66])for(let k=0;k<n;k++)beam(m,at(front,k,R*r,1.5),at(front,k+1,R*r,1.5),r>.8?2.6:1.6,'wood',light1);m.next();m.ball(front(0,0,4),[6,6,6],'plain',iron)
  },
  /** A painted pole across the way between two posts, `size` long. */
  barrier({mesh:m},F,o){
    const l=o.size??90,n=Math.max(4,Math.round(l/11));for(const s of [-1,1])box(m,F,[s*l/2-3,s*l/2+3],[-3,3],[0,32],'wood',timber,[4]);m.next()
    for(let i=0;i<n;i++)box(m,F,[-l/2-6+(l+12)*i/n,-l/2-6+(l+12)*(i+1)/n],[-2.6,2.6],[24,29],'plain',i%2?[.92,.87,.76]:[.74,.22,.16]);m.next();box(m,F,[-l/2-22,-l/2-6],[-6,6],[17,31],'stone',stone,[6])
  },
  target({mesh:m},F){
    const q=tipped(F,0,30);for(const x of [-10,10])beam(m,F(x,-9,0),q(x*.6,-14),1.3,'wood',timber);m.next()
    ;([[17,[.80,.64,.32]],[13.5,[.90,.86,.74]],[9,[.72,.24,.17]],[4.5,[.92,.80,.40]]] as [number,V3][]).forEach(([R,c],i)=>m.poly(round(q,R,i*.5),'plain',c))
  }
} satisfies Partial<Record<Thing['kind'],Draw>>
