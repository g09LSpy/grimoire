import type {Shape} from './model.ts'

// Each plate uses a transparent ground, a shadow, a lit face and occasional
// accents. Distances are in a 128-unit square covering four map cells.
type Plate={
  ink:string, shade:string, light:string, accent?:string,
  count:number, turn:number, aspect:number, wash:number, tip:'wet'|'blade'|'grain'|'ripple'|'dry',
  marks:[string,string,string?][]
}
export const natureBrushes:Record<string,Plate>={
  Watercolour:{
    ink:'#729978',shade:'#213c39',light:'#fff8ca',count:0,turn:0,aspect:.87,wash:.23,tip:'wet',marks:[]
  },
  'Wild grass':{
    ink:'#a7af62',shade:'#455831',light:'#f2df89',count:42,turn:17,aspect:.57,wash:.58,tip:'blade',
    marks:[
      ['M-7 0Q-3-1 0 0Q-3-6-5-7Q-1-6 0-3L0-10Q2-7 1-3Q4-8 7-7L2 0L6 1Q1 3-7 0Z',
       'M-5-4Q-2-4 0 0L-1-6L1-1L5-5L1 1L-2 0Z'],
      ['M-4 1Q-3-3-6-5Q-3-5-2-2Q-1-8 3-9Q0-5 0-1Q3-5 6-4L1 1Z',
       'M-6 1L-10-4L-5 0L-4-3L-4 1ZM1 1L7-3L3 1Z']
    ]
  },
  Heather:{
    ink:'#888951',shade:'#383f30',light:'#d6ca75',accent:'#f2a4bb',count:34,turn:22,aspect:.67,wash:.57,tip:'blade',
    marks:[
      ['M-8 0L-2-1L-6-7L-1-3L0-10L2-3L6-8L4-1L8 0Q5 3-8 0Z',
       'M-3 0L-8-4Q-3-4-3 0M0-1L-2-7L1-4L3-6L1 0ZM4 0L7-5L6 0Z',
       'M-5-6l-2-2 2-1 2 2ZM0-11l1-2 2 2-2 3ZM4-7l3-3 1 3-2 2Z'],
      ['M-4 0L-8-6L-2-3L3-7L2-1L8-4L4 1Z','M-2 0L-3-8L0-3L6-7L1 0Z',
       'M-5-6l1-3 3 1-1 3ZM2-5l2-4 2 1-1 3ZM7-3l1-2 2 1-1 2Z']
    ]
  },
  'Fern bed':{
    ink:'#588456',shade:'#173e30',light:'#b8cc72',count:36,turn:175,aspect:.87,wash:.64,tip:'blade',
    marks:[
      ['M-1 6Q-8 4-9 0L-4 1L-8-4L-4-3L-6-8L-3-7L-3-13Q0-12 1-8L5-10L3-5L8-6L5 0L10 0Q5 6-1 6Z',
       'M-1 6Q1-1-2-10L1-4L5-6L1-2V1L7-1L1 3L0 6ZM-1 2L-6-1L-1 0ZM-1-2L-5-6L-1-4Z'],
      ['M0 5Q-8-2-6-12L0-5Q2-10 9-12L5-4L11-5Q10 1 0 5Z',
       'M0 5Q2-4 7-9L5-3L9-4L5 0L7-1L3 4ZM0 2L-5-9L0-2Z']
    ]
  },
  'Pine litter':{
    ink:'#706447',shade:'#302e21',light:'#d6ae6c',accent:'#a6b764',count:48,turn:180,aspect:.65,wash:.59,tip:'dry',
    marks:[
      ['M-6 5L-1-3L-9-2L1-5L7-9L1-3ZM0 3L10 5L3 5Z',
       'M-5 4L5-5L-4 5ZM-8-2L1-4L-6-1ZM-2 0L6 7L4 7Z'],
      ['M-8 1L-2-5L-4 0L1-10L0-2L9-6L2 1L3 4L-1 2L-5 7L-4 2Z',
       'M-2 1L-1-8L0 0L7-5L1 2ZM-3 2L-10 6L-4 1Z','M3 2Q5-1 9-1Q8 3 3 2Z']
    ]
  },
  Scree:{
    ink:'#a49680',shade:'#433b33',light:'#f0dfb7',accent:'#786351',count:50,turn:28,aspect:.53,wash:.56,tip:'grain',
    marks:[
      ['M-7 1L-4-4L0-6L5-4L8 1L4 4L-4 3Z','M-7 1L-4-4L0-6L4-4L0-3L-1 0Z','M-1 0L0-3L4-4L5 0Z'],
      ['M-5 0L0-6L4-2L6 1L1 3L-6 2ZM6 3L9 1L10 4Z','M-5 0L0-6L0-1ZM7 3L9 1L9 3Z'],
      ['M-5 1L2-3L5-2L2 2ZM-7-2L-7-5L-3-4ZM4 4L7 2L8 5Z','M-5 1L2-3L0 0ZM-7-3L-7-5L-4-4Z']
    ]
  },
  'Sand drift':{
    ink:'#ddb46f',shade:'#97522f',light:'#fff1b7',count:19,turn:12,aspect:.28,wash:.51,tip:'grain',
    marks:[
      ['M-17 2Q-5 0 2-6Q4-2 18 2L9 2L1-1L-5 1Z','M-18 2Q-4-2 2-6Q-4 2-18 2M0 2Q5 0 12 4Z'],
      ['M-13 0Q-6-4 0-1T15 0Q8 5-1 1Q-5-2-13 0Z','M-12 2Q-4 0 0 3Q-6 1-12 2M0-1Q8 1 14-1Q11 2 0-1']
    ]
  },
  'Tidal foam':{
    ink:'#e1f4dc',shade:'#236473',light:'#ffffed',accent:'#fffcea',count:32,turn:9,aspect:.24,wash:.17,tip:'ripple',
    marks:[
      ['M-12 1Q-2-5 4 0T15 1Q10 6 3 2T-12 1','M-13 1Q-8 0-5-4Q-1-9 4-3L7-4Q9 0 14-1Q10 3 5 1Q-1-4-13 1',
       'M-9 4Q-5 1 1 3L-4 3ZM-8-5l2-2 1 2-2 1ZM4-6l2-2 1 2-2 1Z'],
      ['M-6 2Q-2-3 8-2L11 1Q1 0-6 2','M-10 2Q-4 0 1-5Q4-7 7-3L11-3Q7 0 3-2L-3 1Z',
       'M-12 0l2-2 2 1-2 2ZM0 4L12 3L4 5Z']
    ]
  },
  Shoals:{
    ink:'#57aaab',shade:'#1a5969',light:'#c6f5d6',count:29,turn:6,aspect:.35,wash:.47,tip:'ripple',
    marks:[
      ['M-13 0Q-2-4 2-1T13 0Q9 4 1 1T-13 0','M-16 0Q-8-5-2-3Q-8-3-16 0M-6 2Q1 0 8 4Q3 3-6 2'],
      ['M-9 2L-3-1L2 1L12 0L1 3Z','M-11 0L-3-3L0-2L9-4L1-1L-5-1ZM0 5L6 3L10 4Z']
    ]
  },
  'Reed bed':{
    ink:'#7a9675',shade:'#354d39',light:'#e5d38c',accent:'#9e592a',count:25,turn:9,aspect:.32,wash:.42,tip:'blade',
    marks:[
      ['M-11 1L-2-1L-7-9L-2-5L-2-13L0-5L2-14L2-4L6-10L3 0L11 1Z','M-5 3L2 2L9 3ZM-2-1L-5-11L0-1L1-9L1 0ZM3-1L8-8L5-1Z',
       'M-3-10l-2-5 2-1 2 6ZM1-12l1-5 2 1-1 4Z'],
      ['M-9 1L-2 0L-5-7L0-2L4-10L2 0L9 1ZM1 4L8 3L6 5Z','M-12-1L-6-3L-3-2ZM-1 1L-2-9L1 0L7-7L2 1Z']
    ]
  },
  Frost:{
    ink:'#c3d9dc',shade:'#53788a',light:'#ffffff',count:19,turn:28,aspect:.75,wash:.58,tip:'grain',
    marks:[
      ['M-12 1L-4 0L0-8L1-1L8-3L4 2L7 7L1 3L-9 7L-5 3Z',
       'M-12 1L-1 1L-8-6L0-1L1-12L2-2L10-6L3 0L9 1L2 2L4 7L0 2L-9 7L-4 2Z'],
      ['M-9-6L-1-2L-3 5L3 0L11 2L1-4L2-9L0-5Z','M-10-5L-2-1L-5 8L2 0L11 3L1-2L4-7L0-3Z']
    ]
  },
  'Dry ink':{
    ink:'#70523e',shade:'#251e19',light:'#f7e7b5',count:50,turn:8,aspect:.17,wash:.22,tip:'dry',
    marks:[
      ['M-12 1L-3-1L11-2L2 0ZM-4 3L12 2L0 4Z','M-10 0L-3-3L3-2Z'],
      ['M-10 1L-4-1L8-2L1 0ZM6 1L13 0L10 2Z','M-12 2L-2 1L-7 3Z']
    ]
  }
}

function random(key:string){
  let state=2191
  for(const c of key)state=Math.imul(state,31)+c.charCodeAt(0)
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
}
const round=(v:number)=>Math.round(v*1000)/1000
const tiles=new Map<string,string>()
export function naturePlate(key:string,id:string){
  if(!tiles.has(key))tiles.set(key,makePlate(key))
  return tiles.get(key)!.replaceAll('@',id)
}

function makePlate(key:string){
  const {shade,light,accent,count,marks,turn,aspect}=natureBrushes[key]
  const rand=random(key),n=(v:number)=>Math.floor(rand()*v)
  const paths=(d:string,fill:string,alpha:number)=>`<path d="${d}" fill="${fill}" opacity="${alpha}"/>`
  // Repeat only fragments crossing a border, including the opposite corner.
  const wrap=(v:number,r:number)=>v<r?[v,v+128]:v>128-r?[v,v-128]:[v]
  function scatter(x:number,y:number,r:number,h:number,mark:(x:number,y:number)=>string){
    return wrap(x,r).flatMap(a=>wrap(y,h).map(b=>mark(a,b))).join('')
  }
  // Vary pigment concentration at three scales, keeping the title ink
  // visible through the translucent shapes. The first wash also anchors
  // the palette when the brush is used to paint a gradient.
  let art=''
  for(let i=0;i<6;i++){
    const r=[32,29,14,12,2,2][i],h=Math.max(2,Math.round(r*aspect))
    let d=''
    for(let j=0;j<[6,6,12,12,52,48][i];j++){
      const x=n(128),y=n(128)
      const a=1+n(r),b=1+n(h)
      d+=scatter(x,y,a,b,(u,v)=>`M${u-a} ${v}q${n(a*2)} ${-b*2} ${2*a} 0q${-n(a*2)} ${b*2} ${-a*2} 0Z`)
    }
    art+=paths(d,i%2?light:shade,[.12,.15,.13,.19,.28,.46][i])
  }
  if(!marks.length)return art
  art+='<defs>'+marks.map(([dark,lit,spot],i)=>
    `<g id="@-${i}">`+paths(dark,shade,.79)+paths(lit,light,.8)+(spot&&accent?paths(spot,accent,1):'')+'</g>').join('')+'</defs>'
  for(let j=0;j<count;j++){
    const x=n(128),y=n(128),scale=round(.55+rand()*.65),angle=n(turn*2)-turn,i=n(marks.length)
    const r=19*scale,h=turn<14&&aspect<.3?r*.6:r
    art+=scatter(x,y,r,h,(u,v)=>`<use href="#@-${i}" transform="translate(${u} ${v}) rotate(${angle}) scale(${scale})"/>`)
  }
  return art
}

// Broad pigment bands soften the edge without blurring the pen details.
// The fringe is sampled at intervals of brush diameter, independent of the
// number of pointer events, viewport, canvas tiles or export resolution.
export function natureStroke(s:Shape,ink:string,stroke:(color:string,width:number)=>string){
  const {tip}=natureBrushes[s.texture!]
  const wet=tip==='wet',dry=tip==='dry',width=s.weight??1
  const softness=1-(s.hardness??1)
  const spread=Math.min(.94,(wet?.66:dry?.49:.35)+softness*.44)
  const bands=wet?8:dry?3:5
  let art=''
  for(let j=0;j<bands;j++){
    const f=j/(bands-1)
    const alpha=(.15+.85*f)*(1-softness*.28)*(wet?.48:.76)
    art+=`<g opacity="${round(alpha)}">`+stroke(ink,round(width*(1-f*spread)))+'</g>'
  }
  if(s.square)return art
  const rand=random(s.id),points=s.points
  const lengths=[0]
  for(let i=1;i<points.length;i++){
    lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]))
  }
  const length=lengths.at(-1)!
  const count=Math.min(240,Math.ceil((length/width+1)*(wet?15:24)))
  let index=1,d=''
  for(let i=0;i<count;i++){
    const distance=length*i/count
    while(index<lengths.length-1&&distance>lengths[index])index++
    let [x,y]=points[index-1],angle=rand()*Math.PI*2
    if(length){
      const dx=points[index][0]-x,dy=points[index][1]-y
      const t=(distance-lengths[index-1])/(lengths[index]-lengths[index-1]||1)
      x+=dx*t;y+=dy*t
      angle=Math.atan2(dy,dx)+(rand()>.5?1:-1)*Math.PI/2+(rand()-.5)*.8
    }
    const size=width*(.02+rand()*.055)*(wet?1.8:1)
    const r=width*(.27+rand()*.21)
    x+=Math.cos(angle)*r;y+=Math.sin(angle)*r
    const pt=(a:number,b:number)=>round(x+size*a)+' '+round(y+size*b)
    if(tip==='blade')d+='M'+pt(0,0)+'Q'+pt(-.9,-1.2)+' '+pt(-1.5,-1.6)+'L'+pt(0,-.8)+' '+pt(1,-2.4)+' '+pt(.6,0)+'Z'
    else if(tip==='grain')d+='M'+pt(-.8,0)+'L'+pt(-.4,-.6)+' '+pt(.8,-.4)+' '+pt(.5,.4)+' '+pt(-.6,.5)+'Z'
    else{
      const h=wet?1:dry?.16:.36,w=wet?1:2.6
      d+='M'+pt(-w,0)+'Q'+pt(-.2,-h*2)+' '+pt(w,0)+'Q'+pt(.6,h*2)+' '+pt(-w,0)+'Z'
    }
  }
  return art+`<path fill="${ink}" opacity="${wet?.46:.84}" d="${d}"/>`
}
