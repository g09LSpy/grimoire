import type {Chart,Point,Shape} from './model.ts'
import {depthOf,distribute,scatter} from './studio.ts'
import {natureBrushes} from './nature.ts'

// Compose at 48 × 30. Only the positions stretch with the selected aspect.
// The land, paths, paint, buildings and individual trees remain editable.
export function valley(base:Chart):Chart{
  const c:Chart={...base,background:base.background??'#70a5a1',ocean:true,frame:'Verdigris',rose:6,
    compass:true,scaleBar:true,grain:.25,vignette:.15,shapes:[]}
  const k=Math.min(base.cols/48,base.rows/30)
  const point=([x,y]:Point):Point=>[x*base.cols/48,y*base.rows/30]
  let seed=5
  for(const ch of c.seed??'')seed=Math.imul(seed,31)+ch.charCodeAt(0)
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const id=()=>crypto.randomUUID()
  const put=(kind:string,p:Point[],s:Partial<Shape>)=>c.shapes.push({id:id(),kind,points:p.map(point),detail:k,...s})
  const brush=(texture:string,weight:number,opacity:number,p:Point[],color=natureBrushes[texture].ink)=>
    put('paint',p,{weight,texture,color,opacity,hardness:.25,textureScale:.83})
  // Small headlands interrupt the sea edge. The estuary opens to the south-east.
  const shore:Point[]=[[39,-5],[39,1],[37,2],[38,3],[36,4],[36.3,5],[38,6],[36.5,7],[37,9],[39,10],
    [38.5,11],[41,11.8],[40,13],[37,13.4],[36,12.8],[34,14],[34.6,15.2],[32,16],[31,17.4],[30.4,19],[28,20],
    [29.5,20.8],[32,20],[33,21.5],[35,22],[34,23.5],[35,24],[38.4,23.6],[38.6,24.7],[36,25.8],[34,28],[35,31],[34,35]]
  put('land',[[-5,-5],...shore,[-5,35]],{texture:'Parchment',color:'#e4c990',smooth:true})
  brush('Tidal foam',1.8,.66,shore.map(([x,y])=>[x+.48,y]))
  brush('Shoals',2.4,.48,shore.map(([x,y])=>[x+1.25,y]))
  const spine:Point[]=[[1,14],[5,11],[7,10.6],[10,7],[14,6],[17,4.7],[19.4,4.8],[23,2.7],[27,2.8]]
  brush('Watercolour',8,.88,spine,'#735d4d')
  brush('Scree',4,.8,spine)
  brush('Frost',2.9,.75,spine.slice(3))
  brush('Wild grass',6,.56,[[6,18],[15,17],[20,20],[27,18],[31,14]])
  brush('Heather',3.5,.51,[[5,15],[11,11],[14,12],[18,10]])
  brush('Wild grass',4,.45,[[24,7],[30,8],[33,12],[36,11]])
  brush('Sand drift',2,.35,[[28,21],[33,23],[33,28]])
  brush('Reed bed',2.5,.67,[[24,21],[26,20],[29,20.6]])
  const trees:Shape[]=[]
  const stamp=(asset:string,x:number,y:number,size:number)=>trees.push({id:id(),kind:'motif',asset,points:[[x,y]],size})
  function range(family:string,path:Point[],size:number,spacing:number,spread:number){
    const assets=Array.from({length:8},(_,j)=>'relief-'+family+'-0'+(j+1))
    trees.push(...scatter({kind:'motif',id:'',points:[],size},distribute(path,'Trail',size*spacing),.39,String(rand()),id,
      {variants:assets,spread,spacing,sizeJitter:.23,upright:true}))
  }
  range('granite',spine.slice(0,5),4,.5,.18)
  range('spires',[[12,6],[13,4.6],[16,2.4],[17,.8]],3.5,.54,.08)
  range('alpine',spine.slice(2),4.6,.41,.13)
  range('foothills',[[2,16],[5,13],[8,13],[10,10],[13,9]],2.6,.53,.26)
  range('granite',[[18,6],[20,7.2],[23,7.4],[27,6]],3.4,.53,.19)
  range('escarpment',[[36.5,6.6],[35.8,8.4],[37,10],[39,11]],2.5,.59,.14)
  range('coast',[[36,25],[37.6,24.3],[39,24.2]],1.6,.65,.14)
  function wood(family:string,x:number,y:number,a:number,b:number,tilt:number,size:number){
    const path:Point[]=[[x-a*.8,y-tilt*.8],[x,y],[x+a*.8,y+tilt*.8]]
    brush('Watercolour',b*2.35,.85,path,'#4e7039')
    brush(family==='taiga'?'Pine litter':'Fern bed',b*1.65,.52,path)
    // Broken elliptical edges, gaps and a stable minimum crown separation.
    const filled:Point[]=[]
    for(let j=0;j<32*a*b;j++){
      const u=rand()*2-1,v=rand()*2-1
      const px=x+a*u,py=y+b*v+u*tilt
      const d=Math.hypot(u,v)
      if(d>.83+.19*Math.sin(px*2)+.16*Math.cos(py*2)+.11*rand()||
        filled.some(([l,t])=>Math.hypot(px-l,(py-t)*1.08)<size*(.35+.32*d)))continue
      filled.push([px,py])
      stamp('relief-'+family+'-0'+(1+Math.floor(rand()*8)),px,py,size*(1.27-.42*d+rand()*.28))
    }
  }
  wood('taiga',5.8,18.9,5.3,2.15,-3,1.24)
  wood('taiga',11.1,13.2,3.8,1.45,-1.7,1.05)
  wood('snowpine',24.8,4.75,3.8,1,-.9,1.21)
  wood('hardwood',29.5,10.1,4.4,1.85,1.4,1.44)
  wood('autumn',32.2,8.2,2.7,1.21,1.24,1.29)
  wood('hardwood',18.5,26,6.4,2.2,-2.05,1.48)
  wood('taiga',12.1,25.1,3.2,1.8,1.36,1.2)
  range('cypresses',[[27,25.5],[29,27.7],[32,28]],1.32,.41,.54)
  const river=(p:Point[],weight:number)=>put('river',p,{routeStyle:'River taper',smooth:true,color:'#528b9b',weight})
  river([[10,9],[12,10.6],[13,10],[15,11],[16,13.4],[18.8,14.4],[19.3,16.3],[22,17.2],[23,18.6],[26,19.3],[28.73,20.16]],1.36)
  river([[21,7.6],[22,10],[21,11],[21.5,12],[20.7,14],[19.3,16.3]],.69)
  river([[3,31],[6,25.3],[8,23.5],[13.2,22],[16,19],[19.3,16.3]],.74)
  put('road',[[-1,25],[4,24],[8,21.3],[10,21],[14.5,18],[17.1,18],[21.7,20.2],[26.3,18.2],[29,16.6],[34,13]],{routeStyle:'Dirt',weight:.67,smooth:true})
  put('road',[[14.5,18],[14.6,14.8],[17,13],[17.4,9],[16.4,8],[17,5]],{routeStyle:'Trail',weight:1.04,smooth:true})
  stamp('plate-twin-citadel',26.6,17.4,4.7)
  stamp('plate-plank-span',16.95,18.25,1.6)
  stamp('relief-hamlets-03',14.35,17,2.25)
  stamp('relief-fields-03',12.1,18.55,1.94)
  stamp('relief-fields-04',11,19.42,1.65)
  stamp('relief-watchtowers-06',17.2,8.3,1.85)
  stamp('relief-beacons-03',37,22.64,2.1)
  stamp('plate-merchant-dhow',42.4,21.5,3.26)
  stamp('relief-ruins-03',30.5,4.4,2.1)
  stamp('relief-camps-01',6.9,20.88,1.7)
  stamp('relief-islands-05',43.2,14.55,2.53)
  stamp('relief-coast-02',40.3,26.8,1.63)
  for(const mark of trees.sort((a,b)=>depthOf(a)-depthOf(b)))c.shapes.push({...mark,points:mark.points.map(point),detail:k})
  const label=(x:number,y:number,label:string,size:number,angle=0,italic=false,color='#422d24')=>
    put('label',[[x,y]],{label,size,angle,bold:!italic,italic,color,tracking:italic?.075:.034,outline:'#fce7b1'})
  label(6.6,2.65,'THORNMERE',2.58)
  label(6.6,3.98,'The western marches',1.21,0,true)
  label(6.3,7.1,'The High Teeth',1.42,-27,true)
  label(17.25,9.85,'Fox Pass',1.36)
  label(30.4,13.31,'Harth Wood',1.31,13,true)
  label(26.65,14.65,'THORNHOLD',1.74)
  label(13.45,15.49,'Millford',1.44)
  label(30.63,2.91,'Old Watch',1.25)
  label(17.5,26.25,'G R E E N W O L D',1.43,-12,true)
  label(38.91,17.32,'The Jade Sound',2.02,-8,true,'#1c4955')
  label(37.88,21.07,'Far Light',1.2)
  return c
}
