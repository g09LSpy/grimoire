import type {Chart,Point,Shape} from './model.ts'
import {settlement} from '../../data/settlement.ts'

const tongues={
  Human:['Alder Ash Briar Black Copper Dun East Fair Grey Wren','combe ford wick mere haven well watch cairn'],
  Elven:['Ael Iri Syl Nela Ery Thae Vael Lua Liri Ara','anth iel enna ora eth ira isse aia'],
  Dwarven:['Bal Kar Drun Grum Az Kor Orz Brak Khar Tor','dur gar akh dorn rak dum bur tek'],
  Orcish:['Ur Mok Drak Grosh Krag Uzg Thok Ghor Rag Zag','tar ug osh gar gash zuk nar rok'],
  Northern:['Skar Hrafn Ulf Eir Varg Is Fjell Aes Tor Jor','vik gard heim holm dal ness fell fjord'],
  Sunlands:['Azu Kes Sir Nah Sah Tav Jal Ish Zar Kem','ara hir an ir ish ala azi esh']
}
export const cultures=Object.keys(tongues)
export const nameTypes=['Continent','Nation','City','River','Sea','Mountain','Tavern','Shop','Dungeon','Faction','Person']
export const townStyles=['City','Hamlet','Crossroads','Riverside','Hilltop','Coastal']
function roll(key:string){
  let state=2166136261
  for(const ch of key)state=Math.imul(state^ch.codePointAt(0)!,16777619)
  const prefix='realm-'+(state>>>0).toString(36)+'-'
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  return {prefix,random,pick:(list:string[])=>list[Math.floor(random()*list.length)]}
}
export function fantasyName(seed:string,culture:string,type:string){
  const {pick}=roll(JSON.stringify([seed,culture,type]))
  const [a,b]=tongues[(cultures.includes(culture)?culture:'Human') as keyof typeof tongues]
  const root=pick(a.split(' '))+pick(b.split(' '))
  switch(type.toLowerCase()){
    case 'continent':return root+pick(['ia','ar','os','ea'])
    case 'nation':return root+pick([' March',' Dominion',' Reach',' Vale',' Crown'])
    case 'river':return root+' '+pick(['Run','Water','River','Flow'])
    case 'sea':return 'Sea of '+root
    case 'mountain':return root+' '+pick(['Heights','Spine','Crags','Peaks'])
    case 'tavern':return 'The '+pick(['Laughing','Sleeping','Gilded','Wayward','Crooked'])+' '+pick(['Fox','Lantern','Hart','Pilgrim','Wyvern'])+' of '+root
    case 'shop':return root+'’s '+pick(['Oddities','Apothecary','Forge','Curios','Provisions'])
    case 'dungeon':return pick(['Vaults','Barrows','Hollows','Crypts','Delves'])+' of '+root
    case 'faction':return pick(['Wardens','Lances','Scribes','Pilots','Shields'])+' of '+root
    default:return root
  }
}
function scene(chart:Chart,key:string){
  const {prefix,random,pick}=roll(key)
  const shapes:Shape[]=[],used=new Set(chart.shapes.map(s=>s.id))
  let serial=0
  function add(kind:string,points:Point[],data:Partial<Shape>={}){
    let id=prefix+serial++
    while(used.has(id))id=prefix+serial++
    const mark:Shape={...data,id,kind,points,floor:chart.floor??0}
    shapes.push(mark)
    return mark
  }
  return {shapes,add,random,pick}
}

// Keep the half-plane containing the first seed. Clipping against every
// perpendicular bisector produces a bounded Voronoi cell.
function clip(poly:Point[],a:Point,b:Point){
  const nx=b[0]-a[0],ny=b[1]-a[1]
  const side=([x,y]:Point)=>(x-(a[0]+b[0])/2)*nx+(y-(a[1]+b[1])/2)*ny
  const out:Point[]=[]
  for(let i=0;i<poly.length;i++){
    const p=poly[i],q=poly[(i+1)%poly.length],d=side(p),e=side(q)
    if(d<=0)out.push(p)
    if((d<0&&e>0)||(e<0&&d>0))out.push([p[0]+(q[0]-p[0])*d/(d-e),p[1]+(q[1]-p[1])*d/(d-e)])
  }
  return out
}
const mix=([x,y]:Point,[a,b]:Point,t:number):Point=>[x+(a-x)*t,y+(b-y)*t]
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const inks=['#ae563d','#36807b','#b79239','#68659a','#709043','#ba7357','#557591','#b16781']
export function realms(chart:Chart,seed:string,count:number,culture:string):Shape[]{
  const n=Math.max(1,Math.min(40,Math.floor(count)||1)),{cols:w,rows:h}=chart
  const {shapes,add,random,pick}=scene(chart,JSON.stringify(['realm',seed,n,culture]))
  const unit=Math.min(1,Math.sqrt(w*h/n)/6,h*.095,w*.08),sites:Point[]=[]
  const coast=h*.91
  const box:Point[]=[[0,0],[w,0],[w,coast],[0,coast]]
  add('biome',[[0,coast],[w,coast],[w,h],[0,h]],{color:'#468892',texture:'Water'})
  for(let i=0;i<n;i++){
    // Best-of-24 sampling prevents tightly clustered capitals.
    let best:Point=[0,0],score=-1
    for(let j=0;j<24;j++){
      const p:Point=[w*(.09+.82*random()),coast*(.11+.78*random())]
      const nearest=Math.min(...sites.map(s=>distance(p,s)),2*p[0],2*p[1],2*(w-p[0]),2*(coast-p[1]))
      if(nearest>score){best=p;score=nearest}
    }
    sites.push(best)
  }
  for(const [i,p] of sites.entries()){
    const poly=sites.reduce((cell,q)=>p===q?cell:clip(cell,p,q),box)
    const lang=cultures.includes(culture)?culture:pick(cultures)
    const name=(type:string,suffix='')=>fantasyName(seed+'-'+i+'-'+suffix,lang,type)
    const country=name('Nation'),faction=name('Faction'),ruler=name('Person')
    const faith=pick(['The Lantern Vigil','The Root Choir','Lake Mothers','The Silver Oath','The Four Winds'])
    const pop=Math.round(30000+random()*700000)
    const note='Culture: '+lang+'\nLanguage: '+name('City','tongue')+' speech\nReligion: '+faith
    const color=inks[i%inks.length]
    add('region',poly,{color,dm:true,population:pop,faction,ruler,regionTags:'Country, '+lang,description:country,note})
    const axis=random()*Math.PI,offset:Point=[Math.cos(axis),Math.sin(axis)]
    const a:Point=[p[0]+offset[0],p[1]+offset[1]],b:Point=[p[0]-offset[0],p[1]-offset[1]]
    const portions=[clip(poly,a,b),clip(poly,b,a)],north=Math.round(pop*(.35+.3*random()))
    for(const [j,province] of portions.entries()){
      const far=province.reduce((q,r)=>distance(r,p)>distance(q,p)?r:q,p)
      const village=mix(p,far,.61)
      add('region',province,{dm:true,color,opacity:.48,population:j?pop-north:north,faction,ruler,
        description:name('City','province'+j)+' Province',regionTags:'Province, '+country,note})
      add('road',[p,village],{detail:unit,routeStyle:'Trail',weight:.65})
      add('house',[village],{detail:unit,size:.72,label:name('City','town'+j),population:Math.round(250+random()*3000),faction,ruler,regionTags:'Town, '+country,reveal:2})
    }
    add('border',[...poly,poly[0]],{color,weight:.65,detail:unit})
    const shore=poly.filter(q=>Math.abs(q[1]-coast)<.00001)
    if(shore.length>=2){
      const port=mix(shore[0],shore[1],.5)
      add('road',[p,port],{detail:unit,routeStyle:'Dirt'})
      add('ship',[port],{label:name('City','port'),detail:unit,population:1000+Math.floor(random()*6000),faction,regionTags:'Port, '+country})
    }
    add('city',[p],{label:name('City'),population:Math.round(pop*.18),ruler,faction,regionTags:'Capital, '+country,note,detail:unit,size:1.12})
    add('label',[[p[0],p[1]-unit]],{label:country,size:1.2,detail:unit,color:'#492b24'})
  }
  // Minimum spanning tree joins every capital without redundant long routes.
  const connected=new Set([0])
  while(connected.size<n){
    let u=0,v=0,best=Infinity
    for(const i of connected)for(let j=0;j<n;j++)if(!connected.has(j)){
      const d=distance(sites[i],sites[j])
      if(d<best){best=d;u=i;v=j}
    }
    connected.add(v)
    add('road',[sites[u],sites[v]],{routeStyle:'Paved',detail:unit,regionTags:'Trade route',weight:.8})
  }
  return shapes
}

export function town(chart:Chart,seed:string,style:string):Shape[]{
  const {shapes,add,random}=scene(chart,JSON.stringify(['town',seed,style]))
  const {cols:w,rows:h}=chart,unit=Math.min(w/45,h/29)
  const world=([x,y]:Point):Point=>[w/2+x*unit,h/2+y*unit]
  if(['City','Coastal','Riverside'].includes(style)){
    const base=style==='City'?'Citadel':style==='Coastal'?'Harbour':'Village'
    let ward=0
    for(const item of settlement(seed,base)){
      const s=add(item.kind,item.points.map(world),{...item,detail:unit})
      if(s.kind==='biome'&&s.points.length===10){
        const district=['Market','Artisans','Garden','Wharf','Temple','Commons'][ward++%6]
        s.regionTags='District, '+district
        s.description=district+' Ward '+ward
        s.population=Math.floor(110+random()*1400)
      }else if(s.kind==='roof')s.population=2+Math.floor(random()*8)
    }
    return shapes
  }
  const hill=style==='Hilltop',small=style==='Hamlet'
  const local=(kind:string,p:Point[],extras:Partial<Shape>={})=>add(kind,p.map(world),{detail:unit,...extras})
  function oval(r:number):Point[]{
    return Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16)*r,Math.sin(i*Math.PI/16)*r*.69] as Point)
  }
  if(hill){
    for(let r=19;r>=5;r-=2)local('biome',oval(r),{color:inks[(19-r)/2%2===0?4:2],smooth:true})
    const ring=oval(12)
    local('rampart',[...ring,ring[0]])
    local('castle',[[0,-2]],{size:3.4})
  }else{
    for(const a of [-1,1])for(const b of [-1,1])
      local('biome',[[a*5,b*5],[a*18,b*5],[a*19,b*11],[a*5,b*12]],{texture:'Meadow',color:a===b?'#969e57':'#baac65',regionTags:'Farmland'})
  }
  local('street',[[-22,0],[22,0]])
  if(!small)local('street',[[0,-14],[0,14]])
  local('well',[[1.35,1.35]],{size:1.4})
  for(const side of [-1,1])for(const dir of [-1,1]){
    const total=small?2:hill?4:7
    for(let i=0;i<total;i++){
      const x=dir*(3+i*2.35),y=side*(2.1+random()*.7)
      local(i===0&&side===1&&dir===-1?'tavern':'roof',[[x,y]],{angle:random()*16-8,size:1.6,
        color:side===1?'#975138':'#735c47',population:2+Math.floor(random()*6),regionTags:side===1?'Market':'Cottages'})
    }
    if(!small)for(let i=0;i<3;i++)local('house',[[dir*2.4,side*(4.8+i*2.25)]],{size:1.55,angle:90})
  }
  if(hill)for(const x of [-12,12])local('gate',[[x,0]],{size:1.6})
  else local('windmill',[[8,-7]],{size:3})
  return shapes
}
