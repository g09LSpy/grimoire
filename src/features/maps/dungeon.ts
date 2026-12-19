import type {Shape,Chart,Point} from './model.ts'
import {worldPoints} from './geometry.ts'
import {fillInk,safeInk} from './terrain.ts'

export const wallStyles=['Stone','Brick','Wood','Cave rock','Ice','Bone','Flesh','Ruined','Magical force']
export const doorStyles=['Wood','Iron','Portcullis','Secret','Trapped','Barred','Double','Arch']
const tau=Math.PI*2
const unit=(s:Shape)=>(s.detail??1)*(s.size??1)
const opens=(s:Shape)=>s.kind==='window'||s.kind==='door'&&(s.open||s.doorStyle==='Arch')
type Edge=[number,number,number,number]

// Draw and occlude against the same sampled curve, including rotated rooms.
function boundary(s:Shape):Point[]{
  const [a,b]=s.points[0],[x,y]=s.points.at(-1)!
  if(s.kind==='room')return worldPoints({...s,points:[[a,b],[x,b],[x,y],[a,y],[a,b]]})
  const p=worldPoints(s),n=p.length,cave=s.kind==='cave'
  if(n<3||!s.smooth&&!cave)return p
  const at=(i:number)=>p[cave?(i+n)%n:Math.max(0,Math.min(n-1,i))]
  const out:Point[]=[p[0]]
  for(let i=0;i<(cave?n:n-1);i++){
    const A=at(i-1),B=at(i),C=at(i+1),D=at(i+2)
    for(let j=1;j<=6;j++){
      const t=j/6,u=1-t
      const axis=(k:number)=>u*u*(1+2*t)*B[k]+t*t*(1+2*u)*C[k]+.5*t*u*(u*(C[k]-A[k])-t*(D[k]-B[k]))
      out.push([axis(0),axis(1)])
    }
  }
  return out
}

function barriers(chart:Chart,[x,y]:Point,r:number){
  const hidden=new Set(chart.sheets?.filter(l=>l.hidden||l.opacity===0).map(l=>l.id))
  const marks=chart.shapes.filter(s=>s.opacity!==0&&!hidden.has(s.layer??''))
  const holes=marks.filter(opens),edges:Edge[]=[]
  function edge([a,b]:Point,[c,d]:Point,solid=false){
    if(Math.max(a,c)<x-r||Math.min(a,c)>x+r||Math.max(b,d)<y-r||Math.min(b,d)>y+r)return
    const dx=c-a,dy=d-b,len=Math.hypot(dx,dy)
    if(!len)return
    const u=dx/len,v=dy/len,cuts:Point[]=[]
    if(!solid)for(const h of holes){
      const [m,n]=h.points[0],along=(m-a)*u+(n-b)*v,half=unit(h)*.45
      if(Math.abs((m-a)*v-(n-b)*u)>half*.47||along+half<=0||along-half>=len)continue
      cuts.push([Math.max(0,along-half),Math.min(len,along+half)])
    }
    let cursor=0
    for(const [l,h] of cuts.sort((p,q)=>p[0]-q[0])){
      if(l>cursor)edges.push([a+cursor*u,b+cursor*v,a+l*u,b+l*v])
      cursor=Math.max(cursor,h)
    }
    if(cursor<len)edges.push([a+cursor*u,b+cursor*v,c,d])
  }
  for(const s of marks){
    if(s.kind==='door'&&!opens(s)){
      const [a,b]=s.points[0],angle=(s.angle??0)*tau/360,half=unit(s)*.45
      const u=half*Math.cos(angle),v=half*Math.sin(angle)
      edge([a-u,b-v],[a+u,b+v],true)
    }else if(s.kind==='wall'||s.kind==='room'||s.kind==='cave'&&s.points.length>2){
      const points=boundary(s)
      for(let i=1;i<points.length;i++)edge(points[i-1],points[i])
    }
  }
  return edges
}

// Uniform rays round the outer edge. Flanking each corner catches thin shadows
// and the far side of narrow openings without a per-pixel visibility buffer.
export function sight(chart:Chart,p:Point,radius:number):Point[]{
  if(!(radius>0)||!Number.isFinite(radius))return []
  const [x,y]=p,edges=barriers(chart,p,radius)
  const angles=new Set(Array.from({length:96},(_,i)=>i*tau/96))
  for(const edge of edges){
    if(angles.size>=1536)break
    for(const i of [0,2]){
      const a=Math.atan2(edge[i+1]-y,edge[i]-x)
      for(const delta of [-.00001,.00001])angles.add((a+delta+tau)%tau)
    }
  }
  return [...angles].sort((a,b)=>a-b).map(angle=>{
    const u=Math.cos(angle),v=Math.sin(angle)
    let distance=radius
    for(const [a,b,c,d] of edges){
      const h=c-a,k=d-b,det=u*k-v*h
      if(Math.abs(det)<1e-14)continue
      const t=((a-x)*k-(b-y)*h)/det,f=((a-x)*v-(b-y)*u)/det
      if(f>=0&&f<=1&&t>1e-9&&t<distance)distance=t
    }
    return [x+u*distance,y+v*distance]
  })
}

function lamp(s:Shape,chart:Chart,defs:Map<string,string>){
  const [x,y]=s.points[0],r=(s.radius??4)*unit(s),ink=safeInk(s.color,'#ffb245')
  const id='lantern-'+defs.size,mask=id+'-view',t=s.lightType
  const polygon=sight(chart,[x,y],r)
  defs.set(id,`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}"><stop stop-color="#fff5c3"/><stop offset=".23" stop-color="${ink}" stop-opacity=".85"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>
    <clipPath id="${mask}"><polygon points="${polygon.join(' ')}"/></clipPath>`)
  const beam=t==='Cone'?`<path d="M${x},${y}l${r},${-r}v${2*r}Z"/>`:t==='Area'?
    `<rect x="${x-r*.7}" y="${y-r*.7}" width="${1.4*r}" height="${1.4*r}" rx="${.08*r}"/>`:
    `<circle cx="${x}" cy="${y}" r="${r}"/>`
  return `<g clip-path="url(#${mask})" opacity="${Math.min(1,Math.max(0,s.intensity??.85))}"><g transform="rotate(${s.angle??0} ${x} ${y})" fill="url(#${id})">${beam}</g></g><circle cx="${x}" cy="${y}" r="${unit(s)*.09}" fill="#fff5be" stroke="${ink}" stroke-width="${unit(s)*.045}"/>`
}

function gate(s:Shape){
  const [x,y]=s.points[0],style=s.doorStyle,glass=s.kind==='window',metal=style==='Iron'||style==='Portcullis'
  const plank=safeInk(s.color,metal?'#8a9495':style==='Secret'?'#988572':'#b77b45')
  const arch=style==='Arch',open=opens(s)&&!glass
  const shutter=style==='Double'?
    '<path d="M-.43-.09H0V.09H-.43ZM0-.09H.43V.09H0Z"/>':
    '<rect x="-.43" y="-.09" width=".86" height=".18"/>'
  const bars=Array.from({length:5},(_,i)=>`M${(i-2)*.15} -.11v.22`).join('')
  const detail=style==='Portcullis'?`<path d="${bars}"/>`:style==='Barred'?'<path d="M-.37-.12L.37 .12" stroke-width=".08"/>':
    style==='Trapped'?'<path d="M0-.15L.13 .09H-.13Z" fill="#db5839"/>':
    style==='Secret'?'<path d="M.09-.07Q-.09-.15-.08-.03Q-.08 0 0 0T.08 .08Q.03 .13-.09 .07" fill="none"/>':
    '<circle cx="-.3" r=".028"/><circle cx=".3" r=".028"/>'
  return `<g transform="translate(${x} ${y}) rotate(${s.angle??0}) scale(${unit(s)})" stroke="#382b23" stroke-width=".035" fill="${plank}">
    <rect x="-.49" y="-.155" width=".98" height=".31" fill="${glass?'#9ad2d8':'#e6cc98'}" stroke="none"/>
    <path d="M-.51-.19H-.4V.19H-.51ZM.4-.19H.51V.19H.4Z" fill="#866958"/>
    ${glass?'<path d="M-.4-.09H.4M-.4 .09H.4M0-.09V.09" stroke="#38617b"/>':arch?'<path d="M-.42 0Q0-.62 .42 0" fill="none"/>':
      open?'<path d="M-.43 0V-.84H-.31V0Z"/><path d="M-.43-.84A.84 .84 0 0 1 .41 0" fill="none" stroke-dasharray=".07 .08"/>':shutter+detail}
  </g>`
}

export function dungeonArt(s:Shape,chart:Chart,defs:Map<string,string>):string{
  if(s.kind==='light')return lamp(s,chart,defs)
  if(s.kind==='door'||s.kind==='window')return gate(s)
  if(!['wall','cave'].includes(s.kind)||s.points.length<2)return ''
  const cave=s.kind==='cave',p=boundary(s),d='M'+p.join('L')+(cave?'Z':'')
  const i=Math.max(0,wallStyles.indexOf(s.wallStyle??(cave?'Cave rock':'Stone')))
  const colors=['#aa9982','#b56245','#965f35','#72645a','#abdfef','#e1d7ae','#ad5d66','#9b8e79','#9d8aff']
  const dash=['.28 .035','.14 .03','.6 .03','.08 .04 .22 .06','.47 .05','.12 .045','.24 .065','.21 .23 .32 .1','.04 .1']
  const u=unit(s),w=u*(s.weight??1),ink=safeInk(s.color,colors[i])
  const path=(color:string,width:number,pattern='',fill='none')=>
    `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${width*w}"${pattern?' stroke-dasharray="'+pattern.split(' ').map(n=>Number(n)*u).join(' ')+'" stroke-linecap="butt"':''}/>`
  const floor=cave?fillInk({...s,points:p},defs)||'#d1b894':'none'
  return `<g transform="translate(${u*.07} ${u*.12})" opacity=".34">${path('#241d24',.36)}</g>`+
    path(i===8?'#4c3584':'#3e322b',.29,'',floor)+path(ink,.224,dash[i])+path(i===8?'#eae2ff':'#f3dbb3',.035,dash[i])
}
