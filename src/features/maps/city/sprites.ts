// Small pictures that a town is painted with, made here once: roof covers, trees and the things that stand in a street.
import {dice} from './plan.ts'

type Paper=HTMLCanvasElement
const paper=(w:number,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}
/** The same picture at half the size, and half of that. A pattern drawn much smaller than it is would flicker. */
function halves(first:Paper,least=16){
  const list=[first]
  while(list.at(-1)!.width/2>=least){
    const last=list.at(-1)!,next=paper(last.width/2,last.height/2),ctx=next.getContext('2d')!
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(last,0,0,next.width,next.height)
    list.push(next)
  }
  return list
}
const fit=(list:Paper[],px:number)=>{
  let best=list[0]
  for(const c of list)if(c.width>=px*.8)best=c
  return best
}

// Roof covers are only light and dark, so one serves every colour. Rows run along the ridge, and lie down the roof.
export const coverFeet=24
const side=384
function cover(kind:string){
  const c=paper(side),x=c.getContext('2d')!,r=dice('cover '+kind),px=side/coverFeet
  const shade=(dark:boolean,a:number)=>x.fillStyle=dark?`rgba(28,14,16,${a})`:`rgba(255,240,214,${a})`
  if(kind==='thatch'){
    for(let i=0;i<5200;i++){
      shade(r()<.56,.05+r()*.14)
      const u=r()*side,v=r()*side,l=px*(1+r()*2.6)
      for(const dy of [0,-side])x.fillRect(u,v+dy,1+r()*1.6,l)
    }
    for(let row=0;row<side;row+=px*6){shade(true,.2);x.fillRect(0,row,side,px*.35);shade(false,.1);x.fillRect(0,row+px*.35,side,px*.4)}
    return halves(c)
  }
  if(kind==='copper'){
    for(let i=0;i<90;i++){
      shade(r()<.5,.03+r()*.05)
      const u=r()*side,v=r()*side,w=px*(1+r()*3),h=px*(2+r()*7)
      for(const dx of [0,-side])for(const dy of [0,-side])x.fillRect(u+dx,v+dy,w,h)
    }
    for(let u=0;u<side;u+=px*2){shade(true,.34);x.fillRect(u,0,px*.2,side);shade(false,.3);x.fillRect(u+px*.2,0,px*.2,side)}
    return halves(c)
  }
  const spec={tile:[1.5,1.2],slate:[2,2.4],shingle:[1.5,.8],stone:[3,4]}[kind]??[1.5,1.2]
  const high=px*spec[0],n=Math.round(side/(px*spec[1])),wide=side/n
  for(let row=0;row*high<side-1;row++){
    const y=row*high,shift=(row%2)*.5*wide
    for(let i=0;i<=n;i++){
      const u=i*wide-shift,jag=kind==='tile'?0:(r()-.5)*high*.18
      const light=r()
      if(light<.62){shade(light<.34,light<.34?.04+r()*.18:.03+r()*.15);x.fillRect(u,y,wide,high)}
      if(kind==='tile'){
        // A round belly with a dark joint on either side.
        shade(false,.16);x.fillRect(u+wide*.36,y,wide*.2,high*.8)
        shade(true,.3);x.fillRect(u,y,Math.max(1,wide*.13),high)
        x.beginPath();x.arc(u+wide/2,y+high*.62,wide*.5,.15*Math.PI,.85*Math.PI);x.lineWidth=Math.max(1,px*.17);x.strokeStyle='rgba(28,14,16,.5)';x.stroke()
      }else{
        shade(true,kind==='shingle'?.3:.4);x.fillRect(u,y,Math.max(1,px*.13),high)
        shade(true,.46);x.fillRect(u,y+high-px*.2+jag,wide,px*.24)
        shade(false,.17);x.fillRect(u+px*.13,y+jag,wide-px*.13,px*.16)
      }
    }
    if(kind==='tile'){shade(true,.24);x.fillRect(0,y+high-px*.18,side,px*.18)}
  }
  return halves(c)
}
const coversMade=new Map<string,Paper[]>()
export function coverPattern(ctx:CanvasRenderingContext2D,kind:string,pxPerFoot:number){
  let list=coversMade.get(kind)
  if(!list)coversMade.set(kind,list=cover(kind))
  const image=fit(list,coverFeet*pxPerFoot),pattern=ctx.createPattern(image,'repeat')!
  return {pattern,scale:coverFeet/image.width}
}

/** Clouds of light and dark that keep a large lawn from looking like wallpaper. */
let cloudsMade:Paper|undefined
export function clouds(){
  if(cloudsMade)return cloudsMade
  const n=256,c=paper(n),x=c.getContext('2d')!,data=x.createImageData(n,n),r=dice('clouds')
  const layer=(cells:number)=>{const g=Array.from({length:cells*cells},()=>r());return (u:number,v:number)=>{
    const a=u*cells/n,b=v*cells/n,i=Math.floor(a),j=Math.floor(b),s=(t:number)=>t*t*(3-2*t),f=s(a-i),h=s(b-j),at=(p:number,q:number)=>g[(q%cells)*cells+p%cells]
    return (at(i,j)*(1-f)+at(i+1,j)*f)*(1-h)+(at(i,j+1)*(1-f)+at(i+1,j+1)*f)*h}}
  const parts=[layer(4),layer(8),layer(16),layer(32)],weight=[.46,.28,.17,.09]
  for(let v=0;v<n;v++)for(let u=0;u<n;u++){
    const value=parts.reduce((sum,p,i)=>sum+p(u,v)*weight[i],0)-.5,o=(v*n+u)*4
    const dark=value<0
    data.data.set(dark?[34,44,26]:[255,236,170],o)
    data.data[o+3]=Math.min(255,Math.abs(value)*(dark?620:470))
  }
  x.putImageData(data,0,0)
  return cloudsMade=c
}

// Trees, seen from straight above, with the light from the top left. They are never turned.
export const treeKinds=['oak','dark oak','pine','blossom','autumn','bush','cypress','willow'] as const
const leaf:string[][]=[
  ['#2f4a22','#416029','#58793a','#7a9a4c','#a0b965'],
  ['#22391f','#304d29','#416234','#587c42','#799a57'],
  ['#1d3428','#294835','#365c42','#4a7353','#6b9170'],
  ['#7a4757','#9c6072','#bd8191','#dba9b2','#f3d3d4'],
  ['#6b3518','#8f4c1d','#b36a28','#cf8d3a','#e6b55c'],
  ['#33491f','#476128','#5f7d37','#7c9a49','#9db465'],
  ['#1f3a2b','#2b4e38','#3b6548','#548062','#77a07d'],
  ['#4a5a2a','#617335','#7c8f45','#99aa5b','#bcc77e']]
const variants=4
function tree(kind:number,variant:number){
  const n=128,c=paper(n),x=c.getContext('2d')!,r=dice('tree '+kind+' '+variant),ink=leaf[kind],m=n/2
  const blob=(u:number,v:number,q:number,color:string,a=1)=>{x.globalAlpha=a;x.fillStyle=color;x.beginPath();x.arc(u,v,q,0,7);x.fill()}
  if(kind===2||kind===6){
    // A needle tree is a star of branches, smaller towards the top.
    const tiers=kind===2?5:4,arms=kind===2?13:18
    for(let t=0;t<tiers;t++){
      const q=n*.46*(1-t/tiers*.86),turn=r()*6
      for(const [d,color] of [[0,ink[Math.min(3,t)]],[-1.6,ink[Math.min(4,t+1)]]] as [number,string][]){
        x.fillStyle=color;x.globalAlpha=d?.75:1;x.beginPath()
        for(let i=0;i<=arms*2;i++){
          const a=turn+i*Math.PI/arms,k=(i%2?.7:1)*q*(.93+r()*.1)*(d?.86:1),u=m+d*2+Math.cos(a)*k-t*.8,v=m+d*2+Math.sin(a)*k-t*.8
          if(i)x.lineTo(u,v);else x.moveTo(u,v)
        }
        x.fill()
      }
    }
    blob(m-4,m-4,2.4,ink[4])
    return halves(c,8)
  }
  const crown=kind===5?.34:.31,lumps=kind===5?7:11,tops:[number,number,number][]=[]
  for(let i=0;i<lumps;i++){
    const a=i/lumps*6.283+r()*.5,d=n*(.13+r()*.1)
    tops.push([m+Math.cos(a)*d,m+Math.sin(a)*d,n*(crown*.55+r()*.07)])
  }
  tops.push([m,m,n*crown*.8])
  for(const [u,v,q] of tops)blob(u+1.5,v+1.5,q+2,'#1c2415',.9)
  for(const [u,v,q] of tops)blob(u,v,q,ink[0])
  for(let step=1;step<5;step++){
    const lift=step*n*.021
    for(let i=0;i<(kind===5?26:44)+step*10;i++){
      const [u,v,q]=tops[Math.floor(r()*tops.length)],a=r()*6.283,d=Math.sqrt(r())*q*(1-step*.13)
      blob(u+Math.cos(a)*d-lift,v+Math.sin(a)*d-lift,n*(.052-step*.0062)*(.7+r()*.6),ink[step],.55+step*.08)
    }
  }
  if(kind===7)for(let i=0;i<70;i++){
    const a=r()*6.283,d=n*(.2+r()*.2);x.globalAlpha=.5;x.strokeStyle=ink[2+Math.floor(r()*3)];x.lineWidth=1.5
    x.beginPath();x.moveTo(m+Math.cos(a)*d*.5,m+Math.sin(a)*d*.5);x.lineTo(m+Math.cos(a)*d*1.12,m+Math.sin(a)*d*1.12);x.stroke()
  }
  return halves(c,8)
}
const trees=new Map<number,Paper[]>()
export function treePicture(kind:number,seed:number,px:number){
  const id=kind*variants+seed%variants
  let list=trees.get(id)
  if(!list)trees.set(id,list=tree(kind,seed%variants))
  return fit(list,px)
}
