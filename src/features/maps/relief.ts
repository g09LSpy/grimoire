// Original regional drawings. The style, key and index identify a permanent plate.
// Local coordinates run from -50 to 50. A common foot lets neighbours overlap.
export const reliefTags:Record<string,string>={
  alpine:'Alpine mountain ridge range peak snowy ice glacier',
  taiga:'Taiga tree pine fir evergreen conifer woodland forest',
  hardwood:'Oak forest tree deciduous green grove woodland',
  granite:'Granite mountain summit rock cliff crag stone range peak',
  foothills:'Foothills hill moor meadow ridge rolling grassland',
  snowpine:'Spruce spruce snow winter tree pine forest',
  spires:'Spires mountain sharp karst pinnacle ridge',
  autumn:'Autumn maple forest deciduous tree orange fall',
  escarpment:'Cliffs rock bluff escarpment plateau ridge',
  rainforest:'Jungle tropical forest tree rainforest',
  volcanoes:'Volcano fire volcanic mountain crater smoke',
  orchard:'Blossom fruit orchard apple tree spring forest',
  dunes:'Dunes sand desert hill wind arid',
  acacia:'Acacia savanna tree dry flat canopy grassland',
  badlands:'Mesas badlands canyon desert sandstone plateau',
  cypresses:'Cypress tree evergreen mediterranean forest',
  fen:'Marsh swamp fen wetland reeds rushes pond',
  deadwood:'Snags haunted bare dead forest tree',
  scree:'Boulders scree rock rubble stone debris',
  palmstrand:'Palms tropical beach island coconut tree',
  coast:'Stacks coastal rock cliff sea shore ocean skerry',
  breakers:'Breakers wave foam water sea ocean surf tide',
  islands:'Islets tropical island lagoon sea ocean',
  coral:'Reef sea coral ocean water shoal',
  fields:'Fields farmland farm crop agriculture village wheat',
  hamlets:'Hamlet village roof settlement town buildings houses',
  watchtowers:'Watchtower tower fortress castle keep settlement',
  ruins:'Ruins broken tower abandoned stone dungeon castle',
  camps:'Camp caravan tents wilderness village',
  beacons:'Beacon lighthouse harbour town shore sea settlement'
}
export const reliefFamilies=Object.keys(reliefTags)
const dark='#3b3028',paper='#fff1c8',pool='#427d83'
const area=(fill:string,d:string,stroke='none',weight=1.6)=>`<path fill="${fill}" stroke="${stroke}" stroke-width="${weight}" d="${d}"/>`
const pen=(d:string,c=dark,w=1.5)=>area('none',d,c,w)
const oval=(x:number,y:number,a:number,b:number,c:string,t=1)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}" opacity="${t}"/>`
const at=(x:number,y:number,k:number,art:string)=>`<g transform="translate(${x} ${y}) scale(${k})">${art}</g>`
const repeat=(n:number,fn:(j:number)=>string)=>Array.from({length:n},(_,j)=>fn(j)).join('')
const library=new Map<string,string>()
export function reliefArt(f:string,i:number){
  const key=f+'-'+i
  if(library.has(key))return library.get(key)!
  let state=7919+i
  for(const c of f)state=Math.imul(state,131)+c.charCodeAt(0)
  const n=(v:number)=>Math.floor(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*v)
  const step=(v:number)=>n(2*v+1)-v
  const strokes=(x:number,y:number,count:number,dx:number,dy:number,length:number,slant:number)=>
    repeat(count,j=>`M${x+dx*j} ${y+dy*j}l${slant} ${length+n(5)}`)
  function peak(){
    const fire=f==='volcanoes',snow=f==='alpine',sharp=f==='spires'
    const a=step(9),y=(fire?-19:-43)+n(10),b=fire?9+n(4):0
    const l=a-b,r=a+b,h=a+step(6),t=step(5)
    const sun=fire?'#ab7662':snow?'#e1c69b':sharp?'#aab0a0':'#d5af80'
    const shade=fire?'#623f42':snow?'#706d70':sharp?'#515e60':'#846758'
    const ridge=`L${h} -9 ${t} -3 ${h+3} 4 ${t-4} 16 ${t} 15 ${t-12} 30`
    const left=`M-46 33l10 -9 5 -11 4 1 ${n(6)} -6L${l-7} ${y+16} ${l-6} ${y+10} ${l} ${y}`
    const right=`L${r} ${y} ${r+6} ${y+14} ${r+9} ${y+13} 28 8 33 11 38 24 47 32`
    let s=area(sun,left+right+' 32 30 35 33 21 32 17 35 1 32 -20 36 -31 31Z',dark,2.1)
    s+=area(shade,`M${r} ${y}`+ridge+' 3 32 16 34 22 31 43 31 30 18 27 9Z')
    s+=area('#503d39',`M${h+3} 5L${t-3} 24 4 18 0 29 14 21 18 27 16 12 22 19 14 0Z`)
    s+=area('#926e53',`M-36 29L-19 8 -20 16 ${h-4} -4 -14 23 -10 19 -15 30 -18 25Z`)
    s+=pen(strokes(-32,26,8,2,-2,3,4)+strokes(8,27,6,3,-1,3,4),'#584536',1.1)
    s+=pen(`M${h} -10l-10 15 -4 1 -11 16M-12 30l6 -9m-19 8 4 -5M21 25l-4 -9M31 25l-7 -12`,paper,1.35)
    if(snow){
      s+=area('#fff6de',`M${a} ${y}L${a-6} ${y+11} ${a-7} ${y+16} -26 10 -16 3 -18 9 ${h} -8 ${h-2} 0 ${h+4} -4 17 7 15 -1 25 6 ${a+9} ${y+13} ${a+6} ${y+14}Z`,dark,1.2)
      s+=area('#96adba',`M${a} ${y+4}L${h} -12 ${h+4} -7 18 0 ${a+7} ${y+16}Z`)
    }else if(fire){
      s+=area('#d74420',`M${l} ${y}l-9 24 11 -13 2 8 6 -12 9 10 -3 -12 12 9 -5 -14Z`)
      s+=pen(`M${l+2} ${y}l1 7 -5 5 -1 5m15 -16 3 7 4 2`,'#ffa32e',3)+oval(a,y,b,3,dark)+oval(a,y+1,b-2,1.6,'#ffa83e')
      s+=repeat(5,j=>oval(a+step(3)+j*(i%2?2:-2),y-6-4*j,3+j*1.6,4+j,'#69575b',.72))
    }else s+=pen(`M${a} ${y}${ridge}M${a+2} ${y+15}l4 12 2 -1 5 10`,dark,1.4)
    return s
  }
  function fir(){
    const ice=f==='snowpine',narrow=f==='cypresses',tilt=step(5)
    const leaf=ice?'#668281':narrow?'#546840':['#3e6650','#40664d','#4e7552','#486c55'][i%4]
    const lit=ice?'#f4f4dc':narrow?'#9daa53':'#aaba6e'
    let s=area('#905739','M-8 39L-3 29 -2 -32 2 -32 4 32 9 39 1 37Z',dark,2)
    const layers=narrow?6:4+i%3
    for(let j=layers-1;j>=0;j--){
      const u=j/(layers-1),x=Math.round((1-u)*tilt),y=Math.round(-44+u*44),w=narrow?8+Math.round(7*Math.sin(u*2.7)):10+Math.round(u*(13+n(9)))
      const a=w-n(4),b=w-n(5),h=19+n(5)+Math.round(u*7)
      const contour=`M0 0 Q-3 9 ${-a} ${h-5}l6 -1 -7 7 11 -3 -2 4 ${a-7} -2 ${b-6} 3 -2 -5 10 3 -6 -6 5 1 Q4 10 0 0Z`
      s+=at(x,y,1,area(leaf,contour,'#28382d',1.9)+area('#192f2c',`M1 6L${b-4} ${h-4} 6 ${h-7} ${b-3} ${h} 0 ${h-2} 4 ${h-8}Z`)+
        area(lit,`M0 3L${-a+4} ${h-5} -5 ${h-9} ${-a+3} ${h-1} -3 ${h-5} -1 ${h-11} 4 ${h-9}Z`)+
        pen(`M-1 8l-3 5M1 ${h-9}l4 4`,ice?'#bdd6d7':'#ced484',1.1))
    }
    return s
  }
  function tree(){
    const flat=f==='acacia',bare=f==='deadwood',tropic=f==='rainforest'
    const [base,mid,lit]=({autumn:['#813519','#ce6327','#ffb549'],orchard:['#984e54','#df9290','#ffe3bd'],
      rainforest:['#244535','#3c7852','#a6c85c'],acacia:['#5c5629','#96983c','#e1bf5a']} as Record<string,string[]>)[f]??['#3b5132','#758d3f','#c4ca67']
    let wood=area('#936747','M-13 39Q-2 34 -4 14L-19 1 -17 -2 -3 8 -1 -19 3 -21 4 11 18 -4 20 -1 5 19Q3 35 14 39L4 37 2 41 -1 36Z',dark,2)+pen('M-3 33L0 28V12','#ebba75',2)
    for(let j=0;j<7;j++){
      const sign=j%2?1:-1,x=(16+n(14))*sign,y=6-5*j
      wood+=pen(`M0 ${y+13}L${x*.6} ${y+4} ${x*.67} ${y-4} ${x} ${y-10-n(6)}M${x*.67} ${y-4}l${sign*step(6)} -10M${x*.6} ${y+4}l${sign*10} -2 ${sign*4} -6`,dark,2.5)
    }
    if(bare)return wood
    const tuft=(x:number,y:number,r:number)=>{
      const lobes='M-14 3Q-19 -5 -11 -7Q-12 -14 -5 -13Q2 -19 7 -12Q17 -12 14 -4Q21 3 13 7Q14 15 5 13Q-3 19 -8 12Q-18 13 -14 3Z'
      return at(x,y,r/16,area(mid,lobes,base,1.8)+area(base,'M-14 4Q-9 9 -6 5Q-4 11 3 6Q10 10 10 1L14 3Q16 13 6 13Q1 19 -8 12Q-16 13 -14 4')+
        area(lit,'M-14 0Q-16 -5 -9 -6Q-10 -13 -4 -11Q2 -17 7 -10L2 -8 4 -5Q-4 -9 -5 -3Q-12 -4 -14 0')+
        pen('M-9 2l3 -2m7 3 3 -3m4 -4 2 2',lit,1.7))
    }
    const wide=flat?29:19+n(5)
    let top=tuft(0,-6,25)
    for(let j=0;j<7;j++){
      const a=j*2*Math.PI/7
      top+=tuft(Math.round(wide*Math.sin(a))+step(2),-7-Math.round(18*Math.cos(a))+step(3),12+n(7))
    }
    top+=tuft(step(8),-5+step(4),16+n(5))
    if(tropic)top+=pen('M-22 16q-3 22 5 11l4 -8M24 7q-2 28 -9 13M21 17v15',base,2)
    return wood+(flat?`<g transform="translate(0 -23) scale(.96 .46)">${top}</g>`:top)
  }
  function cliff(){
    const red=f==='badlands',y=red?-34+n(19):-24+n(20),x=step(9)
    const sun=red?'#d57b47':'#b0a384',shade=red?'#843f31':'#695f53'
    let s=area(sun,`M-46 31L-33 10 -30 ${y+4} ${x} ${y} 30 ${y+6} 35 17 45 30 26 33 12 30 -7 35Z`,dark,2)
    for(let j=0;j<7;j++){
      const a=-29+j*8+n(4),b=y+6+n(8)
      s+=area(shade,`M${a} ${b}l4 -2L${a+5} 11 ${a+10} ${25+n(7)} ${a+1} 24 ${a+3} 20Z`)
      s+=pen(`M${a-1} ${b+3}v${12+n(8)}m1 4v4`,paper,1.3)
    }
    if(red)s+=pen('M-29 1L-14 -1 -4 1 4 -1 20 2 32 0M-31 6L-12 5 4 7 15 6 29 8','#efad76',2)
    s+=area(red?'#f0b565':'#9aa258',`M-30 ${y+4}l21 -5 ${19+n(6)} 1 16 6 -14 5 -10 -2 -12 4 -19 -3Z`,dark,2)
    return s+pen(`M-22 ${y+5}l14 -3 9 2 9 -1 7 2`,paper,1.7)
  }
  function hill(){
    const sand=f==='dunes',x=step(13),y=-22+n(16)
    const crest=sand?`M-45 21Q-13 9 ${x} ${y}Q20 11 45 19`:`M-45 21C-21 17 -13 ${y} ${x} ${y}S22 12 45 19`
    return area(sand?'#eec37a':'#b5b567',crest+'Q14 36 -20 26Z')+
      area(sand?'#bf7547':'#737743',`M${x} ${y}Q12 7 41 19Q20 24 6 19Q${x+6} 8 ${x} ${y}`)+
      pen(crest,'#69502e',2)+pen(`M-31 18Q-12 12 ${x-2} ${y+5}M-26 20l11 -2M-18 25h20`,paper,2)+
      pen(strokes(8,7,6,4,2,6,4),'#58432a',1.1)+
      (sand?pen('M-42 28q24 -1 32 3M5 33q14 -6 33 -6','#975a32'):pen('M-25 29l-5 -5m5 5 -1 -8m1 8 4 -6M25 25l2 -6m1 6 4 -4','#4e562c',2))
  }
  function palm(){
    const lean=step(13)
    return area('#a86a35',`M-7 38Q${lean-10} -1 ${lean} -21L${lean+4} -21Q${lean-5} 2 5 38Z`,dark,2)+
      pen(`M-4 35l5 -2m-7 -4 5 -2m-6 -5 5 -2`)+
      at(lean,-21,1,repeat(8,j=>`<g transform="rotate(${j*45+step(9)}) scale(${.76+n(20)/100})">`+
        area(j%2?'#537044':'#98ae4f','M0 0Q15 -15 34 8L24 3 25 6 15 1 17 6 9 1 9 4Z','#344831',2)+pen('M1 0Q12 -6 25 2',paper,1.3)+'</g>')+oval(0,2,5,4,'#674325'))
  }
  function rock(){
    const h=12+n(22),a=step(6)
    return area('#8a7b67',`M-28 9L-19 ${3-h} ${a} ${-h} 21 ${9-h} 27 9 8 15 -13 14Z`,dark,2.4)+
      area('#d7be92',`M-25 7L-18 ${4-h} ${a} ${2-h} 15 ${8-h} 1 ${11-h} -7 4Z`)+
      area('#574f4d',`M1 ${11-h}L19 ${10-h} 25 8 8 13Z`)+pen('M-17 10h13m18 -7 5 5M6 -3l3 9',dark,2)
  }
  const waves=(y:number)=>repeat(4,j=>pen(`M${-40+n(12)} ${y+j*4}q10 3 17 0l${10+n(12)} 1m5 -1h${8+n(15)}`,j%2?'#fdf3d2':pool,j%2?2.4:1.6))
  function sea(){
    if(f==='palmstrand')return palm()
    if(f==='coast'||f==='scree'){
      return at(0,f==='coast'?0:4,1.23,rock())+at(-25,20,.67,rock())+at(27,23,.64,rock())+at(-7,30,.43,rock())+
        (f==='coast'?waves(25):'')
    }
    if(f==='islands')return waves(24)+area('#ebca86','M-43 23Q-32 15 -21 16Q12 6 26 16L42 22Q27 29 -13 28Z',dark,1.8)+
      at(-17,11,.42,rock())+at(-7,-8,.81,palm())+at(14,2,.55,palm())
    if(f==='breakers')return repeat(3,j=>at(-9+step(7)+j*9,-19+j*20,.78+n(15)/100,
      area('#508e99','M-33 9Q-19 6 -9 -6Q6 -21 16 -8Q5 -9 7 1Q9 8 32 8L8 13 -2 9 -18 13Z','#285765')+
      area('#fff6de','M-27 8Q-15 2 -12 -6Q-8 -15 0 -13Q13 -21 20 -6Q0 -10 12 4Q4 4 2 -2L-2 2 -1 -5 -8 2 -7 -3Z')+
      pen('M-21 10q8 -1 14 -6m3 2q4 6 16 4M19 11h8','#abddc9',2)))
    if(f==='coral')return waves(22)+repeat(4,j=>at(-26+j*17,13+n(12),.51+n(39)/100,
      pen('M0 7L-3 -28m2 20 -13 -10 -1 -14m1 10 -7 -4M-2 -16L11 -25 9 -39m2 14 7 -6 2 -11M-3 -28l-6 -14',j%2?'#ad5942':'#cd7653',5)+
      pen('M-2 6l-3 -31m4 8 10 -9M-14 -19v-12','#ffce91',1.7)))
    return oval(0,26,43,9,'#689987',.65)+waves(24)+repeat(3,j=>at(-22+22*j,21+step(6),.61+n(42)/100,
      area('#73803a','M-6 2Q-8 -19 -23 -25Q-10 -25 -5 -15L-11 -46Q0 -36 2 -8Q5 -36 21 -34Q10 -23 7 3Z','#434522')+
      pen('M-1 0l-4 -28M4 0l10 -24','#d8c858',2)+pen('M-7 0l-7 -35M5 -1l2 -37','#64381f',2)+oval(7,-39,3,7,'#8b4e29')))
  }
  function house(){
    const roof=['#ab4826','#aa6640','#784647','#596476'][n(4)]
    return area('#f5d894','M-28 22V-3L-10 -22 27 -6V23Z',dark,2.5)+
      area('#b28055','M3 -6H27V21H3Z')+area(roof,'M-13 -23L11 -23 31 -4 3 -3Z',dark,2.2)+
      pen('M-31 -5L-13 -24 4 -3M-12 19V8M-16 17V8M10 5V11M20 5V11M-13 -6V-3',dark,3.8)+
      pen('M-6 -19l11 12m-5 -12 10 12m-4 -12 10 11','#ffd080',1.7)
  }
  function tower(){
    const broken=f==='ruins',lit=f==='beacons',y=broken?-7:-21
    let s=area('#ead4a6',`M-22 35L-16 ${y}H16L22 35Z`,dark,2.4)+area('#93755f',`M3 ${y}H16L21 34H2Z`)+
      area(dark,'M-9 35V23Q-3 14 2 23V35Z')+pen('M-9 5V10M7 5V10M-16 16h5M7 27h11M10 27v-4',dark,2.5)
    if(broken)return s+area('#baa082',`M-16 -5V${-14-n(16)}l8 3 7 12 5 -6 7 5 5 -5V-5`,dark,2.3)+at(-20,25,.75,rock())+at(20,33,.52,rock())
    if(lit)s+=area('#bc4d30','M-20 23V12L17 -6 19 5ZM-16 -17H16V-6H-16Z')+pen('M-24 -23l-19 -5m21 10 -16 3m60 -8 18 -6m-20 12 16 3','#f4be56',3)
    const top=-41+step(5)
    return s+area(lit?'#ffcd56':'#bba088','M-20 -17V-30H20V-17Z',dark,2)+pen('M-21 -15H21M-8 -28V-18M8 -28V-18',dark,2.8)+
      area(i%2?'#943f27':'#4a6371',`M-24 -29L${step(4)} ${top} 24 -29Z`,dark,2)+pen(`M-18 -31L-4 ${top+3}`,paper,1.8)
  }
  function landmark(){
    if(f==='fields')return `<g transform="rotate(${i*22-75}) scale(.9)">`+repeat(3,j=>at(-20+20*j,step(9),.84,area(['#c79946','#a09e48','#ccab5b'][(i+j)%3],'M-13 31L-9 -32H14L10 31Z','#69532e')+
      pen(strokes(-7,-29,5,4,0,50,-4),paper,1.7)))+'</g>'
    if(f==='hamlets'){
      const roofs=i%4+2
      return repeat(roofs,j=>at((j%2?1:-1)*(11+n(11)),Math.round(-13+33*j/(roofs-1))+step(5),.52+n(32)/100,house()))
    }
    if(f==='camps')return repeat(3,j=>at([0,-19,20][j],[-9,15,20][j],.68+n(19)/100,
      area('#e8b469','M-29 18L-6 -20 11 -23 30 15 10 20Z',dark,2.4)+area('#9a5533','M-6 -19L11 -22 28 14 11 19Z')+
      area(dark,'M-19 17L-6 -9 2 17Z')+pen('M-9 -27L-3 -17M-9 -17L-3 -27',dark,2.3)))
    return (i%3===2?at(-24,17,.47,house()):'')+at(i%3===2?9:0,i%3===1?6:0,i%3===1?.79:1,tower())+
      (f==='beacons'?waves(32):i%3===0?at(23,22,.55,rock()):'')
  }
  let art=''
  if(['alpine','granite','spires','volcanoes'].includes(f)){
    const flank=f==='spires'||i%3===2
    if(flank)art+=at(-21,6,.56,peak())+at(25,11,.48,peak())
    art+=`<g transform="scale(${f==='spires'?.55:flank?.79:1} 1)">${peak()}</g>`
  }else if(['taiga','snowpine','cypresses','hardwood','rainforest','orchard','acacia','autumn','deadwood'].includes(f)){
    const draw=['taiga','snowpine','cypresses'].includes(f)?fir:tree
    if(i===3||i===6)art+=at(-24,13,.5,draw())+at(21,17,.54,draw())
    art+=at(0,i===5?5:0,i===5?.83:.97,draw())
  }else if(f==='badlands'||f==='escarpment')art=cliff()
  else if(f==='foothills'||f==='dunes')art=at(8,-11,.79,hill())+at(-3,6,.93,hill())
  else if(['fields','hamlets','watchtowers','ruins','camps','beacons'].includes(f))art=landmark()
  else art=sea()
  const ground=['breakers','coral','islands','coast','fen'].includes(f)?'':
    oval(4,35,27+n(13),4+n(3),'#54341f',.19)+pen(`M-35 38h${7+n(12)}m${n(9)} 4h15M10 39h${10+n(10)}m4 -4h7`,'#68553d',1.25)
  const drawing=`<g transform="scale(.01)" stroke-linejoin="round" stroke-linecap="round">${ground}${art}</g>`
  library.set(key,drawing)
  return drawing
}
