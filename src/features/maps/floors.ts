import type {Chart,Point,Shape} from './model.ts'
import {worldPoints} from './geometry.ts'

// Keep the full chart in history. This projection belongs only to the view.
export function floorScene(chart:Chart,preview:boolean):Chart{
  const floor=chart.floor??0,alpha=preview?Math.min(1,chart.ghost??0):0
  const active:Shape[]=[],adjacent:Shape[]=[]
  for(const s of chart.shapes){
    if(chart.hideRoofs&&s.kind==='roof')continue
    const distance=Math.abs((s.floor??0)-floor)
    if(distance===0)active.push(s)
    // Ghost masks must never erase the paint or fog of the active floor.
    else if(distance===1&&alpha>0&&!['cutout','erase','fog','reveal'].includes(s.kind))
      adjacent.push({...s,opacity:(s.opacity??1)*alpha})
  }
  return {...chart,shapes:adjacent.concat(active)}
}

export function stairsPair(p:Point,from:number,to:number,detail:number):Shape[]{
  if(from===to||!Number.isSafeInteger(from)||!Number.isSafeInteger(to))
    throw Error('Choose two different floors.')
  return [from,to].map((floor,i)=>({
    id:crypto.randomUUID(),kind:'stairs',floor,destinationFloor:i?from:to,
    points:[[p[0],p[1]] as Point],detail
  }))
}

// Project onto finite edges in world space, including rotated rooms. For a
// curved wall, flatten the same Catmull-Rom spans as geometry.smoothPath.
export function smartJoin(p:Point,chart:Chart,radius:number):Point{
  if(!(radius>0))return p
  const hidden=new Set(chart.sheets?.filter(l=>l.hidden||l.opacity===0).map(l=>l.id))
  const [x,y]=p
  let best=radius*radius,result=p
  function edge([a,b]:Point,[c,d]:Point){
    const dx=c-a,dy=d-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
    const u=a+t*dx,v=b+t*dy,r=(x-u)**2+(y-v)**2
    if(r<=best){best=r;result=[u,v]}
  }
  for(const s of chart.shapes){
    if((s.floor??0)!==(chart.floor??0)||s.opacity===0||hidden.has(s.layer??'')||s.points.length<2)continue
    if(s.kind==='room'){
      const [a,b]=s.points[0],[c,d]=s.points.at(-1)!
      const corners=worldPoints({...s,points:[[a,b],[c,b],[c,d],[a,d]]})
      for(let j=0;j<4;j++)edge(corners[j],corners[(j+1)%4])
      continue
    }
    if(!['wall','rampart','cave','corridor'].includes(s.kind)&&s.routeStyle!=='Wall')continue
    const points=worldPoints(s)
    if(s.kind==='cave')points.push(points[0])
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      if(!s.smooth||s.kind==='corridor'||points.length<3){edge(a,b);continue}
      const prev=points[i-2]??a,next=points[i+1]??b
      let start=a
      const n=Math.min(96,Math.max(8,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/radius)))
      for(let j=1;j<=n;j++){
        const t=j/n,u=1-t
        const at=(k:number)=>u*u*u*a[k]+3*u*u*t*(a[k]+(b[k]-prev[k])/6)+
          3*u*t*t*(b[k]-(next[k]-a[k])/6)+t*t*t*b[k]
        const end:Point=[at(0),at(1)]
        edge(start,end)
        start=end
      }
    }
  }
  return result
}
