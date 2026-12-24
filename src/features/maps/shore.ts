import {outlineIn,worldPoints} from './geometry.ts'
import type {Chart,Point,Shape} from './model.ts'

// Painted coasts. Every stroke of land is a field that is positive on land. Adding takes the higher value and cutting the
// lower one, so strokes that touch have one coastline. The line is traced again for each tile at the size it is shown,
// from the strokes alone. It stays sharp at any zoom, and nothing but the strokes is saved.
export type Box=[number,number,number,number]
export type View={box:Box,step:number}
/** The most that a rough edge moves, as a part of the brush width. */
const wander=.42
export const defaultRoughness=.6
const isStroke=(s:Shape)=>s.kind==='coast'||s.kind==='cutout'
/** Whether the map shows painted coasts: it has land from the coast brush, or the switch is on for all of its land. */
export const hasShore=(c:Chart)=>!!c.coastline||c.shapes.some(s=>s.kind==='coast'&&s.tip==='shore')
/** The grounds that a painted coast needs, besides those that its marks name. */
export const shoreGrounds=(c:Chart)=>hasShore(c)?['sea','heath']:[]
/** Whether a mark is part of the coast. The faint marks of another floor are not. */
export const inShore=(c:Chart,s:Shape)=>(s.floor??0)===(c.floor??0)&&s.points.length>0&&s.opacity!==0&&
  (s.kind==='cutout'||s.kind==='coast'&&(s.tip==='shore'||!!c.coastline)||s.kind==='land'&&!!c.coastline&&s.points.length>2)
// Light and ripples grow with the map, so that they look the same on a whole sheet.
const breadth=(c:Chart)=>Math.max(.4,Math.min(3,Math.min(c.cols,c.rows)/24))
/** How far the light around the coast reaches, in cells. */
export const shoreReach=(c:Chart)=>2*breadth(c)

type Grid={x:number,y:number,w:number,h:number,step:number,v:Float32Array}
const far=1e3
function grid([l,t,r,b]:Box,step:number,pad:number):Grid{
  // Whole steps from the corner of the map: neighbouring tiles share their samples.
  const i=Math.floor(l/step)-pad,j=Math.floor(t/step)-pad
  const w=Math.ceil(r/step)+pad-i+1,h=Math.ceil(b/step)+pad-j+1
  return {x:i*step,y:j*step,w,h,step,v:new Float32Array(w*h).fill(-far)}
}
function hash(i:number,j:number,seed:number){
  let n=Math.imul(i,374761393)+Math.imul(j,668265263)+seed|0
  n=Math.imul(n^n>>>13,1274126177)
  return ((n^n>>>16)>>>0)/2147483648-1
}
function noise(x:number,y:number,seed:number){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v)
  const a=hash(i,j,seed),b=hash(i+1,j,seed),c=hash(i,j+1,seed),d=hash(i+1,j+1,seed)
  return a+(b-a)*s+(c-a)*t+(a-b-c+d)*s*t
}
// Bays, points and notches between -1 and 1, for an edge that moves by `amp` brush widths. They follow from the brush alone
// and not from the size of the map, so a child map shows the coast of its parent. None is steeper than its length allows:
// that would leave specks of land.
const steep=.18
function ragged(from:string,width:number,amp:number){
  let seed=2166136261
  for(const c of from)seed=Math.imul(seed^c.charCodeAt(0),16777619)
  const waves:[number,number][]=[]
  for(let n=0;n<6;n++){
    const wave=1.3/2**n
    waves.push([1/(wave*width),Math.min(.74*Math.sqrt(wave),steep*wave/amp)])
  }
  return (x:number,y:number)=>{
    let sum=0
    for(let k=0;k<waves.length;k++)sum+=waves[k][1]*noise(x*waves[k][0],y*waves[k][0],seed+k*1013|0)
    return Math.max(-1,Math.min(1,sum))
  }
}
const roughnessOf=(s:Shape)=>s.tip==='shore'?s.roughness??defaultRoughness:s.tip==='rough'?.4:0

function addStroke(g:Grid,s:Shape){
  const unit=(s.detail??1)*Math.abs(s.size??1),width=(s.weight??1)*unit,cut=s.kind==='cutout'
  // A mark thinner than the samples still has to be hit by one of them.
  const r=Math.max(width/2,g.step*.7),amp=wander*width*roughnessOf(s),reach=r+amp+g.step*1.5
  const world=worldPoints(s),points=world.filter((p,i)=>!i||i===world.length-1)
  if(world.length>2){
    points.length=1
    for(let i=1;i<world.length;i++){
      const [x,y]=points.at(-1)!,[u,v]=world[i]
      if(i===world.length-1||Math.hypot(u-x,v-y)>r*(amp?.15:.06))points.push(world[i])
    }
  }
  let l=Infinity,t=Infinity,right=-Infinity,b=-Infinity
  for(const [x,y] of points){l=Math.min(l,x);right=Math.max(right,x);t=Math.min(t,y);b=Math.max(b,y)}
  const column=(x:number)=>Math.max(0,Math.min(g.w,Math.ceil((x-g.x)/g.step))),line=(y:number)=>Math.max(0,Math.min(g.h,Math.ceil((y-g.y)/g.step)))
  const x0=column(l-reach),x1=column(right+reach),y0=line(t-reach),y1=line(b+reach),w=x1-x0
  if(w<=0||y1<=y0)return
  // Three samples from the edge a value says enough: this is land, or this is sea. Most samples need no more work then.
  const sure=g.step*3,inner=r-amp-sure,done=inner>0?inner*inner:-1
  const near=new Float32Array(w*(y1-y0)).fill(Infinity)
  for(let k=points.length>1?1:0;k<points.length;k++){
    const [ax,ay]=points[Math.max(0,k-1)],[bx,by]=points[k],dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy
    const i0=column(Math.min(ax,bx)-reach),i1=column(Math.max(ax,bx)+reach),j1=line(Math.max(ay,by)+reach)
    for(let j=line(Math.min(ay,by)-reach);j<j1;j++){
      const py=g.y+j*g.step-ay,above=Math.max(0,Math.min(ay,by)-ay-py,py-Math.max(ay,by)+ay)
      // The part of this row that the round end of the brush can reach.
      const half=Math.sqrt(Math.max(0,reach*reach-above*above)),to=Math.min(i1,column(Math.max(ax,bx)+half))
      for(let i=Math.max(i0,column(Math.min(ax,bx)-half));i<to;i++){
        const n=(j-y0)*w+i-x0,now=g.v[j*g.w+i]
        if(near[n]<=done||(cut?now<=-sure:now>=sure))continue
        const px=g.x+i*g.step-ax,at=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0
        const d=(px-at*dx)**2+(py-at*dy)**2
        if(d<near[n])near[n]=d
      }
    }
  }
  // The edge belongs to the stroke: it moves, turns, grows and is copied along with it.
  const edge=amp?ragged(String(s.seed??s.points.length+'/'+s.weight),s.weight??1,amp/width):undefined,[ox,oy]=points[0],a=-(s.angle??0)*Math.PI/180
  const cos=Math.cos(a)/unit,sin=Math.sin(a)/unit
  for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++){
    const d=near[(j-y0)*w+i-x0]
    if(d===Infinity)continue
    const n=j*g.w+i
    let value=r-Math.sqrt(d)
    // Nothing to do where other land, or the open sea, already decides.
    if(cut?g.v[n]<=-value-amp:g.v[n]>=value+amp)continue
    if(edge&&Math.abs(value)<=amp+g.step*1.5){
      const x=g.x+i*g.step-ox,y=g.y+j*g.step-oy
      value+=amp*edge(x*cos-y*sin,x*sin+y*cos)
    }
    g.v[n]=cut?Math.min(g.v[n],-value):Math.max(g.v[n],Math.min(sure,value))
  }
}
// The same curve as geometry.smoothPath, as short lines.
function curve(p:Point[]):Point[]{
  let n=p.length
  if(p[0][0]===p[n-1][0]&&p[0][1]===p[n-1][1])n--
  if(n<3)return p
  const out:Point[]=[]
  for(let i=0;i<n;i++){
    const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n],d=p[(i+2)%n]
    for(let k=0;k<5;k++){
      const t=k/5,m=1-t,at=(q:0|1)=>m*m*m*b[q]+3*m*m*t*(b[q]+(c[q]-a[q])/6)+3*m*t*t*(c[q]-(d[q]-b[q])/6)+t*t*t*c[q]
      out.push([at(0),at(1)])
    }
  }
  return out
}
function addArea(g:Grid,s:Shape){
  const points=s.smooth?curve(worldPoints(s)):worldPoints(s),{step}=g,band=1.5*step
  // Only the part of the grid around this land.
  let l=Infinity,t=Infinity,right=-Infinity,b=-Infinity
  for(const [x,y] of points){l=Math.min(l,x);right=Math.max(right,x);t=Math.min(t,y);b=Math.max(b,y)}
  const i0=Math.max(0,Math.floor((l-g.x)/step)-2),j0=Math.max(0,Math.floor((t-g.y)/step)-2)
  const w=Math.min(g.w,Math.ceil((right-g.x)/step)+3)-i0,h=Math.min(g.h,Math.ceil((b-g.y)/step)+3)-j0
  if(w<=0||h<=0)return
  const x=g.x+i0*step,y=g.y+j0*step
  const near=new Float32Array(w*h).fill(Infinity),rows:[number,number][][]=Array.from({length:h},()=>[])
  for(let k=0;k<points.length;k++){
    const [ax,ay]=points[k],[bx,by]=points[(k+1)%points.length],dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy
    if(dy)for(let j=Math.max(0,Math.ceil((Math.min(ay,by)-y)/step));j<h&&y+j*step<Math.max(ay,by);j++)
      rows[j].push([ax+(y+j*step-ay)*dx/dy,Math.sign(dy)])
    for(let j=Math.max(0,Math.ceil((Math.min(ay,by)-band-y)/step));j<h&&y+j*step<=Math.max(ay,by)+band;j++){
      const py=y+j*step-ay
      // Only the samples of this row that lie along the edge.
      let from=Math.min(ax,bx)-band,to=Math.max(ax,bx)+band
      if(Math.abs(dy)>1e-9){
        const p=(py-band)/dy,q=(py+band)/dy,lo=Math.max(0,Math.min(p,q)),hi=Math.min(1,Math.max(p,q))
        if(lo>hi)continue
        from=Math.min(ax+lo*dx,ax+hi*dx)-band;to=Math.max(ax+lo*dx,ax+hi*dx)+band
      }
      for(let i=Math.max(0,Math.ceil((from-x)/step));i<w&&x+i*step<=to;i++){
        const px=x+i*step-ax,at=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0
        const d=Math.hypot(px-at*dx,py-at*dy),n=j*w+i
        if(d<near[n])near[n]=d
      }
    }
  }
  for(let j=0;j<h;j++){
    const row=rows[j].sort((a,b)=>a[0]-b[0])
    let k=0,winding=0
    for(let i=0;i<w;i++){
      while(k<row.length&&row[k][0]<=x+i*step)winding+=row[k++][1]
      const n=(j+j0)*g.w+i+i0,d=Math.min(far,near[j*w+i]),value=winding?d:-d
      if(value>g.v[n])g.v[n]=value
    }
  }
}
function fill(g:Grid,shapes:Shape[]){
  for(const s of shapes)isStroke(s)?addStroke(g,s):addArea(g,s)
  return g
}

// A new stroke comes on top of the ones before it, so the field of a tile that was drawn a moment ago is its start.
const kept=new Map<string,{shapes:Shape[],v:Float32Array}>()
function field(box:Box,step:number,shapes:Shape[]){
  const g=grid(box,step,3),key=[g.x,g.y,g.w,g.h,step].join(),old=kept.get(key)
  const start=old&&old.shapes.length<=shapes.length&&old.shapes.every((s,i)=>s===shapes[i])?old:undefined
  if(start)g.v.set(start.v)
  fill(g,shapes.slice(start?.shapes.length??0))
  kept.delete(key)
  // Together at most as much as 64 single tiles took before.
  kept.set(key,{shapes,v:g.v})
  let room=8e6
  for(const {v} of kept.values())room-=v.length
  for(const [name,{v}] of kept){if(room>=0)break;kept.delete(name);room+=v.length}
  return g
}

// The follower of each edge of the grid. Every ring clears its own steps, so one list serves all levels and all tiles.
let next=new Int32Array(0)
/** Closed rings around everything above the level, or below it with side -1. The rim of the grid counts as outside. */
function rings({x,y,w,h,step,v}:Grid,level=0,side=1):Point[][]{
  const at=(i:number,j:number)=>i<=0||j<=0||i>=w-1||j>=h-1?-far:side*v[j*w+i]-level
  // An edge of the grid is crossed once on the way in and once on the way out, so each has one follower.
  if(next.length<2*w*h)next=new Int32Array(2*w*h).fill(-1)
  const middle=(i:number,j:number)=>at(i,j)+at(i+1,j)+at(i+1,j+1)+at(i,j+1)
  const starts:number[]=[]
  const link=(a:number,b:number)=>{next[a]=b;starts.push(a)}
  for(let j=0;j<h-1;j++)for(let i=0,ahead=0;i<w-1;i++){
    // The right side of one square is the left side of the next.
    const near=ahead,u=i+1
    ahead=u>=w-1?0:(j>0&&side*v[j*w+u]-level>0?2:0)|(j<h-2&&side*v[(j+1)*w+u]-level>0?4:0)
    const kind=ahead|(near&2?1:0)|(near&4?8:0)
    if(!kind||kind===15)continue
    const n=2*(j*w+i),top=n,left=n+1,bottom=n+2*w,right=n+3
    switch(kind){
      case 1:link(left,top);break
      case 2:link(top,right);break
      case 3:link(left,right);break
      case 4:link(right,bottom);break
      case 6:link(top,bottom);break
      case 7:link(left,bottom);break
      case 8:link(bottom,left);break
      case 9:link(bottom,top);break
      case 11:link(bottom,right);break
      case 12:link(right,left);break
      case 13:link(right,top);break
      case 14:link(top,left);break
      case 5:if(middle(i,j)>0){link(left,bottom);link(right,top)}else{link(left,top);link(right,bottom)};break
      case 10:if(middle(i,j)>0){link(top,left);link(bottom,right)}else{link(top,right);link(bottom,left)}
    }
  }
  const point=(e:number):Point=>{
    const n=e>>1,i=n%w,j=(n-i)/w,a=at(i,j),down=e&1,b=down?at(i,j+1):at(i+1,j),t=a/(a-b)
    return down?[x+i*step,y+(j+t)*step]:[x+(i+t)*step,y+j*step]
  }
  const out:Point[][]=[]
  for(const start of starts){
    if(next[start]<0)continue
    const ring:Point[]=[]
    for(let e=start;next[e]>=0;){ring.push(point(e));const to=next[e];next[e]=-1;e=to}
    if(ring.length>2)out.push(ring)
  }
  return out
}
/** Rounded through the middle of each piece, so that no corner of the grid shows. */
function path(all:Point[][],step:number){
  const digits=10**Math.max(2,Math.min(8,Math.ceil(-Math.log10(step))+1)),f=(n:number)=>Math.round(n*digits)/digits
  return all.map(ring=>{
    const middle=(i:number)=>{const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];return f((a+c)/2)+' '+f((b+d)/2)}
    let d='M'+middle(ring.length-1)
    for(let i=0;i<ring.length;i++)d+='Q'+f(ring[i][0])+' '+f(ring[i][1])+' '+middle(i)
    return d+'Z'
  }).join('')
}

/** The distance to the coast for each sample, negative on land. It works with squares until the end. */
function distances(g:Grid,coast:Point[][]):Grid{
  const {x,y,w,h,step,v}=g,nx=new Float32Array(w*h),ny=new Float32Array(w*h),d=new Float32Array(w*h).fill(Infinity)
  for(const ring of coast)for(let k=0;k<ring.length;k++){
    const [ax,ay]=ring[k],[bx,by]=ring[(k+1)%ring.length],dx=bx-ax,dy=by-ay,length=dx*dx+dy*dy
    const i0=Math.max(0,Math.floor((Math.min(ax,bx)-x)/step)-1),i1=Math.min(w-1,Math.ceil((Math.max(ax,bx)-x)/step)+1)
    const j1=Math.min(h-1,Math.ceil((Math.max(ay,by)-y)/step)+1)
    for(let j=Math.max(0,Math.floor((Math.min(ay,by)-y)/step)-1);j<=j1;j++)for(let i=i0;i<=i1;i++){
      const px=x+i*step-ax,py=y+j*step-ay,at=length?Math.max(0,Math.min(1,(px*dx+py*dy)/length)):0
      const q=(px-at*dx)**2+(py-at*dy)**2,n=j*w+i
      if(q<d[n]){d[n]=q;nx[n]=ax+at*dx;ny[n]=ay+at*dy}
    }
  }
  // Each sample takes over the nearest point of a neighbour, down the grid and back up.
  const take=(i:number,j:number,n:number,m:number)=>{
    if(d[m]===Infinity)return
    const q=(x+i*step-nx[m])**2+(y+j*step-ny[m])**2
    if(q<d[n]){d[n]=q;nx[n]=nx[m];ny[n]=ny[m]}
  }
  for(const way of [1,-1]){
    for(let row=0;row<h;row++){
      const j=way>0?row:h-1-row,back=j-way
      if(back>=0&&back<h)for(let i=0;i<w;i++){
        const n=j*w+i,m=back*w+i
        take(i,j,n,m);if(i)take(i,j,n,m-1);if(i<w-1)take(i,j,n,m+1)
      }
      for(let i=1;i<w;i++)take(i,j,j*w+i,j*w+i-1)
      for(let i=w-2;i>=0;i--)take(i,j,j*w+i,j*w+i+1)
    }
  }
  for(let n=0;n<d.length;n++){const q=Math.min(far,Math.sqrt(d[n]));d[n]=v[n]>0?-q:q}
  return {...g,v:d}
}

/** One stroke by itself: for the live preview, a sample, and a cut through land of another kind. */
export function strokeOutline(s:Shape){
  const local={...s,angle:0,size:1,detail:1},w=s.weight??1,pad=w*(.5+wander)
  const xs=s.points.map(p=>p[0]),ys=s.points.map(p=>p[1])
  const low=(n:number[])=>n.reduce((a,b)=>Math.min(a,b)),high=(n:number[])=>n.reduce((a,b)=>Math.max(a,b))
  const box:Box=[low(xs)-pad,low(ys)-pad,high(xs)+pad,high(ys)+pad]
  const step=Math.max(w/26,Math.sqrt((box[2]-box[0])*(box[3]-box[1])/90000))
  return path(rings(fill(grid(box,step,3),[local])),step)
}

/** A view of the whole map, for an export or a small picture. */
export const wholeView=(c:Chart):View=>({box:[0,0,c.cols,c.rows],step:Math.max(.04,Math.sqrt(c.cols*c.rows/700000))})

/** The marks of one layer as painted land. `ink` gives the paint of a mark. */
export function shoreArt(chart:Chart,shapes:Shape[],{box,step}:View,defs:Map<string,string>,ink:(s:Shape)=>string){
  const land=shapes.filter(s=>s.kind!=='cutout')
  if(!land.length)return ''
  const k=breadth(chart),reach=shoreReach(chart)
  const coast=path(rings(field(box,step,shapes)),step)
  // Light and ripples come from further away. They are smooth, so a coarser grid will do.
  const wide=Math.max(step,reach/24),around=field([box[0]-reach,box[1]-reach,box[2]+reach,box[3]+reach],wide,shapes)
  const away=distances(around,rings(around))
  // Everything within this distance of the coast: at sea and all land, or on land and all sea.
  const sea=(level:number,side=1)=>path(rings(away,-level,-side),wide)
  // Lines stay thin when the map is enlarged, and thinner than the margin of the tile.
  const line=(width:number)=>+Math.min(width*k,step*2).toPrecision(3)
  const draw=(d:string,extra:string)=>d?`<path d="${d}" ${extra}/>`:''
  let out=''
  // More and fainter steps when the map is enlarged, so that no bands show.
  const steps=Math.round(Math.max(12,Math.min(36,reach/step/8))),faint=(n:number,of:number)=>+(1-(1-n)**(1/of)).toPrecision(3)
  for(let i=0;i<steps;i++)out+=draw(sea(reach*(1-i/steps)**1.35),`fill="#a9d6dc" opacity="${faint(.035+i/steps*.09,steps/12)}"`)
  for(const [level,opacity] of [[.3,.34],[.17,.6]])out+=draw(sea(level*k),`fill="none" stroke="#d6eef0" stroke-width="${line(.035)}" opacity="${opacity}"`)
  if(!coast)return out
  const id='coast-'+defs.size,paints=land.map(s=>{
    const unit=(s.detail??1)*Math.abs(s.size??1)
    return {s,width:(s.weight??1)*unit*(1+2*wander*roughnessOf(s)),ink:ink({...s,points:worldPoints(s),angle:0,size:1,detail:1,weight:(s.weight??1)*unit})}
  })
  defs.set(id,`<clipPath id="${id}"><path d="${coast}"/></clipPath>`)
  out+=draw(coast,`fill="${paints[0].ink}"`)+`<g clip-path="url(#${id})">`
  // Land in another colour or ground keeps it, inside the one coastline.
  let first=true
  for(const {s,width,ink} of paints){
    if(first&&ink===paints[0].ink)continue
    first=false
    const p=worldPoints(s)
    out+=isStroke(s)?p.length===1?`<circle cx="${p[0][0]}" cy="${p[0][1]}" r="${width/2}" fill="${ink}"/>`:
      draw('M'+p.join('L'),`fill="none" stroke="${ink}" stroke-width="${width}"`):draw(outlineIn(s.smooth?curve(p):p,false,box),`fill="${ink}"`)
  }
  // Shade along the inside of the coast. It comes from the distances, because the outline also runs around the tile itself.
  const shades=Math.round(steps/3)
  for(let i=0;i<shades;i++)out+=draw(sea(.36*k*(1-i/shades)**1.3,-1),`fill="#2f2a12" opacity="${faint(.36,shades)}"`)
  return out+'</g>'+draw(coast,`fill="none" stroke="#33301a" stroke-width="${line(.05)}" opacity=".8"`)
}
