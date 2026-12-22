import {bounds} from '../geometry.ts'
import type {Point,Shape} from '../model.ts'
import type {Frame} from './context.ts'

export function frameFor(items:Shape[]):Frame{
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,min=0,max=Infinity
  for(const s of items){
    const [x,y,a,z]=bounds(s)
    l=Math.min(l,x);r=Math.max(r,a);t=Math.min(t,y);b=Math.max(b,z)
    min=Math.max(min,.01/(s.size??1));max=Math.min(max,100/(s.size??1))
  }
  return {cx:(l+r)/2,cy:(t+b)/2,rx:(r-l)/2,ry:(b-t)/2,min,max}
}

// Render transforms already apply size and angle around each mark's first
// point. Move its pivot about the common centre, preserving its local knots.
export function transformed(s:Shape,f:Frame,angle:number,scale:number):Shape{
  const k=Math.max(f.min,Math.min(f.max,scale)),a=angle*Math.PI/180
  const dx=s.points[0][0]-f.cx,dy=s.points[0][1]-f.cy
  const u=k*(dx*Math.cos(a)-dy*Math.sin(a))-dx
  const v=k*(dx*Math.sin(a)+dy*Math.cos(a))-dy
  return {...s,points:s.points.map(([x,y])=>[x+u,y+v] as Point),
    size:Math.max(.01,Math.min(100,(s.size??1)*k)),angle:((s.angle??0)+angle)%360}
}

export function angleSnap([x,y]:Point,[u,v]:Point):Point{
  const d=Math.hypot(u-x,v-y),step=Math.PI/12
  const a=Math.round(Math.atan2(v-y,u-x)/step)*step
  return [x+Math.cos(a)*d,y+Math.sin(a)*d]
}
