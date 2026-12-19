import type {Shape,Point} from './model.ts'

// Original plan-view miniatures, drawn on a 32-unit engraving plate.
const oak='#895439',ash='#c79763',linen='#f0ddba',gold='#e8b541',iron='#657274',dark='#39353b'
const box=(x:number,y:number,w:number,h:number,c:string)=>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${c}"/>`
const disc=(x:number,y:number,r:number,c:string)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const path=(d:string,c='none')=>`<path d="${d}" fill="${c}"/>`
const pieces:Record<string,string>={
  chair:box(-10,-9,20,20,ash)+box(-12,-12,24,5,oak)+box(-7,-5,14,13,'currentColor')+path('M-9-6V9M9-6V9'),
  cot:box(-9,-15,18,30,oak)+box(-7,-13,14,26,linen)+box(-6,-12,12,6,'#fff2d6')+
    box(-7,-3,14,15,'#648889')+path('M-7 0H7M-7 9H7'),
  counter:box(-15,-8,30,16,ash)+path('M-15-5H15M-15 5H15M-4-5V5')+
    disc(-9,0,4,linen)+disc(7,1,2.7,gold)+path('M9-1Q14 1 9 3'),
  keg:disc(0,0,13,iron)+disc(0,0,10,ash)+path('M-5-8V8M1-10V10M6-7V7')+disc(-2,-4,2,oak),
  cauldron:box(-15,-3,30,6,iron)+disc(0,0,12,dark)+disc(0,0,9,'#64a784')+
    disc(-2,-4,2,'#b3edbd')+disc(3,3,1.5,linen)+path('M5-3L11-11'),
  alembic:box(-14,-10,28,21,oak)+disc(-6,3,5,'#4e9fa8')+disc(7,-2,4,'#b776b5')+
    path('M-6 3V-6Q-6-10 0-7L7-2')+disc(6,6,2,gold),
  coffin:path('M-5-14H5L10-6 6 14H-6L-10-6Z',oak)+path('M-3-11H3L7-5 4 11H-4L-7-5Z',ash)+
    path('M-1-8H1V-4H5V-2H1V7H-1V-2H-5V-4H-1Z',gold),
  stove:box(-13,-12,26,24,iron)+disc(-5,-4,5,dark)+disc(6,-4,4,dark)+box(-9,3,18,6,'#d25933')+
    path('M-6 3V9M-2 3V9M2 3V9M6 3V9'),
  rack:box(-14,-7,28,14,oak)+[-8,0,8].map(x=>
    `<g transform="translate(${x} 0)">`+path('M0-14L2-8V6H-2V-8Z','#bfcbc6')+box(-3,6,6,2,gold)+box(-1,8,2,5,ash)+'</g>').join(''),
  anvil:disc(0,0,11,oak)+path('M-15 0L-6-6H8V-4H14V4H8V6H-6Z',iron)+path('M-5-3H7')+disc(10,0,1.5,dark),
  cage:box(-13,-13,26,26,dark)+[-10,-5,0,5,10].map(x=>box(x-1,-12,2,24,iron)).join('')+
    box(-13,-3,26,6,iron)+box(-3,-3,6,7,gold)+disc(0,0,1,dark),
  pew:box(-14,-6,28,12,ash)+box(-15,-8,30,5,oak)+path('M-12 0H12M-11 3H11'),
  coins:[[-6,-4],[-1,-8],[6,-3],[-8,4],[0,6],[9,5],[-1,0],[4,2]].map(([x,y])=>disc(x,y,4,gold)+
    path(`M${x-1} ${y-1}h2v2h-2Z`,'#fff6a0')).join(''),
  lectern:box(-12,-8,24,20,oak)+path('M-11-10Q-4-12 0-8Q4-12 11-10V6Q4 4 0 8Q-4 4-11 6Z',linen)+
    path('M0-8V8M-8-5H-3M-8-1H-3M3-5H8M3-1H8')
}
export const props=Object.keys(pieces)
export function propArt(kind:string):string{
  return Object.hasOwn(pieces,kind)?'<g transform="scale(.03125)" stroke="#39281e" stroke-width="1.25" stroke-linejoin="round">'+pieces[kind]+'</g>':''
}

// Motifs reserve the middle of the entrance wall for circulation.
const plans:Record<string,string[]>={
  tavern:['k===k','*...*','ct.tc','.....','k...b'],
  library:['ss*ss','s...s','..l..','s.c.s','s...s'],
  barracks:['r.*.r','u...u','u...u','u...u','h...h'],
  'throne room':['*.T.*','S...S','..R..','S...S','*...*'],
  'alchemist lab':['sa.as','*...*','..Q..','=.c.=','h...s'],
  crypt:['*.A.*','o...o','o...o','o...o','S...S'],
  kitchen:['k=F=k','*...*','=.Q.=','.....','b...b'],
  bedroom:['s.B.h','*...*','..R..','t...c','c...h'],
  shrine:['*.A.*','S...S','p...p','p...p','*...*'],
  prison:['g.*.g','g...g','g...g','.....','r...c'],
  workshop:['r=*=r','.....','=.n.=','.....','b...h'],
  treasury:['h.*.h','h.$.h','..$..','h.$.h','S...S']
}
const symbols:Record<string,string>={k:'keg','=':'counter','*':'light',c:'chair',t:'table',b:'barrel',s:'bookshelf',l:'lectern',
  r:'rack',u:'cot',h:'chest',T:'throne',S:'statue',R:'rug',a:'alembic',Q:'cauldron',A:'altar',o:'coffin',F:'stove',
  B:'bed',p:'pew',g:'cage',n:'anvil','$':'coins'}
export const themes=Object.keys(plans)

export function furnish(room:Shape,theme:string,seed:string):Shape[]{
  if(room.kind!=='room'||room.points.length<2||!themes.includes(theme))return []
  const [x,y]=room.points[0],[u,v]=room.points.at(-1)!,w=Math.abs(u-x),h=Math.abs(v-y)
  const scale=room.size??1,unit=room.detail??1,span=Math.min(w,h)/5
  if(!span||span*scale/unit<.04)return []
  let state=71
  for(const c of theme+seed)state=Math.imul(state,31)+c.charCodeAt(0)
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const reverse=rand()<.5,turn=rand()<.5,angle=(room.angle??0)*Math.PI/180
  const out:Shape[]=[]
  plans[theme].forEach((row,j)=>[...row].forEach((symbol,i)=>{
    const kind=symbols[symbol]
    if(!kind)return
    const col=reverse?4-i:i,line=turn?4-j:j
    const dx=(Math.min(0,u-x)+(col+.5+(rand()-.5)*.09)*w/5)*scale
    const dy=(Math.min(0,v-y)+(line+.5+(rand()-.5)*.09)*h/5)*scale
    const center:Point=[x+dx*Math.cos(angle)-dy*Math.sin(angle),y+dx*Math.sin(angle)+dy*Math.cos(angle)]
    const ratio=kind==='light'?.36:kind==='chair'?.66:.9
    const rotation=kind==='chair'?(col<2?90:col>2?-90:0):turn?180:0
    out.push({id:crypto.randomUUID(),kind,points:[center],angle:((room.angle??0)+rotation)%360,
      size:Math.min(100,ratio*span*scale/unit),site:room.id,detail:room.detail,reveal:room.reveal,
      until:room.until,layer:room.layer,floor:room.floor,dm:room.dm,furnished:true})
  }))
  return out
}
