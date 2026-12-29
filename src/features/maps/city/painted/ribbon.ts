// A name on a small paper ribbon. It is drawn over the painted town, so that it can keep its size at every zoom.
export type Ribbon={text:string,
  /** The middle of the ribbon and the height of its letters, in pixels. */
  x:number,y:number,size:number,font?:string,spacing?:number,
  /** Without folded ends it is a plain card. */
  tails?:boolean}
const ink='#3e2616'

/** Draws the ribbon and gives back the box it fills: left, top, width and height. */
export function drawRibbon(g:CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D,{text,x,y,size:s,font='"Fell SC",Fell,serif',spacing=s*.06,tails=true}:Ribbon):[number,number,number,number]{
  g.save();g.font=`${s}px ${font}`;g.textBaseline='alphabetic';g.textAlign='left';g.lineJoin='miter'
  const letters=[...text],width=letters.reduce((sum,c)=>sum+g.measureText(c).width+spacing,-spacing),w=width+s*2,h=s*1.75,l=x-w/2,t=y-h/2,fine=Math.max(1,s*.045)
  const shape=(points:number[][],fill:string,line:number)=>{g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.fillStyle=fill;g.fill();g.shadowColor='transparent';g.strokeStyle=ink;g.lineWidth=line;g.stroke()}
  const shadow=()=>{g.shadowColor='rgba(20,12,10,.55)';g.shadowBlur=s*.18;g.shadowOffsetX=s*.07;g.shadowOffsetY=s*.12}
  if(tails)for(const [edge,d] of [[l,-1],[l+w,1]]){shadow();shape([[edge-d*s*.6,t+h*.22],[edge+d*s*.75,t+h*.22],[edge+d*s*.42,t+h*.7],[edge+d*s*.75,t+h*1.18],[edge-d*s*.6,t+h*1.18]],'#c4aa7e',fine)}
  shadow();shape([[l,t],[l+w,t],[l+w,t+h],[l,t+h]],'#ecdcb8',fine*1.15)
  const inset=s*.1;g.strokeStyle='#967046';g.lineWidth=fine*.5;g.strokeRect(l+inset,t+inset,w-inset*2,h-inset*2)
  g.fillStyle=ink;const cap=g.measureText('T').actualBoundingBoxAscent;let at=x-width/2;for(const c of letters){g.fillText(c,at,y+cap/2);at+=g.measureText(c).width+spacing}
  g.restore();const out=tails?s*.75:0;return [l-out,t,w+out*2,h*(tails?1.18:1)]
}
