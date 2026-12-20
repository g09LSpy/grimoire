// Original drawings in a 100 × 100 atelier. All user-facing glyphs are
// centred in the same one-cell footprint as legacy stamps and their proxies.
export const editions=['world','regional','illustrated','ink','village','natural']
const path=(fill:string,d:string,stroke='none',weight=1)=>
  '<path fill="'+fill+'" d="'+d+'" stroke="'+stroke+'" stroke-width="'+weight+'"/>'
const line=(d:string,c:string,w=1)=>path('none',d,c,w)
const many=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const place=(x:number,y:number,k:number,art:string)=>'<g transform="translate('+x+' '+y+') scale('+k+')">'+art+'</g>'

function peak(ink:string,snow:boolean,pen:boolean,volcano:boolean){
  const light=pen?'#f8eaca':'#dbbb82',shadow=pen?'#dac9a6':'#696467'
  const crest=volcano?'M-10-30L-2-26 8-29':'M-4-43L4-30 9-27'
  const ridge=' 16-10 21-7 29 9 35 13 47 33 33 30 25 36 9 32 0 38-15 33-24 36-32 31-46 34-32 14-29 5-18-9-15-21Z'
  let a=path(light,crest+ridge,ink,2)
  a+=path(shadow,'M-3-31L4-26 10-23 15-9 20-6 28 10 34 14 45 32 21 24 24 32 8 25 1 36-4 23-10 27-4 13-7 11 1-3-3-14 1-18Z')
  a+=path(pen?'#ead9b9':'#ac8461','M-43 32-27 4-16-9-22 8-21 7-28 25-16 16-19 25-13 22-4 2-4 12-10 27-23 34-30 30Z')
  if(snow)a+=path('#fff8e4','M-4-42L5-29 9-26 15-11 20-6 9-13 13 0 3-12 1-8-4-19-9-13-8-20-15-11-12-24Z',ink,1)
  if(volcano)a+=path('#e36129','M-11-29L-3-25 8-29 16-11 21-5 9-10 11 2 3-8-3-17-12 8-8-14-17-6Z',ink,1)
    +line('M-3-33C-17-36 1-38-9-46M3-34C-2-40 24-37 12-46',ink,2)
  a+=line('M-39 26L-25 8-25 15-14 3-10-9M-34 30L-28 24M-28 29L-20 21M-17 30L-9 18M-10 32L-5 29M-3 17L4 5 6 8 10-1M15 10L20 13 18 2 32 21M-49 37L-30 35M-20 39L-10 38M17 39L27 36M34 35L46 37',ink,1.35)
  a+=line(many(10,i=>'M'+(1+2*i)+' '+(-9+i*3)+'l'+(3+i*.7)+' '+(10+i%3*2)),ink,1.15)
  return a+line('M-38 26L-22 4M-31 13L-23 3M-14 18L-6 3M-35 22L-27 12M-19 10L-17 5M-22 25L-20 23','#fff4cb',2.4)
}

function conifer(ink:string,pen:boolean,snow:boolean){
  let a=path('#85522d','M-8 43L-3 31-1-29H2L4 34 10 43Z',ink,2)
  for(let i=0;i<5;i++){
    const w=34-i*5,y=6-i*12
    a+=place(0,y,w/34,
      path(pen?'#eedeba':'#234935','M0-24Q-6-6-29 6L-19 4-35 17-22 16-29 22-13 18-15 22-6 19-1 24 4 20 15 23 11 18 32 22 22 15 36 17 20 5 26 6Q8-4 0-24Z',ink,2)
      +path(pen?'#fbf2d5':'#639152','M0-23Q-6-7-24 4L-15 2-31 16-18 12-20 16-12 12-14 17-6 14 0 18-2 9 6 13 1 4Z')
      +line('M-16 10L-8 3M-8 12L-3 8M4 5L15 15M9 5L20 14M18 10L26 15',ink,1.35)
      +line('M-22 6L-12 1-16 5-4-2M-8 8L-5 4',snow?'#fffaf0':pen?'#c3a979':'#adc76c',snow?5:2))
  }
  return a
}

function canopy(ink:string,pen:boolean,overhead:boolean,autumn=false){
  const sun=pen?'#f8edd3':autumn?'#f4cb65':'#bad064'
  const leaf=pen?'#ebd4a9':autumn?'#bf6840':'#658d40',dark=pen?'#cdb78b':'#2c5135'
  const bark=path('#95623f','M-17 41Q-4 40-5 22L-21 4-3 14 1-17 5 14 24 1 6 24Q4 37 15 42L3 40 1 46-3 39Z',ink,2)
    +line('M-8 39L-2 32-3 19M-1 30L2 17 10 12',ink,1.5)
  const crown='M-17 2Q-22-9-13-10Q-13-18-6-16Q2-21 7-14Q17-17 16-8Q24-4 16 6Q18 14 10 12Q8 19 1 15Q-11 20-11 11Q-19 14-17 2Z'
  const tuft=(x:number,y:number,k:number,c:string)=>place(x,y,k,path(c,crown,ink,1.6)+
    path(c===dark?leaf:sun,'M-16 2Q-20-9-11-8Q-12-17-5-14Q2-19 8-11L1-10 4-7Q-5-10-5-3L-10-3-12 4Z')+
    line('M-9-5Q-4-11 1-6M3 9Q8 8 8 4Q13 5 14-1M-5 7L-2 5',ink,1.1))
  const tree=tuft(3,-21,1.24,leaf)+tuft(-24,-8,1.04,leaf)+tuft(22,-6,1.18,dark)+
    tuft(8,9,1,dark)+tuft(-13,6,.93,leaf)+tuft(2,-9,1.07,leaf)+tuft(-10,-19,.72,sun)
  return overhead?place(0,9,1,tree)+tuft(-7,1,.95,leaf):bark+tree
}

function tower(ink:string,wall:string,steeple:boolean){
  return path(wall,'M-19 40L-16-10H16L19 40Z',ink,2)+
    path('#927153','M6-9L14-9 18 39 5 39Z')+
    (steeple?path('currentColor','M-21-9L0-44 21-9Z',ink,2)+line('M-15-12L0-39-5-13','#e5ab62',2):
    path(wall,'M-20-22H-12V-15H-5V-22H4V-15H12V-22H20V-9L16-6H-16L-20-9Z',ink,2))+
    path(ink,'M-10 10V-2H-6V10ZM1 10V-2H5V10ZM-6 39V26Q0 14 6 26V39Z')+
    line('M-18-8H17M-17-5H17M-14 12H-4M-9 14V18H-15M-14 33H-9M9 31H18M8 16H13V19H17',ink,1.5)
}

function manor(ink:string,wall:string,overhead:boolean){
  if(overhead)return path('#543c29','M-39-31H39V28H8V40H-30V28H-40Z',ink,2)+
    path('currentColor','M-42-34H42V23H9V37H-33V23H-42Z',ink,2)+
    path('#451e1b','M-40 22L-19-5H19L40 22H9V37H-11V-3L-33 22Z')+
    line(many(5,i=>'M-'+(39-4*i)+' '+(19-5*i)+'H'+(39-4*i)),'#996247',1.8)+
    line('M-41-33L-19-5H19L41-33M-41 22L-19-5M40 22L19-5M-32 22L-11 0 9 22M-11 0V37','#dda557',3)+
    path('#b99b80','M20-17H30V-8H20Z',ink,2)
  return path(wall,'M-38 34V-11H34V34Z',ink,2)+path('#947454','M-1 34V-7H33V34Z')+
    path('#957255','M17-21V-40H26V-16Z',ink,2)+path('currentColor','M-44-7L-19-37 24-35 42-7Z',ink,2)+
    line('M-17-32L-2-10M-9-32L5-10M-1-32L13-10M7-32L21-10M15-32L29-10M23-32L36-10','#efb475',1)+
    path(wall,'M-39-6L-19-34 0-6V34H-39Z',ink,2)+
    line('M-42-4L-19-36 3-4M-18-31V4M-38-6H0M-37 4H32M-36 30L-26 6M-27 31L-36 5M3 30L16 6M5 6L16 30M19 30L30 7M-2-6V32M-41 35H39',ink,3)+
    path(ink,'M-23 34V15Q-17 5-10 15V34ZM-27-9V-17H-22V-9ZM-15-9V-17H-10V-9ZM5-3H12V3H5ZM19-3H26V3H19Z')
}

function dhow(ink:string,wall:string){
  return line('M-42 31Q-34 34-28 31T-15 31M-23 37Q-15 40-6 37T10 37M17 33Q26 36 42 32',ink,1.3)+
    path('#783b20','M-43 11L-28 14 29 15 46 7 28 28-23 28-30 20Z',ink,2.4)+
    line('M-34 18L-21 22H23L37 16M-27 21L-20 25H25L32 21','#e7bb67',1.8)+
    line('M-5 15V-43M14 14V-22M-34 12L-5-38 39 12M-27-23L14-34',ink,2)+
    path(wall,'M-27-23L14-34Q-3-15 13 6L-25 10Q-35-6-27-23Z',ink,2)+
    path('currentColor','M-25-23L-19-24Q-27-4-18 9L-23 9Q-32-3-25-23ZM-14-26L-8-28Q-18-9-7 8L-13 9Q-23-8-14-26ZM-2-29L5-31Q-9-12 3 6L-3 7Q-15-8-2-29Z')+
    path(wall,'M15-22L37 9H15Q22-6 15-22Z',ink,1.7)+
    path('currentColor','M-5-43Q-16-48-28-40L-16-39-22-35-5-38Z',ink,1.2)
}

function fan(ink:string,pen:boolean){
  return path('#936948','M-11 42Q3 9-5-12L0-16Q14 15 1 43Z',ink,2)+
    line('M-5 36L2 38M-3 29L4 31M0 22L5 23M1 14L5 15M2 7L4 8M-5 39Q-20 30-28 38M0 39Q13 24 26 33',ink,1.65)+
    many(7,i=>'<g transform="translate(-2 -15) rotate('+(-150+i*49)+')">'+
      path(pen?'#eedeba':i%2?'#235742':'#528234','M0 0Q-5-24 19-28L15-20 19-22 14-14 3-10 8-8Z',ink,1.55)+
      line('M1-3Q5-18 15-24',pen?ink:'#bedc75',1.35)+'</g>')
}

function span(ink:string){
  return path('#9a693c','M-48-21H48V21H-48Z',ink,2)+
    many(13,i=>path(i%3?'#e4b46c':'#d7a65c','M'+(7*i-45)+'-18h7v36h-7Z',ink,1.4))+
    line('M-48-17H48M-48 18H48',ink,4)+
    line('M-48-18H48M-48 17H48','#c88954',1.8)+
    many(6,i=>'<circle r="4" cx="'+(-41+i%3*41)+'" cy="'+(i<3?-17:17)+'" stroke="'+ink+'" stroke-width="2" fill="#dfa76c"/>')
}

function bastion(ink:string,wall:string){
  return path(wall,'M-36-36H36V36H8V24H24V-23H-24V24H-7V36H-36Z',ink,2)+
    line('M-29 31V-29H28V31M-12 31H12',ink,1.6)+
    many(4,i=>place(i%2?-30:30,i<2?-30:30,1,
      path('currentColor','M-14-14H14V14H-14Z',ink,2)+path('#4D2920','M14-14L0 0-14 14H14Z')+
      line('M-14-14L14 14M14-14L-14 14','#db9a56',1.2)))+
    path('#815634','M-8 22H8V45H-8Z',ink,2)+line('M-8 26H8M-8 30H8M-8 34H8M-8 38H8M-8 42H8',ink,1)
}

export function printGlyph(kind:string,style:string){
  const pen=style==='ink',overhead=style==='natural'||style==='village'
  const ink=pen?'#422c21':style==='world'?'#3f3021':'#313129',wall=pen?'#f7ebd1':'#f1d295'
  const evergreen=()=>conifer(ink,pen,style==='world')
  const deciduous=()=>canopy(ink,pen,overhead,kind==='orchard')
  const fort=()=>tower(ink,wall,true),house=()=>manor(ink,wall,overhead)
  const summit=()=>peak(ink,kind!=='crag',pen,kind==='volcano')
  let art=''
  switch(kind){
    case 'palm':art=fan(ink,pen);break
    case 'ship':art=dhow(ink,wall);break
    case 'bridge':art=span(ink);break
    case 'volcano':case 'crag':case 'peak':art=summit();break
    case 'ridge':case 'mountain':
      art=style==='regional'||kind==='ridge'?place(-23,4,.54,summit())+place(22,9,.56,summit())+place(0,-3,.89,summit()):summit();break
    case 'pine':case 'fir':art=overhead?many(7,i=>'<g transform="rotate('+i*51+')">'+place(0,-16,.62,evergreen())+'</g>'):evergreen();break
    case 'tree':case 'oak':case 'orchard':art=deciduous();break
    case 'forest':art=place(0,-21,.6,evergreen())+place(-20,11,.59,deciduous())+place(19,13,.67,evergreen());break
    case 'castle':case 'keep':art=overhead?bastion(ink,wall):place(0,-7,.92,fort())+place(-26,12,.72,tower(ink,wall,false))+place(26,12,.72,fort())+
      path(wall,'M-23 40V8H-16V15H-7V8H6V15H15V8H23V40Z',ink,2)+path(ink,'M-9 40V29Q0 16 9 29V40Z');break
    case 'tower':art=fort();break
    case 'city':art=place(-17,-14,.56,fort())+place(10,-10,.78,fort())+place(-20,18,.61,house())+place(21,19,.58,house());break
    case 'cottage':case 'house':case 'roof':case 'hall':art=house();break
    default:return ''
  }
  const shade=kind==='ship'||kind==='bridge'?'':pen||style==='world'?line('M-36 39L-9 38M0 42L28 40M19 36L41 37',ink,1.5):
    '<ellipse cx="4" cy="'+(overhead?9:35)+'" rx="39" ry="'+(overhead?35:7)+'" fill="#241b13" opacity=".24"/>'
  return '<g transform="scale(.01)" stroke-linejoin="round" stroke-linecap="round">'+shade+art+'</g>'
}
