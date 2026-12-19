import {smoothPath} from './geometry.ts'
import {symbol} from '../../assets/symbols.ts'
import {escape as encode} from '../../core/journal.ts'
import type {Chart,Point,Shape} from './model.ts'

// Standalone SVG uses XML 1.0, unlike the embedded HTML preview.
const escape=(s:string)=>encode(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'�')
const privateKinds = new Set(['secret','trap','pin','region','party','fog','reveal'])
export const isPublic = (s:Shape)=>!s.dm && !privateKinds.has(s.kind)
export function publicShapes(shapes:Shape[]){
  const children=new Map<string,string[]>(),hidden=new Set<string>()
  for(const s of shapes){
    if(!isPublic(s))hidden.add(s.id)
    if(s.site){
      if(!children.has(s.site))children.set(s.site,[])
      children.get(s.site)!.push(s.id)
    }
  }
  for(const id of hidden)for(const child of children.get(id)||[])hidden.add(child)
  return shapes.filter(s=>!hidden.has(s.id))
}
const ink='#442f24'
const color=(s:Shape,fallback:string)=>/^#[0-9a-f]{6}$/i.test(String(s.color))?s.color:fallback
const line=(points:Point[])=>'M'+points.join('L')
const rect=([x,y]:Point,[u,v]:Point)=>`M${x},${y}H${u}V${v}H${x}Z`
export function transform(s:Shape){
  const [x,y]=s.points[0]
  return s.angle||s.size!==undefined&&s.size!==1
    ?`translate(${x} ${y}) rotate(${s.angle||0}) scale(${s.size??1}) translate(${-x} ${-y})`:''
}

function drawing(s:Shape,defs:Map<string,string>,index:number){
  const p=s.points, [x,y]=p[0], [u,v]=p.at(-1)!
  const path=(d:string,fill:string,stroke=ink,width=.05,extra='')=>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width*(s.weight||1)}" ${extra}/>`
  const radius=()=>Math.hypot(u-x,v-y)||1
  const road=()=>s.smooth&&p.length>2?smoothPath(p,['land','biome','region'].includes(s.kind)):line(p)
  switch(s.kind){
    case 'land':return path(road()+'Z','none','#d8e0c2',.28)+path(road()+'Z',color(s,'#e5ce96')!,ink,.085)
    case 'biome':return path(road()+'Z',color(s,'#8eaa6a')!,'none',0,'opacity=".72"')
    case 'region':return path(road()+'Z',color(s,'#aa582f')!,'#81311f',.075,'fill-opacity=".22" stroke-dasharray=".22 .12"')
    case 'rampart':return path(road(),'none','#452f29',.52)+path(road(),'none',color(s,'#b09a78'),.38)+path(road(),'none','#f8e6bf',.17,'stroke-dasharray=".19 .19"')
    case 'border':return path(road(),'none',color(s,'#8f3929'),.09,'stroke-dasharray=".28 .13"')
    case 'street':case 'road':{
      const width=s.kind==='street' ? .55 : .17
      return path(road(),'none','#794f37',width+.08)+path(road(),'none',color(s,'#f3d9a1'),width)
    }
    case 'river':return path(road(),'none',color(s,'#397b86'),.18)+path(road(),'none','#c0d8c8',.045)
    case 'label':{
      if(p.length===1)return ''
      const id='arc'+index
      defs.set(id,`<path id="${id}" d="M${x},${y}Q${p.length>2?p[Math.floor(p.length/2)]:[(x+u)/2,(y+v)/2-radius()*.14]} ${u},${v}"/>`)
      return `<text font-size=".62"><textPath href="#${id}" startOffset="50%">${escape(s.label??'')}</textPath></text>`
    }
    case 'cone':return path(`M${x},${y}L${u+(y-v)/2},${v+(u-x)/2}L${u-(y-v)/2},${v-(u-x)/2}Z`,'#ba5929','#952519',.05,'fill-opacity=".32"')
    case 'sphere':return `<circle cx="${x}" cy="${y}" r="${radius()}" fill="#b65c39" fill-opacity=".26" stroke="#952519" stroke-width=".05"/>`
    case 'cube':{
      const edge=Math.max(Math.abs(u-x),Math.abs(v-y))||1
      return path(rect([x,y],[x+(u<x?-edge:edge),y+(v<y?-edge:edge)]),'#ba5929','#952519',.05,'fill-opacity=".32"')
    }
    case 'custom':return typeof s.image==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s.image)
      ?`<image href="${s.image}" x="${x-.5}" y="${y-.5}" width="1" height="1"/>`:''
    default:{
      if(!/^[a-z]+$/.test(s.kind))return ''
      const id='glyph-'+s.kind
      if(!defs.has(id))defs.set(id,`<g id="${id}">${symbol(s.kind)}</g>`)
      if(s.kind==='light'&&!defs.has('lamplight'))defs.set('lamplight','<radialGradient id="lamplight"><stop stop-color="#fffab4" stop-opacity=".85"/><stop offset="1" stop-color="#ffaa1a" stop-opacity="0"/></radialGradient>')
      const halo=s.kind==='light'?`<circle cx="${x}" cy="${y}" r="4" fill="url(#lamplight)" pointer-events="none"/>`:''
      return halo+`<use color="${color(s,'#b56341')}" href="#${id}" x="${x}" y="${y}"/>`
    }
  }
}

export function render(chart:Chart, privateView=true, backdrop?:string, gridStep=1):string {
  if(!privateView)chart={...chart,shapes:publicShapes(chart.shapes)}
  const {cols,rows,grid}=chart
  const defs=new Map<string,string>()
  const terrain:string[]=[], walls:string[]=[], floors:string[]=[], objects:string[]=[], labels:string[]=[], fog:string[]=[], reveals:string[]=[]
  let sea=false
  const bands:string[]=[]
  function flush(){
    bands.push(terrain.join(''),walls.join(''),floors.join(''),objects.join(''),'<g stroke="#f6e8be" stroke-width=".085" paint-order="stroke">'+labels.join('')+'</g>')
    terrain.length=walls.length=floors.length=objects.length=labels.length=0
  }
  let band=0
  const depth=(s:Shape)=>Math.max(0,Math.round(-Math.log2(s.detail||1)/3))
  const ordered=chart.shapes.slice().sort((a,b)=>depth(a)-depth(b))
  ordered.forEach((original,i)=>{
    const unit=original.detail??1
    const s=unit===1?original:{...original,points:original.points.map(([x,y])=>[(x-original.points[0][0])/unit,(y-original.points[0][1])/unit] as Point)}
    if(band!==depth(s)){flush();band=depth(s)}
    if(!privateView&&!isPublic(s)||!s.points.length)return
    const [x,y]=s.points[0],[u,v]=s.points.at(-1)!
    const t=(unit===1?'':'translate('+original.points[0].join(' ')+') scale('+unit+') ')+transform(s)
    const group=(content:string,hit=true)=>`<g${privateView&&hit?' data-id="'+escape(s.id)+'"':''}${t?' transform="'+t+'"':''}>${content}</g>`
    const room=s.kind==='room'
    if(room||s.kind==='corridor'){
      // Paint all outlines first, then all floors, so overlapping rooms open into each other.
      const d=room?rect([x,y],[u,v]):line(s.points)
      const floor=(paint:string,width:number)=>`<path d="${d}" fill="${room?paint:'none'}" stroke="${paint}" stroke-width="${width}"/>`
      walls.push(group(floor(ink,room ? .18 : 1.18),false))
      floors.push(group(floor(color(s,'#eddbad')!,room ? .01 : 1)))
    }else if(s.kind==='fog'||s.kind==='reveal'){
      const d=s.points.length>2?line(s.points)+'Z':rect([x,y],[u,v])
      if(s.kind==='fog')fog.push(group(`<path d="${d}" fill="#261b21"/>`))
      else{
        reveals.push(group(`<path d="${d}" fill="black"/>`,false))
        objects.push(group(`<path d="${d}" fill="none" stroke="#478471" stroke-width=".05" stroke-dasharray=".15 .1"/>`))
      }
    }else{
      if(s.kind==='land')sea=true
      const layer=['land','biome','river','road','border','street','region','rampart'].includes(s.kind)?terrain:objects
      layer.push(group(drawing(s,defs,i)))
    }
    if(s.label&&(s.kind!=='label'||s.points.length===1))
      labels.push(group(`<text x="${room?(x+u)/2:x}" y="${room?(y+v)/2+.17:s.kind==='label'?y:y+.96}">${escape(s.label)}</text>`))
  })
  flush()
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${cols*32}" height="${rows*32}" viewBox="0 0 ${cols} ${rows}" stroke-linejoin="round" stroke-linecap="round" font-family="Georgia,serif" text-anchor="middle" fill="${ink}" font-size=".5">
    <defs>${[...defs.values()].join('')}
      <pattern id="cells" patternTransform="scale(${gridStep})" width="1" height="1" patternUnits="userSpaceOnUse"><path d="M0 1V0H1" stroke="#392d29" stroke-opacity=".44" stroke-width=".044" fill="none"/></pattern>
      ${fog.length?`<mask id="veil"><rect width="${cols}" height="${rows}" fill="white"/>${reveals.join('')}</mask>`:''}
    </defs>
    <rect width="${cols}" height="${rows}" fill="${backdrop||(sea?'#98b6b0':chart.shapes.some(s=>s.kind==='room')?'#9c8565':'#e7d199')}"/>
    ${bands.join('')}
    ${grid?`<rect width="${cols}" height="${rows}" fill="url(#cells)" pointer-events="none"/>`:''}
    
    ${fog.length?`<g mask="url(#veil)" opacity=".55">${fog.join('')}</g>`:''}
  </svg>`
}
