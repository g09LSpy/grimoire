// Paints one piece of a town straight onto a canvas. What is drawn follows from how many pixels a foot gets: from far a
// house is two planes of colour, close by it has tiles, a chimney and dormers.
import {smoothPath} from '../geometry.ts'
import type {Point} from '../model.ts'
import {boxOf,corners,dice,grid,grow,houseBox,lookOf,roofs,type Area,type Block,type Box,type Cliff,type House,type Look,type Plan,type Road,type Stamp,type Wall} from './plan.ts'
import {clouds,coverPattern,treePicture} from './sprites.ts'

type Ctx=CanvasRenderingContext2D
export type Picture=CanvasImageSource&{width:number,height:number}
/** Everything a painter looks up while it works on one plan. */
export type Scene={plan:Plan,feet:number,
  houses:(b:Box)=>House[],areas:(b:Box)=>Area[],roads:(b:Box)=>Road[],cliffs:(b:Box)=>Cliff[],walls:(b:Box)=>Wall[],stamps:(b:Box)=>Stamp[],
  trees:(b:Box)=>number[],props:(b:Box)=>number[],
  ground:(name:string)=>Picture|undefined,art:(id:string)=>Picture|undefined}

const stampBox=(s:Stamp):Box=>[s.x-s.w*.72,s.y-s.w*.72,s.x+s.w*.72,s.y+s.w*.72]
export function scene(plan:Plan,feet:number,ground:Scene['ground'],art:Scene['art']):Scene{
  const cell=Math.max(.2,150/feet),every=(list:number[],size:(i:number)=>number)=>
    grid(Array.from({length:list.length/4},(_,i)=>i*4),i=>grow([list[i],list[i+1],list[i],list[i+1]],size(i)),cell)
  const line=(o:{p:Point[],w:number})=>grow(boxOf(o.p),o.w)
  return {plan,feet,ground,art,houses:grid(plan.houses,houseBox,cell),areas:grid(plan.areas,o=>grow(boxOf(o.p),o.soft??0),cell),
    roads:grid(plan.roads,line,cell),cliffs:grid(plan.cliffs,o=>grow(boxOf(o.p),o.w*1.6),cell),walls:grid(plan.walls,o=>grow(boxOf(o.p),o.w*3),cell),
    stamps:grid(plan.stamps,stampBox,cell),trees:every(plan.trees,i=>plan.trees[i+2]/2),props:every(plan.props,()=>12/feet)}
}

const rgb=(c:string)=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))
const mixes=new Map<string,string>()
function mix(a:string,b:string,t:number){
  const id=a+b+(t*50|0)
  let made=mixes.get(id)
  if(!made){
    const p=rgb(a),q=rgb(b)
    if(mixes.size>6000)mixes.clear()
    mixes.set(id,made='#'+p.map((v,i)=>Math.max(0,Math.min(255,Math.round(v+(q[i]-v)*(t*50|0)/50))).toString(16).padStart(2,'0')).join(''))
  }
  return made
}
const warm='#ffe2ab',cool='#1f1733',ink='#241712'
const curve=(p:Point[],closed=false)=>new Path2D(p.length>2?smoothPath(p,closed):'M'+p.join('L')+(closed?'Z':''))
const paths=new WeakMap<object,Path2D>()
function pathOf(o:{p:Point[]},closed:boolean,sharp=false){
  let made=paths.get(o)
  if(!made)paths.set(o,made=sharp?new Path2D('M'+o.p.join('L')+(closed?'Z':'')):curve(o.p,closed))
  return made
}

/** What the ground of each kind looks like: a flat colour for far away, the painted ground of the app, and how many feet
 *  that picture is wide. */
const soil:Record<string,[string,string,number]>={
  grass:['#8a9c55','grass',150],meadow:['#93a557','meadow',150],heath:['#8d8a48','heath',420],forest:['#6d6f42','forest',130],
  dirt:['#b39468','dirt',130],mud:['#76603f','mud',130],sand:['#dcc48c','sand',110],gravel:['#a59b88','gravel',70],
  rock:['#8f8878','rock',150],cave:['#6e665d','cave',120],snow:['#e4eaee','snow',160],ice:['#a9cedb','ice',160],swamp:['#66703f','swamp',150],
  cobble:['#cbbd9d','cobble',46],flagstone:['#d3c6a6','flagstone',46],marble:['#ddd6c8','marble',40],planks:['#9b7046','planks',40],brick:['#a5634a','brick',30],
  lava:['#c4521f','lava',150],water:['#4a8ea0','water',230],sea:['#4f7a86','sea',600],deep:['#346278','deep',420],
  field:['#b9a05a','dirt',120],garden:['#7f9450','grass',90],plain:['#cbb98f','',0]}

/** The landmarks that are pictures of their own. They lie on top of a painted town too. */
export function paintStamps(x:Ctx,s:Scene,near:Box){
  for(const o of s.stamps(near)){
    const image=s.art(o.art)
    if(!image)continue
    const high=o.w*image.height/image.width
    x.save();x.translate(o.x,o.y);if(o.a)x.rotate(o.a*Math.PI/180);x.imageSmoothingQuality='high';x.drawImage(image,-o.w/2,-high/2,o.w,high);x.restore()
  }
}
export type Tile={box:Box,scale:number}
/** `scale` is in pixels to a cell. The canvas has the size of the box at that scale. */
export function paintTile(x:Ctx,s:Scene,{box,scale}:Tile){
  const {plan,feet}=s,f=scale/feet,ft=1/feet,near=grow(box,90*ft)
  const sun=((plan.sun??315)-90)*Math.PI/180,light:Point=[Math.cos(sun),Math.sin(sun)]
  const cast=(h:number):Point=>[-light[0]*h*.62*ft,-light[1]*h*.62*ft]
  const px=1/scale
  x.save()
  x.setTransform(scale,0,0,scale,-box[0]*scale,-box[1]*scale)
  x.lineJoin='round';x.lineCap='round'

  const patterns=new Map<string,CanvasPattern|undefined>()
  function ground(kind:string,turn=0){
    const id=kind+turn
    if(!patterns.has(id)){
      const [,name,wide]=soil[kind],image=name?s.ground(name):undefined
      const made=image&&x.createPattern(image,'repeat')
      if(made)made.setTransform(new DOMMatrix().rotate(turn).scale(wide*ft/image!.width))
      patterns.set(id,made||undefined)
    }
    return patterns.get(id)
  }
  function lay(path:Path2D|undefined,kind:string,tint?:string,turn=0,alpha=1){
    const fill=()=>path?x.fill(path):x.fillRect(box[0],box[1],box[2]-box[0],box[3]-box[1])
    const base=tint??soil[kind][0],pattern=ground(kind,turn),paving=['cobble','flagstone','marble','planks','brick','gravel'].includes(kind)
    x.globalAlpha=alpha;x.fillStyle=base;fill()
    if(pattern){
      // Seen from far, the picture of the ground would only be noise.
      const strong=paving?Math.min(.62,Math.max(0,(f-.35)*.5)):Math.min(.62,.22+f*.3)
      if(strong>.02){x.globalAlpha=alpha*strong;x.fillStyle=pattern;fill()}
      if(tint&&strong>.3){x.globalAlpha=alpha*.3;x.fillStyle=tint;fill()}
    }
    x.globalAlpha=1
  }
  const mottled=x.createPattern(clouds(),'repeat')!
  const mottle=(path:Path2D|undefined,wide:number,alpha:number)=>{
    mottled.setTransform(new DOMMatrix().rotate(wide%90).scale(wide*ft/256))
    x.globalAlpha=alpha;x.fillStyle=mottled
    if(path)x.fill(path);else x.fillRect(box[0],box[1],box[2]-box[0],box[3]-box[1])
    x.globalAlpha=1
  }

  lay(undefined,plan.base,plan.tint)
  mottle(undefined,2600,.62);mottle(undefined,900,.4)
  if(f>.3)mottle(undefined,170,.24)

  const wet=(k:string)=>k==='water'||k==='sea'||k==='deep'
  // A paved square lies over the streets that lead to it.
  const areas=s.areas(box),square=(o:Area)=>!o.soft&&['cobble','flagstone','marble','plain'].includes(o.k)
  for(const o of areas)if(!square(o))area(o)
  function area(o:Area){
    if(o.k==='field'||o.k==='garden')return crops(o,o.a??1)
    const path=pathOf(o,true),a=o.a??1
    if(wet(o.k))return water(o,path,a)
    if(o.soft){
      // A soft edge is a few washes, each a little narrower.
      const [flat]=soil[o.k],pattern=ground(o.k,o.angle)
      for(const [w,k] of [[2,.16],[1.3,.2],[.7,.26]]){
        x.lineWidth=o.soft*w;x.globalAlpha=a*k;x.strokeStyle=o.c??flat;x.stroke(path)
        if(pattern&&f>.2){x.globalAlpha=a*k*.5;x.strokeStyle=pattern;x.stroke(path)}
      }
      x.globalAlpha=1
    }
    lay(path,o.k,o.c,o.angle,a)
    if(!o.soft&&f>.16&&['cobble','flagstone','marble','plain','planks','brick'].includes(o.k)){
      x.strokeStyle='rgba(64,42,28,.55)';x.lineWidth=Math.max(1.2*px,1.6*ft);x.stroke(path)
    }
    if(['cobble','flagstone','plain','rock','dirt'].includes(o.k))mottle(path,420,.3*a)
  }
  function water(o:Area,path:Path2D,a:number){
    // The bank is a little lower than the land, so it is dark on the side of the light.
    x.lineWidth=26*ft;x.strokeStyle='rgba(74,62,38,.28)';x.stroke(path)
    x.lineWidth=13*ft;x.strokeStyle='rgba(206,188,140,.8)';x.stroke(path)
    lay(path,o.k,o.c,o.angle,a)
    x.save();x.clip(path)
    for(const [w,color] of [[70,'rgba(176,222,214,.16)'],[40,'rgba(190,231,220,.2)'],[17,'rgba(222,244,232,.26)']] as [number,string][]){x.lineWidth=w*ft;x.strokeStyle=color;x.stroke(path)}
    const [u,v]=cast(16)
    x.translate(u,v);x.lineWidth=20*ft;x.strokeStyle='rgba(16,40,56,.22)';x.stroke(path);x.translate(-u,-v)
    mottle(path,500,.2)
    x.restore()
    x.lineWidth=Math.max(1.1*px,1.6*ft);x.strokeStyle='rgba(48,48,40,.75)';x.stroke(path)
  }
  function crops(o:Area,a:number){
    const path=pathOf(o,true,true),turn=o.angle??0,garden=o.k==='garden'
    lay(path,o.k,o.c,turn,a)
    x.save();x.clip(path)
    const [l,t,r,b]=boxOf(o.p),m:Point=[(l+r)/2,(t+b)/2],reach=Math.hypot(r-l,b-t)/2,gap=Math.max((garden?5:9)*ft,reach/150)
    if(gap*scale>2.4){
      x.translate(...m);x.rotate(turn*Math.PI/180)
      const rows=dice(o.id)
      for(let v=-reach;v<reach;v+=gap){
        const pick=rows()
        x.lineWidth=gap*.45;x.strokeStyle=garden?(pick<.4?'rgba(64,92,36,.75)':pick<.7?'rgba(108,136,58,.7)':'rgba(120,86,54,.5)'):'rgba(92,68,34,.34)'
        x.beginPath();x.moveTo(-reach,v);x.lineTo(reach,v);x.stroke()
        if(f>1.4&&garden&&pick<.7){
          x.fillStyle=pick<.2?'#c65f4a':pick<.4?'#a9bf62':'#6f8d43'
          for(let u=-reach;u<reach;u+=4*ft){x.beginPath();x.arc(u+rows()*ft,v,1.1*ft,0,7);x.fill()}
        }
      }
    }
    x.restore()
    if(f>.16){x.strokeStyle=garden?'rgba(58,70,34,.8)':'rgba(84,66,38,.55)';x.lineWidth=Math.max(px,1.4*ft);x.stroke(path)}
  }

  for(const o of s.cliffs(near))cliff(o)
  function cliff({k,p,w}:Cliff){
    const walk=dense(p,Math.max(w*.6,10*ft)),r=dice(p[0][0]*991+p[0][1]*77),low:Point[]=[],normals:Point[]=[]
    walk.forEach((q,i)=>{
      const a=walk[Math.max(0,i-1)],b=walk[Math.min(walk.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1
      const n:Point=[-(b[1]-a[1])/d,(b[0]-a[0])/d]
      // The ends of a cliff run out into the slope.
      const end=Math.min(1,Math.min(i,walk.length-1-i)/3+.12),far=w*end*(k==='rock'?.82+r()*.3:1)
      normals.push(n);low.push([q[0]+n[0]*far,q[1]+n[1]*far])
    })
    const face=new Path2D('M'+walk.join('L')+'L'+[...low].reverse().join('L')+'Z')
    const [u,v]=cast(Math.min(60,w*feet*1.1))
    x.save();x.translate(u*.6,v*.6);x.fillStyle='rgba(24,18,34,.26)';x.fill(face);x.restore()
    lay(face,k==='rock'?'rock':'flagstone',k==='rock'?'#988d78':'#a89a80')
    for(let i=1;i<walk.length;i++){
      // Each piece of the face has its own light.
      const n=normals[i],lit=n[0]*light[0]+n[1]*light[1]
      x.fillStyle=lit>0?`rgba(255,230,176,${lit*.34})`:`rgba(26,18,40,${-lit*.5})`
      x.beginPath();x.moveTo(...walk[i-1]);x.lineTo(...walk[i]);x.lineTo(...low[i]);x.lineTo(...low[i-1]);x.fill()
    }
    if(f>.12){
      x.strokeStyle='rgba(38,26,22,.5)';x.lineWidth=Math.max(.7*px,.9*ft);x.beginPath()
      for(let i=1;i<walk.length;i++)for(let j=0;j<(k==='rock'?3:1);j++){
        const t=r(),q:Point=[walk[i-1][0]+(walk[i][0]-walk[i-1][0])*t,walk[i-1][1]+(walk[i][1]-walk[i-1][1])*t],n=normals[i],h=w*(k==='rock'?.2+r()*.6:.9)
        x.moveTo(...q);x.lineTo(q[0]+n[0]*h+(r()-.5)*w*.14,q[1]+n[1]*h+(r()-.5)*w*.14)
      }
      x.stroke()
    }
    const top=new Path2D('M'+walk.join('L'))
    x.lineWidth=Math.max(1.6*px,(k==='rock'?3:4.5)*ft);x.strokeStyle='rgba(43,30,24,.8)';x.stroke(top)
    x.lineWidth=Math.max(.8*px,(k==='rock'?1.4:3)*ft);x.strokeStyle=k==='rock'?'#c9bb98':'#d6c8a6';x.stroke(top)
  }

  // All edges before all surfaces, so that streets open into each other.
  const roads=s.roads(near),order=['path','lane','street','main'],flat=roads.filter(o=>order.includes(o.k)).sort((a,b)=>order.indexOf(a.k)-order.indexOf(b.k))
  const paving=(k:string)=>k==='path'?'#c5a878':k==='lane'?'#d2bf97':k==='street'?'#dccba4':'#e6d7b1'
  x.lineCap='round'
  for(const o of flat)if(o.k!=='path'){x.lineWidth=o.w+Math.max(1.6*px,3*ft);x.strokeStyle='rgba(74,50,34,.62)';x.stroke(pathOf(o,false))}
  for(const o of flat){
    const path=pathOf(o,false)
    x.lineWidth=o.w;x.globalAlpha=o.k==='path'?.8:1;x.strokeStyle=paving(o.k);x.stroke(path)
  }
  x.globalAlpha=1
  for(const o of flat){
    const path=pathOf(o,false),pattern=ground(o.k==='path'?'dirt':'cobble')
    if(pattern&&f>.45){x.globalAlpha=Math.min(.5,(f-.4)*.45);x.lineWidth=o.w;x.strokeStyle=pattern;x.stroke(path)}
    // Feet and wheels keep the middle light and leave the dirt along the sides.
    if(f>.3&&o.k!=='path'){
      x.globalAlpha=.16;x.lineWidth=o.w;x.strokeStyle='#6b4a30';x.stroke(path)
      x.globalAlpha=.34;x.lineWidth=o.w*.62;x.strokeStyle='#eedfba';x.stroke(path)
    }
    x.globalAlpha=1
  }
  for(const o of areas)if(square(o))area(o)
  for(const o of roads)if(o.k==='stairs')stairs(o)
  for(const o of roads)if(o.k==='bridge')bridge(o)
  function stairs(o:Road){
    const path=pathOf(o,false)
    x.lineCap='butt'
    x.lineWidth=o.w+Math.max(2*px,4*ft);x.strokeStyle='#5b4536';x.stroke(path)
    x.lineWidth=o.w;x.strokeStyle='#d9ccab';x.stroke(path)
    const gap=Math.max(2.6*ft,3.2*px),walk=dense(o.p,gap,true)
    x.beginPath()
    for(let i=1;i<walk.length;i++){
      const [a,b]=[walk[i-1],walk[i]],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n:Point=[-(b[1]-a[1])/d*o.w/2,(b[0]-a[0])/d*o.w/2]
      x.moveTo(b[0]-n[0],b[1]-n[1]);x.lineTo(b[0]+n[0],b[1]+n[1])
    }
    x.lineWidth=Math.max(.8*px,.55*ft);x.strokeStyle='rgba(74,54,42,.72)';x.stroke()
    x.lineCap='round'
  }
  function bridge(o:Road){
    const path=pathOf(o,false),[u,v]=cast(24)
    x.lineCap='butt'
    x.save();x.translate(u,v);x.lineWidth=o.w+7*ft;x.strokeStyle='rgba(20,22,40,.34)';x.stroke(path);x.restore()
    x.lineWidth=o.w+Math.max(3*px,8*ft);x.strokeStyle='#4c3b30';x.stroke(path)
    x.lineWidth=o.w+Math.max(1.4*px,6*ft);x.strokeStyle='#b9aa8c';x.stroke(path)
    x.lineWidth=o.w+Math.max(.6*px,1*ft);x.strokeStyle='#5d493a';x.stroke(path)
    x.lineWidth=o.w;x.strokeStyle='#e0d2ae';x.stroke(path)
    const pattern=ground('flagstone')
    if(pattern&&f>.4){x.globalAlpha=.42;x.strokeStyle=pattern;x.stroke(path);x.globalAlpha=1}
    if(f>.3){
      // Piers stand out on both sides.
      const walk=dense(o.p,46*ft,true)
      for(let i=1;i<walk.length-1;i++){
        const [a,b]=[walk[i-1],walk[i+1]],turn=Math.atan2(b[1]-a[1],b[0]-a[0])
        for(const side of [-1,1]){
          x.save();x.translate(...walk[i]);x.rotate(turn);x.fillStyle='#a99a7e';x.strokeStyle='#4c3b30';x.lineWidth=Math.max(px,.9*ft)
          x.beginPath();x.moveTo(-6*ft,side*(o.w/2+3*ft));x.lineTo(0,side*(o.w/2+10*ft));x.lineTo(6*ft,side*(o.w/2+3*ft));x.closePath();x.fill();x.stroke();x.restore()
        }
      }
    }
    x.lineCap='round'
  }

  // Shadows of everything that stands on the ground, in one go, so that they do not add up where they meet.
  const houses=s.houses(near),blocks=houses.flatMap(h=>h.b.map(b=>({b,h}))).sort((a,b)=>a.b[5]-b.b[5]),tall=58
  const trees=s.trees(near),T=plan.trees
  const shade=new Path2D()
  for(const {b} of blocks)if(b[5]<tall)shadow(shade,b,cast)
  if(f>.1)for(const i of trees){
    const q=T[i+2]*.44,[u,v]=cast(T[i+2]*feet*.55)
    shade.moveTo(T[i]+u+q,T[i+1]+v);shade.arc(T[i]+u,T[i+1]+v,q,0,6.284)
  }
  const walls=s.walls(near)
  for(const w of walls)for(const [a,b] of pairs(w.closed?[...w.p,w.p[0]]:w.p)){
    const [u,v]=cast(w.h),d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n:Point=[-(b[1]-a[1])/d*w.w/2,(b[0]-a[0])/d*w.w/2]
    hull(shade,[[a[0]+n[0],a[1]+n[1]],[a[0]-n[0],a[1]-n[1]],[b[0]+n[0],b[1]+n[1]],[b[0]-n[0],b[1]-n[1]]].flatMap(([p,q])=>[[p,q],[p+u,q+v]] as Point[]))
  }
  x.fillStyle='rgba(28,18,44,.42)';x.fill(shade)

  if(f>1.1)for(const i of s.props(near)){
    const [u,v,a,k]=plan.props.slice(i,i+4)
    x.save();x.translate(u,v);x.scale(ft,ft);prop(x,k,a,f,light,Math.round(u*911+v*577));x.restore()
  }
  for(const w of walls)wall(w)
  function wall({p,w,h,tower,closed}:Wall){
    const path=new Path2D('M'+p.join('L')+(closed?'Z':'')),stone=ground('flagstone')
    x.lineCap='butt'
    x.lineWidth=w+Math.max(1.6*px,2*ft);x.strokeStyle='#35271f';x.stroke(path)
    x.lineWidth=w;x.strokeStyle='#8d7f6b';x.stroke(path)
    x.lineWidth=w*.56;x.strokeStyle='#cfc0a0';x.stroke(path)
    if(stone&&f>.4){x.globalAlpha=.4;x.strokeStyle=stone;x.stroke(path);x.globalAlpha=1}
    if(f>.35){
      // Merlons on the outer edge and the inner edge.
      x.lineWidth=w*.17;x.strokeStyle='#e4d7b8';x.setLineDash([5*ft,3.4*ft])
      for(const [a,b] of pairs(closed?[...p,p[0]]:p)){
        const d=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n:Point=[-(b[1]-a[1])/d*w*.41,(b[0]-a[0])/d*w*.41]
        x.beginPath();for(const k of [-1,1]){x.moveTo(a[0]+n[0]*k,a[1]+n[1]*k);x.lineTo(b[0]+n[0]*k,b[1]+n[1]*k)}x.stroke()
      }
      x.setLineDash([])
    }
    x.lineCap='round'
    if(tower)for(const [u,v] of dense(closed?[...p,p[0]]:p,tower,true)){
      const block:Block=[u,v,w*2.5,w*2.5,0,h*1.45,3],one=new Path2D()
      shadow(one,[u,v,w*2.5,w*2.5,0,h*1.45,2],cast);x.fillStyle='rgba(28,18,44,.3)';x.fill(one)
      round(x,block,'#a89a80',f,px,ft,light,true)
    }
  }

  for(const {b,h} of blocks){
    if(b[5]>=tall){
      // What is tall also throws its shadow over the roofs beside it.
      const one=new Path2D();shadow(one,b,cast)
      x.fillStyle='rgba(28,18,44,.4)';x.fill(one)
    }
    roof(b,h)
  }
  function roof(b:Block,h:House){
    const {look,seed,color}=lookOf(plan,h),r=dice(seed),wobble=r()
    const base=mix(color,wobble<.5?'#2a1a18':'#f3dcae',Math.abs(wobble-.5)*.34)
    const kind=roofs[b[6]],[cx,cy,w,l,a,high]=b
    if(kind==='cone'||kind==='dome'||kind==='spire'){round(x,b,base,f,px,ft,light,false,kind,look.cover);return}
    x.save();x.translate(cx,cy);x.rotate(a*Math.PI/180)
    const t=a*Math.PI/180,facing=(nx:number,ny:number)=>{const u=nx*Math.cos(t)-ny*Math.sin(t),v=nx*Math.sin(t)+ny*Math.cos(t);return u*light[0]+v*light[1]}
    const X=l/2,Y=w/2,line=Math.max(.9*px,Math.min(2.2*px,.9*ft)),rich=w*scale>13&&f>.5
    const cover=rich?coverPattern(x,kind==='flat'?'stone':look.cover,f):undefined
    const face=(p:Point[],nx:number,ny:number,steep=1)=>{
      const lit=facing(nx,ny)*steep
      x.beginPath();p.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));x.closePath()
      x.fillStyle=lit>0?mix(base,warm,lit*.3):mix(base,cool,-lit*.42);x.fill()
      if(cover){
        // Rows lie along the edge of this face and run down it.
        cover.pattern.setTransform(new DOMMatrix().rotate(Math.atan2(ny,nx)*180/Math.PI-90).scale(cover.scale*ft))
        x.globalAlpha=Math.min(1,(f-.4)*1.1);x.fillStyle=cover.pattern;x.fill();x.globalAlpha=1
      }
    }
    const edge=(p:Point[],color:string,wide:number,closed=false)=>{x.beginPath();p.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));if(closed)x.closePath();x.strokeStyle=color;x.lineWidth=wide;x.stroke()}
    const tip=b[7]?Y:0,trim=look.ridge??mix(base,'#f6e6c0',.45)
    let outline:Point[]=[[-X,-Y],[X,-Y],[X,Y],[-X,Y]],ridges:Point[][]=[]
    if(kind==='gable'||kind==='gambrel'){
      if(kind==='gambrel'){
        const k=.52
        face([[-X,-Y],[X,-Y],[X,-Y*k],[-X,-Y*k]],0,-1,1.35);face([[-X,Y],[X,Y],[X,Y*k],[-X,Y*k]],0,1,1.35)
        face([[-X,-Y*k],[X,-Y*k],[X,0],[-X,0]],0,-1,.55);face([[-X,Y*k],[X,Y*k],[X,0],[-X,0]],0,1,.55)
        ridges=[[[-X,-Y*k],[X,-Y*k]],[[-X,Y*k],[X,Y*k]],[[-X,0],[X,0]]]
      }else{
        face([[-X,-Y],[X,-Y],[X,0],[-X-tip,0]],0,-1);face([[-X,Y],[X,Y],[X,0],[-X-tip,0]],0,1)
        ridges=[[[-X-tip,0],[X,0]]]
        if(tip)outline=[[-X-tip,0],[-X,-Y],[X,-Y],[X,Y],[-X,Y]]
      }
    }else if(kind==='hip'){
      const e=Math.min(X,Y),i=X-e,j=Y-e,q=tip?-X-tip:-i
      face([[tip?-X:-X,-Y],[X,-Y],[i,-j],[q,-j]],0,-1);face([[-X,Y],[X,Y],[i,j],[q,j]],0,1)
      face([[X,-Y],[X,Y],[i,j],[i,-j]],1,0)
      if(!tip)face([[-X,-Y],[-X,Y],[-i,j],[-i,-j]],-1,0)
      ridges=[[[q,0],[i,0]],[[i,-j],[X,-Y]],[[i,j],[X,Y]],...tip?[]:[[[-i,-j],[-X,-Y]],[[-i,j],[-X,Y]]] as Point[][]]
      if(tip)outline=[[-X-tip,0],[-X,-Y],[X,-Y],[X,Y],[-X,Y]]
    }else if(kind==='shed'){face(outline,0,facing(0,1)>0?1:-1,.8)}
    else{
      // A flat roof behind a parapet.
      const e=Math.min(3*ft,Y*.22)
      face(outline,0,0)
      for(const [p,nx,ny] of [[[[-X,-Y],[X,-Y],[X-e,-Y+e],[-X+e,-Y+e]],0,1],[[[-X,Y],[X,Y],[X-e,Y-e],[-X+e,Y-e]],0,-1],[[[-X,-Y],[-X,Y],[-X+e,Y-e],[-X+e,-Y+e]],1,0],[[[X,-Y],[X,Y],[X-e,Y-e],[X-e,-Y+e]],-1,0]] as [Point[],number,number][]){
        const lit=facing(nx,ny)
        x.beginPath();p.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));x.closePath();x.fillStyle=lit>0?`rgba(255,236,190,${lit*.4})`:`rgba(24,14,30,${-lit*.42})`;x.fill()
      }
      ridges=[[[-X+e,-Y+e],[X-e,-Y+e],[X-e,Y-e],[-X+e,Y-e],[-X+e,-Y+e]]]
    }
    if(w*scale>4.5){
      if(ridges.length&&w*scale>7)for(const p of ridges){edge(p,'rgba(36,20,18,.5)',line*2.1);edge(p,trim,line)}
      edge(outline,`rgba(36,23,18,${f>.3?.88:.6})`,line,true)
    }
    if(f>.85&&kind!=='flat'&&kind!=='shed'&&high>9)attic(b,h,r,look,base,facing)
    x.restore()
  }
  /** Chimneys, dormers, skylights and moss. Each house keeps its own. */
  function attic(b:Block,h:House,r:()=>number,look:Look,base:string,facing:(nx:number,ny:number)=>number){
    const [,,w,l,a]=b,W=w*feet,L=l*feet,first=b===h.b[0]
    const t=a*Math.PI/180,[su,sv]=cast(7),drop:Point=[(su*Math.cos(t)+sv*Math.sin(t))*feet,(-su*Math.sin(t)+sv*Math.cos(t))*feet]
    x.save();x.scale(ft,ft)
    const thin=Math.max(1/f,.35)
    for(let n=Math.floor(r()*3);n>0;n--){
      const u=(r()-.5)*L*.8,v=(r()-.5)*W*.8,q=1.5+r()*3
      x.fillStyle=r()<.5?'rgba(96,112,52,.32)':'rgba(255,238,206,.12)';x.beginPath();x.ellipse(u,v,q*1.5,q,r()*3,0,7);x.fill()
    }
    const side=r()<.5?-1:1
    if(first&&W>19&&L>24&&look.cover!=='thatch'&&r()<.62){
      // Small gables that look out over the eaves.
      const n=Math.min(4,Math.max(1,Math.floor(L/22)))
      for(let i=0;i<n;i++)for(const s of r()<.45?[side,-side]:[side]){
        const u=(i+.5)/n*L*.86-L*.43,q=3.4,out=s*W*.43,back=s*W*.16
        x.fillStyle='rgba(28,18,44,.36)';x.beginPath();x.moveTo(u-q+drop[0]*.5,out+drop[1]*.5);x.lineTo(u+q+drop[0]*.5,out+drop[1]*.5);x.lineTo(u+drop[0]*.5,back+drop[1]*.5);x.fill()
        for(const k of [-1,1]){
          const lit=facing(k,0)
          x.fillStyle=lit>0?mix(base,warm,lit*.4):mix(base,cool,-lit*.44)
          x.beginPath();x.moveTo(u+k*q,out);x.lineTo(u,out);x.lineTo(u,back);x.lineTo(u+k*q,back+s*q);x.closePath();x.fill();x.strokeStyle='rgba(36,23,18,.7)';x.lineWidth=thin;x.stroke()
        }
        x.fillStyle='#f0d79a';x.fillRect(u-1.4,out-s*.2-(s<0?1:0),2.8,1)
      }
    }
    for(let n=!first?0:L>34?2:r()<.85?1:0;n>0;n--){
      const u=(n===2?-.34:.3)*L+(r()-.5)*5,v=(r()<.6?0:side*W*.2),q=1.9+r()*.8
      x.fillStyle='rgba(28,18,44,.5)';x.beginPath();x.moveTo(u-q,v+q);x.lineTo(u-q,v-q);x.lineTo(u+q,v-q);x.lineTo(u+q+drop[0]*1.5,v-q+drop[1]*1.5);x.lineTo(u+q+drop[0]*1.5,v+q+drop[1]*1.5);x.lineTo(u-q+drop[0]*1.5,v+q+drop[1]*1.5);x.fill()
      x.fillStyle='#b8a990';x.fillRect(u-q,v-q,q*2,q*2);x.strokeStyle=ink;x.lineWidth=thin;x.strokeRect(u-q,v-q,q*2,q*2)
      x.fillStyle='#3a2a26';x.fillRect(u-q*.45,v-q*.45,q*.9,q*.9)
    }
    if(first&&W>17&&r()<.3){
      const u=(r()-.5)*L*.5,v=-side*W*.26
      x.fillStyle='#4d6570';x.fillRect(u-2,v-1.5,4,3);x.fillStyle='rgba(220,240,240,.6)';x.fillRect(u-1.6,v-1.1,1.5,1);x.strokeStyle=ink;x.lineWidth=thin;x.strokeRect(u-2,v-1.5,4,3)
    }
    x.restore()
  }

  paintStamps(x,s,near)
  if(f>.055)for(const i of trees){
    const w=T[i+2],image=treePicture(T[i+3],Math.abs(Math.round(T[i]*911+T[i+1]*577)),w*scale)
    x.drawImage(image,T[i]-w*.56,T[i+1]-w*.56,w*1.12,w*1.12)
  }
  x.restore()
}

const pairs=(p:Point[])=>p.slice(1).map((q,i)=>[p[i],q] as [Point,Point])
/** Points at even steps along a line, on the smooth curve through it when it has corners enough. */
export function dense(p:Point[],gap:number,even=false):Point[]{
  const out:Point[]=[]
  let line=p
  if(p.length>2&&!even)line=round3(p)
  const total=pairs(line).reduce((n,[a,b])=>n+Math.hypot(b[0]-a[0],b[1]-a[1]),0),n=Math.max(1,Math.min(6000,Math.round(total/gap))),stride=total/n
  let next=0,walked=0
  for(const [a,b] of pairs(line)){
    const d=Math.hypot(b[0]-a[0],b[1]-a[1])
    while(next<=walked+d+1e-9&&out.length<=n){const t=d?(next-walked)/d:0;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);next+=stride}
    walked+=d
  }
  if(out.length<=n)out.push(line.at(-1)!)
  return out
}
// The curve that smoothPath draws, as points.
export function round3(p:Point[]):Point[]{
  if(p.length<3)return p
  const out:Point[]=[p[0]]
  for(let i=0;i<p.length-1;i++){
    const a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(p.length-1,i+2)]
    for(let k=1;k<=6;k++){
      const t=k/6,h=(j:0|1)=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t)
      out.push([h(0),h(1)])
    }
  }
  return out
}
/** The outline round a few points. */
export function around(p:Point[]):Point[]{
  const s=[...p].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),turn=(o:Point,a:Point,b:Point)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
  const half=(list:Point[])=>{const h:Point[]=[];for(const q of list){while(h.length>1&&turn(h.at(-2)!,h.at(-1)!,q)<=0)h.pop();h.push(q)}h.pop();return h}
  return half(s).concat(half(s.reverse()))
}
function hull(path:Path2D,p:Point[]){
  around(p).forEach((q,i)=>i?path.lineTo(...q):path.moveTo(...q));path.closePath()
}
function shadow(path:Path2D,b:Block,cast:(h:number)=>Point){
  const [x,y,w,l,a,h]=b,kind=roofs[b[6]],[u,v]=cast(h),eave=.62
  if(kind==='cone'||kind==='dome'||kind==='spire'){
    const ring=Array.from({length:12},(_,i)=>[x+Math.cos(i*.5236)*w/2,y+Math.sin(i*.5236)*w/2] as Point),peak=kind==='dome'?.55:1.25
    hull(path,[...ring,...ring.map(([p,q])=>[p+u*eave,q+v*eave] as Point),[x+u*peak,y+v*peak]]);return
  }
  const c=corners(b),t=a*Math.PI/180,e:Point=[Math.cos(t)*l/2,Math.sin(t)*l/2],k=kind==='flat'?1:eave
  hull(path,[...c,...c.map(([p,q])=>[p+u*k,q+v*k] as Point),...kind==='gable'||kind==='gambrel'?[[x+e[0]+u,y+e[1]+v],[x-e[0]+u,y-e[1]+v]] as Point[]:
    kind==='hip'?[[x+u,y+v]] as Point[]:[]])
}
/** Towers and domes. The light goes round them. */
function round(x:Ctx,b:Block,base:string,f:number,px:number,ft:number,light:Point,flat:boolean,kind='cone',cover='slate'){
  const [cx,cy,w]=b,q=w/2,to=Math.atan2(light[1],light[0]),line=Math.max(.9*px,Math.min(2.2*px,.9*ft))
  x.save();x.translate(cx,cy)
  const ring=(r:number,sides=0)=>{x.beginPath();if(sides){for(let i=0;i<sides;i++){const a=(i+.5)*6.2832/sides;if(i)x.lineTo(Math.cos(a)*r,Math.sin(a)*r);else x.moveTo(Math.cos(a)*r,Math.sin(a)*r)}x.closePath()}else x.arc(0,0,r,0,6.2832)}
  if(flat){
    ring(q);x.fillStyle=base;x.fill();x.lineWidth=line;x.strokeStyle=ink;x.stroke()
    if(q/px>3){
      ring(q*.74);x.fillStyle=mix(base,'#fff0cc',.4);x.fill();x.strokeStyle='rgba(36,23,18,.6)';x.stroke()
      const g=x.createLinearGradient(light[0]*q*.74,light[1]*q*.74,-light[0]*q*.74,-light[1]*q*.74);g.addColorStop(0,'rgba(24,14,34,.4)');g.addColorStop(.6,'rgba(24,14,34,0)');x.fillStyle=g;x.fill()
      if(q/px>7){x.lineWidth=q*.2;x.strokeStyle='#e9ddbe';x.setLineDash([q*.3,q*.2]);ring(q*.88);x.stroke();x.setLineDash([])}
    }
    x.restore();return
  }
  if(kind==='dome'){
    const g=x.createRadialGradient(light[0]*q*.45,light[1]*q*.45,q*.05,0,0,q)
    g.addColorStop(0,mix(base,'#fff6da',.62));g.addColorStop(.45,base);g.addColorStop(1,mix(base,cool,.52))
    ring(q);x.fillStyle=g;x.fill()
    if(q/px>8){x.strokeStyle='rgba(36,23,18,.34)';x.lineWidth=line*.8;for(let i=0;i<8;i++){const a=i*.7854;x.beginPath();x.moveTo(Math.cos(a)*q*.14,Math.sin(a)*q*.14);x.lineTo(Math.cos(a)*q,Math.sin(a)*q);x.stroke()}ring(q*.14);x.fillStyle=mix(base,'#fff0c4',.5);x.fill();x.stroke()}
  }else{
    const sides=kind==='spire'?8:0,n=sides||24
    for(let i=0;i<n;i++){
      const a=(i+.5)*6.2832/n+(sides?.3927:0),d=3.1416/n+.01,lit=Math.cos(a-to)
      x.beginPath();x.moveTo(0,0);x.lineTo(Math.cos(a-d)*q/(sides?1:1),Math.sin(a-d)*q);x.lineTo(Math.cos(a+d)*q,Math.sin(a+d)*q);x.closePath()
      x.fillStyle=lit>0?mix(base,warm,lit*.36):mix(base,cool,-lit*.48);x.fill()
      if(sides&&q/px>6){x.strokeStyle='rgba(36,23,18,.42)';x.lineWidth=line*.7;x.stroke()}
    }
    if(f>.6&&q/px>7&&cover!=='copper'){
      x.strokeStyle='rgba(34,20,20,.34)';x.lineWidth=Math.max(.6*px,.35*ft)
      for(let r=q-2.4*ft,gap=Math.max(2.4*ft,q/60);r>1.4*ft;r-=gap){ring(r,sides);x.stroke()}
    }
    if(q/px>5){x.beginPath();x.arc(0,0,Math.max(1.2*px,1.3*ft),0,7);x.fillStyle='#ead59b';x.fill();x.strokeStyle=ink;x.lineWidth=line*.7;x.stroke()}
  }
  ring(q,kind==='spire'?8:0);x.strokeStyle='rgba(36,23,18,.9)';x.lineWidth=line;x.stroke()
  x.restore()
}

/** Names for the kinds of small things, in the order of their number. */
export const propKinds=['barrel','crate','cart','well','stall','washing','bench','lantern','woodpile','boat','statue','fountain','haystack','anvil','table','rubble','planter','sacks','signpost','awning'] as const
const cloth=['#b8483c','#d9a441','#4b7f8c','#6f8f52','#8a5a8f','#d7cbb0']
function prop(x:Ctx,k:number,a:number,f:number,light:Point,seed:number){
  const kind=propKinds[k]??'barrel',thin=Math.max(1/f,.32),r=dice(seed*31+k),color=cloth[Math.floor(r()*cloth.length)]
  const box=(l:number,t:number,w:number,h:number,fill:string)=>{x.fillStyle=fill;x.fillRect(l,t,w,h);x.strokeRect(l,t,w,h)}
  const disc=(u:number,v:number,q:number,fill:string)=>{x.fillStyle=fill;x.beginPath();x.arc(u,v,q,0,7);x.fill();x.stroke()}
  // The shadow lies on the ground, so it does not turn along.
  const under=(w:number,h:number,high:number)=>{x.save();x.translate(-light[0]*high*.6,-light[1]*high*.6);x.rotate(a*Math.PI/180);x.fillStyle='rgba(28,18,44,.36)';x.fillRect(-w/2,-h/2,w,h);x.restore()}
  const size:Record<string,[number,number,number]>={barrel:[2.6,2.6,3],crate:[3.4,3.4,3],cart:[9,5,4],well:[7,7,4],stall:[12,8,8],washing:[22,1,9],bench:[6,1.8,2],lantern:[1,1,9],
    woodpile:[8,3.4,4],boat:[18,6,2],statue:[6,6,12],fountain:[15,15,3],haystack:[8,8,6],anvil:[3,2,2],table:[6,4,3],rubble:[6,5,1],planter:[5,2.4,2],sacks:[5,4,2],signpost:[4,1,8],awning:[12,6,8]}
  const [w,h,high]=size[kind]
  under(w,h,high)
  x.rotate(a*Math.PI/180);x.lineWidth=thin;x.strokeStyle=ink;x.lineJoin='round'
  if(kind==='barrel'){disc(0,0,1.5,'#8b5e34');x.beginPath();x.arc(0,0,.9,0,7);x.stroke()}
  else if(kind==='crate'){box(-1.7,-1.7,3.4,3.4,'#a9814d');x.beginPath();x.moveTo(-1.7,-1.7);x.lineTo(1.7,1.7);x.moveTo(1.7,-1.7);x.lineTo(-1.7,1.7);x.stroke()}
  else if(kind==='cart'){
    box(-4.5,-3.1,2.6,1,'#4b3527');box(-4.5,2.1,2.6,1,'#4b3527');box(-5,-2.2,7.4,4.4,'#9a7142')
    for(let u=-3.8;u<2;u+=1.5){x.beginPath();x.moveTo(u,-2.2);x.lineTo(u,2.2);x.stroke()}
    x.beginPath();x.moveTo(2.4,-1.4);x.lineTo(7,-.9);x.moveTo(2.4,1.4);x.lineTo(7,.9);x.stroke()
    if(r()<.7)for(let i=0;i<5;i++)disc(-3.6+r()*4.6,-1.2+r()*2.4,.95,cloth[Math.floor(r()*4)])
  }else if(kind==='well'){disc(0,0,3.7,'#a99b84');disc(0,0,2.4,'#2c4954');box(-3.9,-.5,7.8,1,'#7c5636')}
  else if(kind==='stall'||kind==='awning'){
    if(kind==='stall'){box(-5.5,2.4,11,3,'#a27a48');for(let i=0;i<11;i++)disc(-4.9+i*.98,3.9+(r()-.5),.6,['#c9553f','#e0b04c','#7f9c46','#efe0b6','#8d4a63'][Math.floor(r()*5)])}
    const n=8,wide=12/n
    for(let i=0;i<n;i++){x.fillStyle=i%2?'#f0e3c4':color;x.fillRect(-6+i*wide,-4,wide,6.6)}
    x.fillStyle='rgba(30,16,30,.2)';x.fillRect(-6,-.7,12,3.3);x.strokeRect(-6,-4,12,6.6)
  }else if(kind==='washing'){
    x.beginPath();x.moveTo(-11,0);x.quadraticCurveTo(0,1.2,11,0);x.stroke()
    for(let u=-9.5;u<9;){const n=1.4+r()*2.2;box(u,-.1+(1-Math.abs(u)/11)*.6,n,1.5+r()*1.4,cloth[Math.floor(r()*cloth.length)]);u+=n+.5}
    disc(-11,0,.5,'#6b4a30');disc(11,0,.5,'#6b4a30')
  }else if(kind==='bench')box(-3,-.9,6,1.8,'#9a7142')
  else if(kind==='lantern'){const g=x.createRadialGradient(0,0,0,0,0,7);g.addColorStop(0,'rgba(255,222,128,.75)');g.addColorStop(1,'rgba(255,190,80,0)');x.fillStyle=g;x.fillRect(-7,-7,14,14);disc(0,0,.9,'#ffe9a3')}
  else if(kind==='woodpile')for(let v=-1.4;v<1.6;v+=1)for(let u=-3.6;u<3.8;u+=1.8)box(u,v-.5,1.7,.9,r()<.5?'#a37845':'#8a6238')
  else if(kind==='boat'){
    x.fillStyle='#8a6238';x.beginPath();x.moveTo(9,0);x.quadraticCurveTo(3,-4,-7,-2.8);x.lineTo(-8.4,0);x.lineTo(-7,2.8);x.quadraticCurveTo(3,4,9,0);x.fill();x.stroke()
    x.fillStyle='#5d4027';x.beginPath();x.moveTo(6.4,0);x.quadraticCurveTo(2,-2.6,-6,-1.8);x.lineTo(-6,1.8);x.quadraticCurveTo(2,2.6,6.4,0);x.fill()
    for(const u of [-3.4,0,3])box(u,-2,1,4,'#b08450')
  }else if(kind==='statue'){box(-3,-3,6,6,'#b9ad98');disc(0,0,1.9,'#8a9a8c');disc(.3,-.4,.9,'#c9d3c2')}
  else if(kind==='fountain'){disc(0,0,7.4,'#b9ad98');disc(0,0,6,'#4f93a3');disc(0,0,2.6,'#c6baa3');disc(0,0,1.7,'#8cc4cb');x.strokeStyle='rgba(235,250,248,.75)';for(const q of [3.6,4.8]){x.beginPath();x.arc(0,0,q,0,7);x.stroke()}}
  else if(kind==='haystack'){disc(0,0,4,'#d7b45c');for(let i=0;i<16;i++){const t=r()*7;x.beginPath();x.moveTo(Math.cos(t),Math.sin(t));x.lineTo(Math.cos(t)*3.7,Math.sin(t)*3.7);x.strokeStyle='rgba(120,84,30,.6)';x.stroke()}}
  else if(kind==='anvil'){box(-1.6,-1.1,3.2,2.2,'#6d4b30');box(-1.7,-.5,3.4,1,'#5b6068')}
  else if(kind==='table'){disc(0,0,2.1,'#a27a48');for(let i=0;i<4;i++)disc(Math.cos(i*1.57+.5)*3.1,Math.sin(i*1.57+.5)*3.1,.8,'#84603a')}
  else if(kind==='rubble')for(let i=0;i<9;i++)disc((r()-.5)*6,(r()-.5)*5,.5+r()*.9,r()<.5?'#a29682':'#857a69')
  else if(kind==='planter'){box(-2.5,-1.2,5,2.4,'#8a6238');for(let i=0;i<8;i++)disc((r()-.5)*4.2,(r()-.5)*1.6,.55,['#6f8f45','#c65f6a','#e3bd5a','#86a552'][Math.floor(r()*4)])}
  else if(kind==='sacks')for(let i=0;i<4;i++)disc(-1.6+(i%2)*2.6,-1+(i>>1)*2,1.4,'#cdb685')
  else{box(-.4,-.4,.8,.8,'#6b4a30');box(-2,-.9,4,1.2,'#b48a52')}
}
