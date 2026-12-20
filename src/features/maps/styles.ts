import type {Chart} from './model.ts'

// Work on the render copy only. A change of edition must never bake colours into a save.
const editions={
  parchment:{
    sea:'#97aba0',paper:'#ecd4a2',ink:'#493022',wood:'#836442',green:'#80905b',
    pine:'#475945',stone:'#b58758',water:'#426e77',land:'#e2c38b',grass:'#acaa62',
    tile:'#a34d30',glow:'#fff0af',shade:'#58290e',edge:'.25'
  },
  watercolour:{
    sea:'#71b4be',paper:'#faf1d5',ink:'#283945',wood:'#7d544d',green:'#72a264',
    pine:'#256f63',stone:'#8086a0',water:'#337ca0',land:'#e5d49e',grass:'#83b177',
    tile:'#c85b42',glow:'#fffad5',shade:'#22426a',edge:'.16'
  }
}
export const styleNames:Record<string,string>={
  classic:'Original',parchment:'Classic Parchment Ink',watercolour:'Watercolour Atlas',vibrant:'Vibrant Fantasy',
  occult:'Dark Grimoire',copperplate:'Old Cartographer',illuminated:'Illuminated Manuscript',
  modern:'Modern Fantasy',battle:'Battle Map',blueprint:'Architect’s Blueprint',pixel:'Pixel Realm',
  frozen:'Frozen North',desert:'Desert Sands',
  world:'Fantasy World',regional:'Fantasy Regional',illustrated:'Illustrated Fantasy',
  ink:'Hand-drawn Ink',village:'City and Village',natural:'Natural Battle Map'
}
export const weatherNames=['None','Rain','Snow','Storm','Mist','Clouds','Ash','Aurora']
type Edition=typeof editions.parchment
function pigments(colours:string,edge:string):Edition{
  const [sea,paper,ink,wood,green,pine,stone,water,land,grass,tile,glow,shade]=colours.split(' ').map(n=>'#'+n)
  return {sea,paper,ink,wood,green,pine,stone,water,land,grass,tile,glow,shade,edge}
}
const recipes:Record<string,Edition>={
  ...editions,
  world:pigments('3a838e ebd5a5 3f3021 8f4e32 839955 304127 92775b 367c96 dab879 95a064 95452c f5e5bb 381c0d','.34'),
  regional:pigments('397793 fdf1cf 283d34 754326 88b75b 35523e 878975 2481af d3c588 8aae66 9c4027 fff7ce 153642','.31'),
  illustrated:pigments('50a8aa fbe7c4 522532 94431e bbcc52 3b692e 967a55 1a7b94 f4ce82 78a448 c95324 ffeed0 7f2c07','.24'),
  ink:pigments('d1b785 f7eaca 422c21 6c4220 c8b381 926636 6c4a31 8d6552 f3e5bf d1c396 693c29 fff9e7 4f2207','.24'),
  village:pigments('488fa6 f9e4b7 332e22 b48256 a4b34f 284931 7b6f5f 398094 d4b788 749750 9c4326 ffe1a2 45180c','.27'),
  natural:pigments('1c5965 e5c693 25281b 784f30 68844d 253e24 81705d 2e758a 977855 556e38 803c26 edd4a0 120e06','.4'),
  vibrant:pigments('21789e fff2cc 2e2644 97502a 91d849 226842 977d77 1ca7ce d6d66b 68ae46 c03b28 fffee0 0c175b','.26'),
  occult:pigments('13121d 1f1923 f1d181 906437 8c9953 324940 4c3440 a491ba 493448 304037 b63b39 ffd37a 050009','.55'),
  copperplate:pigments('ddd8bc fff2d1 493529 81533d b09067 746247 876d58 896f5a f4dfb8 baaa85 7b4126 fffaf0 835023','.17'),
  illuminated:pigments('1b4e79 f8e1ae 452c1d a8672d 87ab36 146347 b69252 256599 e6b75d 719553 b12828 fbd86e 3d152e','.22'),
  modern:pigments('74c8d7 f5f3e7 113849 c75d34 56aa6b 08684f 76848e 007aab f4ebce 9fcb83 e95637 ffffff 617684','0'),
  battle:pigments('334d50 ab956c 2b201a 70422e 798d43 3e492c 776a58 476d74 a28b63 6c7643 89432d f0c677 140e0b','.37'),
  blueprint:pigments('123361 0e3561 e4f7ff 86bbdb 86d3dd 296590 4981a6 91dce8 245588 2c6998 598eb8 b2e8ff 011839','.29'),
  pixel:pigments('306ec4 fff6b5 292242 945335 86d433 235a30 978496 4cb7e1 e1bd5b 6cb244 d43f49 fffbe1 201245','.12'),
  frozen:pigments('326583 e7f6fb 1b3859 7d7065 8db5a8 28565c 8296b2 448fc0 dce9ed a1c5ce 885445 d8fbff 001f4b','.34'),
  desert:pigments('2d8d89 f9d49b 623127 9d4c26 84a462 375d3e bb5b3e 188c95 f0bc72 c59545 a4371e ffe498 8a3026','.35')
}
function edition(c:Chart):Edition|null{
  const k=c.styleId??'classic'
  const source=Object.hasOwn(recipes,k)?recipes[k]:null
  if(!c.swatches)return source
  const out={...(source??editions.parchment)}
  for(const name of ['paper','ink','sea','land','grass'] as const){
    const v=c.swatches[name]
    if(typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v))out[name]=v
  }
  return out
}

export function styleScene(chart:Chart):Chart{
  const swatch=edition(chart)
  if(!swatch)return chart
  const colours=new Map([
    ['land',swatch.land],['coast',swatch.land],['river',swatch.water],
    ['biome',swatch.grass],['label',swatch.ink],['roof',swatch.tile],
    ['castle',swatch.tile],['tavern',swatch.tile],['motif',swatch.tile],['room',swatch.paper],
    ['corridor',swatch.paper],['street',swatch.land],['road',swatch.wood]
  ])
  return {...chart,shapes:chart.shapes.map(s=>{
    const color=colours.get(s.kind)
    const result={...s}
    const skin=chart.styleId??''
    if(['world','regional','illustrated','ink','village','natural'].includes(skin)){
      if(s.kind==='label'&&s.tracking===undefined)result.tracking=skin==='world'?.09:skin==='ink'?.055:.025
      if(['land','coast','biome','room'].includes(s.kind)&&!s.texture){
        result.texture=skin==='ink'?'Hatching':s.kind==='room'?'Parquet-Course':
          s.kind==='biome'?'Meadow':skin==='village'?'Gravel':skin==='natural'?'Loam':'Parchment'
        result.textureScale=s.textureScale??(skin==='ink'?.43:skin==='world'?2.4:1.55)
      }
    }
    if(color&&!s.color)result.color=color
    if(s.kind==='label'&&!s.outline)result.outline=swatch.paper
    if(chart.styleId==='battle'&&['land','room','biome'].includes(s.kind)&&!s.texture)result.texture=s.kind==='room'?'Stone':s.kind==='land'?'Dirt':'Moss'
    if(chart.styleId==='frozen'&&s.kind==='biome'&&!s.texture)result.texture='Snow'
    if(chart.styleId==='desert'&&s.kind==='land'&&!s.texture)result.texture='Desert'
    return result
  })}
}

// A sparse paper fibre repeat, anchored to map coordinates rather than the current tile.
// No turbulence filter, random state, web fonts or viewport-dependent percentages.
const fibres=Array.from({length:94},(_,i)=>{
  const x=2+(i*109%121),y=2+((i*37+i*i*7)%123)
  return 'M'+x+' '+y+'l'+(1+i%5)+' '+(i%3-1)
}).join('')

const ornament:Record<string,string>={
  ink:'M0 4h3m8-1 6-1M2 14l4-1m5-4 3-1M10 19l7-1',
  world:'M2 4h.3M12 9h.4M8 16h.8M4 13l1-1M8 3h1',
  village:'M1 4h2M4 5h1M14 9h2M9 15h1',
  natural:'M0 3l2 1m3-2h1m8 6 1-1M3 17h1m8-4 1 1',
  vibrant:'M0 10Q5 8 10 10T20 10M5 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z',
  occult:'M10 1l8 14H2ZM10 19 2 5h16ZM10 7a3 3 0 1 1-.01 0',
  copperplate:'M-5 5 5-5M-5 10 10-5M-5 15 15-5M-5 20 20-5M0 20 20 0M5 20 20 5M10 20 20 10M15 20 20 15',
  illuminated:'M10 1Q7 6 10 9Q13 6 10 1ZM1 10Q6 13 9 10Q6 7 1 10ZM10 19Q7 14 10 11Q13 14 10 19ZM19 10Q14 13 11 10Q14 7 19 10Z',
  modern:'M.5 0v1M10 10v.4',
  battle:'M2 5h.2M12 9h.4M16 15h.8M4 13l1-1M8 3h1',
  blueprint:'M0 0H20V20H0ZM0 10H20M10 0V20M0 5H20M0 15H20M5 0V20M15 0V20',
  pixel:'M1 1h2v2H1ZM12 3h2v2h-2ZM6 10h2v2H6ZM16 16h2v2h-2Z',
  frozen:'M10 5V15M6 7l8 6M6 13l8-6M8 6l2 2 2-2M8 14l2-2 2 2',
  desert:'M0 10Q5 0 10 10T20 10M0 15Q5 5 10 15T20 15'
}

function weatherArt(chart:Chart,markup:string){
  if(chart.ambientAmount&&/^#[a-f0-9]{6}$/i.test(chart.ambient??'')){
    markup=markup.replace('</svg>',`<rect width="${chart.cols}" height="${chart.rows}" fill="${chart.ambient}" opacity="${chart.ambientAmount}" pointer-events="none"/></svg>`)
  }
  const key=chart.weather??'None'
  if(key==='None'||!weatherNames.includes(key))return markup
  const storm=key==='Storm',mist=key==='Mist',sky=key==='Aurora'
  const precip=storm||key==='Rain'||key==='Snow'||key==='Ash'
  let state=43
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  let art=''
  if(precip){
    for(let i=0;i<64;i++){
      const x=(random()*10).toFixed(2),y=(random()*10).toFixed(2)
      art+=key==='Snow'||key==='Ash'?
        `<circle cx="${x}" cy="${y}" r="${.02+random()*.072}" fill="${key==='Snow'?'#ffffff':'#35261e'}" opacity=".8"/>`:
        `<path d="M${x} ${y}l-.17 .47" stroke="#ddf5ff" stroke-width=".042" opacity=".66"/>`
    }
    if(storm)art+='<path d="M7 0 5.4 2h.8L5 4l2.4-2.6h-.9L8 0Z" fill="#faf7ff" opacity=".75"/>'
  }else if(sky){
    for(let i=0;i<12;i++)art+=`<path transform="translate(0 ${i*.13})" d="M0 4Q2.5 1 5 4T10 4" stroke="${i<7?'#79f8cb':'#b9a2ff'}" stroke-width=".35" opacity=".17" fill="none"/>`
  }else{
    for(let i=0;i<9;i++)art+=`<ellipse cx="${2+6*random()}" cy="${2+6*random()}" rx="${mist?3:2}" ry="${mist?.4:1.55}" fill="url(#haze)"/>`
  }
  const defs=`<radialGradient id="haze"><stop stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><pattern id="weather" patternUnits="userSpaceOnUse" width="10" height="10">${art}</pattern>`
  const cover=(fill:string,alpha:number)=>`<rect width="${Number(chart.cols)}" height="${Number(chart.rows)}" fill="${fill}" opacity="${alpha*(chart.weatherOpacity??1)}" pointer-events="none"/>`
  return markup.replace('</defs>',defs+'</defs>').replace('</svg>',cover(storm||sky?'#161c3c':'#dbe6f5',storm||sky?.32:.08)+cover('url(#weather)',1)+'</svg>')
}

export function styleArt(chart:Chart,markup:string,transparent=false):string{
  const s=edition(chart)
  if(!s)return transparent?markup:weatherArt(chart,markup)
  const k=chart.styleId??'parchment'
  const palette=new Map([
    ['#442f24',s.ink],['#38291e',s.ink],['#392b25',s.ink],['#937254',s.stone],
    ['#f3e7c9',s.paper],['#456140',s.pine],['#7e934f',s.green],['#537255',s.green],
    ['#31533d',s.pine],['#294d3f',s.pine],['#517552',s.green],['#794f37',s.wood],
    ['#b56341',s.tile],['#d68c57',s.tile],['#d8e0c2',s.glow]
  ])
  // Restrict recolouring to artwork definitions. Keep captions, IDs, user swatches,
  // mask colours and embedded raster images byte-for-byte intact.
  const recolour=(tag:string)=>tag.replace(/ (stroke|fill|color)="(#[a-f0-9]{6})"/g,
    (attr,key,value)=>palette.has(value)?' '+key+'="'+palette.get(value)+'"':attr)
  let depth=0
  let svg=markup.replace(/<defs>[\s\S]*?<\/defs>/,defs=>defs.replace(/<\/?[a-zA-Z][^>]*>/g,tag=>{
    if(tag.startsWith('<g id="glyph-')||depth&&tag.startsWith('<g '))depth++
    if(tag==='</g>'&&depth)depth--
    return depth?recolour(tag):tag
  }))
  const mono=k==='blueprint'||k==='pixel',sans=k==='modern'||k==='battle'||k==='natural'
  if(mono||sans)svg=svg.replace('font-family="Georgia,serif"',mono?'font-family="monospace"':'font-family="Arial,sans-serif"')
  if(k==='pixel')svg=svg.replace('<svg ','<svg shape-rendering="crispEdges" ')
  if(chart.ocean&&!chart.background)svg=svg.replace(/(<linearGradient id="depth"[^>]*><stop stop-color=")#[0-9a-f]{6}/i,'$1'+s.sea)
  if(!chart.background)svg=svg.replace(/(<\/defs>\s*<g[^>]*>\s*<rect [^>]*fill=")(#98b6b0|#e7d199)"/,
    (_,prefix,hex)=>prefix+(hex==='#98b6b0'?s.sea:s.paper)+'"')
  const d=Object.hasOwn(ornament,k)?ornament[k]:''
  const pitch=k==='blueprint'?4:k==='copperplate'?1.1:2.5
  const grain=d?`<path d="${d}" stroke="${s.ink}" stroke-opacity="${k==='blueprint'?.31:k==='copperplate'?.19:.115}" stroke-width="${k==='blueprint'?.14:.44}" fill="none"/>`:
    `<path d="${fibres}" stroke="${s.ink}" stroke-opacity=".14" fill="none"/>
    <path d="${fibres}" transform="rotate(90 64 64)" stroke="#fffdf3" stroke-opacity=".19" fill="none"/>`
  const defs=`<pattern id="paper-grain" width="${d?pitch:4}" height="${d?pitch:4}" viewBox="0 0 ${d?'20 20':'128 128'}" patternUnits="userSpaceOnUse">${grain}
  </pattern>
  <radialGradient id="paper-light" cx=".46" cy=".4" r=".76">
    <stop stop-color="${s.glow}" stop-opacity=".12"/>
    <stop offset=".58" stop-color="${s.glow}" stop-opacity=".01"/>
    <stop offset="1" stop-color="${s.shade}" stop-opacity="${s.edge}"/>
  </radialGradient>`
  const overlay=['paper-light','paper-grain'].map(id=>
    `<rect width="${Number(chart.cols)}" height="${Number(chart.rows)}" pointer-events="none" opacity="${id==='paper-light'?chart.vignette??1:chart.grain??1}" fill="url(#${id})" />`).join('')
  if(transparent)return svg
  return weatherArt(chart,svg.replace('</defs>',defs+'</defs>').replace('</svg>',overlay+'</svg>'))
}
