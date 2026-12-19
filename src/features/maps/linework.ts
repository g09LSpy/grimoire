import type {Shape,Chart,Point} from './model.ts'
import {worldPoints} from './geometry.ts'
import {safeInk} from './terrain.ts'
import {escape} from '../../core/journal.ts'

export const routes=['Dirt','Paved','Trail','Railway','Wall','Fence','Hedge','Cliff','Ancient','River taper','Border','Bridge']
const finishes=['Gilt','Mariner','Runic','Vermilion','Verdigris']
const ornaments=['',' • Briar',' • Chain',' • Arches',' • Stars',' • Keys']
export const frames=['None',...ornaments.flatMap(s=>finishes.map(f=>f+s))]

// Sample the same Catmull-Rom spans as smoothPath for intersections and widths.
function sample(s:Shape,p:Point[]){
  if(!s.smooth||p.length<3)return p
  const out=[p[0]]
  for(let i=1;i<p.length;i++){
    const a=p[i-2]??p[0],b=p[i-1],c=p[i],d=p[i+1]??c
    for(let j=1;j<=8;j++){
      const t=j/8,u=1-t
      const axis=(k:number)=>b[k]*u*u*(1+2*t)+c[k]*t*t*(1+2*u)+.5*t*u*((c[k]-a[k])*u-(d[k]-b[k])*t)
      out.push([axis(0),axis(1)])
    }
  }
  return out
}
function taper(s:Shape,ink:string,w:number){
  const p=sample(s,s.points),dist=[0]
  for(let i=1;i<p.length;i++)dist.push(dist[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
  const edge=(side:number)=>p.map(([x,y],i)=>{
    const a=p[i-1]??p[i],b=p[i+1]??p[i],u=b[0]-a[0],v=b[1]-a[1]
    const r=side*w*(.024+.18*dist[i]/(dist.at(-1)||1))/(Math.hypot(u,v)||1)
    return [x-r*v,y+r*u]
  })
  return `<path d="M${edge(1).concat(edge(-1).reverse()).join('L')}Z" fill="${ink}" stroke="#356782" stroke-width="${.022*w}"/>`
}
export function routeArt(s:Shape,d:string){
  const w=s.weight??1,color=(fallback:string)=>safeInk(s.color,fallback)
  const line=(ink:string,width:number,dash='',cap='round')=>
    `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w*width}" stroke-linecap="${cap}"${dash?' stroke-dasharray="'+dash+'"':''}/>`
  switch(s.routeStyle){
    case 'Dirt':return line('#805639',.25)+line(color('#c29058'),.17)+line('#ebc289',.033,'.15 .08')
    case 'Paved':return line('#54453d',.38)+line(color('#b3aa96'),.29)+line('#746958',.28,'.025 .2','butt')
    case 'Trail':return line(color('#704f36'),.08,'.16 .18')
    case 'Railway':return line('#775844',.51,'.07 .18','butt')+line('#302d2d',.34)+line(color('#c9b99b'),.22)
    case 'Wall':return line('#342b2b',.47)+line(color('#978e7c'),.36)+line('#efdbac',.26,'.2 .16','butt')
    case 'Fence':return line(color('#61432a'),.085)+line('#523822',.25,'.06 .32','butt')
    case 'Hedge':return line('#334727',.37)+line(color('#76924d'),.3,'.04 .17')+line('#b9c877',.07,'.1 .15')
    case 'Cliff':return line('#8d603a',.46,'.025 .14','butt')+line(color('#62412b'),.1)
    case 'Ancient':return line('#89633e',.27,'.65 .13 .21 .3','butt')+line(color('#dcc596'),.14,'.59 .19 .16 .35','butt')
    case 'River taper':return taper(s,color('#589eae'),w)+line('#c9e8dc',.026)
    case 'Border':return line(color('#943f34'),.095,'.31 .16 .03 .16')
    case 'Bridge':return line('#663a25',.55)+line(color('#dab280'),.43)+line('#805231',.41,'.03 .13','butt')
    default:return ''
  }
}

export function crossings(road:Shape,all:Shape[]):Shape[]{
  if(!['road','street'].includes(road.kind)||road.routeStyle==='River taper')return []
  const p=sample(road,worldPoints(road)),out:Shape[]=[],byId=new Map(all.map(s=>[s.id,s]))
  const secret=(s:Shape)=>{
    const seen=new Set<string>()
    for(let item:Shape|undefined=s;item;item=byId.get(item.site??'')){
      if(item.dm||seen.has(item.id)||['secret','trap','pin','party','region','fog','reveal'].includes(item.kind))return true
      seen.add(item.id)
    }
    return false
  }
  const detail=road.detail??1,seen=new Set<string>()
  for(const water of all){
    if(water===road||water.kind!=='river'&&water.routeStyle!=='River taper')continue
    const q=sample(water,worldPoints(water))
    for(let i=1;i<p.length;i++){
      const [x,y]=p[i-1],u=p[i][0]-x,v=p[i][1]-y
      for(let j=1;j<q.length;j++){
        const [a,b]=q[j-1],h=q[j][0]-a,k=q[j][1]-b,det=u*k-v*h
        if(!det)continue
        const t=((a-x)*k-(b-y)*h)/det,r=((a-x)*v-(b-y)*u)/det
        if(t<0||t>1||r<0||r>1)continue
        const point:Point=[x+t*u,y+t*v],key=point.map(n=>Math.round(n*1e5/detail)).join(',')
        if(seen.has(key))continue
        const reveal=Math.max(road.reveal??0,water.reveal??0),until=Math.min(road.until||Infinity,water.until||Infinity)
        if(until<=reveal)continue
        seen.add(key)
        out.push({kind:'bridge',id:crypto.randomUUID(),points:[point],angle:Math.atan2(v,u)*180/Math.PI,
          layer:road.layer,detail,site:road.id,dm:secret(water)||secret(road),reveal,until:Number.isFinite(until)?until:undefined,
          size:Math.min(20,Math.max(1,(water.weight??1)*(water.detail??1)*.65/detail))})
      }
    }
  }
  return out
}

const repeat=(n:number,build:(i:number)=>string)=>Array.from({length:n},(_,i)=>build(i)).join('')
const clean=(value:string)=>escape(value.replace(/[\u0000-\u001f\uFFFE\uFFFF]/g,' '))
const enamel=['#78472b','#23535e','#4a3e57','#922e27','#2c6555']
const leaf=['#e3b95d','#e3d6af','#b7c8cd','#efa64a','#bed698']
const parchment='#ffedbd'
const detail=[
  'M0 .86Q.09 .12 .86 0Q.37 .37 0 .86ZM0 .59Q.11 .11 .59 0',
  'M0 .87Q.61 .86 .42 .41Q.25 .12 .12 .38Q.14 .64 .44 .38Q.56 .01 .89 0M.42 .42Q.94 .28 .87 .88Q.28 .94 .42 .42',
  'M0 .82L.82 0L1 .18L.18 1ZM0 .44L.44 0L.61 .17L.17 .61Z',
  'M0 1Q.6 .95 .73 .73Q.95 .6 1 0Q.46 .04 .41 .41Q.04 .46 0 1Z',
  'M0 .4L.3 .29L.4 0L.51 .29L.85 .4L.51 .51L.4 .85L.29 .51Z',
  'M0 1V0H1V.58H.26V.24H.72M.24 1H1V.84H.24'
]

function roseArt(rose:number,x:number,y:number){
  const ink=enamel[rose%5],gold=leaf[rose%5],style=Math.floor(rose/5),sides=8+style*4
  const ring=(r:number,w:number,color:string)=>`<circle r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`
  return `<g transform="translate(${x} ${y})" stroke-width=".023" stroke="${ink}">
    <circle r="1" fill="${parchment}" fill-opacity=".92"/>
    ${ring(.95,.07,ink)}${ring(.89,.035,gold)}${ring(.65,.022,ink)}
    ${repeat(sides*2,i=>`<path transform="rotate(${i*180/sides})" d="M0 -.85V-.76"/>`)}
    ${repeat(sides,i=>{
      const major=i%(sides/4)===0,length=major?1.13:i%2?.61:.79,w=major?.145:.08
      return `<g transform="rotate(${i*360/sides})"><path fill="${major?gold:parchment}" d="M0 0L${-w} -.22L0 ${-length}L${w} -.22Z"/><path fill="${ink}" d="M0 0V${-length}L${w} -.22Z"/></g>`
    })}
    <circle r=".15" fill="${gold}"/><circle r=".065" fill="${ink}"/>
    <text y="-1.22" stroke="${parchment}" stroke-width=".08" paint-order="stroke" font-size=".48" font-weight="bold" fill="${ink}">N</text>
  </g>`
}

// Keep marginalia proportional to the shorter side, even on portrait maps.
export function frameArt(chart:Chart):string{
  const id=frames.indexOf(chart.frame??'None')-1
  if(id<0&&!chart.compass&&!chart.scaleBar&&!chart.mapHeading)return ''
  const unit=Math.min(chart.rows,chart.cols)/24,w=chart.cols/unit,h=chart.rows/unit
  const family=Math.max(0,id%5),ornament=Math.floor(id/5),ink=enamel[family],gold=leaf[family]
  const border=(n:number,width:number,color:string,dash='')=>
    `<rect x="${n}" y="${n}" width="${w-2*n}" height="${h-2*n}" stroke="${color}" stroke-width="${width}" fill="none"${dash?' stroke-dasharray="'+dash+'"':''}/>`
  let art=''
  if(id>=0){
    const dash=['.11 .25','.02 .12','.21 .12','.52 .1 .04 .1','.04 .18 .16 .18','.33 .08'][ornament]
    art=border(.155,.31,ink)+border(.162,.11,gold,dash)+border(.36,.044,ink)+border(.41,.028,gold)
    art+=repeat(4,i=>`<g transform="translate(${i%2?w-.18:.18} ${i>1?h-.18:.18}) scale(${i%2?-1:1} ${i>1?-1:1})">
      <path d="M0 1.36V0H1.36Q1.27 1.26 0 1.36Z" fill="${ink}" stroke="${gold}" stroke-width=".04"/>
      <path transform="translate(.12 .12)" d="${detail[ornament]}" fill="${ornament===5?'none':gold}" stroke="${gold}" stroke-width=".055"/>
      <circle r=".09" fill="${gold}"/></g>`)
  }
  if(chart.mapHeading){
    const title=chart.mapHeading.trim().slice(0,100),span=Math.min(w*.54,Math.max(4,title.length*.44+1.6))
    art+=`<g transform="translate(${w/2} 1.28)">
      <path d="M${-span/2} -.58h${span}l.49 .58-.49 .58h-${span}l-.49-.58Z" stroke="${ink}" stroke-width=".105" fill="${parchment}"/>
      <rect x="${-span/2}" y="-.45" width="${span}" height=".9" rx=".2" stroke="${gold}" stroke-width=".06" fill="none"/>
      <text y=".22" fill="${ink}" font-size="${Math.min(.68,(span-.4)/Math.max(1,title.length))}" font-weight="bold">${clean(title)}</text></g>`
  }
  if(chart.compass)art+=roseArt(Math.max(0,Math.min(19,Math.trunc(chart.rose??0))),w-2.22,2.52)
  if(chart.scaleBar){
    const cells=Math.max(1,Math.floor(chart.cols/6)),length=cells/unit
    art+=`<g transform="translate(2 ${h-1.42})">
      <rect x="-.18" y="-.75" width="${length+.36}" height="1.16" rx=".1" fill="${parchment}" opacity=".87"/>
      ${repeat(4,i=>`<rect x="${i*length/4}" width="${length/4}" height=".22" fill="${i%2?parchment:ink}" stroke="${ink}" stroke-width=".035"/>`)}
      <text x="${length/2}" y="-.18" font-size=".44" fill="${ink}">${Number((cells*chart.scale).toPrecision(6))} ${clean(chart.unit)}</text></g>`
  }
  return `<g transform="scale(${unit})" pointer-events="none" text-anchor="middle">${art}</g>`
}
