import {blank,migrateChart,levels,type Chart,type Shape,type Point} from './model.ts'
import {generatePatch} from './workshop.ts'
import {refineTactical} from './tacticalScenes.ts'
import {illustrated} from './scenery.ts'
import {valley} from './valley.ts'

type Blueprint=[string,string,number,string,string,string?,number?]
export const blueprints:Blueprint[]=[
  ['World','The Sapphire Reach',0,'world','World'],
  ['Coastal kingdom','Crown of the Tides',2,'regional','World'],
  ['Harbour city','Port Amber',4,'village','Settlement','Coastal'],
  ['Forest village','Hazelcross',5,'illustrated','Settlement','Hamlet'],
  ['Tavern','The Brass Lantern',8,'natural','Interior','Tavern'],
  ['Castle','Castle Highwatch',8,'battle','Stronghold','Fortress',3],
  ['Dungeon','Galleries of Salt',9,'blueprint','Stronghold','Crypt'],
  ['Forest battle','Stag Run',10,'natural','Wilderness'],
  ['Snow settlement','Frosthaven',5,'frozen','Settlement','Riverside'],
  ['Dark ruin','The Violet Gate',9,'occult','Stronghold','Ruins'],
  ['Continent','Aurelia',1,'parchment','World'],
  ['Country','The White March',2,'ink','Realm'],
  ['Region','The Northfold',3,'regional','World'],
  ['Political','Seven Crowns',1,'illuminated','Realm'],
  ['Archipelago','Isles of Jade',3,'watercolour','World'],
  ['City','Alabaster',4,'village','Settlement','City'],
  ['Town','Redford',5,'village','Settlement','Crossroads'],
  ['District','The Heights',6,'copperplate','Settlement','Hilltop'],
  ['Battle map','At the Ford',10,'battle','Wilderness'],
  ['Cave','The Long Descent',9,'occult','Caves','Cave'],
  ['Interior','House of Glass',8,'natural','Interior','House'],
  ['Ship','The Kestrel',8,'battle','Interior','Ship'],
  ['Underground settlement','Hollowspire',5,'occult','Settlement','Hilltop'],
  ['Multi-floor building','The Beacon',8,'blueprint','Stronghold','Temple',2],
  ['Mountain valley','Thornmere',3,'regional','Valley']
]
export function preset(i:number){
  const [,title,level,styleId,kind]=blueprints[i]
  return {...blank(levels[level]),cols:kind==='World'?64:48,rows:kind==='World'?40:30,styleId,seed:title}
}

function detailLandscape(c:Chart,type:string){
  const {cols:w,rows:h}=c
  const add=(kind:string,p:Point,props:Partial<Shape>)=>c.shapes.push({id:crypto.randomUUID(),kind,points:[p],...props})
  let seed=19
  for(const a of c.seed??'')seed=Math.imul(seed,31)+a.charCodeAt(0)
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  if(c.elevation){
    const labels:Point[]=[],names=['Vesper','Arden','Neris','Cairn','Harrow','Bellwater','Ilex','Dunholt']
    // Choose separated settlements on low, habitable land with room for their names.
    const sites=c.elevation.flatMap((z,i)=>z>.53&&z<.64?[i]:[])
    while(sites.length&&labels.length<Math.min(8,w*h/180)){
      const i=sites.splice(Math.floor(random()*sites.length),1)[0],x=i%w+.5,y=Math.floor(i/w)+.5
      if(x<3||x>w-3||y<3||y>h-3||labels.some(([u,v])=>Math.hypot(u-x,v-y)<8))continue
      const p:Point=[x,y]
      add(labels.length?'city':'castle',p,{size:1.55,shadow:true})
      add('label',[x,y+1.6],{label:names[labels.length],bold:true,size:1.65,tracking:.05})
      labels.push(p)
    }
    const blocked=(x:number,y:number)=>labels.some(([a,b])=>Math.abs(a-x)<2.4&&y>b-1&&y<b+2.6)
    c.shapes=c.shapes.filter(s=>!['pine','tree','palm','dunes'].includes(s.kind)||!blocked(...s.points[0]))
    c.frame='Mariner';c.compass=true;c.scaleBar=true
  }
  if(['Forest village','Snow settlement','Harbour city','Underground settlement'].includes(type)){
    const snow=type==='Snow settlement',port=type==='Harbour city',cavern=type==='Underground settlement'
    c.background=snow?'#c5d5d9':port?'#b8ba7a':cavern?'#685967':'#99aa62'
    if(snow)c.weather='Snow'
    const unit=Math.min(w/45,h/29)
    if(type==='Forest village'){
      const at=(x:number,y:number):Point=>[w/2+x*unit,h/2+y*unit]
      const path=(kind:string,p:Point[],extra:Partial<Shape>)=>c.shapes.push({id:crypto.randomUUID(),kind,points:p.map(([x,y])=>at(x,y)),detail:unit,...extra})
      c.shapes=c.shapes.filter(s=>s.kind!=='street')
      for(const field of c.shapes.filter(s=>s.kind==='biome'))Object.assign(field,{texture:'Farmland',textureAngle:random()*40-20,textureScale:.7})
      path('river',[[-16,-16],[-13,-10],[-14,-5],[-11,0],[-10,4],[-14,8],[-12,16]],{weight:5,color:'#387b8c',smooth:true})
      path('road',[[-24,-2],[-18,-.3],[-13,0],[-7,.2],[0,-.3],[6,0],[12,1],[18,-.8],[24,-1]],{routeStyle:'Dirt',weight:2.6,smooth:true})
      path('road',[[0,0],[1,-3],[6,-4],[8,-7],[10,-9],[12,-15]],{routeStyle:'Trail',weight:2,smooth:true})
      path('road',[[0,0],[-1,4],[1,8],[-2,15]],{routeStyle:'Dirt',weight:1.75,smooth:true})
      for(const y of [-5,5])path('road',[[4,y],[18,y]],{routeStyle:'Fence',weight:1})
      for(const [x,y] of [[-2,-6],[2,-7],[3,7],[-4,5],[-3,8],[9,3],[-15,-2],[14,-3]])add('house',at(x,y),{size:1.8,detail:unit,angle:random()*22-11})
      add('motif',at(-11,0),{asset:'plate-plank-span',size:2.4,detail:unit,angle:-5})
      add('temple',at(0,-10),{detail:unit,size:2.7})
      add('label',at(0,-12),{label:'Hazelcross',detail:unit,size:2.3,bold:true,tracking:.13})
      add('label',at(8,-9.2),{label:'East Mill',detail:unit,size:1.5,italic:true})
    }
    for(let i=0;i<Math.min(w*h,1200);i++){
      const x=random()*w,y=random()*h,a=(x-w/2)/unit,b=(y-h/2)/unit
      if(type==='Forest village'?Math.abs(b)<1.5||Math.abs(a)<10&&Math.abs(b)<10||Math.abs(a)<6&&b<0||Math.abs(a+12)<3||b<0&&a>6&&a<14:
        Math.hypot(a/20,(b+2)/12)<1||b>5)continue
      if(random()<.36||Math.sin(x*.71)+Math.sin(y*.95)<-.5)continue
      add(cavern?'crystal':snow||random()<.45?'pine':'tree',[x,y],{size:.7+random()*.8,detail:unit})
    }
    // Keep terrain and street strokes in drawing order beneath the canopy.
    const rank=(s:Shape)=>s.points.length>1?-Infinity:s.points[0][1]
    c.shapes.sort((a,b)=>rank(a)-rank(b))
    c.frame='Gilt'
  }
}

export function compose(base:Chart,i:number,filled:boolean){
  if(!filled)return migrateChart(base)
  const [type,,level,,kind,theme,stories]=blueprints[i]
  if(Math.min(base.cols,base.rows)<16)throw Error('Use at least 16 cells on both sides for an example.')
  if(kind==='Valley')return migrateChart(illustrated(valley(base)))
  const parameters:Record<string,string>={landPct:type==='Archipelago'?'24':'48',continents:type==='Archipelago'?'8':level?'1':'3',
    roughness:type==='Coastal kingdom'?'78':'64',sea:'50',heat:'53',rain:'70',culture:'Human',states:'7',
    stories:String(stories??1),buildingType:theme??'House',dungeonTheme:theme??'Crypt',townLayout:theme??'City'}
  let chart={...base,...generatePatch(base,kind,base.seed||type,k=>parameters[k])}
  detailLandscape(chart,type)
  chart=refineTactical(chart,type)
  chart.grid=base.grid
  if(base.background)chart.background=base.background
  return migrateChart(illustrated(chart))
}
