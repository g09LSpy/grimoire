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
const edition=(c:Chart)=>c.styleId==='parchment'||c.styleId==='watercolour'?editions[c.styleId]:null

export function styleScene(chart:Chart):Chart{
  const swatch=edition(chart)
  if(!swatch)return chart
  const colours=new Map([
    ['land',swatch.land],['coast',swatch.land],['river',swatch.water],
    ['biome',swatch.grass],['label',swatch.ink],['roof',swatch.tile],
    ['castle',swatch.tile],['tavern',swatch.tile]
  ])
  return {...chart,shapes:chart.shapes.map(s=>{
    const color=colours.get(s.kind)
    return color&&!s.color?{...s,color}:s
  })}
}

// A sparse paper fibre repeat, anchored to map coordinates rather than the current tile.
// No turbulence filter, random state, web fonts or viewport-dependent percentages.
const fibres=Array.from({length:94},(_,i)=>{
  const x=2+(i*109%121),y=2+((i*37+i*i*7)%123)
  return 'M'+x+' '+y+'l'+(1+i%5)+' '+(i%3-1)
}).join('')

export function styleArt(chart:Chart,markup:string):string{
  const s=edition(chart)
  if(!s)return markup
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
  if(!chart.background)svg=svg.replace(/(<\/defs>\s*<g[^>]*>\s*<rect [^>]*fill=")(#98b6b0|#e7d199)"/,
    (_,prefix,hex)=>prefix+(hex==='#98b6b0'?s.sea:s.paper)+'"')
  const defs=`<pattern id="paper-grain" width="4" height="4" viewBox="0 0 128 128" patternUnits="userSpaceOnUse">
    <path d="${fibres}" stroke="${s.ink}" stroke-opacity=".14" fill="none"/>
    <path d="${fibres}" transform="rotate(90 64 64)" stroke="#fffdf3" stroke-opacity=".19" fill="none"/>
  </pattern>
  <radialGradient id="paper-light" cx=".46" cy=".4" r=".76">
    <stop stop-color="${s.glow}" stop-opacity=".12"/>
    <stop offset=".58" stop-color="${s.glow}" stop-opacity=".01"/>
    <stop offset="1" stop-color="${s.shade}" stop-opacity="${s.edge}"/>
  </radialGradient>`
  const overlay=['paper-light','paper-grain'].map(id=>
    `<rect width="${Number(chart.cols)}" height="${Number(chart.rows)}" pointer-events="none" fill="url(#${id})"/>`).join('')
  return svg.replace('</defs>',defs+'</defs>').replace('</svg>',overlay+'</svg>')
}
