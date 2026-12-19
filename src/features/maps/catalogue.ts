// Original engravings, version 1. The ID is the permanent drawing seed. Adding
// families or increasing counts never changes existing maps or a saved favourite.
export const catalogueVersion=1
const families:Record<string,string[]>={
  Forests:['fir','cedar','oak','birch'],
  Mountains:['peak','ridge','mesa','crag'],
  Architecture:['hall','keep','cottage','mill']
}
const keywords:Record<string,string>={
  fir:'pine evergreen snow taiga',cedar:'conifer alpine pine',oak:'deciduous woodland broadleaf',
  birch:'deciduous grove autumn',peak:'alpine snow summit',ridge:'range alpine stone',
  mesa:'desert canyon plateau',crag:'cliff rock volcanic',hall:'town inn manor',
  keep:'castle fort tower',cottage:'house village hut',mill:'windmill farm village'
}
const shared:Record<string,string>={Forests:'tree forest',Mountains:'mountain hill',Architecture:'building town'}
export const catalogue=Object.entries(families).flatMap(([category,types])=>types.flatMap(family=>
  Array.from({length:48},(_,index)=>{
    const number=String(index+1).padStart(2,'0')
    return {id:family+'-'+number,name:family[0].toUpperCase()+family.slice(1)+' '+number,category,family,index,
      version:catalogueVersion,anchor:[.5,.5],size:1,shadow:{dx:.09,dy:.12,blur:.065},
      tint:true,variants:48,styles:['classic','parchment','watercolour'],
      biomes:family==='mesa'?['desert','badlands']:category==='Architecture'?['settlement']:keywords[family].split(' '),
      tags:[family,...shared[category].split(' '),...keywords[family].split(' ')]}
  })))
const lookup=new Map(catalogue.map(item=>[item.id,item]))
const path=(fill:string,d:string,stroke='')=>`<path fill="${fill}" d="${d}"${stroke?' stroke="'+stroke+'"':''}/>`
const line=(d:string,c='')=>path('none',d,c)
const box=(x:number,y:number,w:number,h:number,c:string)=>path(c,`M${x} ${y}h${w}v${h}h-${w}Z`)
const paper='#f3e7c9',wood='#75452c',gold='#ecb759',ink='#38291e'

// Draw a single motif lazily. All coordinates use a 32 unit square.
export function engraving(id:string):string{
  const record=lookup.get(id)
  if(!record)return ''
  const {category,family:f,index:i}=record
  let seed=2166136261
  for(const ch of id)seed=Math.imul(seed^ch.charCodeAt(0),16777619)
  const rnd=(n:number)=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*n)
  const repeat=(n:number,fn:(j:number)=>string)=>Array.from({length:n},(_,j)=>fn(j)).join('')
  let art=''
  if(category==='Forests'){
    const fir=f==='fir',birch=f==='birch',evergreen=fir||f==='cedar'
    const trunk=birch?paper:wood,lean=rnd(5)-2
    const light=(evergreen?['#7e934f','#618575','#7a9c5e','#709291']:['#a3ae57','#7e934f','#d39a45','#b76435'])[i%4]
    art=path(trunk,`M-4 14L${lean-1} -5h2L3 14Z`)+line('M-6 14H6')
    if(evergreen){
      const levels=3+i%3,base=6+rnd(4),wide=(fir?8:11)+rnd(3)
      for(let j=levels;j>0;j--){
        const x=lean+rnd(3)-1,y=Math.round(-8+(base+8)*j/levels)
        const w=Math.round(wide*(.3+.7*j/levels)),tip=j===1?-15:y-10-rnd(3)
        art+=path(j%2?'#31533d':'#517552',`M${x} ${tip}L${-w} ${y-1}l4 -1 -2 3 6 -1 3 2 3 -2 4 1 -2 -3L${w} ${y}Z`)
        art+=path(light,`M${x} ${tip+2}L${-w+3} ${y-2}l4 -1 1 1Z`,'none')
      }
      if(i%4===3)art+=line(`M${lean-4} -8l3 -4 3 3M-6 2l3 -3 2 1`,paper)
    }else{
      const count=birch?5:7+rnd(3),spread=birch?4:8
      art+=line('M0 10L-6 3M0 7L6 0')
      for(let j=0;j<count;j++){
        const a=j*2*Math.PI/count,x=Math.round(Math.cos(a)*spread)+rnd(3)-1
        const y=Math.round(Math.sin(a)*7)-3,r=(birch?3:4)+rnd(2)
        art+=`<circle cx="${x}" cy="${y}" r="${r}" fill="${y>-2?'#456140':light}"/>`
      }
      art+=path(light,`M-5 1Q-9 -7 ${lean} -10Q9 -9 5 1Q1 6 -5 1Z`,'none')
      art+=line('M-4 -4q1 -4 4 -3M1 -3q2 -2 3 0M-2 0h2','#ecd991')
      if(birch)art+=line('M-1 9h2M0 12h2')
    }
  }else if(category==='Mountains'){
    const mesa=f==='mesa',snow=f==='peak'||f==='ridge'
    const lit=mesa?'#e1a161':snow?'#d4c09c':'#acaa99',shade=mesa?'#9b4e35':snow?'#937254':'#656470'
    const peak=(x:number,y:number,w:number,b:number)=>{
      const l=x-w,r=x+w,j=x+rnd(5)-2,m=Math.floor((b+y)/2)
      const ledge=mesa?Math.floor(w*.56):0
      let a=path(lit,`M${l} ${b}L${l+3} ${m+2}l2 -1L${x-ledge} ${y}H${x+ledge}L${r-3} ${m}l-1 2L${r} ${b}Z`)
      a+=path(shade,`M${x+ledge} ${y}L${j} ${m}l3 3 -2 1L${x+3} ${b}H${r}L${r-4} ${m+2}l1 -2Z`)
      if(snow)a+=path(paper,`M${x} ${y}L${x-4} ${y+7}l3 -2 2 3 1 -3 2 1Z`)
      return a+line(`M${l+3} ${b-2}l3 -5m0 4 2 -4M${r-3} ${b-2}l-2 -3`)+
        (mesa?line(`M${x-ledge} ${y+3}h${2*ledge}M${l+5} ${m+3}h${w-4}`,paper):'')
    }
    if(f==='ridge'||i%3===0)art+=peak(-8,-4-rnd(7),7,9)+peak(8,-5-rnd(7),7,9)
    const x=rnd(7)-3
    art+=peak(x,-14+rnd(6),9+rnd(4),11)
    art+=line('M-12 13h7M-2 14h5M7 13h6')
    art+=line(`M${x+i%8-4} 10l${Math.floor(i/8)-3} -3`,'#614938')
  }else{
    const keep=f==='keep',mill=f==='mill',hall=f==='hall'
    const w=hall?12:mill?6:8+rnd(3),top=keep?-10+rnd(4):mill?-6:-2-rnd(4)
    const wall=[paper,'#c89e70','#d4c5ac','#e9bf88'][i%4]
    art+=box(-w,top,w*2,13-top,wall)+box(w-3,top,3,13-top,'#a18265')
    const d=rnd(5)-2
    art+=path(wood,`M${d-2} 13V7q2 -5 4 0v6Z`)+line('M-14 13H14')
    if(!mill){
      art+=repeat(2,j=>box(j?w-5:-w+2,top+3,2,3,ink))
      // Stagger the masonry on both sides of the doorway.
      art+=line(`M${-w+1} ${4+i%8}h3M${w-4} ${5+Math.floor(i/8)}h3`,'#8e6040')
    }
    if(keep){
      art+=box(-w-1,top-1,2*w+2,3,'#b39870')
      art+=repeat(4,j=>box(Math.round(-w+j*(2*w-3)/3),top-4,3,4,wall))
      art+=line('M-7 8h3M3 3h4M-6 4h2M5 10h3')
      if(i%2)art+=path('currentColor','M-2 -4h4V2L0 4 -2 2Z')
    }else{
      const apex=top-6-rnd(3),flat=hall?7:mill?0:rnd(4)
      if(!mill)art+=box(-w+1,apex-1,3,7,wood)
      art+=path('currentColor',`M${-w-2} ${top}L${-flat} ${apex}H${flat}L${w+2} ${top}Z`)
      art+=line(`M${-w+2} ${top-2}h${2*w-4}`,gold)
      if(mill)art+=`<g transform="translate(0 -2) rotate(${(i*17)%90})">`+
        repeat(4,j=>`<path transform="rotate(${90*j})" fill="${paper}" d="M0 0V-12H4V-5H0Z"/>`)+
        `<circle r="2" fill="${gold}"/></g>`
      else art+=line(`M${-w+1} ${top+1}H${w}M${-w+1} 12l4 -5M${w-2} 12l-3 -5`)
    }
  }
  return `<g transform="scale(.03125)" fill="none" stroke="${ink}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round">${art}</g>`
}
