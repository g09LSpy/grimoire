export type Point=[number,number]
export type Shape={id:string,kind:string,points:Point[],label?:string,note?:string,link?:string,pinId?:string,dm?:boolean,angle?:number,size?:number,image?:string,color?:string,detail?:number,reveal?:number,until?:number,site?:string,smooth?:boolean,weight?:number}
export type Chart={parent?:string,level:string,cols:number,rows:number,unit:string,scale:number,grid:boolean,shapes:Shape[]}
import type {VaultRecord} from '../../sync/vault.ts'

export const levels=['World','Continent','Country','Province','City','Town/Village','District','Street','Building interior','Dungeon level','Battle map']
export const layers={
  Landscape:'land biome river mountain forest hill',
  Settlement:'road border city street house label custom',
  Architecture:'roof rampart tower temple stall well bridge ship shrine ruin gate',
  Scenery:'tree pine rock camp statue barrel',
  Furnishings:'bed table rug chest',
  Interior:'room corridor door stairs light',
  Table:'token sphere cone cube',
  Private:'pin region party secret trap fog reveal'
}
export const kinds=Object.values(layers).join(' ').split(' ')
export function blank(level=levels[0],parent?:string):Chart{
  const i=levels.indexOf(level)
  return {parent,level,cols:40,rows:24,unit:i>=4?'ft':'mi',scale:[100,50,10,1,500,100,50,10,5,5,5][i],grid:i>=7,shapes:[]}
}
const between=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max
export function chartOf(row:VaultRecord,maps:VaultRecord[]):Chart{
  const c=row.fields.chart as Chart
  if(c!==undefined){
    if(!c||!levels.includes(c.level)||![c.rows,c.cols].every(n=>Number.isInteger(n)&&between(n,4,128))||
      !between(c.scale,0.001,1e6)||!['mi','ft','km','m'].includes(c.unit)||typeof c.grid!=='boolean'||
      (c.parent!==undefined&&typeof c.parent!=='string')||!Array.isArray(c.shapes)||
      c.shapes.some(s=>!s||!kinds.includes(s.kind)||typeof s.id!=='string'||!s.id||
        !Array.isArray(s.points)||!s.points.length||s.points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(n=>between(n,-1e5,1e5)))||
        ![s.label,s.pinId,s.link,s.note,s.color,s.image,s.site].every(v=>v===undefined||typeof v==='string')||
        (s.image&&!/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(s.image))||
        (s.color&&!/^#[a-fA-F0-9]{6}$/.test(s.color))||
        !between(s.detail??1,0.000001,100)||!between(s.weight??1,.05,30)||
        !between(s.reveal??0,0,1e6)||!between(s.until??1,0,1e6)||(s.smooth!==undefined&&typeof s.smooth!=='boolean')||
        (s.dm!==undefined&&typeof s.dm!=='boolean')||!between(s.size??1,0.01,100)||!between(s.angle??0,-1e6,1e6))||
      new Set(c.shapes.map(s=>s.id)).size!==c.shapes.length)throw Error('Invalid map. Original retained in journal.')
    return c
  }
  const f=row.fields
  const chart=blank('World',maps.find(m=>m!==row&&m.title===f.parent)?.id)
  if(Array.isArray(f.lines)){
    const shapes=f.lines.map(([mode,pts,label,size],i)=>{
      const name=String(mode).toLowerCase()
      const kind=kinds.includes(name)?name:'pin'
      return {id:'legacy-'+i,kind,points:pts.map(([x,y]:Point)=>[x/64,y/64]),label:String(label||mode),size:(Number(size)||64)/64,dm:true}
    })
    return chartOf({...row,fields:{chart:{...chart,cols:f.cols,rows:f.rows,shapes}}},[])
  }
  return chart
}
export function route(points:Point[],chart:Chart,mph:number,factor:number){
  const cells=points.slice(1).reduce((s,[x,y],i)=>s+Math.hypot(x-points[i][0],y-points[i][1]),0)
  const distance=cells*chart.scale
  const miles=distance*({mi:1,ft:1/5280,km:1/1.609344,m:1/1609.344}[chart.unit]!)
  return {distance,hours:miles/(mph*factor)}
}
