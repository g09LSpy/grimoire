import type {Shape,Chart} from './model.ts'
import {groundCells,grounds} from './painted.ts'
import {isGround,isOwn,picture} from './pictures.ts'
import {tipFor,tipStroke} from './tips.ts'
import {natureBrushes,naturePlate,natureStroke} from './nature.ts'

// Original repeating marks drawn in a 20-unit tile. The base is the selected ink.
const motifs:Record<string,string>={
  Plain:'',
  Loam:'M2 5l2-1 1 1m5 7 3 2 2-1M7 9h2M16 5h1M4 16h1',
  Mud:'M1 7q3-3 6 0m3 8q5 3 9-1M9 10h2M15 5h3M3 15h1',
  Gravel:'M2 3l2-1 2 3-3 1zM14 4l3 2-2 2-3-1zM6 13l4-1 1 4-2 1zM16 16h1',
  Parchment:'M3 3l5-1m6 11 4 1M9 8h1M2 16h4m5 2h2',
  Ocean:'M0 5q6-2 10 0t10 0M3 13q4-3 8 0t6 0M6 15h4',
  Mountain:'M1 8l5-6 4 5m-4-5 1 4M9 16l5-5 4 5m-4-5 1 4',
  Flagstone:'M0 8h20M6 0v8m9 0v12M6 20v-3H0M20 17h-5',
  Meadow:'M2 5l2 3 1-5m-1 5 4-3m3 9 2 3 2-6m-2 6 4-2',
  Sand:'M2 4h1m8 2h2m2 9h1M5 13h.1M7 17h1M17 2h.1',
  Stone:'M0 5h20M0 15h20M5 0v5m10 0v10M5 15v5',
  Water:'M0 4q5 4 10 0t10 0M0 14q5-4 10 0t10 0',
  Snow:'M6 3v6M3 6h6M13 13l4 4m-4 0 4-4',
  Marsh:'M2 8h7M5 8 3 3m2 5 2-6m4 14h7m-5-3h3',
  Timber:'M0 0h20M0 10h20M3 5q6-4 13 0M5 16q3-3 6 0t6 0',
  Cobble:'M2 2h6l1 5-6 2zM12 2h6v7l-6-2zM1 12l8-1-2 7H2zM11 12l6-1 2 6-7 1z',
  Lava:'M0 5l8 3 5-6 7 3M8 8l-1 5 5 3-2 4M10 0l3 2',
  Grassland:'M2 5l2 5 1-3m5 7 3 3 2-3m-5-9 2 3 2-6',
  'Forest-floor':'M2 2Q9 1 8 8Q1 9 2 2M8 8l2 2m1 6q0-7 7-6-1 7-7 6l-2 2',
  Desert:'M1 7q6-8 12 0l5 1M9 5l4 2M2 16q9-8 16 0',
  Tundra:'M1 5h4l3-2m4 3h6M2 14l3-2h3m2 5h4l3-2',
  Savanna:'M5 8v-4h3q2-3-3-2-5-1-3 2h3m9 12v-4h3q2-3-3-2-5-1-3 2h3',
  Swamp:'M1 8q5 2 9 0M3 5l1-4m2 4 2-3m2 15q5-2 9 0m-6-3 2-5 1 5',
  Volcanic:'M0 5l6 1 4-6m-4 6 3 7-4 3-5-1m20 0-5-4-6 2 1 7m10-15-5 6',
  Badlands:'M2 4l5-2 6 3 5-1M2 7l5-2 6 3 5-1M1 15l8-2 4 3 5-1',
  Jungle:'M2 6q3-6 6 0M5 3l-1 6m1-5 4-2m2 12q3-6 7 0m-4-3v6m0-5-4-2',
  Farmland:'M1 2h8v6H1zM4 3v4m3-4v4M12 11h6v7h-6zM13 13h4m-4 3h4',
  Rocky:'M2 6l3-4 5 4-3 3H3zM9 16l2-5 4-1 3 7z',
  Cobblestone:'M2 5Q2 1 6 2T9 6Q8 10 4 8Z M11 13q4-6 7 0t-6 4zM1 14h5m8-9h3',
  Dirt:'M1 4h3m3 2h1m4-4h1m1 6h3M3 15l2-1 3 2m3 1h2m4-5h1',
  Ice:'M0 8l8 3 4-11M8 11l4 9m-3-10 7-5 4 3M5 4l2 3',
  Astral:'M5 1l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM13 14h5m-2-3v6M4 16h.1M16 4h.1',
  Void:'M11 8q4 4-1 5t-5-5Q6 1 13 4t3 11Q10 20 4 16',
  'Cursed-ground':'M2 3l6 6m0-6L2 9m10 3 2 5 3-5m-2 1V9m-4-6h5',
  Moss:'M2 7q-2-4 3-4t4 5M10 15q1-5 4-3 5-3 4 4',
  Marble:'M0 3q8 6 10 1T20 3M0 13q8-5 9 1t11-1M8 12l-2-5',
  Runes:'M2 9V2l6 4H2m10 12 5-8h-5l5 8',
  Grate:'M0 5h20M0 15h20M5 0v20M15 0v20',
  Glacier:'M0 4l4 2 4-6m-4 6 3 11-2 3M20 4l-6 1 2 9-9 3',
  Reeds:'M3 16l3-13m0 13 3-11m4 7 3-10m-5 13h6',
  Hatching:'M0 10 10 0M0 20 20 0M10 20 20 10'
}
// Engrave six complementary tile layouts for each material. The inset marks
// fit a 5 × 5 cell and the backing joins at matching coordinates on repeat.
const materials:Record<string,string>={
  Slate:'M.8 1.5L3.8 1L4 3.4L1.4 4Z',
  Brick:'M.75 1.4H4.25V3.6H.75Z',
  Parquet:'M1 3.8L2.5 1L4 3.8',
  Carpet:'M2.5 .8L4.2 2.5L2.5 4.2L.8 2.5ZM2.5 2.4v.2',
  Checkerboard:'M1 1H4V4H1ZM1.1 1.1L3.9 3.9M1 2.5H4',
  Bone:'M1 1L4 4M.8 2V.8H2M3 4.2H4.2V3',
  Flesh:'M1 2C2 .5 3 4.5 4 2M2 3.9L3 3',
  Stipple:'M1 1h.1M3.5 2.5h.1M1.5 4h.1',
  Lichen:'M1 2Q2 .7 3 2T4 3Q2 4.5 1 2Z',
  'Wet-stone':'M1 3Q2.5 1 4 3M2 1H3',
  'Cave-floor':'M1 1L2 2L1.5 4M2 2L4 3',
  'Void-stars':'M1 2.5H4M2.5 .7V4.3M3.7 1h.1',
  Wildflower:'M1 1L4 4M1 4L4 1M2.5 1V4',
  Bracken:'M1 4L4 1M1 2L2.5 2.5L3 4'
}
const layouts:Record<string,[string,number[][]]>={
  Mosaic:['M0 0H20M0 10H20M0 0V20M10 0V20',[[2,2],[12,12]]],
  Dapple:['',[[1,2],[12,1],[7,8],[2,14],[14,14]]],
  Course:['M0 0H20M0 10H20M10 0V10M0 10V20',[[2,2],[12,2],[7,12]]],
  Trellis:['M0 10L10 0L20 10L10 20Z',[[7,7],[1,1],[14,14]]],
  Ribbon:['M0 2H20M0 9H20M0 15Q5 11 10 15T20 15',[[2,3],[12,3]]],
  Cluster:['',[[2,1],[8,3],[13,8],[4,10],[9,14]]]
}
for(const [material,path] of Object.entries(materials)){
  for(const [layout,[background,offsets]] of Object.entries(layouts)){
    const tile=offsets.map(([x,y])=>path.replace(/([MLQTCHV])([^MLQTCHVhvlZ]+)/g,(_,command:string,args:string)=>{
      const nums=args.trim().split(/\s+/).map(Number)
      return command+nums.map((n,i)=>Number((n+(command==='V'||i%2?y:x)).toFixed(2))).join(' ')
    })).join('')
    motifs[material+'-'+layout]=background+tile
  }
}
export const textures=['Plain',...Object.keys(natureBrushes),...Object.keys(motifs).slice(1)]
// Pigment islands and short, irregular flecks. Every island lies entirely
// within its repeat. Nothing depends on screen position, zoom or tile origin.
function wash(key:string){
  let state=23
  for(const char of key)state=Math.imul(state,33)+char.charCodeAt(0)
  const rnd=(n:number)=>Math.floor(((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)*n)
  let art=''
  const wet=['Mud','Water','Ocean','Marsh','Swamp'].includes(key)
  for(let i=0;i<36;i++){
    const r=i<8?8+rnd(10):1+rnd(4),x=r+rnd(100-2*r),y=r+rnd(100-2*r)
    const h=wet?r*.3:r
    const d='M'+(x-r)+' '+y+'q'+r+' '+(-h)+' '+2*r+' 0q-'+(r*.6)+' '+(h*1.35)+' -'+(r*2)+' 0Z'
    art+='<path d="'+d+'" fill="'+(i%2?'#fff5cd':'#221713')+'" opacity="'+(i<8?.09:.18)+'"/>'
  }
  return art
}
const washes=new Map<string,string>()
function pigment(key:string){
  if(!washes.has(key))washes.set(key,wash(key))
  return washes.get(key)!
}
export const safeInk=(v:string|undefined,fallback:string)=>v&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback
// A painted ground or a picture of the DM's own, repeated over the map.
function skinInk(s:Shape,defs:Map<string,string>){
  const image=picture(s.skin)
  if(!image)return ''
  const scale=(Number.isFinite(s.textureScale)?s.textureScale!:1)*(isGround(s.skin)?grounds[s.skin!].cells??groundCells:2)
  const angle=Number.isFinite(s.textureAngle)?s.textureAngle!:0
  const id='skin-'+s.skin+'-'+scale+'-'+angle
  // Neighbouring copies share an edge pixel. The tiny overlap hides the hairline between them.
  if(!defs.has(id))defs.set(id,`<pattern id="${id}" patternTransform="rotate(${angle}) scale(${scale})" patternUnits="userSpaceOnUse" width="1" height="1">
    <image href="${image}" x="-.001" y="-.001" width="1.002" height="1.002" preserveAspectRatio="${isOwn(s.skin)?'xMidYMid slice':'none'}"/></pattern>`)
  return 'url(#'+id+')'
}
export function fillInk(s:Shape,defs:Map<string,string>,illustrated=false){
  const skin=skinInk(s,defs)
  if(skin)return skin
  const key=s.texture??'Plain',nature=Object.hasOwn(natureBrushes,key)?natureBrushes[key]:undefined
  const pattern=nature||textures.includes(key)&&motifs[key]
  const end=safeInk(s.gradient,'')
  if(!pattern&&!end)return ''
  let ink=safeInk(s.color,nature?.ink??(['coast','land'].includes(s.kind)?'#e5ce96':s.kind==='room'?'#eddbad':'#8eaa6a'))
  if(end){
    const id='wash-'+defs.size,[x,y]=s.points[0],[u,v]=s.points.at(-1)!,r=(s.weight??1)/2
    const single=x===u&&y===v
    defs.set(id,`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${single?x-r:x}" y1="${y}" x2="${single?u+r:u}" y2="${v}"><stop stop-color="${ink}"/><stop offset="1" stop-color="${end}"/></linearGradient>`)
    ink='url(#'+id+')'
    if(!pattern)return ink
  }
  const scale=Number.isFinite(s.textureScale)?s.textureScale:1,angle=Number.isFinite(s.textureAngle)?s.textureAngle:0
  const id='tile-'+key.replaceAll(' ','')+'-'+ink.replace(/[^a-z0-9]/gi,'')+'-'+scale+'-'+angle+(illustrated?'-wash':'')
  const stroke=key==='Lava'?'#ff8b23':['Snow','Water','Astral','Ice','Glacier'].includes(key)?'#ffffff':'#352617'
  if(nature&&!defs.has(id)){
    defs.set(id,`<pattern id="${id}" patternTransform="rotate(${angle}) scale(${scale})" patternUnits="userSpaceOnUse" width="4" height="4" viewBox="0 0 128 128">
      <rect width="128" height="128" fill="${end?'none':ink}" opacity="${nature.wash}"/>${naturePlate(key,id)}
    </pattern>`)
  }
  if(!defs.has(id))defs.set(id,`<pattern id="${id}" patternTransform="rotate(${angle}) scale(${scale})" patternUnits="userSpaceOnUse" width="1" height="1" viewBox="0 0 20 20">
    <rect width="20" height="20" fill="${end?'none':ink}"/>
    <path d="${pattern}" fill="none" stroke="${stroke}" stroke-width="${illustrated?.64:1.2}" stroke-opacity="${key==='Lava' ? .85 : illustrated?.22:.34}"/>
    ${illustrated||['Loam','Mud','Gravel','Parchment','Ocean','Mountain','Flagstone'].includes(key)?'<g transform="scale(.2)">'+pigment(key)+'</g>':''}
  </pattern>`)
  if(end){
    // Keep the gradient in map coordinates, independent of the repeating tile.
    const wash='textured-'+defs.size,margin=(s.weight??1)*2
    let [l,t]=s.points[0],r=l,b=t
    for(const [x,y] of s.points){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
    const box=`x="${l-margin}" y="${t-margin}" width="${r-l+2*margin}" height="${b-t+2*margin}"`
    defs.set(wash,`<pattern id="${wash}" patternUnits="userSpaceOnUse" ${box}><rect ${box} fill="${ink}"/><rect ${box} fill="url(#${id})"/></pattern>`)
    return 'url(#'+wash+')'
  }
  return 'url(#'+id+')'
}
export function brush(s:Shape,defs:Map<string,string>,cut:boolean,illustrated=false){
  const [x,y]=s.points[0],w=s.weight??1
  const ink=cut?'black':fillInk(s,defs,illustrated)||safeInk(s.color,s.kind==='coast'?'#e5ce96':'#8eaa6a')
  const stroke=(color:string,width:number)=>s.square?
    (s.points.length===1?`<rect x="${x-width/2}" y="${y-width/2}" width="${width}" height="${width}" fill="${color}"/>`:
      `<path d="M${s.points.join('L')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="square" stroke-linejoin="bevel"/>`):
    s.points.length===1?`<circle cx="${x}" cy="${y}" r="${width/2}" fill="${color}"/>`:
    `<path d="M${s.points.join('L')}" fill="none" stroke="${color}" stroke-width="${width}"/>`
  let marks=s.kind==='coast'&&!cut&&s.tip!=='shore'?stroke('#9dd3d0',w*1.14)+stroke('#fff7df',w*1.055):''
  if(illustrated&&marks)marks='<g opacity=".4">'+stroke('#77c3bc',w*1.16)+'</g>'+marks+stroke('#c19b5c',w*1.025)
  const tip=tipFor(s.tip??'',s.kind)
  const natural=!cut&&!tip&&!s.skin&&s.kind==='paint'&&Object.hasOwn(natureBrushes,s.texture??'')
  marks+=natural?natureStroke(s,ink,stroke):tip&&tip!=='square'?tipStroke(s,ink,w,defs,cut):stroke(ink,w)
  if(s.scatter){
    let seed=127
    for(const c of s.id)seed=Math.imul(seed,31)+c.charCodeAt(0)
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    for(let i=0;i<Math.min(320,s.points.length*12);i++){
      const [a,b]=s.points[Math.floor(rand()*s.points.length)],theta=rand()*Math.PI*2,r=w*(.46+rand()*.45*s.scatter)
      marks+=`<circle cx="${a+r*Math.cos(theta)}" cy="${b+r*Math.sin(theta)}" r="${w*.13*rand()*s.scatter}" fill="${ink}"/>`
    }
  }
  if(natural||s.tip==='shore'||s.hardness===undefined||s.hardness>=1)return marks
  const id='soft-'+defs.size
  let l=x,r=x,t=y,b=y
  for(const [a,c] of s.points){l=Math.min(a,l);r=Math.max(a,r);t=Math.min(c,t);b=Math.max(c,b)}
  defs.set(id,`<filter id="${id}" filterUnits="userSpaceOnUse" x="${l-2*w}" y="${t-2*w}" width="${r-l+4*w}" height="${b-t+4*w}"><feGaussianBlur stdDeviation="${w*(1-s.hardness)*.22}"/></filter>`)
  return `<g filter="url(#${id})">${marks}</g>`
}

export function ocean(chart:Chart,defs:Map<string,string>,base:string){
  if(!chart.ocean)return base
  const warm=chart.styleId==='parchment',ink=chart.styleId==='ink',deep=warm?'#7b816d':ink?'#a58056':chart.styleId==='watercolour'?'#336c89':'#254e73'
  defs.set('ocean',`<linearGradient id="depth" x2="0" y2="1"><stop stop-color="${safeInk(base,'#a8cdc4')}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
  <pattern id="waves" width="7" height="4" patternUnits="userSpaceOnUse"><g transform="scale(.07 .04)" opacity=".51">${pigment('Ocean')}</g><path d="M.2 .4q.28 .19 .56 0t.56 0M2 1.4q.25 .15 .5 0t.5 0t.5 0M5 2.9q.3 .16 .6 0t.6 0M5.2 3.13h.4M1 3.4h.3m.14 0h.12M4.6 .8h.51m.12 .08h.15M.3 2.4h.17" fill="none" stroke="${ink?'#52331b':'#fff9df'}" stroke-width=".032" opacity=".4"/></pattern>
  <pattern id="ocean" patternUnits="userSpaceOnUse" width="${chart.cols}" height="${chart.rows}"><rect width="${chart.cols}" height="${chart.rows}" fill="url(#depth)"/><rect width="${chart.cols}" height="${chart.rows}" fill="url(#waves)"/></pattern>`)
  return 'url(#ocean)'
}
// A mask affects only strokes already on this layer. Combine consecutive
// erasures so adding fresh paint over a cleared area remains possible.
export function inkLayer(chart:Chart,defs:Map<string,string>){
  const strokes:string[]=[],cuts:string[]=[]
  function applyCuts(){
    if(strokes.length&&cuts.length){
      const id='cuts-'+defs.size
      const area=`x="0" y="0" width="${chart.cols}" height="${chart.rows}"`
      defs.set(id,`<mask id="${id}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="white"/>${cuts.join('')}</mask>`)
      strokes.splice(0,strokes.length,`<g mask="url(#${id})">${strokes.join('')}</g>`)
    }
    cuts.length=0
  }
  return {
    add(mark:string,cut=false){if(cut)cuts.push(mark);else{applyCuts();strokes.push(mark)}},
    flush(){applyCuts();const out=strokes.join('');strokes.length=0;return out}
  }
}

export function gridPattern(chart:Chart,step:number){
  const hex=chart.gridType==='hex',iso=chart.gridType==='isometric'
  const d=hex?'M0 .5H.288675L.57735 0H1.154701L1.443376 .5H1.732051M.288675 .5L.57735 1H1.154701L1.443376 .5':
    iso?'M0 .5L1 0 2 .5 1 1Z':'M0 1V0H1'
  const opacity=Number.isFinite(chart.gridOpacity)?chart.gridOpacity:.44
  return `<pattern id="cells" patternTransform="scale(${step})" width="${hex?Math.sqrt(3):iso?2:1}" height="1" patternUnits="userSpaceOnUse"><path d="${d}" stroke="${safeInk(chart.gridColor,'#392d29')}" stroke-opacity="${opacity}" stroke-width=".044" fill="none"/></pattern>`
}
export function atmosphere(chart:Chart,defs:Map<string,string>){
  const matrix=chart.effect==='sepia'?'.39 .77 .19 0 0 .35 .69 .17 0 0 .27 .53 .13 0 0':
    chart.effect==='night'?'.25 0 0 0 .015 0 .38 0 0 .035 0 0 .64 0 .1':
    chart.effect==='mono'?'.213 .715 .072 0 0 '.repeat(3):''
  if(!matrix)return ''
  defs.set('atmosphere',`<filter id="atmosphere" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${matrix} 0 0 0 1 0"/></filter>`)
  return ' filter="url(#atmosphere)"'
}
