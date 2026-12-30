// Collects triangles and round things in the layout that the painter hands to the GPU.
import type {V3} from './town.ts'

/** Screen y is y - LEAN * z: the town is seen from above, leaning back a little. */
export const LEAN=.42
export const materials=['plain','slate','clay','shingle','copper','wood','stone','plaster','window','door','cloth','block','leaf','water','flag','soil','dark','glow','cliff','rock','fur','chalk','hole','bronze'] as const
export type Material=typeof materials[number]
/** Lies on the ground, so it gets no outline; throws no shadow. */
export const FLAT=1,LIGHT=2

/** 4-byte words in one corner of a face: place 3, normal 3, u direction 3, uv 2, numbers 4, two colours, material, object, face, seed. */
export const FACE_WORDS=21
/** The same for a round thing, which is four corners of a square around it: place 3, radii 3, turn, roughness, colour, material, object, face, seed. */
export const BALL_WORDS=13

export const sub=(a:V3,b:V3):V3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a:V3,b:V3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a:V3,b:V3):V3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=(a:V3):V3=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
const byte=(v:number)=>Math.max(0,Math.min(255,Math.round(v*255)))
const packed=(c:V3)=>(byte(c[0])|byte(c[1])<<8|byte(c[2])<<16|255<<24)>>>0

/** A gigabyte: more than the largest town that may be painted needs. A file can ask for far more. */
const mostWords=1<<28
class Words{
  f=new Float32Array(1<<16);u=new Uint32Array(this.f.buffer);n=0
  room(more:number){
    if(this.n+more<=this.f.length)return
    if(this.n+more>mostWords)throw Error('This town has too much detail to paint')
    const next=new Float32Array(Math.max(this.f.length*2,this.n+more));next.set(this.f);this.f=next;this.u=new Uint32Array(next.buffer)
  }
}
class Corners{
  list=new Uint32Array(1<<16);n=0
  add(a:number,b:number,c:number){
    if(this.n+3>this.list.length){const next=new Uint32Array(this.list.length*2);next.set(this.list);this.list=next}
    this.list[this.n]=a;this.list[this.n+1]=b;this.list[this.n+2]=c;this.n+=3
  }
}
/** Which triangles belong to one part of the town, and the box they fill on screen: left, top, right, bottom. */
export type Part={box:[number,number,number,number],faces:[number,number],balls:[number,number],
  /** The house or landmark it belongs to. */
  of?:string}
export type FaceStyle={u?:V3,v?:V3,origin?:V3,uv?:[number,number][],numbers?:number[],color2?:V3,seed?:number,face?:number,flags?:number}

export class Mesh{
  faces=new Words;balls=new Words
  /** Three numbers a triangle, each a corner in `faces`. Balls need none: their corners always come in fours. */
  private corners=new Corners
  get index(){return this.corners.list.subarray(0,this.corners.n)}
  parts:Part[]=[]
  object=1;face=0;top=-Infinity
  private box:Part['box']=[Infinity,Infinity,-Infinity,-Infinity]
  private seed=1;private from=[0,0];private of?:string

  private dice(){return this.seed=this.seed+7919>>>0}
  /** Everything `draw` adds can be skipped together when it is out of sight. The seed is its own, so that a change elsewhere
   *  in the town leaves its patterns alone. */
  part(seed:number,draw:()=>void,of?:string){
    this.of=of;this.seed=seed>>>0;this.next();draw();this.cut()
  }
  /** Ends a part early, so that a long wall does not have to be drawn whole. */
  cut(){
    const [f,b]=this.from,part:Part={box:this.box,faces:[f,this.corners.n],balls:[b,this.balls.n/BALL_WORDS/4],...this.of!==undefined&&{of:this.of}}
    if(part.faces[1]>f||part.balls[1]>b)this.parts.push(part)
    this.from=[part.faces[1],part.balls[1]];this.box=[Infinity,Infinity,-Infinity,-Infinity]
  }
  /** Lets go of the corners once the GPU has them. */
  shed(){this.faces=new Words;this.balls=new Words;this.corners=new Corners}
  /** From here on a new object, with a full outline around it. */
  next(){this.object++;this.face=0}
  private see(x:number,y:number,r=0){const b=this.box;b[0]=Math.min(b[0],x-r);b[1]=Math.min(b[1],y-r);b[2]=Math.max(b[2],x+r);b[3]=Math.max(b[3],y+r)}

  /** A flat face with three corners or more. It is left out when it turns away from the reader. */
  poly(p:V3[],material:Material,color:V3,s:FaceStyle={},outward?:V3){
    // A town has half a million faces, so this makes as few arrays as it can.
    const [ox,oy,oz]=p[0];let nx=0,ny=0,nz=0
    for(let i=2;i<p.length;i++){
      const a=p[i-1],b=p[i],ax=a[0]-ox,ay=a[1]-oy,az=a[2]-oz,bx=b[0]-ox,by=b[1]-oy,bz=b[2]-oz
      nx+=ay*bz-az*by;ny+=az*bx-ax*bz;nz+=ax*by-ay*bx
    }
    const size=Math.hypot(nx,ny,nz);if(size<1e-6)return
    let n:V3=[nx/size,ny/size,nz/size]
    const toward=n[1]*LEAN+n[2]
    if(outward){
      if(dot(n,outward)<0)n=[-n[0],-n[1],-n[2]]
      if(n[1]*LEAN+n[2]<.002)return
    }else if(toward<0)n=[-n[0],-n[1],-n[2]]
    let u=s.u??sub(p[1],p[0]);const lean=dot(u,n);u=unit([u[0]-n[0]*lean,u[1]-n[1]*lean,u[2]-n[2]*lean])
    let v=cross(n,u);if(s.v&&dot(v,s.v)<0)v=[-v[0],-v[1],-v[2]]
    const o=s.origin??p[0],w=this.faces,first=w.n/FACE_WORDS,num=s.numbers??[],mat=materials.indexOf(material)|(s.flags??0)<<8
    const c1=packed(color),c2=packed(s.color2??color),face=s.face??++this.face,seed=s.seed??this.dice()
    w.room(p.length*FACE_WORDS)
    const {f,u:t}=w,uv=s.uv,n0=num[0]??0,n1=num[1]??0,n2=num[2]??0,n3=num[3]??0
    for(let i=0;i<p.length;i++){
      const k=w.n,q=p[i],x=q[0],y=q[1],z=q[2],dx=x-o[0],dy=y-o[1],dz=z-o[2];w.n+=FACE_WORDS
      f[k]=x;f[k+1]=y;f[k+2]=z;f[k+3]=n[0];f[k+4]=n[1];f[k+5]=n[2];f[k+6]=u[0];f[k+7]=u[1];f[k+8]=u[2]
      f[k+9]=uv?uv[i][0]:dx*u[0]+dy*u[1]+dz*u[2];f[k+10]=uv?uv[i][1]:dx*v[0]+dy*v[1]+dz*v[2]
      f[k+11]=n0;f[k+12]=n1;f[k+13]=n2;f[k+14]=n3
      t[k+15]=c1;t[k+16]=c2;t[k+17]=mat;t[k+18]=this.object;t[k+19]=face;t[k+20]=seed
      this.see(x,y-LEAN*z);if(z>this.top)this.top=z
    }
    for(let i=2;i<p.length;i++)this.corners.add(first,first+i-1,first+i)
  }
  /** An egg with radii along its own x and y, and up. */
  ball([x,y,z]:V3,[rx,ry,rz]:V3,material:Material,color:V3,rough=0,turn=0,face=++this.face){
    const w=this.balls,mat=materials.indexOf(material),c=packed(color),seed=this.dice();w.room(4*BALL_WORDS)
    for(let i=0;i<4;i++){
      const k=w.n,f=w.f,t=w.u;w.n+=BALL_WORDS
      f[k]=x;f[k+1]=y;f[k+2]=z;f[k+3]=rx;f[k+4]=ry;f[k+5]=rz;f[k+6]=turn;f[k+7]=rough
      t[k+8]=c;t[k+9]=mat;t[k+10]=this.object;t[k+11]=face;t[k+12]=seed
    }
    this.see(x,y-LEAN*z,(Math.max(rx,ry)+LEAN*rz)*1.3);this.top=Math.max(this.top,z+rz)
  }
}
