// Original engravings, version 1. The ID is the permanent drawing seed. Adding
// families or increasing counts never changes existing maps or a saved favourite.
import {printGlyph} from './plates.ts'
import {reliefFamilies,reliefTags,reliefArt} from './relief.ts'
export {reliefFamilies}
import {painted} from './painted.ts'
import {brand} from './pictures.ts'
export const catalogueVersion=1
const families:Record<string,string[]>={
  Forests:['fir','cedar','oak','birch'],
  Mountains:['peak','ridge','mesa','crag'],
  Architecture:['hall','keep','cottage','mill']
}
const keywords:Record<string,string>={
  fir:'pine evergreen snow taiga',cedar:'conifer alpine pine',oak:'deciduous woodland broadleaf',
  birch:'deciduous grove autumn',peak:'alpine snow summit',ridge:'range alpine stone',
  mesa:'desert canyon plateau',crag:'cliff rock volcanic',hall:'town inn manor',
  keep:'castle fort tower',cottage:'house village hut',mill:'windmill farm village'
}
const shared:Record<string,string>={Forests:'tree forest',Mountains:'mountain hill',Architecture:'building town'}
export const catalogue=Object.entries(families).flatMap(([category,types])=>types.flatMap(family=>
  Array.from({length:48},(_,index)=>{
    const number=String(index+1).padStart(2,'0')
    return {id:family+'-'+number,name:family[0].toUpperCase()+family.slice(1)+' '+number,category,family,index,
      version:catalogueVersion,anchor:[.5,.5],size:1,shadow:{dx:.09,dy:.12,blur:.065},
      tint:true,variants:48,styles:['classic','parchment','watercolour'],
      biomes:family==='mesa'?['desert','badlands']:category==='Architecture'?['settlement']:keywords[family].split(' '),
      tags:[family,...shared[category].split(' '),...keywords[family].split(' ')]}
  })))
// Secondary plates use their own seed namespace. Geometry is generated only
// for the page of thumbnails requested, or the marks in a visible tile.
const groups:Record<string,string[]>={
  Forests:[
    'spruce larch hemlock redwood cypress juniper yew pine sequoia araucaria',
    'beech elm maple ash chestnut sycamore alder poplar aspen linden',
    'willow banyan mangrove acacia baobab teak eucalyptus kapok fig olive',
    'palm coconut banana date areca fanpalm fern cycad yucca pandanus',
    'apple plum peach cherry pear orange almond apricot magnolia hawthorn',
    'dead burnt cursed glowing frostfire bone thorn storm lightning petrified',
    'amanita morel glowcap toadstool fungus sporecap mycelium puffball inkcap mooncap'
  ].flatMap(s=>s.split(' ')),
  Landforms:'canyon bluff geyser rift crater glacier arch spire atoll oasis'.split(' '),
  Districts:'smithy bakery inn guildhall chapel citadel monastery mint manor barracks jail warehouse'.split(' '),
  Relics:'sarcophagus lever ladder idol reliquary torch brazier runestone altar wand'.split(' '),
  Heraldry:'quest danger treasure clue shrine ambush battle rest camp portal hazard encounter'.split(' '),
  Vessels:'rowboat caravel galleon longship pirate ghostship barge warship'.split(' '),
  Bestiary:'dragon wyvern wolf bear whale serpent griffon kraken roc deer horse hydra'.split(' '),
  Skies:'rain thunder snow cloud ashfall aurora fog sun moon comet'.split(' '),
  Ornament:'scroll pennant banner seal ribbon compass'.split(' ')
}
const habitats:Record<string,string>={
  Forests:'forest woodland tree',Landforms:'terrain wilderness',Districts:'town building village',
  Relics:'dungeon treasure magic prop',Heraldry:'marker icon pin',Vessels:'ship boat water sea',
  Bestiary:'creature animal monster',Skies:'weather atmosphere',Ornament:'decoration cartouche'
}
const treeTags=['pine evergreen snow taiga','deciduous temperate','tropical savanna','tropical coast',
  'orchard fruit spring','haunted cursed dead','mushroom fungus']
for(const [category,names] of Object.entries(groups))names.forEach((family,n)=>{
  const biomes=(category==='Forests'?treeTags[Math.floor(n/10)]:habitats[category]).split(' ')
  const tags=[family,...habitats[category].split(' '),...biomes]
  for(let index=0;index<16;index++){
    const suffix=String(index+1).padStart(2,'0')
    catalogue.push({id:family+'-'+suffix,name:family[0].toUpperCase()+family.slice(1)+' '+suffix,category,family,index,
      version:catalogueVersion,anchor:[.5,.5],size:1,shadow:{dx:.09,dy:.12,blur:.065},tint:true,variants:16,
      styles:['classic','parchment','watercolour'],biomes,tags})
  }
})
// A small curated set, each an explicit composition. No palette swaps or
// arbitrary rotations are included as separate entries.
const plates=[
  ['Frost fir','fir','world','canopy','pine evergreen snow'],
  ['Old oak','tree','illustrated','canopy','broadleaf tree'],
  ['Fan palm','palm','regional','canopy','palm tropical tree'],
  ['Mixed grove','forest','regional','canopy','tree clusters woodland'],
  ['Oak crown','tree','natural','canopy','tree overhead'],
  ['Spruce crown','pine','natural','canopy','tree overhead'],
  ['Ash cone','volcano','illustrated','summit','lava volcano mountain'],
  ['High pass','ridge','regional','summit','mountain range snow'],
  ['Snow peak','peak','world','summit','mountain snowy'],
  ['Dry peak','crag','regional','summit','mountain rock'],
  ['Watch spire','tower','illustrated','fortress','tower steeple'],
  ['Twin citadel','castle','world','fortress','castle keep tower'],
  ['Gate court','castle','village','fortress','keep walls overhead'],
  ['Walled town','city','regional','fortress','city town settlement'],
  ['Gabled inn','house','regional','dwelling','cottage house tavern'],
  ['Ridge tiles','roof','village','dwelling','roof overhead'],
  ['Plank span','bridge','village','harbour','bridge overhead'],
  ['Merchant dhow','ship','world','harbour','ship sail boat sea']
]
const originals=new Map<string,[string,string]>()
catalogue.unshift(...plates.map(([name,kind,style,family,keywords])=>{
  const id='plate-'+name.toLowerCase().replaceAll(' ','-')
  originals.set(id,[kind,style])
  const group=plates.filter(a=>a[3]===family)
  return {id,name,category:'Illustrations',family,index:group.findIndex(a=>a[0]===name),
    version:catalogueVersion,anchor:[.5,.5],size:1,shadow:{dx:.09,dy:.12,blur:.065},
    tint:['house','ship','castle','tower','city','roof'].includes(kind),variants:group.length,styles:[style],
    biomes:keywords.split(' '),tags:[kind,family,style,...keywords.split(' ')]}
}))
// Interleave the first impressions so the shelf opens on a sampler.
const relief=Array.from({length:8},(_,index)=>reliefFamilies.map(family=>{
  const [title,...biomes]=reliefTags[family].split(' ')
  const number=String(index+1).padStart(2,'0')
  return {id:'relief-'+family+'-'+number,name:title+' '+number,category:'Relief',family,index,
    version:catalogueVersion,anchor:[.5,.5],size:1,shadow:{dx:.07,dy:.06,blur:.04},
    tint:false,variants:8,styles:['relief','regional','illustrated'],biomes,tags:[family,'terrain',...biomes]}
})).flat()
catalogue.splice(plates.length,0,...relief)
// The painted stamps come first. Their pictures are files, so engraving() has nothing to draw for them.
export const paintedGroups=[...new Set(painted.map(p=>p.group))]
catalogue.unshift(...painted.flatMap(p=>Array.from({length:p.count},(_,index)=>({
  id:brand+p.name+'-'+(index+1),name:p.title+(p.count>1?' '+(index+1):''),category:p.group,family:p.name,index,
  version:catalogueVersion,anchor:[.5,.5],size:p.size,shadow:{dx:.09,dy:.12,blur:.065},tint:false,variants:p.count,
  styles:['painted'],biomes:p.tags,tags:[p.name,...p.title.toLowerCase().split(' '),...p.tags,p.view==='top'?'battle map':'land']
}))))
const lookup=new Map(catalogue.map(item=>[item.id,item]))
const path=(fill:string,d:string,stroke='')=>`<path fill="${fill}" d="${d}"${stroke?' stroke="'+stroke+'"':''}/>`
const line=(d:string,c='')=>path('none',d,c)
const box=(x:number,y:number,w:number,h:number,c:string)=>path(c,`M${x} ${y}h${w}v${h}h-${w}Z`)
const paper='#f3e7c9',wood='#75452c',gold='#ecb759',ink='#38291e'

// Draw a single motif lazily. All coordinates use a 32 unit square.
export function engraving(id:string):string{
  const original=originals.get(id)
  if(original)return printGlyph(...original)
  const record=lookup.get(id)
  if(!record)return ''
  const {category,family:f,index:i}=record
  if(id.startsWith(brand))return ''
  if(category==='Relief')return reliefArt(f,i)
  let seed=2166136261
  for(const ch of id)seed=Math.imul(seed^ch.charCodeAt(0),16777619)
  const rnd=(n:number)=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n)
  const repeat=(n:number,fn:(j:number)=>string)=>Array.from({length:n},(_,j)=>fn(j)).join('')
  if(record.variants===16)return plate(category,groups[category].indexOf(f),i,rnd,repeat)
  let art=''
  if(category==='Forests'){
    const fir=f==='fir',birch=f==='birch',evergreen=fir||f==='cedar'
    const trunk=birch?paper:wood,lean=rnd(5)-2
    const light=(evergreen?['#7e934f','#618575','#7a9c5e','#709291']:['#a3ae57','#7e934f','#d39a45','#b76435'])[i%4]
    art=path(trunk,`M-4 14L${lean-1} -5h2L3 14Z`)+line('M-6 14H6')
    if(evergreen){
      const levels=3+i%3,base=6+rnd(4),wide=(fir?8:11)+rnd(3)
      for(let j=levels;j>0;j--){
        const x=lean+rnd(3)-1,y=Math.round(-8+(base+8)*j/levels)
        const w=Math.round(wide*(.3+.7*j/levels)),tip=j===1?-15:y-10-rnd(3)
        art+=path(j%2?'#31533d':'#517552',`M${x} ${tip}L${-w} ${y-1}l4 -1 -2 3 6 -1 3 2 3 -2 4 1 -2 -3L${w} ${y}Z`)
        art+=path(light,`M${x} ${tip+2}L${-w+3} ${y-2}l4 -1 1 1Z`,'none')
      }
      if(i%4===3)art+=line(`M${lean-4} -8l3 -4 3 3M-6 2l3 -3 2 1`,paper)
    }else{
      const count=birch?5:7+rnd(3),spread=birch?4:8
      art+=line('M0 10L-6 3M0 7L6 0')
      for(let j=0;j<count;j++){
        const a=j*2*Math.PI/count,x=Math.round(Math.cos(a)*spread)+rnd(3)-1
        const y=Math.round(Math.sin(a)*7)-3,r=(birch?3:4)+rnd(2)
        art+=`<circle cx="${x}" cy="${y}" r="${r}" fill="${y>-2?'#456140':light}"/>`
      }
      art+=path(light,`M-5 1Q-9 -7 ${lean} -10Q9 -9 5 1Q1 6 -5 1Z`,'none')
      art+=line('M-4 -4q1 -4 4 -3M1 -3q2 -2 3 0M-2 0h2','#ecd991')
      if(birch)art+=line('M-1 9h2M0 12h2')
    }
  }else if(category==='Mountains'){
    const mesa=f==='mesa',snow=f==='peak'||f==='ridge'
    const lit=mesa?'#e1a161':snow?'#d4c09c':'#acaa99',shade=mesa?'#9b4e35':snow?'#937254':'#656470'
    const peak=(x:number,y:number,w:number,b:number)=>{
      const l=x-w,r=x+w,j=x+rnd(5)-2,m=Math.floor((b+y)/2)
      const ledge=mesa?Math.floor(w*.56):0
      let a=path(lit,`M${l} ${b}L${l+3} ${m+2}l2 -1L${x-ledge} ${y}H${x+ledge}L${r-3} ${m}l-1 2L${r} ${b}Z`)
      a+=path(shade,`M${x+ledge} ${y}L${j} ${m}l3 3 -2 1L${x+3} ${b}H${r}L${r-4} ${m+2}l1 -2Z`)
      if(snow)a+=path(paper,`M${x} ${y}L${x-4} ${y+7}l3 -2 2 3 1 -3 2 1Z`)
      return a+line(`M${l+3} ${b-2}l3 -5m0 4 2 -4M${r-3} ${b-2}l-2 -3`)+
        (mesa?line(`M${x-ledge} ${y+3}h${2*ledge}M${l+5} ${m+3}h${w-4}`,paper):'')
    }
    if(f==='ridge'||i%3===0)art+=peak(-8,-4-rnd(7),7,9)+peak(8,-5-rnd(7),7,9)
    const x=rnd(7)-3
    art+=peak(x,-14+rnd(6),9+rnd(4),11)
    art+=line('M-12 13h7M-2 14h5M7 13h6')
    art+=line(`M${x+i%8-4} 10l${Math.floor(i/8)-3} -3`,'#614938')
  }else{
    const keep=f==='keep',mill=f==='mill',hall=f==='hall'
    const w=hall?12:mill?6:8+rnd(3),top=keep?-10+rnd(4):mill?-6:-2-rnd(4)
    const wall=[paper,'#c89e70','#d4c5ac','#e9bf88'][i%4]
    art+=box(-w,top,w*2,13-top,wall)+box(w-3,top,3,13-top,'#a18265')
    const d=rnd(5)-2
    art+=path(wood,`M${d-2} 13V7q2 -5 4 0v6Z`)+line('M-14 13H14')
    if(!mill){
      art+=repeat(2,j=>box(j?w-5:-w+2,top+3,2,3,ink))
      // Stagger the masonry on both sides of the doorway.
      art+=line(`M${-w+1} ${4+i%8}h3M${w-4} ${5+Math.floor(i/8)}h3`,'#8e6040')
    }
    if(keep){
      art+=box(-w-1,top-1,2*w+2,3,'#b39870')
      art+=repeat(4,j=>box(Math.round(-w+j*(2*w-3)/3),top-4,3,4,wall))
      art+=line('M-7 8h3M3 3h4M-6 4h2M5 10h3')
      if(i%2)art+=path('currentColor','M-2 -4h4V2L0 4 -2 2Z')
    }else{
      const apex=top-6-rnd(3),flat=hall?7:mill?0:rnd(4)
      if(!mill)art+=box(-w+1,apex-1,3,7,wood)
      art+=path('currentColor',`M${-w-2} ${top}L${-flat} ${apex}H${flat}L${w+2} ${top}Z`)
      art+=line(`M${-w+2} ${top-2}h${2*w-4}`,gold)
      if(mill)art+=`<g transform="translate(0 -2) rotate(${(i*17)%90})">`+
        repeat(4,j=>`<path transform="rotate(${90*j})" fill="${paper}" d="M0 0V-12H4V-5H0Z"/>`)+
        `<circle r="2" fill="${gold}"/></g>`
      else art+=line(`M${-w+1} ${top+1}H${w}M${-w+1} 12l4 -5M${w-2} 12l-3 -5`)
    }
  }
  return `<g transform="scale(.03125)" fill="none" stroke="${ink}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">${art}</g>`
}

function plate(category:string,n:number,i:number,rnd:(max:number)=>number,repeat:(n:number,fn:(j:number)=>string)=>string){
  const disc=(x:number,y:number,r:number,fill:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
  const turn=(angle:number,art:string)=>`<g transform="rotate(${angle})">${art}</g>`
  const rays=(count:number,art:string)=>repeat(count,j=>turn(360*j/count,art))
  const accent='currentColor',sea='#6998a1',dark='#34494e',leaf='#55704a'
  const a=i%4,b=Math.floor(i/4),w=9+a,h=8+b,x=rnd(5)-2
  let art=''
  if(category==='Forests'){
    const type=Math.floor(n/10),species=n%10
    const light=['#97ab6b','#a6b963','#b5b473','#6a9c5e','#d6ae5b','#ab9cb4','#d78858'][type]
    const trunk=type===2?3+species%3:1.6+species%3*.45
    art=path(wood,`M${-trunk-2} 14Q${-trunk+2} 9 ${x-1} -10H${x+1}Q${trunk-1} 11 ${trunk+2} 14Z`)
    if(type===0){
      art+=repeat(3+species%3,j=>{
        const half=w-j*1.6,y=h-1-j*(4+species%2)
        return path(j%2?leaf:'#375d47',`M${-half} ${y}L${x} ${Math.max(-15,y-11-rnd(3))} ${half} ${y}l-3 -1 -2 2Z`)+
          line(`M${-half+3} ${y-2}l4 -3`,i%3?light:paper)
      })
    }else if(type===3){
      art+=`<g transform="translate(${x} -6)">`+repeat(6+species%4,j=>turn(-125+j*250/(5+species%4),
        path(j%2?leaf:light,`M0 0Q-4 -5 1 ${-w+3}Q4 ${-h+4} 0 0Z`)))+'</g>'
    }else if(type===5){
      art+=repeat(5+species%3,j=>{
        const d=j%2?1:-1,y=5-j*2,X=d*(w-rnd(4)),Y=Math.max(-14,y-h+rnd(4))
        return line(`M0 ${y}L${X/2} ${y-3} ${X} ${Y}M${X/2} ${y-3}l${d*3} -6`)+
          (species%3?disc(X,Y,1.3,species%2?gold:light):'')
      })
    }else if(type===6){
      art+=path(species%2?accent:light,`M${-w} 0Q${x} ${-h-13} ${w} 0Q0 5 ${-w} 0Z`)
      art+=repeat(4+species%3,j=>disc(-7+j*3,-1-rnd(4),.9,paper))
      art+=line('M-3 10H4M-2 8H3')
    }else{
      const k=species%5+5
      art+=repeat(k,j=>{
        const angle=j*6.283/k
        const u=Math.round(Math.cos(angle)*(w-5)),v=Math.round(Math.sin(angle)*(h-5))-4
        return disc(u,v,4+rnd(2),j%2?leaf:light)+(type===4?disc(u,v,1.6,species%2?paper:accent):'')+
          (type===2?line(`M${u} ${v+4}v${1+rnd(6)}`,leaf):'')
      })
      art+=disc(x,-5,4,light)
    }
  }else if(category==='Landforms'){
    const rock=n===5?'#b6dce1':'#c59669'
    art=path(rock,`M-14 10L${-w} ${-h+6}L${x-4} ${-h}H${x+3}L${w} -1 14 10Z`)
    art+=path('#806350',`M${x+3} ${-h}L0 2 4 10H14L${w} -1Z`)
    if(n===2)art+=line('M0 4Q-4-15-9-9M0 4Q4-15 9-9M0-2V-14',sea)
    else if([4,8,9].includes(n))art+=`<ellipse cx="0" cy="-2" rx="${w-3}" ry="${3+n%3}" fill="${n===4?accent:sea}"/>`
    else if(n===6)art+=path(paper,'M-6 10Q0-8 6 10Z')
    else art+=line(`M-9 7l${n+1} -5 2 2 3 -6M-5 8l2 -3`,paper)
  }else if(category==='Districts'){
    art=box(-w,1-h,2*w,h+11,paper)+box(w-3,1-h,3,h+11,'#aa8d6a')
    art+=path(accent,`M${-w-2} ${1-h}L${x-2} -14H${x+2}L${w+2} ${1-h}Z`)
    art+=box(-3,4,6,8,wood)+repeat(2+n%3,j=>box(-w+2+j*(2*w-6)/(1+n%3),3-h,2,4,ink))
    if(n>=4)art+=box(-13,-10,5,21,'#b99477')+path(dark,'M-15-10L-11-15-7-10Z')
    art+=line(`M${w-2} -1h5v3`)+disc(w+1,4,2.4,gold)+turn(15*n,line('M-3 -8H3',paper))
    art+=line(`M${-w+1} ${n-1}h4M${w-5} ${10-n}h3`,wood)
  }else if(category==='Vessels'){
    art=path(wood,`M-15 4H15L${w-2} ${h}H${-w+1}Z`)+line(`M${-14+n/2} 13q3-2 7 0t7 0t7 0t7 0`,sea)
    art+=repeat(3+n%4,j=>disc(-7+j*14/(2+n%4),6,1,gold))
    if(n===0)art+=line('M-10-2L1 12M-2-2L9 12')
    else art+=line(`M${x} 4V-14`)+path(n===4?dark:n===3?accent:paper,`M${x} -13Q${w+5} -6 ${w} 2H${x}Z`)+
      path(n===5?sea:accent,`M${x-2} ${-h}L${-w} 1H${x-2}Z`)
  }else if(category==='Bestiary'){
    const hide=[leaf,'#af7459',dark,'#856042',sea,paper][n%6]
    if(n===5||n===7||n===11){
      art=repeat(n===11?3:n===7?5:1,j=>turn((j-(n===7?2:n===11?1:0))*25,
        path(hide,`M-3 7Q${-w} 0 0 ${-h}L4 ${-h+1}Q-4 0 3 7Z`)+disc(1,-h+1,1,gold)))
      art+=disc(x,7,5,hide)
    }else{
      art=path(hide,`M${-w} 4Q${x} ${-h} ${w-4} 0L${w} 6Q0 11 ${-w} 4Z`)
      if([0,1,6,8].includes(n))art+=path(hide,`M-4 3L-14 ${-h}L-6 -5 0 -14 5 -4 0 2Z`)
      if(n===4)art+=path(hide,'M-9 4L-15-4-14 4-15 10Z')
      else art+=line(`M-6 6l${a-2} 6M5 6l${b-2} 6M${-w} 4l-3 -6`)
      art+=disc(9,-1,n===3?5:4,hide)+disc(10,-2,1,gold)
      if(n===9)art+=line('M8-5L4-12M6-9L9-13M10-4L13-11')
    }
  }else if(category==='Skies'){
    if(n>=7)art=rays(8+a,line(`M0 -9V${-h-3}`,gold))+disc(x,0,6,n===7?gold:paper)+
      (n===9?line('M-3 -5L-14 -14 -6 -2M-6 0L-14 -7',gold):n===8?disc(x+2,-1,4,dark):'')
    else{
      art=path(n%2?dark:'#c6d9db',`M-12 1Q-16 -7 -8 -6Q${x} ${-h-9} 6 -6Q16 -8 13 1Z`)
      art+=repeat(3+a,j=>line(`M${-w+3+j*4} 4l${n%3-2} ${h-4-rnd(3)}`,n===1?gold:sea))
    }
  }else{
    const rune=['M-4-4H4L0 0V3M0 5v1','M0-6V2M0 4V6','M-5-3H5V4H-5ZM-5 0H5',
      'M-4 3L3-4M-3-4H3V2','M-5 4V0L0-5 5 0V4ZM0-2V4','M-5-3L5 3M5-3L-5 3',
      'M-5-5L5 5M5-5L-5 5M-5 1L1-5M-1-5L5 1','M-5 4L0-5 5 4ZM0 0V4',
      'M-6 4L0-5 6 4ZM-2 4L0 0 2 4','M0 5Q-8-4 0-5Q8-4 0 5Z',
      'M-4 4L0-4 4 4ZM0 0V2','M-5 0Q0-6 5 0Q0 6-5 0ZM0-1V1']
    const crest=category==='Relics'?['M-4 5V-5H4V5ZM-4-2H4','M-4 4H4M0 4L3-4M1-4H5',
      'M-3-5V5M3-5V5M-3-3H3M-3 0H3M-3 3H3','M-3 4H3L0-5ZM-4-1H4','M-4 3V-2L0-5 4-2V3Z',
      'M0 5V-1Q-5-2 0-6Q5-2 0-1','M-4-1H4L2 2H-2ZM-3 5L0 2 3 5','M-2 5V-5L3-2-2 1',
      'M-5-2H5M-4-2V4M4-2V4','M-4 4L2-2M0-4H4M2-6V-2'][n]:rune[n]
    if(category==='Ornament'){
      art=path(accent,`M-15 -4H15L${w} 1 15 7H-15L${-w} 1Z`)+rays(4+n,path(gold,`M-2 -4L0 ${-h-2} 2 -4Z`))+disc(x,0,5,paper)
    }else{
      art=category==='Heraldry'?path(accent,`M${-w} -10Q0 ${-h-6} ${w} -10V3L0 15 ${-w} 3Z`):box(-w,-h,2*w,2*h,wood)
      art+=disc(0,0,8,paper)+line(crest)+disc(0,-h-1,1.4,gold)
    }
  }
  return `<g transform="scale(.03125)" fill="none" stroke="${ink}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">${art}</g>`
}
