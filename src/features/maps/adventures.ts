import {generate} from '../../data/maps.ts'
import {stairsPair} from './floors.ts'
import {furnish} from './furnish.ts'
import type {Chart,Point,Shape} from './model.ts'

// Floor finish, ink, inhabitants, room furniture and local hazard.
const halls:Record<string,string[]>={
  Crypt:['Stone','#bcb7a9','restless guardians','crypt','A cracked funeral seal exhales a veil of dust.'],
  Cave:['Rocky','#b79977','burrowing hunters','treasury','A tremor dislodges the hanging calcite.'],
  Mine:['Dirt','#b7926e','claim jumpers','workshop','The ore lift drops when the brake slips.'],
  Temple:['Marble','#e6ceac','oathbound sentinels','shrine','The incense seals the voices of intruders.'],
  Fortress:['Cobblestone','#afa08d','patrolling soldiers','barracks','The alarm lowers both portcullises.'],
  Sewer:['Moss','#a5aa72','scavengers','prison','A sluice opens and the water begins rising.'],
  Ruins:['Hatching','#d3c09d','rival treasure seekers','library','Roots buckle the remains of the mosaic.'],
  'Mind-flayer lair':['Runes','#b795ba','psychic thralls','alchemist lab','A resonant crystal broadcasts surface thoughts.']
}
const plans:Record<string,string[]>={
  House:['kitchen','bedroom','workshop','bedroom'],
  Tavern:['tavern','kitchen','bedroom','barracks'],
  Shop:['workshop','treasury','alchemist lab','bedroom'],
  Temple:['shrine','library','crypt','treasury'],
  Castle:['throne room','barracks','prison','treasury'],
  Ship:['barracks','kitchen','workshop','treasury'],
  Tower:['library','alchemist lab','bedroom','shrine']
}
export const dungeonThemes=Object.keys(halls),buildingTypes=Object.keys(plans)
const riddles=[
  'Three bells bear sun, star and moon. A mural shows dusk. Ring sun, moon, then star.',
  'Brass fish face an empty bowl. Fill it and turn all fish upstream to open the cache.',
  'A bronze door bears a handprint. Its mechanism releases when two hands touch opposite sides.'
]

export function adventure(chart:Chart,seed:string,kind:string,theme:string,levels:number):Shape[]{
  const {cols:w,rows:h}=chart
  let state=17
  for(const c of JSON.stringify([seed,kind,theme,w,h]))state=(Math.imul(state,31)+c.charCodeAt(0))>>>0
  const prefix='exp-'+state.toString(36)+'-',used=new Set(chart.shapes.map(s=>s.id))
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  let counter=0,floor=chart.floor??0
  const marks:Shape[]=[]
  function add(kind:string,points:Point[],fields:Partial<Shape>={}){
    let id:string
    do{id=prefix+(++counter)}while(used.has(id))
    const s:Shape={floor,...fields,id,kind,points}
    marks.push(s)
    return s
  }
  const at=(x:number,y:number):Point=>[x*w,y*h]
  function stock(room:Shape,plan:string){
    for(const obj of furnish(room,plan,seed+room.points[0].join('/')+floor)){
      if(obj.kind==='light'){obj.radius=3;obj.intensity=.68;obj.color='#ffbc56'}
      add(obj.kind,obj.points,obj)
    }
  }
  if(kind==='Stronghold'){
    if(!Number.isInteger(levels)||levels<1||levels>32)throw Error('Generate between 1 and 32 floors at once.')
    const [texture,color,monsters,plan,hazard]=halls[dungeonThemes.includes(theme)?theme:'Crypt']
    const W=Math.max(w,16),H=Math.max(h,16)
    let landing:Point|undefined
    for(floor=0;floor<levels;floor++){
      const base=generate('Dungeon',seed+':'+theme+':'+floor,W,H)
      const rooms:Shape[]=[]
      let n=0
      for(const s of base){
        const points=s.points.map(([x,y]):Point=>[x*w/W,y*h/H])
        if(s.kind==='stairs')continue
        if(s.kind==='room'){
          const note=[s.note,'Hazard: '+hazard,'Puzzle: '+riddles[Math.floor(roll()*riddles.length)],
            'Monster slot: '+monsters+' · candidate CR '+['1/8','1/4','1/2','1','2','3'][Math.min(5,floor+Math.floor(roll()*2))]+
            ' · check against party size and level.'].join('\n')
          const room=add('room',points,{color,texture,note})
          rooms.push(room)
          if(n++%3===0)stock(room,plan)
        }else if(s.kind==='pin'||s.kind==='trap'){
          const room=rooms.at(-1)!
          add(s.kind,points,{site:room.id,dm:true,label:s.kind==='pin'?(floor+1)+'.'+n:undefined,note:s.kind==='pin'?room.note:s.note})
        }else if(s.kind==='secret'||s.kind==='door'){
          const secret=s.kind==='secret'
          add('door',points,{doorStyle:secret?'Secret':floor%2?'Iron':'Wood',dm:secret})
        }else add(s.kind,points,{color})
      }
      const midpoint=(room:Shape):Point=>[(room.points[0][0]+room.points[1][0])/2,(room.points[0][1]+room.points[1][1])/2]
      if(landing){
        const distance=(p:Point)=>Math.hypot(p[0]-landing![0],p[1]-landing![1])
        const nearby=rooms.map(midpoint).sort((a,b)=>distance(a)-distance(b))[0]
        // The second landing stays directly below the first even when chambers shift.
        add('corridor',[landing,[nearby[0],landing[1]],nearby],{color})
      }
      if(floor+1<levels){
        const end=rooms[floor%2?0:rooms.length-1].points[1]
        landing=[end[0]-.5*w/W,end[1]-.5*h/H]
        for(const stairs of stairsPair(landing,floor,floor+1,Math.min(w/W,h/H)))add('stairs',stairs.points,stairs)
      }
    }
  }else if(kind==='Interior'){
    const layout=plans[buildingTypes.includes(theme)?theme:'House']
    const midX=.43+.14*roll(),midY=.43+.14*roll()
    const l=theme==='Ship'?.24:.08,r=1-l
    layout.forEach((plan,i)=>{
      const room=add('room',[at(i%2?midX:l,i<2?.08:midY),at(i%2?r:midX,i<2?midY:.92)],{
        texture:theme==='Temple'?'Marble':theme==='Castle'?'Stone':'Timber',color:'#d8bf93',note:theme+' · '+plan})
      stock(room,plan)
    })
    for(const y of [(.08+midY)/2,(midY+.92)/2])add('door',[at(midX,y)],{doorStyle:'Wood',angle:90})
    for(const x of [(l+midX)/2,(midX+r)/2]){
      add('door',[at(x,midY)],{doorStyle:'Arch'})
      add('window',[at(x,.08)])
    }
    add('door',[at((l+midX)/2,.92)],{doorStyle:'Double'})
  }else if(kind==='Caves'){
    const rim=Array.from({length:64},(_,i)=>{
      const a=i*Math.PI/32,r=.34+.08*roll()+.06*Math.sin(5*a)
      return at(.5+Math.cos(a)*r,.5+Math.sin(a)*r)
    })
    const cavern=add('cave',rim,{texture:'Rocky',color:'#9b876d',smooth:true,wallStyle:'Cave rock'})
    for(let i=0;i<20;i++){
      const a=roll()*Math.PI*2,r=.17+.09*roll()
      add(i%4?'rock':'crystal',[at(.5+r*Math.cos(a),.5+r*Math.sin(a))],{site:cavern.id,size:.6+roll()*.6})
    }
    add('stairs',[at(.5,.3)],{site:cavern.id})
    add('light',[at(.48,.53)],{radius:Math.min(w,h)*.24,color:'#83ebfd',intensity:.83,site:cavern.id})
    add('pin',[at(.5,.5)],{dm:true,note:'Water drips in a repeating sequence. '+riddles[1],site:cavern.id})
  }else if(kind==='Wilderness'){
    add('biome',[at(0,0),at(1,0),at(1,1),at(0,1)],{texture:'Forest-floor',color:'#95a064'})
    const river=(t:number)=>.67+.067*Math.sin(t*7)
    const road=(t:number)=>.50+.06*Math.sin(t*9)
    add('river',Array.from({length:21},(_,i)=>at(river(i/20),i/20)),{smooth:true,weight:5})
    add('road',Array.from({length:21},(_,i)=>at(i/20,road(i/20))),{smooth:true,weight:3})
    let x=.67
    for(let i=0;i<8;i++)x=river(road(x))
    add('bridge',[at(x,road(x))],{size:1.75})
    add('camp',[at(.32,.33)],{size:2})
    add('ruin',[at(.79,.74)],{size:2})
    for(let i=0;i<Math.min(650,w*h/3);i++){
      const x=.04+roll()*.92,y=.04+roll()*.92,p=at(x,y)
      if(Math.abs(x-river(y))<.055||Math.abs(y-road(x))<.055)continue
      if(marks.some(s=>s.points.length===1&&Math.hypot(s.points[0][0]-p[0],s.points[0][1]-p[1])<.55+(s.size??1)/2))continue
      add(roll()<.14?'rock':roll()<.5?'tree':'pine',[p],{size:.7+roll()*.45})
    }
  }else throw Error('Unknown adventure generator.')
  return marks
}
