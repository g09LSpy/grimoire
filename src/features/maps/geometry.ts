import type {Shape,Point} from './model.ts'

type Box=[number,number,number,number]

// Convert each Catmull?Rom span to an SVG cubic without changing its knots.
export function smoothPath(p:Point[],closed=false):string {
  let n=p.length
  if(!n)return ''
  if(closed&&n>1&&p[0][0]===p[n-1][0]&&p[0][1]===p[n-1][1])n--
  if(n<3)return 'M'+p.slice(0,n).join('L')+(closed?'Z':'')
  const at=(i:number)=>p[closed?(i+n)%n:Math.max(0,Math.min(n-1,i))]
  let path='M'+p[0]
  for(let i=0;i<(closed?n:n-1);i++){
    const a=at(i-1),b=at(i),c=at(i+1),d=at(i+2)
    const x=b[0]+(c[0]-a[0])/6,y=b[1]+(c[1]-a[1])/6
    const u=c[0]-(d[0]-b[0])/6,v=c[1]-(d[1]-b[1])/6
    path+='C'+x+','+y+' '+u+','+v+' '+c
  }
  return path+(closed?'Z':'')
}

/** The outline of an area for a view of one part of it. Every stretch that stays beyond one side of the box becomes a single
 *  line there. What lies inside the box is the same to the last digit, and a coast of thousands of points becomes a few. */
export function outlineIn(p:Point[],smooth:boolean,[l,t,r,b]:Box):string{
  let n=p.length
  if(smooth&&n>1&&p[0][0]===p[n-1][0]&&p[0][1]===p[n-1][1])n--
  smooth&&=n>2
  // The sides of the box that a point lies beyond, as bits.
  const side=(x:number,y:number)=>(x<l?1:x>r?2:0)|(y<t?4:y>b?8:0)
  let path='M'+p[0],beyond=0,end:Point|undefined
  for(let i=0;i<n;i++){
    const from=p[i],to=p[(i+1)%n]
    let away=side(from[0],from[1])&side(to[0],to[1]),x=0,y=0,u=0,v=0
    if(smooth){
      // The same curve as smoothPath. It stays within its four control points.
      const a=p[(i+n-1)%n],d=p[(i+2)%n]
      x=from[0]+(to[0]-a[0])/6;y=from[1]+(to[1]-a[1])/6
      u=to[0]-(d[0]-from[0])/6;v=to[1]-(d[1]-from[1])/6
      away&=side(x,y)&side(u,v)
    }
    if(end&&beyond&away){beyond&=away;end=to;continue}
    if(end){path+='L'+end;end=undefined}
    if(away){beyond=away;end=to}
    else if(smooth)path+='C'+x+','+y+' '+u+','+v+' '+to
    else if(i<n-1)path+='L'+to
  }
  return path+'Z'
}

// Iterative Ramer?Douglas?Peucker. Use distance to the finite segment so
// reversing direction along a straight road does not erase its turnaround.
export function simplify(p:Point[],tolerance:number):Point[]{
  if(p.length<=2||!(tolerance>0))return p.slice()
  const keep=new Uint8Array(p.length),stack=[0,p.length-1]
  keep[0]=keep[p.length-1]=1
  while(stack.length){
    const j=stack.pop()!,i=stack.pop()!
    const [x,y]=p[i],dx=p[j][0]-x,dy=p[j][1]-y,len=dx*dx+dy*dy
    let best=tolerance*tolerance,split=-1
    for(let k=i+1;k<j;k++){
      const u=p[k][0]-x,v=p[k][1]-y
      const t=len?Math.max(0,Math.min(1,(u*dx+v*dy)/len)):0
      const distance=(u-t*dx)**2+(v-t*dy)**2
      if(distance>best){best=distance;split=k}
    }
    if(split>0){
      keep[split]=1
      if(split-i>1)stack.push(i,split)
      if(j-split>1)stack.push(split,j)
    }
  }
  return p.filter((_,i)=>keep[i])
}

export function projector(s:Shape){
  const [x,y]=s.points[0],a=(s.angle||0)*Math.PI/180
  const cos=Math.cos(a)*(s.size??1),sin=Math.sin(a)*(s.size??1)
  return ([u,v]:Point):Point=>[x+(u-x)*cos-(v-y)*sin,y+(u-x)*sin+(v-y)*cos]
}

export function worldPoints(s:Shape):Point[]{
  return s.points.length?s.points.map(projector(s)):[]
}

export function bounds(s:Shape):Box{
  const p=s.points
  if(!p.length)return [Infinity,Infinity,-Infinity,-Infinity]
  const [x,y]=p[0],[u,v]=p[p.length-1],project=projector(s)
  let left=x,top=y,right=x,bottom=y
  const take=([a,b]:Point)=>{
    left=Math.min(left,a);right=Math.max(right,a)
    top=Math.min(top,b);bottom=Math.max(bottom,b)
  }
  for(let i=1;i<p.length;i++)take(project(p[i]))
  const size=Math.abs(s.size??1),unit=size*(s.detail??1)
  if(s.kind==='custom'&&(s.imageWidth||s.imageHeight)){
    const d=s.detail??1,w=(s.imageWidth??1)*d/2,h=(s.imageHeight??1)*d/2
    for(const dx of [-w,w])for(const dy of [-h,h])take(project([x+dx,y+dy]))
  }else if(s.kind==='sphere'){
    const r=(Math.hypot(u-x,v-y)||1)*size
    take([x-r,y-r]);take([x+r,y+r])
  }else if(s.kind==='cone'){
    take(project([u+(y-v)/2,v+(u-x)/2]))
    take(project([u-(y-v)/2,v-(u-x)/2]))
  }else if(s.kind==='cube'){
    const edge=Math.max(Math.abs(u-x),Math.abs(v-y))||1
    const a=x+(u<x?-edge:edge),b=y+(v<y?-edge:edge)
    take(project([a,y]));take(project([x,b]));take(project([a,b]))
  }else if(s.kind==='room'||s.kind==='fog'||s.kind==='reveal'){
    take(project([x,v]));take(project([u,y]))
  }else if(s.kind==='label'&&p.length===2){
    take(project([(x+u)/2,(y+v)/2-Math.hypot(u-x,v-y)*.14]))
  }
  // Cubic control points can project up to 1/6 of the knot span outside
  // its box. Also reserve room for full rotated text and light halos.
  const textWidth=(.42+Math.max(0,s.tracking??0))*(s.align==='start'||s.align==='end'?2:1)
  const pad=unit*Math.max(['paint','erase','coast','cutout'].includes(s.kind)?(s.weight??1)*(s.scatter||(s.hardness??1)<1?1.65:s.square?.89:s.tip==='shore'?.95:s.tip?.66:.58):0,s.kind==='light'?(s.radius??4)+.1:1,s.label?1.6+s.label.length*textWidth:0)
  const curved=p.length>2&&!['paint','erase','coast','cutout'].includes(s.kind)
  const dx=pad+(curved?(right-left)/6:0),dy=pad+(curved?(bottom-top)/6:0)
  return [left-dx,top-dy,right+dx,bottom+dy]
}

// Flat packed bounds preserve painter order without sorting query results.
// Contiguous batches skip offscreen settlements with no per-cell duplication.
export function makeIndex(shapes:Shape[]):(box:Box,zoom:number)=>Shape[]{
  const batch=32,n=shapes.length,boxes=new Float64Array(6*n)
  const blocks=new Float64Array(6*Math.ceil(n/batch))
  for(let i=0;i<n;i++){
    const s=shapes[i],k=i*6,b=Math.floor(i/batch)*6
    boxes.set(bounds(s),k)
    boxes[k+4]=s.reveal??0;boxes[k+5]=s.until??Infinity
    for(let j=0;j<6;j++){
      const a=blocks[b+j],v=boxes[k+j]
      blocks[b+j]=i%batch===0?v:j<2||j===4?Math.min(a,v):Math.max(a,v)
    }
  }
  return ([left,top,right,bottom],zoom)=>{
    const visible:Shape[]=[]
    const hit=(data:Float64Array,k:number)=>zoom>=data[k+4]&&zoom<data[k+5]&&
      data[k]<=right&&data[k+1]<=bottom&&data[k+2]>=left&&data[k+3]>=top
    for(let i=0,b=0;i<n;i+=batch,b+=6){
      if(!hit(blocks,b))continue
      const end=Math.min(n,i+batch)
      for(let j=i;j<end;j++)if(hit(boxes,j*6))visible.push(shapes[j])
    }
    return visible
  }
}
