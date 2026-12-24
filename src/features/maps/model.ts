import {styleNames,weatherNames} from './styles.ts'
import {props} from './furnish.ts'
import {wallStyles,doorStyles} from './dungeon.ts'
import {catalogue} from './catalogue.ts'
import {routes,frames} from './linework.ts'
// Painted stamps are saved in a field of their own, never as an engraving.
const assets=new Set(catalogue.map(a=>a.id).filter(id=>!id.startsWith(brand)))
import {stampKinds} from './palette.ts'
import {textures} from './terrain.ts'
import {brand,isPicture,learn,pictureId} from './pictures.ts'
export type Point=[number,number]
export type Shape={seed?:number,roughness?:number,square?:boolean,tip?:string,art?:string,skin?:string,bold?:boolean,italic?:boolean,halo?:boolean,align?:"start"|"middle"|"end",imageWidth?:number,imageHeight?:number,hue?:number,saturation?:number,contrast?:number,brightness?:number,initiative?:number,journeyDays?:number,batch?:string,entityId?:string,description?:string,sessionTag?:string,population?:number,ruler?:string,faction?:string,encounters?:string,regionTags?:string,tokenSize?:string,revealed?:boolean,floor?:number,destinationFloor?:number,furnished?:boolean,wallStyle?:string,doorStyle?:string,open?:boolean,radius?:number,intensity?:number,lightType?:string,asset?:string,assetVersion?:number,routeStyle?:string,tracking?:number,outline?:string,hardness?:number,scatter?:number,textureScale?:number,textureAngle?:number,gradient?:string,id:string,kind:string,points:Point[],label?:string,note?:string,link?:string,pinId?:string,dm?:boolean,angle?:number,size?:number,image?:string,color?:string,detail?:number,reveal?:number,until?:number,site?:string,smooth?:boolean,weight?:number,texture?:string,opacity?:number,flipX?:boolean,flipY?:boolean,shadow?:boolean,font?:string,group?:string,layer?:string}
export type Sheet={/** Stacked by hand: the list alone says what lies on top. */free?:boolean,dm?:boolean,blend?:string,id:string,name:string,hidden?:boolean,locked?:boolean,opacity?:number}
export const MAP_VERSION=1
export type Chart={city?:Plan,coastline?:boolean,pictures?:Record<string,string>,weatherOpacity?:number,grain?:number,vignette?:number,ambient?:string,ambientAmount?:number,legend?:boolean,legendNames?:Record<string,string>,legendPoint?:Point,weather?:string,swatches?:Record<string,string>,tablePreview?:boolean,elevation?:number[],seed?:string,batches?:Record<string,string>,campaignId?:string,floor?:number,floors?:number[],ghost?:number,hideRoofs?:boolean,frame?:string,mapHeading?:string,compass?:boolean,scaleBar?:boolean,rose?:number,styleId?:string,ocean?:boolean,schemaVersion?:number,sheets?:Sheet[],parent?:string,level:string,cols:number,rows:number,unit:string,scale:number,grid:boolean,gridType?:"square"|"hex"|"isometric",gridColor?:string,gridOpacity?:number,effect?:"none"|"sepia"|"night"|"mono",background?:string,shapes:Shape[]}
import type {VaultRecord} from '../../sync/vault.ts'
import {isPlan,type Plan} from './city/plan.ts'

export const levels=['World','Continent','Country','Province','City','Town/Village','District','Street','Building interior','Dungeon level','Battle map']
export const layers={
  Brushes:'coast cutout paint erase',
  Collection:'motif '+stampKinds.join(' '),
  Landscape:'land biome river mountain forest hill',
  Settlement:'road border city street house label custom',
  Architecture:'roof rampart tower temple stall well bridge ship shrine ruin gate',
  Scenery:'tree pine rock camp statue barrel',
  Furnishings:'bed table rug chest',
  Props:props.join(' '),
  Interior:'wall window room corridor door stairs light',
  Table:'token sphere cone cube',
  Private:'pin region party secret trap fog reveal'
}
export const kinds=Object.values(layers).join(' ').split(' ')
export function blank(level=levels[0],parent?:string):Chart{
  const i=levels.indexOf(level)
  return {schemaVersion:MAP_VERSION,...(parent===undefined?{}:{parent}),level,cols:40,rows:24,unit:i>=4?'ft':'mi',scale:[100,50,10,1,500,100,50,10,5,5,5][i],grid:i>=7,shapes:[]}
}
const pictured=(c:Chart)=>c.pictures===undefined||!!c.pictures&&typeof c.pictures==='object'&&!Array.isArray(c.pictures)&&
  Object.entries(c.pictures).every(([id,data])=>pictureId.test(id)&&isPicture(data))
const between=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max
function validate(c:Chart){
    if(!c||c.city!==undefined&&!isPlan(c.city)||!pictured(c)||![c.weatherOpacity,c.grain,c.vignette,c.ambientAmount].every(v=>v===undefined||between(v,0,1))||
      (c.ambient!==undefined&&(typeof c.ambient!=='string'||!/^#[0-9a-f]{6}$/i.test(c.ambient)))||(c.seed!==undefined&&typeof c.seed!=='string')||
      (c.batches!==undefined&&(!c.batches||typeof c.batches!=='object'||Array.isArray(c.batches)||Object.values(c.batches).some(id=>typeof id!=='string')))||
      (c.elevation!==undefined&&(!Array.isArray(c.elevation)||c.elevation.length!==c.rows*c.cols||c.elevation.some(x=>!between(x,0,1))))||(c.campaignId!==undefined&&typeof c.campaignId!=='string')||!Number.isSafeInteger(c.floor??0)||!between(c.ghost??0,0,1)||(c.hideRoofs!==undefined&&typeof c.hideRoofs!=='boolean')||
      (c.floors!==undefined&&(!Array.isArray(c.floors)||!c.floors.every(Number.isSafeInteger)||!c.floors.includes(0)||!c.floors.includes(c.floor??0)))||!frames.includes(c.frame??'None')||(c.mapHeading!==undefined&&typeof c.mapHeading!=='string')||
      !between(c.rose??0,0,19)||![c.compass,c.scaleBar].every(v=>v===undefined||typeof v==='boolean')||!Object.hasOwn(styleNames,c.styleId??'classic')||!weatherNames.includes(c.weather??'None')||
      (c.swatches!==undefined&&(!c.swatches||typeof c.swatches!=='object'||Object.values(c.swatches).some(v=>typeof v!=='string'||!/^#[a-f0-9]{6}$/i.test(v))))||
      (c.legend!==undefined&&typeof c.legend!=='boolean')||(c.legendPoint!==undefined&&(!Array.isArray(c.legendPoint)||c.legendPoint.length!==2||!c.legendPoint.every(x=>Number.isFinite(x))))||
      (c.legendNames!==undefined&&(!c.legendNames||typeof c.legendNames!=='object'||Object.values(c.legendNames).some(v=>typeof v!=='string')))||c.tablePreview!==undefined||(c.ocean!==undefined&&typeof c.ocean!=="boolean")||(c.coastline!==undefined&&typeof c.coastline!=="boolean")||!levels.includes(c.level)||![c.rows,c.cols].every(n=>Number.isInteger(n)&&between(n,4,128))||
      !between(c.scale,0.001,1e6)||!['mi','ft','km','m'].includes(c.unit)||typeof c.grid!=='boolean'||
      (c.sheets!==undefined&&(!Array.isArray(c.sheets)||c.sheets.some(l=>!l||typeof l.id!=='string'||!l.id||typeof l.name!=='string'||
        !["normal","multiply","screen","overlay","darken","lighten"].includes(l.blend??"normal")||!between(l.opacity??1,0,1)||![l.hidden,l.locked,l.dm,l.free].every(v=>v===undefined||typeof v==='boolean'))||new Set(c.sheets.map(l=>l.id)).size!==c.sheets.length))||
      !['square','hex','isometric'].includes(c.gridType??'square')||!['none','sepia','night','mono'].includes(c.effect??'none')||
      !between(c.gridOpacity??.44,0,1)||![c.gridColor,c.background].every(v=>v===undefined||typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v))||
      (c.parent!==undefined&&typeof c.parent!=='string')||!Array.isArray(c.shapes)||
      c.shapes.some(s=>!s||!kinds.includes(s.kind)||typeof s.id!=='string'||!s.id||
        !Array.isArray(s.points)||!s.points.length||s.points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(n=>between(n,-1e5,1e5)))||
        !between(s.initiative??0,-100,1000)||!between(s.journeyDays??0,0,1e15)||!between(s.population??0,0,1e12)||![s.batch,s.entityId,s.description,s.sessionTag,s.ruler,s.faction,s.encounters,s.regionTags,s.tokenSize,s.label,s.pinId,s.link,s.note,s.color,s.image,s.site,s.group,s.layer].every(v=>v===undefined||typeof v==='string')||
        !Number.isSafeInteger(s.floor??0)||!Number.isSafeInteger(s.destinationFloor??0)||![s.revealed,s.open,s.furnished].every(v=>v===undefined||typeof v==='boolean')||
        (s.wallStyle!==undefined&&!wallStyles.includes(s.wallStyle))||(s.doorStyle!==undefined&&!doorStyles.includes(s.doorStyle))||
        !between(s.radius??4,.1,100)||!between(s.intensity??1,0,1)||!['Point','Cone','Area'].includes(s.lightType??'Point')||
        ![s.art,s.skin].every(v=>v===undefined||typeof v==='string'&&pictureId.test(v))||(s.tip!==undefined&&typeof s.tip!=='string')||
        (s.kind==='motif'&&!assets.has(s.asset??''))||(s.assetVersion!==undefined&&s.assetVersion!==1)||
        (s.routeStyle!==undefined&&!routes.includes(s.routeStyle))||!between(s.tracking??0,-.1,1)||
        (s.outline!==undefined&&(typeof s.outline!=='string'||!/^#[0-9a-f]{6}$/i.test(s.outline)))||
        !between(s.roughness??0,0,1)||!Number.isSafeInteger(s.seed??0)||!between(s.hardness??1,0,1)||!between(s.scatter??0,0,1)||!between(s.textureScale??1,.1,10)||!between(s.textureAngle??0,-360,360)||
        (s.gradient!==undefined&&(typeof s.gradient!=='string'||!/^#[0-9a-f]{6}$/i.test(s.gradient)))||
        ![s.square,s.bold,s.italic,s.halo].every(v=>v===undefined||typeof v==='boolean')||!['start','middle','end'].includes(s.align??'middle')||
        ![s.imageWidth,s.imageHeight].every(v=>v===undefined||between(v,.01,128))||
        !between(s.hue??0,-180,180)||![s.saturation,s.contrast,s.brightness].every(v=>between(v??1,0,2))||
        !between(s.opacity??1,0,1)||![s.shadow,s.flipX,s.flipY].every(v=>v===undefined||typeof v==='boolean')||
        !textures.includes(s.texture??'Plain')||!['serif','sans-serif','monospace'].includes(s.font??'serif')||
        (s.image&&!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(s.image))||
        (s.color&&!/^#[a-fA-F0-9]{6}$/.test(s.color))||
        !between(s.detail??1,0.000001,100)||!between(s.weight??1,.05,30)||
        !between(s.reveal??0,0,1e6)||!between(s.until??1,0,1e6)||(s.smooth!==undefined&&typeof s.smooth!=='boolean')||
        (s.dm!==undefined&&typeof s.dm!=='boolean')||!between(s.size??1,0.01,100)||!between(s.angle??0,-1e6,1e6))||
      new Set(c.shapes.map(s=>s.id)).size!==c.shapes.length)throw Error('Invalid map. Original retained in journal.')
  const sheets=new Set(c.sheets?.map(l=>l.id))
  const lookup=new Map(c.shapes.map(s=>[s.id,s]))
  const done=new Set<string>()
  for(const s of c.shapes){
    if(s.layer!==undefined&&!sheets.has(s.layer))throw Error('Missing map layer.')
    // Iterative to handle long site hierarchies without exhausting the stack.
    const path=new Set<string>()
    let node:Shape|undefined=s
    while(node&&!done.has(node.id)){
      if(path.has(node.id))throw Error('Circular map site.')
      path.add(node.id)
      if(node.site===undefined)break
      node=lookup.get(node.site)
      if(!node)throw Error('Missing map site.')
    }
    for(const id of path)done.add(id)
  }
}

// Version 0 (unversioned through 0.3.2) already stores cell coordinates.
export function migrateChart(input:unknown):Chart{
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Invalid map.')
  const version=(input as Chart).schemaVersion
  if(version!==undefined&&version!==0&&version!==MAP_VERSION)
    throw Error('Unsupported map schema. Original retained in journal.')
  const chart=structuredClone(input) as Chart
  validate(chart)
  chart.schemaVersion=MAP_VERSION
  learn(chart)
  return chart
}
export const serializeChart=(chart:Chart)=>JSON.stringify(migrateChart(chart))
export const deserializeChart=(json:string)=>migrateChart(JSON.parse(json))

/** Pictures of old workbench maps as PNG data, by attachment. The app fills this before Maps opens. */
export const backgrounds=new Map<string,string>()

/** The chart with a picture under everything drawn on it, locked and private like every other old mark. */
export function underlay(chart:Chart,image:string):Chart{
  const picture={id:'legacy-picture',name:'Old background',locked:true}
  // Marks without a layer would fall below the picture, so they get one.
  // The layers may still be there from a picture that was removed by hand.
  const sheets=(chart.sheets??[]).filter(l=>l.id!==picture.id),loose=chart.shapes.some(s=>s.layer===undefined)
  const drawing=(loose||!sheets.length)&&!sheets.some(l=>l.id==='legacy-drawing')?[{id:'legacy-drawing',name:'Drawing'}]:[]
  const shape:Shape={
    id:'legacy-background',kind:'custom',layer:picture.id,points:[[chart.cols/2,chart.rows/2]],
    image,imageWidth:chart.cols,imageHeight:chart.rows,dm:true
  }
  return migrateChart({
    ...chart,sheets:[picture,...drawing,...sheets],
    shapes:[shape,...chart.shapes.map(s=>s.layer===undefined?{...s,layer:'legacy-drawing'}:s)]
  })
}

export function checkParents(id:string,chart:Chart,maps:VaultRecord[]){
  const seen=new Set([id])
  let parent=chart.parent
  while(parent){
    if(seen.has(parent))throw Error('Circular map parent.')
    seen.add(parent)
    parent=(maps.find(m=>m.id===parent)?.fields.chart as Chart|undefined)?.parent
  }
}
export function chartOf(row:VaultRecord,maps:VaultRecord[]):Chart{
  if(row.fields.chart!==undefined){
    const chart=migrateChart(row.fields.chart)
    checkParents(row.id,chart,maps)
    return chart
  }
  const f=row.fields
  const chart=blank('World',maps.find(m=>m!==row&&m.title===f.parent)?.id)
  if(Array.isArray(f.lines)){
    const shapes=f.lines.map(([mode,pts,label,size],i)=>{
      const name=String(mode).toLowerCase()
      const kind=kinds.includes(name)?name:'pin'
      return {id:'legacy-'+i,kind,points:pts.map(([x,y]:Point)=>[x/64,y/64]),label:String(label||mode),size:(Number(size)||64)/64,dm:true}
    })
    const drawn=chartOf({...row,fields:{chart:{...chart,cols:f.cols,rows:f.rows,shapes}}},[])
    const picture=row.imageId&&backgrounds.get(row.imageId)
    return picture?underlay(drawn,picture):drawn
  }
  return chart
}
export function route(points:Point[],chart:Chart,mph:number,factor:number){
  const cells=points.slice(1).reduce((s,[x,y],i)=>s+Math.hypot(x-points[i][0],y-points[i][1]),0)
  const distance=cells*chart.scale
  const miles=distance*({mi:1,ft:1/5280,km:1/1.609344,m:1/1609.344}[chart.unit]!)
  return {distance,hours:miles/(mph*factor)}
}
