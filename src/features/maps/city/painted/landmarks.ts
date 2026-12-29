// Great buildings and places, each put together from the same bays, towers, walls and things as an ordinary house.
// They stand around (x, y) with their front toward +y before `turn`, and give back pieces of a town to add to yours.
import {dice} from '../plan.ts'
import {between,frame} from './solids.ts'
import {groundAt,type Bay,type Field,type Ground,type House,type Landmark,type Slab,type Thing,type Town,type V2,type V3} from './town.ts'

export type Extra=Required<Pick<Town,'houses'|'walls'|'slabs'|'things'|'fields'|'waters'|'cracks'>>
export type Place={x:number,y:number,turn?:number,seed?:number,accent?:V3[]}
const H=Math.PI/2

export function landmark(g:Ground,kind:Landmark,{x,y,turn=0,seed=1,accent}:Place):Extra{
  const out:Extra={houses:[],walls:[],slabs:[],things:[],fields:[],waters:[],cracks:[]},F=frame(x,y,0,turn),r=dice(seed),at=(a:number,b:number):V2=>[F(a,b,0)[0],F(a,b,0)[1]]
  const house=(more:Partial<House>&{bays:Bay[]},lift=0)=>{out.houses.push({id:`${kind}-${seed}-${out.houses.length}`,x,y,z:groundAt(g,x,y)+lift,turn,seed:seed*31+out.houses.length,cover:'slate',wall:'stone',moss:.25,lit:.7,...accent&&{accent},...more})}
  const thing=(kind:Thing['kind'],a:number,b:number,more:Partial<Thing>={})=>{const [px,py]=at(a,b);out.things.push({kind,x:px,y:py,...more,turn:turn+(more.turn??0),...accent&&(kind==='washing'||kind==='bunting')&&{colors:accent}})}
  const slab=(a:number,b:number,w:number,d:number,kind:Slab['kind'])=>{const [px,py]=at(a,b);out.slabs.push({x:px,y:py,turn,w,d,kind})}
  const wall=(rise:number,...line:V2[])=>{out.walls.push({line:line.map(p=>at(...p)),rise})}
  const clutter=(kinds:Thing['kind'][],a:number,b:number,gap=15)=>kinds.forEach((k,i)=>thing(k,a+i*gap,b+between(r,-3,3),{turn:between(r,-.3,.3)}))
  const field=(crop:Field['crop'],...shape:V2[])=>{out.fields.push({shape:shape.map(p=>at(...p)),turn,crop,seed})}
  ;({
    hall(){
      house({cover:'slate',bays:[{x:0,y:0,w:210,d:92,h:88,pitch:.85,coping:true,dormers:0,chimneys:0},{x:-84,y:52,turn:H,w:60,d:62,h:80,pitch:.9,coping:true},{x:84,y:52,turn:H,w:60,d:62,h:80,pitch:.9,coping:true},{x:0,y:80,turn:H,w:30,d:44,h:38,pitch:.9,gableDoor:0,coping:true}],
        towers:[{x:0,y:44,r:27,h:205,cap:74,cover:'copper',square:true,bell:true,flag:true}],steps:[{x:0,y:95,w:62,n:5,h:11}]},11)
      thing('lamp',-52,122);thing('lamp',52,122);thing('planter',-84,96);thing('planter',84,96)
    },
    court(){
      house({cover:'slate',wall:'plaster',bays:[{x:0,y:-28,turn:H,w:150,d:124,h:84,pitch:.52,coping:true},{x:0,y:66,turn:H,w:46,d:124,h:84,pitch:.52,open:'bare',wall:'plaster'},{x:-86,y:-30,w:52,d:96,h:58,pitch:.5,hip:true},{x:86,y:-30,w:52,d:96,h:58,pitch:.5,hip:true}],
        doors:[{x:0,y:47.6,w:34,h:52,open:.35,wall:true}],columns:[{x:0,y:80,w:108,n:6,r:5.2,h:79}],steps:[{x:0,y:91,w:128,n:6,h:13}],piers:[{x:0,y:68,w:128,d:46,h:0}]},13)
      thing('lamp',-88,122);thing('lamp',88,122)
    },
    guard(){
      house({wall:'stone',cover:'slate',bays:[{x:-50,y:-60,w:118,d:58,h:66,pitch:.7,coping:true,door:20,chimneys:1},{x:-88,y:-6,turn:H,w:66,d:46,h:46,pitch:.6,cover:'shingle'}],towers:[{x:34,y:-62,r:27,h:142,cap:0,square:true,crown:true,flag:true}]})
      wall(26,[62,-60],[118,-60],[118,92],[26,92]);wall(26,[-26,92],[-118,92],[-118,-10]);for(const s of [-1,1])out.houses.push({...out.houses[0],id:`guard-post-${s}-${seed}`,seed:seed+s+5,bays:[],towers:[{x:s*30,y:92,r:8,h:44,cap:0,square:true}]})
      for(const [a,b] of [[46,0],[84,8]])thing('target',a,b);clutter(['barrel','crate','barrel'],78,-34);thing('bench',-20,-16);thing('logs',-92,64);thing('lamp',-14,70)
    },
    gate(){
      house({bays:[{x:0,y:0,w:62,d:46,h:128,pitch:.7,foot:92,cover:'slate'}],arches:[{x:0,y:0,w:112,d:58,h:98,n:1}],doors:[{x:0,y:24,w:62,h:56,open:1.05}],piers:[{x:-172,y:0,w:150,d:18,h:70},{x:172,y:0,w:150,d:18,h:70}],
        towers:[-1,1].map(s=>({x:s*74,y:4,r:34,foot:38,h:138,cap:58,crown:true,cover:'slate' as const,flag:true}))})
      for(const s of [-1,1])for(let i=0;i<8;i++)out.houses[0].piers!.push({x:s*(108+i*18),y:6,w:9,d:5,h:80});thing('lamp',-46,58);thing('lamp',46,58);clutter(['crate','sack'],62,64)
    },
    toll(){
      house({cover:'clay',wall:'plaster',bays:[{x:-74,y:0,w:62,d:44,h:52,pitch:.85,door:8,chimneys:1,timber:true}],awnings:[{x:-88,y:22,w:28,d:22,h:36,cloth:0}],towers:[{x:-108,y:-8,r:13,h:84,cap:30,square:true,cover:'clay'}]})
      thing('barrier',26,26,{size:92});thing('sign',-34,40,{size:.62,picture:[{color:[.80,.62,.24],shape:Array.from({length:12},(_,k):V2=>[.42*Math.cos(k*H/3),.5+.25*Math.sin(k*H/3)])}]});thing('lamp',84,34);clutter(['crate','crate','sack'],-108,42,14)
    },
    watchtower(){
      house({bays:[{x:-52,y:16,w:52,d:42,h:36,pitch:.75,cover:'shingle',door:0}],towers:[{x:0,y:0,r:31,foot:40,h:250,cap:62,crown:true,cover:'copper',flag:true}]});thing('logs',46,34,{turn:.2});clutter(['barrel','crate'],-84,48)
    },
    healers(){
      house({cover:'clay',wall:'plaster',lit:.85,bays:[{x:0,y:-62,w:300,d:62,h:66,pitch:.8,dormers:5,chimneys:2,coping:true},{x:-126,y:12,turn:H,w:104,d:48,h:52,pitch:.8,gableDoor:0},{x:126,y:12,turn:H,w:104,d:48,h:52,pitch:.8,gableDoor:0},{x:0,y:-20,w:204,d:24,h:36,pitch:.45,open:'bare',cover:'clay'}],columns:[{x:0,y:-10,w:190,n:9,r:3,h:35}],towers:[{x:0,y:-62,r:11,h:112,cap:32,square:true,cover:'copper'}]})
      slab(0,36,24,86,'flag');slab(0,36,196,18,'flag');for(const [a,b] of [[-56,10],[56,10],[-56,64],[56,64]])slab(a,b,76,30,'soil');thing('well',0,36);for(const a of [-90,90])thing('planter',a,86);thing('washing',-152,86,{size:46})
    },
    forge(){
      house({cover:'slate',wall:'stone',moss:.05,bays:[{x:0,y:-34,w:112,d:58,h:62,pitch:.75,coping:true},{x:0,y:22,w:104,d:50,h:46,pitch:.38,open:'posts',cover:'shingle'}]})
      thing('stack',-34,-30,{size:150});thing('hearth',-14,50);thing('logs',76,8,{turn:H});thing('logs',88,8,{turn:H});clutter(['barrel','barrel'],52,60);thing('cart',-84,56,{turn:.4});thing('crate',-66,20)
    },
    workshop(){
      house({cover:'shingle',wall:'wood',bays:[{x:0,y:0,w:210,d:98,h:84,pitch:.62,dormers:4},{x:-128,y:14,turn:H,w:74,d:50,h:48,pitch:.6}],doors:[{x:-38,y:49.6,w:58,h:56,open:.75,wall:true},{x:48,y:49.6,w:58,h:56,open:.4,wall:true}]})
      thing('lamp',5,66);thing('crane',122,58,{size:135,turn:.35});thing('logs',-118,82);thing('logs',-116,96);thing('cart',12,98,{turn:.15});clutter(['crate','crate','barrel'],72,84);thing('logs',156,98,{turn:.7})
    },
    ring(){thing('ring',0,0,{size:132,turn:H});for(const s of [-1,1])thing('lamp',s*56,74)},
    /** The land falls away between its ends; the arches reach 110 units down. */
    arched(){
      const deep=Math.max(groundAt(g,...at(-172,0)),groundAt(g,...at(172,0)))-groundAt(g,x,y)
      house({cover:'clay',wall:'plaster',bays:[{x:0,y:0,w:330,d:58,h:62,foot:0,pitch:.85,dormers:5,chimneys:2,coping:true},{x:0,y:4,turn:H,w:66,d:50,h:84,foot:0,pitch:.95,coping:true}],arches:[{x:0,y:0,w:360,d:68,h:0,n:5,foot:-112}],towers:[{x:-172,y:6,r:19,h:112,cap:42},{x:172,y:6,r:19,h:112,cap:42}]},deep)
    },
    well(){
      thing('well',0,0,{size:36});house({cover:'shingle',moss:.7,bays:[{x:0,y:-4,w:92,d:46,h:64,pitch:.75,open:'bare'}],columns:[],piers:[{x:-42,y:-4,w:9,d:9,h:60},{x:42,y:-4,w:9,d:9,h:60}]})
      thing('barrel',64,34);thing('barrel',78,26);thing('bench',-74,42,{turn:.4});thing('pot',58,-30)
    },
    market(){
      for(let i=0;i<4;i++)for(const [row,b] of [-52,40].entries())thing('stall',(i-1.5)*78+between(r,-4,4),b+between(r,-4,4),{cloth:[0,1,4,6,0,6,1,4][i+row*4],turn:between(r,-.07,.07)})
      for(let i=0;i<3;i++){clutter(['barrel','basket'],(i-1)*78-6,-34,13);clutter(['sack','crate'],(i-1)*78-6,58,13)}thing('cart',-150,-4,{turn:.2});thing('bunting',0,-4,{size:270});for(const s of [-1,1])thing('lamp',s*170,-20)
    },
    bakehouse(){
      house({cover:'clay',wall:'plaster',bays:[{x:0,y:-26,w:140,d:62,h:62,pitch:.85,door:-34,chimneys:2,dormers:2}],awnings:[{x:24,y:5,w:54,d:26,h:40,cloth:0}]});for(let i=0;i<3;i++)thing('oven',112+i*3,-38+i*48,{turn:-.35})
      thing('logs',152,54,{turn:.2});thing('table',28,60);clutter(['sack','sack','basket'],-70,24,14)
    },
    crack(){out.cracks.push({line:([[-150,30],[-104,10],[-60,22],[-14,-4],[30,8],[78,-22],[118,-12],[156,-34]] as V2[]).map(p=>at(...p)),w:26,flowers:[.30,.42,.86]})},
    /** A stream from north to south, and the way over it from west to east. */
    bridge(){out.waters.push({line:([[-26,-200],[-8,-120],[4,-50],[0,30],[-14,110],[10,200]] as V2[]).map(p=>at(...p)),w:38});house({bays:[],arches:[{x:0,y:0,w:104,d:40,h:20,n:1,foot:-8,hump:15,parapet:true}]});thing('rock',-40,48,{size:12});thing('bush',46,-52);thing('lamp',-64,30)},
    river(){
      out.waters.push({line:([[-260,-40],[-150,-14],[-50,-26],[60,6],[160,0],[260,34]] as V2[]).map(p=>at(...p)),w:138});house({bays:[],piers:[],arches:[{x:-60,y:56,turn:H,w:74,d:26,h:9,n:3,foot:-4}]});clutter(['crate','barrel','sack'],-40,98);thing('tree',110,104,{size:34});thing('bush',160,96);thing('tree',-150,-112,{size:38})
    },
    windmill(){
      house({cover:'shingle',wall:'plaster',bays:[{x:-74,y:20,w:62,d:46,h:40,pitch:.8,door:0,chimneys:1}],towers:[{x:0,y:0,r:31,foot:43,h:118,cap:46,cover:'shingle'}]});thing('sails',0,42,{size:92,up:122})
      clutter(['sack','sack','sack'],34,64,13);thing('cart',84,44,{turn:-.3});field('corn',[-190,90],[190,84],[184,168],[-186,170])
    },
    /** The stream runs from west to east in front of it. */
    watermill(){
      out.waters.push({line:([[-230,62],[-120,78],[-30,72],[70,80],[160,66],[240,84]] as V2[]).map(p=>at(...p)),w:54})
      house({cover:'shingle',wall:'plaster',bays:[{x:-26,y:-14,w:128,d:66,h:72,pitch:.85,chimneys:1,dormers:1,coping:true},{x:-108,y:-22,turn:H,w:62,d:46,h:44,pitch:.8,wall:'wood',gableDoor:0}],piers:[{x:-26,y:24,w:128,d:12,h:14},{x:-14,y:40,w:14,d:34,h:34},{x:94,y:40,w:14,d:34,h:34}]})
      thing('wheel',40,52,{size:50,up:44});clutter(['sack','sack','barrel'],70,-22,14);thing('cart',112,-52,{turn:.3});thing('logs',-120,34);thing('bush',-172,34);thing('rock',150,104,{size:10});thing('tree',-170,-70,{size:34})
    },
    farm(){
      house({cover:'shingle',wall:'plaster',bays:[{x:-58,y:-46,w:92,d:58,h:50,pitch:.85,door:10,chimneys:1,dormers:1}]});house({cover:'wood',wall:'wood',lit:0,bays:[{x:64,y:-40,w:104,d:66,h:62,pitch:.8,cover:'shingle'}],doors:[{x:64,y:-6.4,w:44,h:44,open:.7,wall:true}]})
      slab(-88,22,66,46,'soil');thing('coop',-22,20);for(const [a,b] of [[132,6],[142,-28],[118,34]])thing('hay',a,b);thing('cart',62,34,{turn:.2});thing('well',10,-8);wall(9,[-150,56],[150,54]);wall(9,[-150,56],[-150,-84]);field('plough',[-150,64],[-10,62],[-10,150],[-150,152]);field('greens',[4,62],[150,60],[152,150],[4,150])
      for(let i=0;i<5;i++)thing('sheep',between(r,-190,-162),between(r,-60,40),{turn:r()*6});thing('washing',-130,-30,{size:50,turn:H*.8});thing('tree',150,-86,{size:34})
    }
  } satisfies Record<Landmark,()=>void>)[kind]()
  return out
}
