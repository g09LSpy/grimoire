import type {Chart,Point,Shape} from './model.ts'
import {generate} from '../../data/maps.ts'
import {world} from './world.ts'
import {adventure,dungeonThemes,buildingTypes} from './adventures.ts'
import {town,realms,cultures,fantasyName,nameTypes,townStyles} from './realms.ts'

export const generatorKinds=['Continent','City','Town','Dungeon','World','Realm','Settlement','Stronghold','Caves','Wilderness','Interior']
const options=(names:string[])=>names.map(n=>'<option>'+n+'</option>').join('')
const slider=(key:string,name:string,value:number,min=0,max=100)=>'<label>'+name+'<input id="'+key+'" type="range" min="'+min+'" max="'+max+'" value="'+value+'"><output>'+value+'</output></label>'
export const parameters=`<div id="atlasParameters">
  <div data-for="World">
  ${slider('landPct','Land %',42)}${slider('continents','Continents',3,1,8)}${slider('roughness','Roughness',55)}
  ${slider('sea','Sea level',50)}${slider('heat','Temperature',50)}${slider('rain','Rainfall',60)}
  <button data-pen="raiseLand">Raise</button><button data-pen="lowerLand">Lower</button>
  <button data-map="rebuild">Apply sea & climate</button>
  <label>Load heightmap<input type="file" id="heightFile" accept="image/png,image/webp,image/jpeg"></label>
  <small>First generate a World or import a heightmap. Use brush size to shape the mountains. Rebuilding replaces the last generated world.</small></div>
  <div data-for="Realm">${slider('states','Nations',7,1,40)}<button data-map="realmChildren">Create capital maps</button></div>
  <label data-for="Settlement">Layout<select id="townLayout">${options(townStyles)}</select></label>
  <div data-for="Stronghold"><label>Theme<select id="dungeonTheme">${options(dungeonThemes)}</select></label>${slider('stories','Floors',2,1,8)}</div>
  <label data-for="Interior">Building<select id="buildingType">${options(buildingTypes)}</select></label>
  <label>Culture<select id="culture">${options(cultures)}</select></label>
  <details><summary>Names</summary>
  <select id="nameType" aria-label="Name type">${options(nameTypes)}</select>
  <button data-map="rollName">Roll name</button><input id="nameResult" aria-label="Generated name">
  <button data-map="nameMark">Name selection</button><button data-map="cities">Label cities</button></details>
</div>`
export function setupParameters(root:HTMLElement){
  const field=root.querySelector<HTMLSelectElement>('#generator')!
  const update=()=>root.querySelectorAll<HTMLElement>('[data-for]').forEach(n=>n.hidden=n.dataset.for!==field.value)
  field.onchange=update;update()
  root.querySelectorAll<HTMLInputElement>('#atlasParameters input[type=range]').forEach(i=>i.oninput=()=>{i.nextElementSibling!.textContent=i.value})
}
export function relief(chart:Chart,path:Point[],radius:number,sign:number){
  if(!chart.elevation)throw Error('Generate a world or load an elevation image first.')
  const elevation=chart.elevation.slice(),visited=new Set<number>()
  for(const [x,y] of path){
    for(let b=Math.max(0,Math.floor(y-radius));b<Math.min(chart.rows,y+radius);b++)
      for(let a=Math.max(0,Math.floor(x-radius));a<Math.min(chart.cols,x+radius);a++){
        const d=Math.hypot(a+.5-x,b+.5-y),i=b*chart.cols+a
        if(visited.has(i)||d>radius)continue
        visited.add(i)
        elevation[i]=Math.max(0,Math.min(1,elevation[i]+sign*.18*(1-d/radius)))
      }
  }
  return elevation
}

export async function heightImage(file:File,chart:Chart){
  if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>16000000)throw Error('Use a PNG, WebP or JPG up to 16 MB.')
  const c=document.createElement('canvas'),ctx=c.getContext('2d')!
  c.width=chart.cols;c.height=chart.rows
  const bitmap=await createImageBitmap(file)
  ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
  const data=ctx.getImageData(0,0,c.width,c.height).data
  return Array.from({length:c.width*c.height},(_,i)=>(data[i*4]*.2126+data[i*4+1]*.7152+data[i*4+2]*.0722)/255)
}
export function generatePatch(chart:Chart,kind:string,seed:string,field:(key:string)=>string,layer?:string,replace=false,heights?:number[]):Partial<Chart>{
  const patch:Partial<Chart>={seed}
  const removed=new Set(chart.shapes.filter(s=>replace&&s.batch&&s.batch===chart.batches?.[kind]).map(s=>s.id))
  const base=chart.shapes.filter(s=>!removed.has(s.id))
  if(removed.size&&chart.shapes.some(s=>removed.has(s.id)&&(s.link||s.entityId||s.pinId)||!removed.has(s.id)&&s.site&&removed.has(s.site)))
    throw Error('This batch has linked content. Generate a new batch to preserve your links.')
  let marks:Shape[]
  if(kind==='World'){
    const result=world(chart,seed,{land:+field('landPct'),continents:+field('continents'),roughness:+field('roughness'),sea:+field('sea'),temperature:+field('heat'),rain:+field('rain')},heights)
    patch.elevation=result.elevation;patch.ocean=true;patch.background='#97c3bb';marks=result.shapes
  }else if(kind==='Realm')marks=realms(chart,seed,+field('states'),field('culture'))
  else if(kind==='Settlement')marks=town(chart,seed,field('townLayout'))
  else if(['Stronghold','Caves','Wilderness','Interior'].includes(kind)){
    const count=+field('stories')
    marks=adventure(chart,seed,kind,field(kind==='Interior'?'buildingType':'dungeonTheme'),count)
    if(kind==='Stronghold'){patch.floor=0;patch.floors=[...new Set([...(chart.floors??[0]),...Array.from({length:count},(_,i)=>i)])]}
  }else marks=generate(kind,seed,chart.cols,chart.rows)
  const batch=crypto.randomUUID(),ids=new Map(marks.map(s=>[s.id,crypto.randomUUID()]))
  patch.batches={...chart.batches,[kind]:batch}
  patch.shapes=base.concat(marks.map(s=>({...s,batch,layer,id:ids.get(s.id)!,site:s.site?ids.get(s.site):undefined,floor:s.floor??chart.floor??0})))
  return patch
}
export {fantasyName}
