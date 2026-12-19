import type {Shape,Point} from '../features/maps/model.ts'

const tau=Math.PI*2
const pt=(x:number,y:number):Point=>[Math.round(x*1000)/1000,Math.round(y*1000)/1000]
function plan(seed:string,style:string){
  let state=2166136261
  for(const ch of JSON.stringify([style,seed]))state=Math.imul(state^ch.codePointAt(0)!,16777619)
  const prefix='place-'+(state>>>0).toString(36)+'-'
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const shapes:Shape[]=[]
  function add(kind:string,points:Point[],fields:Partial<Shape>={}){
    shapes.push({id:prefix+shapes.length,kind,points,...fields})
  }
  function mark(kind:string,x:number,y:number,size=1,angle=0,color?:string){
    add(kind,[pt(x,y)],{size:+size.toFixed(3),angle:+angle.toFixed(2),...(color?{color}:{})})
  }
  return {shapes,rnd,add,mark}
}

export function settlement(seed:string,style:string):Shape[]{
  const {shapes,rnd,add,mark}=plan(seed,style)
  const harbour=style==='Harbour',village=style==='Village'
  const cy=harbour?-2.6:village?-1.35:0
  const rx=village?16:18.6,ry=harbour?10.3:village?9.5:12.3
  const nodes=32
  const deviation=Array.from({length:nodes},()=>.955+.064*rnd())
  const drift=Array.from({length:nodes},(_,i)=>i%8?(rnd()-.5)*.09:0)
  function ring(radius:number,rough=0){
    return Array.from({length:nodes},(_,i)=>{
      const a=i*tau/nodes+drift[i]
      const f=radius*deviation[i]+(rnd()-.5)*rough
      return pt(rx*Math.cos(a)*f,cy+ry*Math.sin(a)*f)
    })
  }
  const close=(a:Point[])=>[...a,a[0]]
  const area=(points:Point[],color:string)=>add('biome',points,{color})
  const title=(x:number,y:number,label:string,size=1)=>add('label',[pt(x,y)],{label,size})
  const loop=[ring(.205),ring(.437,.056),ring(.672,.065),ring(.864,.032),ring(1)]
  const edge=loop[4]
  if(!harbour&&!village)area(ring(1.087),'#477f83')
  area(edge,village?'#a1b675':'#e5c595')
  // Adjacent blocks share all boundary vertices with their streets.
  const greens=new Set(['1:4','2:0','2:6','2:3'])
  for(let n=0;n<3;n++)for(let ward=0;ward<8;ward++){
    const side=(r:number)=>close(loop[r]).slice(ward*4,ward*4+5)
    const green=greens.has(n+':'+ward)
    const colors=village?['#c4bf78','#aca966','#d4c07c']:['#c09b76','#d1ab83','#e5cda4','#d8b484']
    area([...side(n),...side(n+1).reverse()],green?'#86a065':colors[Math.floor(rnd()*colors.length)])
  }
  if(village){
    // Individually editable paddocks and furrows on both sides of the mill stream.
    for(let i=0;i<8;i++){
      const left=-20+i*5
      const top=9.4+rnd()*.4
      area([[left,top],[left+4.7,top-.45],[left+4.1,13.4],[left+.3,13.5]],['#bcb047','#a88c4d','#91a453'][i%3])
      for(let j=1;j<=6;j++){
        const x=left+j*.65
        add('road',[pt(x,top+.1),pt(x-.18,13.1)],{color:'#e4c978'})
      }
    }
  }
  if(harbour){
    area([[-21,6.6],[-14,5.9],[-8,6.3],[6,6.3],[13,5.9],[21,6.6],[21,13.4],[-21,13.4]],'#377788')
    for(let i=0;i<68;i++){
      const x=-20+rnd()*39,y=7+rnd()*6
      add('river',[pt(x,y),pt(x+.45+rnd(),y)],{color:'#639a9a'})
    }
  }
  if(village){
    const stream=Array.from({length:31},(_,i)=>pt(i*1.4-21,8.05+.49*Math.sin(i*.72)))
    area([...stream,...stream.map(([x,y])=>pt(x,y+.78)).reverse()],'#427f87')
    add('river',stream.map(([x,y])=>pt(x,y+.38)))
  }
  const lanes:{a:Point,b:Point,w:number}[]=[]
  function street(points:Point[],major=false,color=major?'#f7dfa7':'#ead1a2'){
    add(major?'street':'road',points,{color})
    for(let i=1;i<points.length;i++)lanes.push({a:points[i-1],b:points[i],w:major ? .32 : .13})
  }
  for(let n=0;n<4;n++){
    if(harbour&&n===3)street([...loop[n].slice(11),...loop[n].slice(0,6)])
    else if(!village||n<3)street(close(loop[n]),n===0)
  }
  for(let i=0;i<nodes;i+=2){
    if(village&&i%4)continue
    if(harbour&&i>4&&i<12)continue
    const major=i%8===0
    const path=loop.slice(i%4?1:0,major?5:village?3:4).map(r=>r[i])
    if(major){
      const [x,y]=edge[i]
      path.push(i===8?[0,village?13.5:13.9]:i===24?[0,-13.9]:[Math.sign(x)*21.8,y])
    }
    street(path,major)
  }
  if(harbour){
    street([loop[3][5],[10.5,5.3],[0,5.3],[-10.5,5.3],loop[3][11]],true)
    street([loop[0][8],loop[1][8],loop[2][8],[0,5.3]],true)
    for(let i=-2;i<=2;i++){
      const x=i*4.8, end=9.8+rnd()*2.2
      street([[x,5.3],pt(x,end)],true,'#b88352')
      street([pt(x-1,end),pt(x+1,end)],true,'#b88352')
      mark('ship',x+1.6,8.4,1.8,90)
      mark('barrel',x-.49,6.5,.58)
    }
    mark('ship',-15,10.8,2.4,-23)
    mark('ship',14,8.3,1.9,17)
    title(0,12.7,'The Tideway',1.45)
    title(-14,6.8,'Salt Quay',1.08)
  }else if(village)mark('bridge',0,8.02,1.55,90)
  else {
    for(let i=0;i<nodes;i+=8){
      const [x,y]=edge[i]
      mark('bridge',x*1.043,y*1.043,1.35,i%16?90:0)
    }
  }
  if(!village){
    // Gate openings break the curtain wall at each arterial road.
    for(let i=0;i<nodes;i++){
      if(harbour&&i>=4&&i<12)continue
      const a=edge[i],b=edge[(i+1)%nodes]
      const inset=(p:Point,q:Point)=>{const f=.56/Math.hypot(q[0]-p[0],q[1]-p[1]);return pt(p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f)}
      add('rampart',[i%8?a:inset(a,b),(i+1)%8?b:inset(b,a)])
    }
    for(let i=0;i<nodes;i+=2){
      if(harbour&&i>4&&i<12)continue
      const [x,y]=edge[i]
      mark(i%8?'tower':'gate',x,y,i%8?1.15:1.55,i*360/nodes+90)
    }
  }
  // Civic centre and markets occupy the inner ring.
  area(loop[0],village?'#94ad66':'#e5c994')
  mark(village?'well':harbour?'temple':'tower',0,cy,village?1.24:2.1)
  for(const dir of [-1,1])for(let i=-1;i<=1;i++)mark('stall',dir*(village?1.9:2.37),cy+i*.83,.72,dir*90)
  title(0,cy+1.59,village?'The Green':harbour?'Exchange':'High Keep',1.14)
  const taken:{x:number,y:number,r:number}[]=[]
  function free(x:number,y:number,r:number){
    if(Math.hypot(x/rx,(y-cy)/ry)>.922||Math.hypot(x/rx,(y-cy)/ry)<.245)return false
    if(harbour&&y>5.8||village&&y>7.12)return false
    if(taken.some(p=>(p.x-x)**2+(p.y-y)**2<(p.r+r)**2))return false
    for(const {a:[u,v],b:[s,t],w} of lanes){
      const dx=s-u,dy=t-v
      const f=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)))
      if((x-u-dx*f)**2+(y-v-dy*f)**2<(w+r)**2)return false
    }
    taken.push({x,y,r})
    return true
  }
  function park(x:number,y:number){
    const f=Math.hypot(x/rx,(y-cy)/ry)
    const ward=Math.floor((Math.atan2((y-cy)/ry,x/rx)/tau+1)%1*8)
    return greens.has((f<.43?0:f<.66?1:2)+':'+ward)
  }
  // Front doors follow the tangent of their street. Reject lots crossing other roads.
  const palette=['#994734','#b7633b','#836556','#7f4640','#b17d49','#51696c']
  for(const {a:[x,y],b:[s,t],w} of lanes){
    const length=Math.hypot(s-x,t-y),dx=(s-x)/length,dy=(t-y)/length
    for(let d=.42;d<length;d+=.88+rnd()*.23)for(const side of [-1,1]){
      if(rnd()<(village ? .5 : .08))continue
      const size=.6+rnd()*.28,offset=side*(w+size*.6+.04+rnd()*.1)
      const u=x+dx*d-dy*offset,v=y+dy*d+dx*offset
      if(!park(u,v)&&free(u,v,size*.57))mark('roof',u,v,size,Math.atan2(dy,dx)*360/tau,palette[Math.floor(rnd()*palette.length)])
    }
  }
  for(const kind of ['temple','shrine','well','statue','well','tower']){
    for(let i=0;i<120;i++){
      const x=(rnd()-.5)*rx*1.7,y=cy+(rnd()-.5)*ry*1.7
      if(free(x,y,.72)){mark(kind,x,y,1.23);break}
    }
  }
  for(let i=0;i<1800&&shapes.length<(village?390:590);i++){
    const x=(rnd()-.5)*rx*2,y=cy+(rnd()-.5)*ry*2
    const size=.43+rnd()*.49
    if((village||park(x,y)||rnd()<.09)&&free(x,y,size*.48))mark(rnd()<.22?'pine':'tree',x,y,size)
  }
  title(-rx*.54,cy-ry*.30,village?'Fox Hollow':'Lantern Ward',1.2)
  title(rx*.48,cy-ry*.29,harbour?'Sailmakers':village?'Beech Hill':'Copper Row',1.2)
  title(-rx*.47,cy+ry*.37,village?'Mill Lane':'Old Market',1.16)
  title(rx*.48,cy+ry*.37,village?'East Fold':'Temple Hill',1.16)
  return shapes
}

export function interior(seed:string):Shape[]{
  const {shapes,add,mark,rnd}=plan(seed,'interior')
  // A central hall and a stair landing separate sleeping and service rooms.
  const mirror=rnd()<.5?-1:1
  const room=(x:number,y:number,u:number,v:number,color:string)=>add('room',[[x,y],[u,v]],{color})
  room(-4.93,-7,4.93,7,'#e2cb9e')
  for(const [a,b] of [[-11,-5.07],[5.07,11]]){
    room(a,-7,b,-.07,'#e7d8b5')
    room(a,.07,b,7,'#c7ab80')
  }
  for(const x of [-5,5])for(const y of [-4,3])mark('door',x,y,1.28,90)
  mark('door',0,7,1.7)
  mark('rug',0,0,4.7,90)
  for(const y of [-2,0,2])mark('table',0,y,1.85)
  for(const x of [-8,8]){
    const side=Math.sign(x)
    for(const y of [-4.6,-2])mark('bed',x+side*.8,y,1.85,side*90)
    mark('chest',x-side*1.5,-1.05,1)
    mark('rug',x,3.55,2.4,0)
    if(side===mirror){
      mark('stairs',x+side*.6,5.18,2.2)
      mark('table',x,1.68,1.6)
    }else{
      for(let i=0;i<3;i++)mark('barrel',x-side*(i-1)*1.3,5.92,.98)
      mark('chest',x+side*1.54,1.17,1.2)
    }
    mark('light',side*3.86,-5.7,.67)
  }
  mark('statue',0,-5.68,1.6)
  return shapes
}
