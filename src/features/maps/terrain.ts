import type {Shape,Chart} from './model.ts'

// Original repeating marks drawn in a 20-unit tile. The base is the selected ink.
const motifs:Record<string,string>={
  Plain:'',
  Meadow:'M2 5l2 3 1-5m-1 5 4-3m3 9 2 3 2-6m-2 6 4-2',
  Sand:'M2 4h1m8 2h2m2 9h1M5 13h.1M7 17h1M17 2h.1',
  Stone:'M0 5h20M0 15h20M5 0v5m10 0v10M5 15v5',
  Water:'M0 4q5 4 10 0t10 0M0 14q5-4 10 0t10 0',
  Snow:'M6 3v6M3 6h6M13 13l4 4m-4 0 4-4',
  Marsh:'M2 8h7M5 8 3 3m2 5 2-6m4 14h7m-5-3h3',
  Timber:'M0 0h20M0 10h20M3 5q6-4 13 0M5 16q3-3 6 0t6 0',
  Cobble:'M2 2h6l1 5-6 2zM12 2h6v7l-6-2zM1 12l8-1-2 7H2zM11 12l6-1 2 6-7 1z',
  Lava:'M0 5l8 3 5-6 7 3M8 8l-1 5 5 3-2 4M10 0l3 2',
  Hatching:'M0 10 10 0M0 20 20 0M10 20 20 10'
}
export const textures=Object.keys(motifs)
export const safeInk=(v:string|undefined,fallback:string)=>v&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback
export function brush(s:Shape,defs:Map<string,string>,cut:boolean){
  const [x,y]=s.points[0],w=s.weight??1
  let ink=cut?'black':safeInk(s.color,s.kind==='coast'?'#e5ce96':'#8eaa6a')
  const key=s.texture??'Plain'
  if(!cut&&textures.includes(key)&&motifs[key]){
    const id='tile-'+key+ink.slice(1)
    if(!defs.has(id))defs.set(id,`<pattern id="${id}" patternUnits="userSpaceOnUse" width="1" height="1" viewBox="0 0 20 20">
      <rect width="20" height="20" fill="${ink}"/>
      <path d="${motifs[key]}" fill="none" stroke="${key==='Lava'?'#ff8b23':key==='Snow'||key==='Water'?'#ffffff':'#352617'}" stroke-width="1.2" stroke-opacity="${key==='Lava' ? .85 : .34}"/>
    </pattern>`)
    ink='url(#'+id+')'
  }
  return s.points.length===1?`<circle cx="${x}" cy="${y}" r="${w/2}" fill="${ink}"/>`:
    `<path d="M${s.points.join('L')}" fill="none" stroke="${ink}" stroke-width="${w}"/>`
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
