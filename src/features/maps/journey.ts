import type {Chart,Point,Shape} from './model.ts'
import {route} from './model.ts'
export function distanceLog(points:Point[],chart:Chart,mph:number,factor:number){
  const {distance,hours}=route(points,chart,mph,factor)
  if(!(factor>0&&mph>0&&Number.isFinite(hours)))throw Error('Use positive speeds and multipliers.')
  const daily=mph===4?30:mph===3?24:mph===2?18:mph*8
  const days=hours*mph/daily
  const area=Math.abs(points.reduce((sum,[x,y],i)=>{
    const [u,v]=points[(i+1)%points.length]
    return sum+x*v-y*u
  },0)/2)*chart.scale**2
  return {hours,days,distance,area}
}
export function recordLeg(chart:Chart,points:Point[],mph:number,factor:number,note:string):Partial<Chart>{
  if(points.length<2)throw Error('Draw the route with the ruler first.')
  const stats=distanceLog(points,chart,mph,factor)
  if(!stats.distance)throw Error('Draw a longer route.')
  const before=chart.shapes.find(s=>s.kind==='party')
  const road:Shape={id:crypto.randomUUID(),kind:'border',points,dm:true,note,color:'#99353a',floor:chart.floor,journeyDays:stats.days}
  const party:Shape={...before,kind:'party',id:before?.id??crypto.randomUUID(),dm:true,floor:chart.floor,points:[points.at(-1)!]}
  return {shapes:[...chart.shapes.filter(s=>s.kind!=='party'),road,party]}
}
export function recap(chart:Chart,title:string){
  const lines=[title]
  let elapsed=0
  for(const s of chart.shapes){
    if(s.journeyDays!==undefined){
      elapsed+=s.journeyDays
      lines.push('Day '+Math.ceil(elapsed)+' · '+(s.note||'Travel')+' · '+s.journeyDays.toFixed(2)+' days')
    }
    if(s.kind==='pin'&&s.revealed&&!s.dm)lines.push([s.sessionTag,s.label,s.description].filter(Boolean).join(' · '))
  }
  return lines.join('\n')
}
