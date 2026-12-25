import {picture} from './pictures.ts'
import {legendArt} from './table.ts'
import {dungeonArt} from './dungeon.ts'
import {propArt,props} from './furnish.ts'
import {engraving} from './catalogue.ts'
import {printGlyph,editions} from './plates.ts'
import {routeArt,frameArt} from './linework.ts'
import {styleScene,styleArt} from './styles.ts'
import {ocean,fillInk} from './terrain.ts'
import {outlineIn,smoothPath} from './geometry.ts'
import {hasShore,inShore,shoreArt,wholeView,type Box,type View} from './shore.ts'
import {grounds} from './painted.ts'
import {symbol} from '../../assets/symbols.ts'
import {stampArt,stampKinds} from './palette.ts'
import {brush,gridPattern,atmosphere,inkLayer,safeInk} from './terrain.ts'
import {planSvg} from './city/svg.ts'
import {feetPerCell,publicPlan} from './city/plan.ts'
import {escape as encode} from '../../core/journal.ts'
import type {Chart,Point,Shape,Sheet} from './model.ts'

// Standalone SVG uses XML 1.0, unlike the embedded HTML preview.
const escape=(s:string)=>encode(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'�')
const privateKinds = new Set(['secret','trap','pin','region','party','fog','reveal'])
export const isPublic = (s:Shape)=>!s.dm && !['Secret','Trapped'].includes(s.doorStyle??'') && (!privateKinds.has(s.kind)||s.kind==='pin'&&s.revealed===true)
/** A layer for the DM alone. Older maps say so only in its name, so that counts until the owner decides otherwise. */
export const isPrivateLayer=(l:Sheet)=>l.dm??/^\s*dm([\s-]*only|[\s-]*layer|[\s-]*notes)?\s*$/i.test(l.name)
export function publicShapes(shapes:Shape[],sheets:Chart['sheets']=[]){
  const muted=new Set(sheets.filter(l=>l.hidden||isPrivateLayer(l)).map(l=>l.id))
  const children=new Map<string,string[]>(),hidden=new Set<string>()
  for(const s of shapes){
    if(!isPublic(s)||muted.has(s.layer??''))hidden.add(s.id)
    if(s.site){
      if(!children.has(s.site))children.set(s.site,[])
      children.get(s.site)!.push(s.id)
    }
  }
  for(const id of hidden)for(const child of children.get(id)||[])hidden.add(child)
  return shapes.filter(s=>!hidden.has(s.id))
}
const ink='#442f24'
// These work on each other within a layer: cuts in land, rooms that open into rooms. Stacking by hand starts above them.
export const groundKinds=new Set(['paint','erase','coast','cutout','land','biome','region','room','corridor','cave','fog','reveal'])
const color=(s:Shape,fallback:string)=>/^#[0-9a-f]{6}$/i.test(String(s.color))?s.color:fallback
const line=(points:Point[])=>'M'+points.join('L')
const rect=([x,y]:Point,[u,v]:Point)=>`M${x},${y}H${u}V${v}H${x}Z`
// Reuse one filter per recipe. Apply tonal changes before the cast shadow so
// lifting the black point cannot bleach a shadow or change source alpha.
function treatment(s:Shape,defs:Map<string,string>){
  if(!(s.shadow||s.halo||s.hue||s.saturation!=null||s.contrast!=null||s.brightness!=null))return ''
  const tone=(v:number|undefined)=>Number.isFinite(v)?Math.min(2,Math.max(0,v!)):1
  const h=Number.isFinite(s.hue)?Math.min(180,Math.max(-180,s.hue!)):0
  const sat=tone(s.saturation),c=tone(s.contrast),b=tone(s.brightness)
  const adjusted=h!==0||sat!==1||b!==1||c!==1
  if(!s.shadow&&!adjusted&&!s.halo)return ''
  const id=adjusted||s.halo?['adjust',h,sat,c,b,Number(!!s.shadow),Number(!!s.halo)].join('-'):'shade'
  if(!defs.has(id)){
    const channels=['R','G','B'].map(k=>`<feFunc${k} type="linear" slope="${b*c}" intercept="${(1-c)*b/2}"/>`).join('')
    const tint=adjusted?`<feColorMatrix type="hueRotate" values="${h}"/><feColorMatrix type="saturate" values="${sat}"/><feComponentTransfer>${channels}</feComponentTransfer>`:''
    const shadow=s.shadow?'<feDropShadow dx=".09" dy=".12" stdDeviation=".065" flood-color="#211718" flood-opacity=".5"/>':''
    const glow=s.halo?'<feDropShadow dx="0" dy="0" stdDeviation=".13" flood-color="#fff5c3"/><feDropShadow dx="0" dy="0" stdDeviation=".19" flood-color="#fff5c3"/>':''
    defs.set(id,`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"${adjusted?' color-interpolation-filters="sRGB"':''}>${tint}${glow}${shadow}</filter>`)
  }
  return ' filter="url(#'+id+')"'
}
export function transform(s:Shape){
  const [x,y]=s.points[0]
  return s.angle||s.size!==undefined&&s.size!==1
    ?`translate(${x} ${y}) rotate(${s.angle||0}) scale(${s.size??1}) translate(${-x} ${-y})`:''
}

// One copy of the picture serves every mark that shows it.
function painting(s:Shape,defs:Map<string,string>,w=1,h=1){
  const image=picture(s.art),[x,y]=s.points[0],id='picture-'+s.art
  if(!image)return ''
  if(!defs.has(id))defs.set(id,`<image id="${id}" href="${image}" x="-.5" y="-.5" width="1" height="1" preserveAspectRatio="none"/>`)
  return `<use href="#${id}" transform="translate(${x} ${y})${w===1&&h===1?'':` scale(${Number(w)} ${Number(h)})`}"/>`
}
// The part of the map in view, in the coordinates of a mark's own points, with room for the lines around it.
function nearby(s:Shape,original:Shape,unit:number,[l,t,r,b]:Box):Box{
  const [ox,oy]=unit===1?[0,0]:original.points[0],[x,y]=s.points[0],a=-(s.angle??0)*Math.PI/180
  const cos=Math.cos(a)/(s.size??1),sin=Math.sin(a)/(s.size??1),room=(s.weight??1)+(r-l)/unit/Math.abs(s.size??1)/64
  const corners=[[l,t],[r,t],[r,b],[l,b]].map(([u,v])=>{
    const dx=(u-ox)/unit-x,dy=(v-oy)/unit-y
    return [x+dx*cos-dy*sin,y+dx*sin+dy*cos]
  })
  const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1])
  return [Math.min(...xs)-room,Math.min(...ys)-room,Math.max(...xs)+room,Math.max(...ys)+room]
}
function drawing(s:Shape,defs:Map<string,string>,index:number,edition:string,near?:Box){
  const p=s.points, [x,y]=p[0], [u,v]=p.at(-1)!
  const path=(d:string,fill:string,stroke=ink,width=.05,extra='')=>
    `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width*(s.weight||1)}" ${extra}/>`
  const radius=()=>Math.hypot(u-x,v-y)||1
  const road=()=>s.smooth&&p.length>2?smoothPath(p,['land','biome','region'].includes(s.kind)):line(p)
  const area=()=>near?outlineIn(p,!!s.smooth,near):road()+'Z'
  if(s.routeStyle&&['road','street','river','border','rampart'].includes(s.kind))return routeArt(s,road())
  switch(s.kind){
    case 'land':{
      const shoreline=edition||s.texture==='Parchment'
      // Dashes count from the first point, so a dashed coast stays whole.
      const d=shoreline?road()+'Z':area()
      const shore=edition==='ink'?path(d,'none','#52331b',.89,'opacity=".19" stroke-dasharray=".03 .09"')+path(d,'none','#f8eaca',.38):
        shoreline?path(d,'none','#90d8cd',1,'opacity=".24"')+path(d,'none','#a0e9ce',.65,'opacity=".4"')+
          path(d,'none','#fffcdf',.37,'opacity=".9" stroke-dasharray=".16 .07 .25 .09"')+path(d,'none','#eac185',.21):
          path(d,'none','#d8e0c2',.28)
      return shore+path(d,fillInk(s,defs,!!edition)||color(s,'#e5ce96')!,ink,edition?.05:.085)
    }
    case 'biome':{
      const soft=!s.skin&&!!edition||(s.hardness??1)<1
      const shade=fillInk(s,defs,soft)||color(s,'#8eaa6a')!,d=area()
      // As the opacity of the fill it needs no layer of its own, which counts on a map with hundreds of these.
      if(!soft||!s.texture||s.texture==='Plain'||edition==='ink')return path(d,shade,'none',0,s.skin?'':'fill-opacity=".72"')
      // Build a shallow feather with vector washes, avoiding a surface-sized
      // blur on high-zoom maps. Untextured lakes and line markers stay sharp.
      return path(d,'none',shade,.77,'opacity=".12"')+path(d,'none',shade,.52,'opacity=".18"')+
        path(d,'none',shade,.29,'opacity=".25"')+path(d,shade,'none',0,'opacity=".58"')
    }
    case 'region':return path(road()+'Z',color(s,'#aa582f')!,'#81311f',.075,'fill-opacity=".22" stroke-dasharray=".22 .12"')
    case 'rampart':return path(road(),'none','#452f29',.52)+path(road(),'none',color(s,'#b09a78'),.38)+path(road(),'none','#f8e6bf',.17,'stroke-dasharray=".19 .19"')
    case 'border':return path(road(),'none',color(s,'#8f3929'),.09,'stroke-dasharray=".28 .13"')
    case 'street':case 'road':{
      const width=s.kind==='street' ? .55 : .17
      if(edition==='ink')return path(road(),'none','#553b29',width,'stroke-dasharray=".22 .12"')
      if(edition){
        const d=road()
        return path(d,'none','#392414',width+.13,'opacity=".42"')+
          path(d,'none',color(s,'#be8858'),width+.035)+path(d,'none','#ffda96',width*.54,'stroke-dasharray=".15 .02 .07 .01" opacity=".8"')
      }
      return path(road(),'none','#794f37',width+.08)+path(road(),'none',color(s,'#f3d9a1'),width)
    }
    case 'river':return path(road(),'none',color(s,'#397b86'),.18)+path(road(),'none','#c0d8c8',.045)
    case 'label':{
      if(p.length===1)return ''
      const id='arc'+index
      defs.set(id,`<path id="${id}" d="M${x},${y}Q${p.length>2?p[Math.floor(p.length/2)]:[(x+u)/2,(y+v)/2-radius()*.14]} ${u},${v}"/>`)
      return `<text font-size=".62"><textPath href="#${id}" startOffset="${s.align==='start'?0:s.align==='end'?100:50}%">${escape(s.label??'')}</textPath></text>`
    }
    case 'cone':return path(`M${x},${y}L${u+(y-v)/2},${v+(u-x)/2}L${u-(y-v)/2},${v-(u-x)/2}Z`,'#ba5929','#952519',.05,'fill-opacity=".32"')
    case 'sphere':return `<circle cx="${x}" cy="${y}" r="${radius()}" fill="#b65c39" fill-opacity=".26" stroke="#952519" stroke-width=".05"/>`
    case 'cube':{
      const edge=Math.max(Math.abs(u-x),Math.abs(v-y))||1
      return path(rect([x,y],[x+(u<x?-edge:edge),y+(v<y?-edge:edge)]),'#ba5929','#952519',.05,'fill-opacity=".32"')
    }
    case 'custom':{
      const w=s.imageWidth??1,h=s.imageHeight??1
      if(s.art)return painting(s,defs,w,h)
      return typeof s.image==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s.image)
        ?`<image href="${s.image}" x="${x-w/2}" y="${y-h/2}" width="${Number(w)}" height="${Number(h)}" preserveAspectRatio="none"/>`:''
    }
    default:{
      if(!/^[a-z]+$/.test(s.kind))return ''
      if(s.art){const art=painting(s,defs);if(art)return art}
      const id='glyph-'+(s.kind==='motif'&&/^[a-z0-9-]+$/.test(s.asset??'')?s.asset:s.kind)
      if(!defs.has(id)){
        const plate=edition&&printGlyph(s.kind,edition)
        defs.set(id,`<g id="${id}">${plate||(s.kind==='motif'?engraving(s.asset!):props.includes(s.kind)?propArt(s.kind):stampKinds.includes(s.kind)?stampArt(s.kind):symbol(s.kind))}</g>`)
      }
      if(s.kind==='light'&&!defs.has('lamplight'))defs.set('lamplight','<radialGradient id="lamplight"><stop stop-color="#fffab4" stop-opacity=".85"/><stop offset="1" stop-color="#ffaa1a" stop-opacity="0"/></radialGradient>')
      const halo=s.kind==='light'?`<circle cx="${x}" cy="${y}" r="4" fill="url(#lamplight)" pointer-events="none"/>`:''
      return halo+`<use color="${color(s,'#b56341')}" href="#${id}" x="${x}" y="${y}"/>`
    }
  }
}

export function render(chart:Chart, privateView=true, backdrop?:string, gridStep=1,transparent=false,view?:View,crop?:Box,brushedMap?:boolean):string {
  // A tile holds a part of the marks, so whoever asks for one says whether the whole map has brushed land.
  // With a crop, only that part of the map will be seen: outlines may be shortened beyond it.
  // A tile holds a part of the marks. With a view, whoever asks has seen that the whole map has a painted coast.
  if(!privateView)chart={...chart,shapes:publicShapes(chart.shapes,chart.sheets)}
  chart=styleScene(chart)
  const edition=editions.includes(chart.styleId??'')?chart.styleId!:''
  const {cols,rows,grid}=chart
  // A drawn town lies on the ground floor, below every mark.
  const town=(chart.floor??0)?undefined:chart.city
  const defs=new Map<string,string>()
  const land=inkLayer(chart,defs),paint=inkLayer(chart,defs)
  const effect=atmosphere(chart,defs)
  const shore=view??(hasShore(chart)?wholeView(chart):undefined),coasts:string[]=[]
  const groundInk=(id:string,s:Partial<Shape>={})=>fillInk({id,kind:'land',points:[[0,0]],texture:grounds[id].texture,color:grounds[id].ink,...s,skin:id},defs)
  // Land that names no painted ground, as in a map from elsewhere, gets the heath. All land of a layer is one drawing, below everything else on that layer. Cuts work in the order they were made.
  const shores=new Map<string,Shape[]>()
  if(shore)for(const s of chart.shapes)if(inShore(chart,s)){
    const key=s.layer??''
    if(!shores.has(key))shores.set(key,[])
    shores.get(key)!.push(s)
  }
  const brushed=brushedMap??chart.shapes.some(s=>['paint','erase','cutout','coast'].includes(s.kind))
  const terrain:string[]=[], walls:string[]=[], floors:string[]=[], objects:string[]=[], labels:string[]=[], fog:string[]=[], reveals:string[]=[]
  let sea=false
  const bands:string[]=[]
  let blend='normal'
  function flush(){
    const mix=['multiply','screen','overlay','darken','lighten'].includes(blend)
    if(mix)bands.push('<g style="mix-blend-mode:'+blend+'">')
    bands.push(coasts.join(''),land.flush(),paint.flush())
    coasts.length=0
    bands.push(terrain.join(''),walls.join(''),floors.join(''),objects.join(''),'<g stroke="#f6e8be" stroke-width=".085" paint-order="stroke">'+labels.join('')+'</g>')
    if(mix)bands.push('</g>')
    terrain.length=walls.length=floors.length=objects.length=labels.length=0
  }
  let band=0
  const depth=(s:Shape)=>Math.max(0,Math.round(-Math.log2(s.detail||1)/3))
  const sheets=new Map((chart.sheets??[]).map((s,i)=>[s.id,{...s,order:i+1}]))
  const layerOf=(s:Shape)=>sheets.get(s.layer??'')
  const rank=(s:Shape)=>(layerOf(s)?.order??0)*32+(layerOf(s)?.free?0:depth(s))
  const first=(s:Shape)=>layerOf(s)?.free&&!groundKinds.has(s.kind)?1:0
  const ordered=chart.shapes.filter(s=>!layerOf(s)?.hidden).sort((a,b)=>rank(a)-rank(b)||first(a)-first(b))
  ordered.forEach((original,i)=>{
    const unit=original.detail??1
    const s=unit===1?original:{...original,points:original.points.map(([x,y])=>[(x-original.points[0][0])/unit,(y-original.points[0][1])/unit] as Point)}
    if(band!==rank(s)){flush();band=rank(s);blend=layerOf(s)?.blend??'normal'}
    if(!privateView&&!isPublic(s)||!s.points.length)return
    const lands=shores.get(s.layer??'')
    if(lands){
      shores.delete(s.layer??'')
      const art=shoreArt(chart,lands,shore!,defs,m=>m.skin||m.kind==='coast'&&m.tip==='shore'?fillInk(m,defs)||safeInk(m.color,grounds.heath.ink):groundInk('heath',{textureScale:m.textureScale,textureAngle:m.textureAngle}))
      const faint=layerOf(s)?.opacity??1
      coasts.push(faint===1?art:'<g opacity="'+faint+'">'+art+'</g>')
    }
    const [x,y]=s.points[0],[u,v]=s.points.at(-1)!
    const t=(unit===1?'':'translate('+original.points[0].join(' ')+') scale('+unit+') ')+transform(s)
    const alpha=(s.opacity??1)*(layerOf(s)?.opacity??1)
    const opacity=Number.isFinite(alpha)&&alpha!==1?' opacity="'+alpha+'"':''
    const font=s.font&&['serif','sans-serif','monospace'].includes(s.font)?' font-family="'+s.font+'"':''
    const lettering=' letter-spacing="'+(s.tracking??0)+'" stroke="'+safeInk(s.outline,'#f6e8be')+'" stroke-width=".065" paint-order="stroke"'
    const textStyle=s.kind==='label'?font+lettering+' fill="'+safeInk(s.color,ink)+'"'+
      (s.bold?' font-weight="bold"':'')+(s.italic?' font-style="italic"':'')+
      (s.align==='start'||s.align==='end'?' text-anchor="'+s.align+'"':''):''
    const cut=s.kind==='cutout'||s.kind==='erase'
    const filter=cut?'':treatment(s,defs)
    const group=(content:string,hit=true)=>`<g${privateView&&hit?' data-id="'+escape(s.id)+'"':''}${t?' transform="'+t+'"':''}${opacity}${textStyle}${filter}>${content}</g>`
    const room=s.kind==='room'
    if(shore&&s.kind!=='cutout'&&inShore(chart,s)){
      // Drawn above, together with the land it touches.
    }else if(s.kind==='wall'||s.kind==='window'||(s.kind==='cave'&&s.points.length>2)||(s.kind==='door'&&s.doorStyle)||(s.kind==='light'&&s.radius)){
      const world='<g'+(privateView?' data-id="'+escape(s.id)+'"':'')+opacity+'>'+dungeonArt(original,s.kind==='light'&&chart.ghost?{...chart,shapes:chart.shapes.filter(m=>(m.floor??0)===(s.floor??0))}:chart,defs)+'</g>'
      if(s.kind==='cave')terrain.push(world)
      else objects.push(world)
    }else if(cut||s.kind==='coast'||s.kind==='paint'){
      const layer=s.kind==='coast'||s.kind==='cutout'?land:paint
      if(s.kind==='coast')sea=true
      layer.add(group(brush(s,defs,cut,!!edition),!cut),cut)
    }else if(room||s.kind==='corridor'){
      // Paint all outlines first, then all floors, so overlapping rooms open into each other.
      const d=room?rect([x,y],[u,v]):line(s.points)
      const floor=(paint:string,width:number)=>`<path d="${d}" fill="${room?paint:'none'}" stroke="${paint}" stroke-width="${width}"/>`
      walls.push(group(floor(ink,room ? .18 : 1.18),false))
      floors.push(group(floor(fillInk(s,defs)||color(s,'#eddbad')!,room ? .01 : 1)))
    }else if(s.kind==='fog'||s.kind==='reveal'){
      const d=s.points.length>2?line(s.points)+'Z':rect([x,y],[u,v])
      if(s.kind==='fog')fog.push(group(`<path d="${d}" fill="#261b21"/>`))
      else{
        reveals.push(group(`<path d="${d}" fill="black"/>`,false))
        if(!chart.tablePreview)objects.push(group(`<path d="${d}" fill="none" stroke="#478471" stroke-width=".05" stroke-dasharray=".15 .1"/>`))
      }
    }else{
      if(s.kind==='land')sea=true
      const layer=['land','biome','river','road','border','street','region','rampart'].includes(s.kind)?terrain:objects
      // The box of a filter follows from the whole mark, so a mark with one stays whole.
      let art=drawing(s,defs,i,edition,crop&&!filter&&s.points.length>24?nearby(s,original,unit,crop):undefined)
      if(s.points.length===1&&(s.flipX||s.flipY)&&s.kind!=='label')
        art=`<g transform="translate(${x} ${y}) scale(${s.flipX?-1:1} ${s.flipY?-1:1}) translate(${-x} ${-y})">${art}</g>`
      if(brushed&&s.kind==='land')land.add(group(art))
      else layer.push(group(art))
    }
    if(s.kind==='token'&&s.initiative!==undefined&&privateView&&!chart.tablePreview)
      objects.push(group(`<circle cx="${x+.38}" cy="${y-.38}" r=".24" fill="#732e20"/><text x="${x+.38}" y="${y-.29}" font-size=".26" fill="#fff4d4">${s.initiative}</text>`))
    if(s.label&&(s.kind!=='label'||s.points.length===1))
      labels.push(group(`<text x="${room?(x+u)/2:x}" y="${room?(y+v)/2+.17:s.kind==='label'?y:y+.96}">${escape(s.label)}</text>`))
    if(layerOf(s)?.free&&!groundKinds.has(s.kind))flush()
  })
  flush()
  const paper=ocean(chart,defs,safeInk(chart.background,backdrop||(sea?'#98b6b0':chart.shapes.some(s=>s.kind==='room')?'#9c8565':'#e7d199')))
  const water=shore?groundInk('sea'):''
  return styleArt(chart,`<svg xmlns="http://www.w3.org/2000/svg" width="${cols*32}" height="${rows*32}" viewBox="0 0 ${cols} ${rows}" stroke-linejoin="round" stroke-linecap="round" font-family="Georgia,serif" text-anchor="middle" fill="${ink}" font-size=".5">
    <defs>${[...defs.values()].join('')}
      ${gridPattern(chart,gridStep)}
      ${fog.length?`<mask id="veil"><rect width="${cols}" height="${rows}" fill="white"/>${reveals.join('')}</mask>`:''}
    </defs>
    <g${effect}>
    ${transparent?'':`<rect width="${cols}" height="${rows}" fill="${water||paper}"/>${water&&chart.background?`<rect width="${cols}" height="${rows}" fill="${safeInk(chart.background,'#4f707a')}" opacity=".18"/>`:''}`}
    ${town?planSvg(privateView?town:publicPlan(town),cols,rows,feetPerCell(chart)):''}
    ${bands.join('')}
    </g>
    ${grid?`<rect width="${cols}" height="${rows}" fill="url(#cells)" pointer-events="none"/>`:''}
    
    ${fog.length?`<g mask="url(#veil)" opacity="${chart.tablePreview?1:.55}">${fog.join('')}</g>`:''}
    ${chart.legend?legendArt(chart):''}
    ${frameArt(chart)}
  </svg>`,transparent)
}
