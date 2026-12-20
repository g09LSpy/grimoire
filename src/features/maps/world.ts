import type {Chart,Point,Shape} from './model.ts'

export type Climate={land:number,continents:number,roughness:number,sea:number,temperature:number,rain:number}
const clamp=(v:number)=>Math.min(1,Math.max(0,v))
const round=(v:number)=>Math.round(v*10000)/10000
const mix=(a:number,b:number,t:number)=>a+(b-a)*t*t*(3-2*t)

// For each downhill run, stop at the first piece of shoreline crossed, even
// if the river exits through a narrow inlet and returns to a second land cell.
function estuary(run:Point[],coast:Point[][]){
  for(let i=1;i<run.length;i++){
    const [x,y]=run[i-1],dx=run[i][0]-x,dy=run[i][1]-y
    let nearest=Infinity
    for(const ring of coast){
      let [a,b]=ring.at(-1)!
      for(const [u,v] of ring){
        const w=u-a,h=v-b,det=dx*h-dy*w
        if(Math.abs(det)>1e-10){
          const t=((a-x)*h-(b-y)*w)/det,s=((a-x)*dy-(b-y)*dx)/det
          if(s>=0&&s<=1&&t>=0&&t<=1)nearest=Math.min(nearest,t)
        }
        a=u;b=v
      }
    }
    if(nearest!==Infinity){
      run.splice(i,run.length-i,[round(x+dx*nearest),round(y+dy*nearest)])
      break
    }
  }
  return run
}

// Directed marching squares around cell centres. Shared edge keys close a
// contour exactly even when adjacent cells interpolate in opposite directions.
function contours(w:number,h:number,values:number[]){
  const stride=w+2,edges=new Map<number,number>(),points=new Map<number,Point>()
  const at=(x:number,y:number)=>x<0||y<0||x>=w||y>=h?-1:values[x+y*w]||-1e-6
  for(let y=-1;y<h;y++)for(let x=-1;x<w;x++){
    const z=[at(x,y),at(x+1,y),at(x+1,y+1),at(x,y+1)]
    const k=2*(x+1+(y+1)*stride),keys=[k,k+3,k+2*stride,k+1]
    const a=x+.5,b=y+.5
    for(let i=0;i<4;i++){
      if(z[i]<=0||z[(i+1)%4]>0)continue
      let j=(i+1)%4
      while(z[(j+1)%4]<=0)j=(j+1)%4
      edges.set(keys[i],keys[j])
      const t=z[i]/(z[i]-z[(i+1)%4])
      const px=i===0?a+t:i===1?a+1:i===2?a+1-t:a
      const py=i===0?b:i===1?b+t:i===2?b+1:b+1-t
      points.set(keys[i],[round(Math.min(w,Math.max(0,px))),round(Math.min(h,Math.max(0,py)))])
    }
  }
  const loops:{path:Point[],area:number}[]=[]
  for(const start of edges.keys()){
    const path:Point[]=[]
    let node=start
    while(edges.has(node)){
      path.push(points.get(node)!)
      const next=edges.get(node)!
      edges.delete(node);node=next
    }
    if(path.length<3||node!==start)continue
    let area=0
    path.forEach(([x,y],i)=>{const [u,v]=path[(i+1)%path.length];area+=x*v-y*u})
    loops.push({path,area:area/2})
  }
  return loops.sort((a,b)=>Math.abs(b.area)-Math.abs(a.area))
}

export function world(chart:Chart,seed:string,settings:Climate,elevation?:number[]):{shapes:Shape[],elevation:number[]}{
  const w=chart.cols,h=chart.rows,n=w*h
  if(elevation&&(elevation.length!==n||elevation.some(z=>!Number.isFinite(z)||z<0||z>1)))throw RangeError('Height field must match the map and contain only values from zero to one.')
  let state=2166136261
  for(const c of seed+'|'+w+'x'+h)state=Math.imul(state^c.charCodeAt(0),16777619)
  const key=state>>>0,rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  function noise(x:number,y:number,s:number){
    const X=Math.floor(x),Y=Math.floor(y)
    const hash=(a:number,b:number)=>{
      let v=key^Math.imul(a,1597334677)^Math.imul(b,3812015801)^Math.imul(s,2246822519)
      v=Math.imul(v^(v>>>16),2246822519)
      return ((v^(v>>>13))>>>0)/2147483648-1
    }
    return mix(mix(hash(X,Y),hash(X+1,Y),x-X),mix(hash(X,Y+1),hash(X+1,Y+1),x-X),y-Y)
  }
  const count=Math.max(1,Math.min(8,Math.round(settings.continents))),rough=clamp(settings.roughness/100)
  const sea=clamp(settings.sea/100),land=clamp(settings.land/100)
  const cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols)
  const plates=Array.from({length:count},(_,i)=>{
    const row=Math.floor(i/cols),width=Math.min(cols,count-row*cols)
    return {x:(i%cols+.38+rand()*.24)/width,y:(row+.38+rand()*.24)/rows,angle:rand()*Math.PI,stretch:1+rand()*.48}
  })
  const cell=(i:number):Point=>[i%w+.5,Math.floor(i/w)+.5]
  const field=Array.from({length:n},(_,i)=>{
    const [a,b]=cell(i),x=a/w,y=b/h
    const u=x+.09*noise(x*4,y*4,1),v=y+.09*noise(x*5,y*4,2)
    let distance=Infinity
    for(const p of plates){
      const dx=u-p.x,dy=v-p.y,c=Math.cos(p.angle),s=Math.sin(p.angle)
      distance=Math.min(distance,Math.hypot((c*dx+s*dy)/p.stretch,(c*dy-s*dx)*p.stretch))
    }
    const ridge=1-Math.abs(noise(u*5,v*5,3))
    const edge=Math.max(0,.1-Math.min(x,y,1-x,1-y))
    return .52-distance*Math.sqrt(count)+ridge*.17+rough*(noise(x*9,y*8,4)*.21+noise(x*19,y*19,5)*.11+noise(a,b,6)*.08)-edge*4
  })
  const sorted=field.slice().sort((a,b)=>b-a)
  const threshold=land===0?sorted[0]+.01:land===1?sorted[n-1]-.01:(sorted[Math.min(n-1,Math.floor(n*land))]+sorted[Math.max(0,Math.floor(n*land)-1)])/2
  const heights=elevation?.slice()??field.map(z=>round(clamp(.5+(z-threshold)*.87)))
  const above=heights.map(z=>z-sea),shapes:Shape[]=[]
  const add=(kind:string,points:Point[],extra:Partial<Shape>={})=>shapes.push({id:'world-'+key.toString(36)+'-'+shapes.length,kind,points,...extra})
  const inset=(x:number,y:number):Point=>[round(Math.min(w,Math.max(0,x))),round(Math.min(h,Math.max(0,y)))]
  // Subdivide between the field's edge crossings. Keep all original knots
  // fixed so a relief edit only disturbs nearby stretches of coast.
  function shoreline(path:Point[],strength:number){
    if(!strength)return path
    const out:Point[]=[]
    function segment(a:Point,b:Point,depth:number){
      const dx=b[0]-a[0],dy=b[1]-a[1]
      if(!depth||dx*dx+dy*dy<.045){out.push(a);return}
      const x=a[0]+dx/2,y=a[1]+dy/2
      const t=strength*noise(x*5,y*5,depth+21)*.51
      const p=inset(x-dy*t,y+dx*t)
      segment(a,p,depth-1);segment(p,b,depth-1)
    }
    for(let i=0;i<path.length;i++)segment(path[i],path[(i+1)%path.length],3)
    return out
  }
  const loops=contours(w,h,above).filter(l=>Math.abs(l.area)>.005)
  const coast=loops.map(l=>shoreline(l.path,rough))
  const lakes:Point[][]=[]
  loops.forEach(({area},i)=>{
    if(area>0)add('land',coast[i],{color:'#e4cd95',smooth:true,weight:.72,texture:'Parchment',textureScale:1.24})
    else lakes.push(coast[i])
  })
  const heat=heights.map((z,i)=>{
    const [x,y]=cell(i)
    return settings.temperature/100+.42-.77*Math.abs(y/h*2-1)-Math.max(0,z-sea)*.97+.1*noise(x/7,y/7,7)
  })
  const wet=heights.map((z,i)=>{
    const [x,y]=cell(i)
    return clamp(settings.rain/100+.45*noise(x/7,y/7,8)+.12*noise(x/3,y/3,9)-.18*(z-sea))
  })
  const climate=(texture:string,color:string,condition:(i:number)=>number)=>{
    const field=above.map((z,i)=>Math.min(z-.058,condition(i)))
    for(const {path,area} of contours(w,h,field))if(area>.7)add('biome',shoreline(path,.42*rough),{
      texture,color,smooth:true,textureScale:.96,opacity:.88,hardness:.23,weight:.83
    })
  }
  climate('Meadow','#a0b678',i=>Math.min(wet[i]-.33,heat[i]-.19))
  climate('Forest-floor','#669869',i=>Math.min(wet[i]-.62,heat[i]-.32))
  climate('Desert','#dfac5e',i=>Math.min(.4-wet[i],heat[i]-.54))
  climate('Tundra','#c6ccc0',i=>.3-heat[i])
  climate('Snow','#f5f3e5',i=>.14-heat[i])
  for(const path of lakes)add('biome',path,{color:'#538e9e',smooth:true})

  const neighbours=(i:number)=>{
    const out:number[]=[]
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const j=i+y*w+x
      if(j>=0&&j<n&&i%w+x>=0&&i%w+x<w&&j!==i)out.push(j)
    }
    return out
  }
  const high=above.map((_,i)=>i).filter(i=>above[i]>0).sort((a,b)=>heights[b]-heights[a])
  const streams=new Set<number>(),sources:Point[]=[]
  const far=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1])
  const target=Math.round(Math.sqrt(high.length)*settings.rain/175)
  for(const i of high){
    if(sources.length>=target)break
    if(wet[i]<.15||sources.some(p=>far(p,cell(i))<4))continue
    const run=[i]
    let j=i
    while(above[j]>0&&!streams.has(j)){
      const next=neighbours(j).filter(k=>heights[k]<heights[j]).sort((a,b)=>(heights[j]-heights[b])/far(cell(b),cell(j))-(heights[j]-heights[a])/far(cell(a),cell(j)))[0]
      if(next===undefined)break
      j=next;run.push(j)
    }
    if(run.length<3)continue
    const water:Point[]=[cell(i)]
    for(let k=1;k<run.length;k++){
      const [x,y]=cell(run[k-1]),[u,v]=cell(run[k])
      // Anchor every confluence at its original cell centre.
      const bend=noise(x*1.6,y*1.6,42)*.24
      water.push(inset((x+u)/2-(v-y)*bend,(y+v)/2+(u-x)*bend),[u,v])
    }
    estuary(water,coast)
    // A bend can visit the same elevation cell twice. Keep one editable
    // knot per descending cell, favouring the shoreline at the mouth.
    const downhill:Point[]=[]
    const height=([x,y]:Point)=>heights[Math.floor(y)*w+Math.floor(x)]
    for(const p of water){
      const last=downhill.at(-1)
      if(!last||height(p)<height(last))downhill.push(p)
      else if(p===water.at(-1)&&downhill.length>1&&height(p)<height(downhill.at(-2)!))downhill[downhill.length-1]=p
    }
    if(downhill.length<2)continue
    sources.push(cell(i))
    if(above[j]>0&&!streams.has(j)){
      const [x,y]=cell(j)
      add('biome',Array.from({length:10},(_,k)=>[x+.48*Math.cos(k*Math.PI/5),y+.32*Math.sin(k*Math.PI/5)]),{color:'#408d98',smooth:true})
    }
    run.forEach(k=>streams.add(k))
    add('river',downhill,{smooth:true,routeStyle:'River taper',weight:.48,color:'#3a8497'})
  }
  // Current arrows follow a short wave and never cross a land cell.
  for(let i=0;i<Math.floor(n/165);i++){
    const x=rand()*Math.max(0,w-4),y=1+rand()*(h-2),dir=y<h/2?1:-1
    const points:Point[]=Array.from({length:14},(_,j)=>[x+1.6+dir*(j/4-1.6),y+.29*Math.sin(j/3)])
    if(points.some(([a,b])=>above[Math.floor(b)*w+Math.floor(a)]>-.04))continue
    const [a,b]=points.at(-1)!
    add('border',points,{smooth:true,color:'#e2f0db',weight:.85,opacity:.8})
    add('biome',[[a,b],[a-.32*dir,b-.12],[a-.29*dir,b+.15]],{color:'#f8ffe9'})
  }
  const symbols:{kind:string,asset:string,point:Point,size:number,flipX:boolean}[]=[]
  let volcano=false
  for(const i of high){
    if(above[i]<.05||streams.has(i)&&!sources.some(p=>far(p,cell(i))===0))continue
    const ridge=above[i]>.19&&neighbours(i).filter(j=>heights[j]>heights[i]).length<4
    const kind=ridge?(!volcano&&above[i]>.31?'volcano':'mountain'):
      wet[i]>.5&&heat[i]>.1&&rand()<wet[i]*.72?(heat[i]<.39?'pine':heat[i]>.75?'palm':'tree'):
      heat[i]>.58&&wet[i]<.33&&rand()<.22?'dunes':''
    if(!kind)continue
    const size=ridge?1.24+rand()*.62:.58+rand()*.42
    const [x,y]=cell(i),grove=kind==='tree'||kind==='pine'
    const count=grove?1+Math.floor(rand()*3):1
    for(let k=0;k<count;k++){
      const point=inset(x+(rand()-.5)*(k?.98:.35),y+(rand()-.5)*(k?.95:.33))
      const scale=round(size*(k?.59+rand()*.27:1))
      if(symbols.some(s=>far(point,s.point)<(s.size+scale)*(grove?.31:.41)))continue
      const asset=kind==='mountain'?(rand()<.31?'high-pass':heat[i]<.39?'snow-peak':'dry-peak'):
        kind==='pine'?(rand()<.4?'mixed-grove':'frost-fir'):kind==='tree'?(rand()<.28?'mixed-grove':'old-oak'):
        kind==='palm'?'fan-palm':kind==='volcano'?'ash-cone':''
      symbols.push({kind,asset,point,size:scale,flipX:rand()>.5})
      if(kind==='volcano')volcano=true
    }
    if(symbols.length>=1450)break
  }
  for(const {kind,asset,point,size,flipX} of symbols.sort((a,b)=>a.point[1]-b.point[1])){
    // Mix style-aware native stamps with the fixed illustrated plates.
    if(kind==='volcano'||!asset||rand()<.34)add(kind,[point],{size,flipX})
    else add('motif',[point],{asset:'plate-'+asset,assetVersion:1,size,flipX})

  }
  return {shapes,elevation:heights}
}
