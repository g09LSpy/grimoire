import {illustration} from './artwork.ts'
import type {Desk} from './context.ts'
import {drawDraft} from './plot.ts'

const areaTools=['Forests','Mountains','raiseLand','lowerLand']

// Draws what the next click will place, only when something about it changed.
export function cursorPainter(desk:Desk){
  const {c,cursor,field,svg}=desk
  let shown='',shownImage=''
  return ()=>{
    drawDraft(desk)
    const ev=desk.hover,kind=c.tool.value
    if(!c.busy())c.cue(kind==='select'&&ev&&!ev.buttons&&!ev.shiftKey&&!ev.altKey&&!desk.drag&&!desk.holdSpace?ev:undefined)
    if(!ev||desk.drag||desk.holdSpace||ev.altKey||!svg.isConnected||kind==='pan'||kind==='nodes'){
      cursor.style.display='none';return
    }
    const stamp=c.stamp(kind),brush=c.brush()||areaTools.includes(kind)
    const snap=!brush&&!ev.ctrlKey&&(field('snap').checked&&(!stamp||c.chart().grid)||field('magnet').checked)
    if(stamp&&svg.querySelector('#trace')||!stamp&&!brush&&(!snap||kind==='select')){
      cursor.style.display='none';return
    }
    const [x,y]=c.point(ev),size=c.pen()*Math.min(30,Math.max(.1,+field('diameter').value))
    const angle=+field('rotation').value,opacity=+field('alpha').value/100,px=desk.px()
    cursor.style.display='';cursor.setAttribute('transform','translate('+x+' '+y+')')
    const band=stamp&&field('placement').value==='Brush'?Math.max(.1,Math.min(5,+field('spread').value)):0
    const ink=field('ink').value,square=field('squareBrush').checked
    const key=[kind,c.asset(),size,angle,opacity,snap,px,ink,square,band].join('/')
    if(shown===key&&shownImage===c.image())return
    shown=key;shownImage=c.image()
    const r=px*8
    let art=snap?'<path d="M-'+r+' 0H'+r+'M0 -'+r+'V'+r+'" fill="none" stroke="#52e1ef" stroke-width="'+px*1.7+'"/>':''
    if(stamp){
      art+='<g color="#b56341" opacity="'+(.25+.6*opacity)+'" transform="rotate('+angle+') scale('+size+')">'+
        illustration(kind,c.asset(),c.image())+'</g>'
      const ring='<circle r="'+size*band+'" fill="none" '
      if(band)art+=ring+'stroke="#382d23" stroke-width="'+px*2.5+'"/>'+ring+'stroke="#fff1d2" stroke-width="'+px*1.25+'"/>'
    }else if(brush){
      const tip=c.brush()&&square?
        `<rect x="${-size/2}" y="${-size/2}" width="${size}" height="${size}" `:'<circle r="'+size/2+'" '
      art+=tip+'fill="'+ink+'" fill-opacity="'+.2*opacity+'" stroke="#2b2220" stroke-width="'+px*3+'"/>'+
        tip+'fill="none" stroke="#fff1d2" stroke-width="'+px*1.5+'"/>'
    }
    cursor.innerHTML=art
  }
}
