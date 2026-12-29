import type {Chart,Shape} from './model.ts'
import {sight} from './dungeon.ts'
import {isPrivateLayer,publicShapes} from './render.ts'
import {picture,familyOf,isOwn} from './pictures.ts'
import {escape} from '../../core/journal.ts'
import {safeInk} from './terrain.ts'
import {symbol} from '../../assets/symbols.ts'
import {engraving} from './catalogue.ts'
import {stampArt} from './palette.ts'
import {props,propArt} from './furnish.ts'
import {publicPlan} from './city/plan.ts'

// Exclude ancestry before zoom and floor filtering, or a marker can outlive
// the private site that made it secret. Never expose the original chart object.
export function visible(chart:Chart){
  const muted=new Set(chart.sheets?.filter(l=>l.hidden||l.opacity===0).map(l=>l.id))
  return publicShapes(chart.shapes,chart.sheets).filter(s=>!muted.has(s.layer??'')&&
    (s.floor??0)===(chart.floor??0)&&s.opacity!==0&&!(s.kind==='roof'&&chart.hideRoofs))
}

export function tableView(chart:Chart,token?:Shape):Chart & {tablePreview:true}{
  const allowed=visible(chart)
  const sheets=(chart.sheets??[]).filter(l=>!l.hidden&&l.opacity!==0&&!isPrivateLayer(l))
  const keys=new Map(sheets.map((l,i)=>[l.id,'sheet-'+i]))
  const shown=allowed.find(s=>s.id===token?.id&&s.kind==='token')
  const shapes:Shape[]=allowed.map((s,i)=>{
    const {id,initiative,journeyDays,note,description,sessionTag,population,ruler,faction,encounters,regionTags,batch,entityId,site,link,pinId,
      layer,destinationFloor,dm,group,...art}=s
    return {...art,points:s.points.map(([x,y])=>[x,y]),id:'mark-'+i,layer:keys.get(layer??'')}
  })
  const {cols,rows,unit,level,scale,grid,gridType,gridOpacity,gridColor,styleId,effect,background,ocean,coastline,
    frame,mapHeading,compass,rose,scaleBar,floor}=chart
  const view:Chart & {tablePreview:true}={cols,rows,unit,level,scale,grid,gridType,gridOpacity,gridColor,styleId,
    weather:chart.weather,swatches:chart.swatches,effect,background,ocean,coastline,frame,mapHeading,compass,rose,scaleBar,floor,tablePreview:true,shapes,...chart.city&&!(floor??0)?{city:publicPlan(chart.city)}:{},
    sheets:sheets.map(l=>({id:keys.get(l.id)!,name:'',blend:l.blend,opacity:l.opacity}))}
  if(token){
    // Fail closed on a stale or hidden token. Exploration masks are not
    // merged into the live viewing cone, which would expose rooms behind walls.
    shapes.push({id:'dark',kind:'fog',points:[[0,0],[cols,rows]]})
    if(shown){
      const points=sight(view,shown.points[0],(shown.radius??6)*(shown.detail??1))
      if(points.length>=3)shapes.push({id:'seen',kind:'reveal',points})
    }
  }else{
    const hidden=new Set(chart.sheets?.filter(l=>l.hidden||l.opacity===0).map(l=>l.id))
    for(const s of chart.shapes){
      if(!['fog','reveal'].includes(s.kind)||hidden.has(s.layer??'')||(s.floor??0)!==(floor??0))continue
      shapes.push({kind:s.kind,id:'mask-'+shapes.length,points:s.points.map(([x,y])=>[x,y]),angle:s.angle,size:s.size,detail:s.detail,
        reveal:s.reveal,until:s.until})
    }
  }
  return view
}

const omit=new Set(['erase','cutout','room','label','corridor','sphere','cone','cube','custom'])
// All variants of a painted stamp share one line.
export const keyOf=(s:Shape)=>familyOf(s.art)?.name??s.art??s.asset??s.kind
function sample(s:Shape){
  const painting=s.points.length===1&&picture(s.art)
  if(painting)return `<image href="${painting}" x="-.55" y="-.55" width="1.1" height="1.1"/>`
  const ink=safeInk(s.color,s.kind==='river'?'#4789a4':s.kind==='land'?'#d8b274':s.kind==='biome'?'#7c985c':'#ad643e')
  if(s.points.length===1){
    const glyph=s.kind==='motif'?engraving(s.asset??''):props.includes(s.kind)?propArt(s.kind):stampArt(s.kind)||symbol(s.kind)
    if(glyph)return `<g color="${ink}">${glyph}</g>`
  }
  if(['road','street','river','border','wall'].includes(s.kind))return `<path d="M-.45 .24Q-.25-.32 0 0T.45-.24" fill="none" stroke="${ink}" stroke-width=".16"/>`
  return `<rect x="-.42" y="-.32" width=".84" height=".64" rx=".12" fill="${ink}" stroke="#524333" stroke-width=".04"/>`
}

export function legendArt(chart:Chart):string{
  if(!chart.legend)return ''
  const entries=new Map<string,Shape>()
  for(const s of visible(chart)){
    if(omit.has(s.kind))continue
    const key=keyOf(s)
    if(!entries.has(key))entries.set(key,s)
  }
  if(!entries.size)return ''
  const list=[...entries].slice(0,12),unit=Math.min(chart.rows,chart.cols)/30
  const w=8.2,h=1.6+list.length*1.1
  const [a,b]=chart.legendPoint??[chart.cols-(w+1)*unit,chart.rows-(h+1)*unit]
  const x=Math.max(0,Math.min(chart.cols-w*unit,a)),y=Math.max(0,Math.min(chart.rows-h*unit,b))
  const rows=list.map(([key,s],i)=>{
    const raw=chart.legendNames?.[key]??chart.legendNames?.[s.asset??s.kind]??familyOf(s.art)?.title??(isOwn(s.art)?'Picture':key.replaceAll('-',' ').replace(/^./,c=>c.toUpperCase()))
    const label=String(raw).replace(/[\u0000-\u001f\ufffe\uffff]/g,' ').slice(0,28)
    return `<g transform="translate(.85 ${1.94+i*1.1})">${sample(s)}<text text-anchor="start" fill="#40291e" x=".77" y=".16" font-size="${Math.min(.6,9/Math.max(1,label.length))}">${escape(label)}</text></g>`
  }).join('')
  return `<g transform="translate(${x} ${y}) scale(${unit})" pointer-events="none">
    <rect width="${w}" height="${h}" rx=".24" fill="#f3dfb2" fill-opacity=".96" stroke="#573a24" stroke-width=".09"/>
    <rect x=".14" y=".14" width="${w-.28}" height="${h-.28}" rx=".16" fill="none" stroke="#bb8a4c" stroke-width=".045"/>
    <path d="M.6 1.16H7.6" stroke="#875733" stroke-width=".055"/>
    <text x="4.1" y=".86" font-size=".59" text-anchor="middle" fill="#593025" font-weight="bold" letter-spacing=".15">MAP KEY</text>${rows}</g>`
}
