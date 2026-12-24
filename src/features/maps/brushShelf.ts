import {tipFor,tips} from './tips.ts'
import type {Point,Shape} from './model.ts'
import {brush} from './terrain.ts'

const sampleLine:Point[]=Array.from({length:25},(_,i)=>[.42+i*.13,.62+Math.sin(i*.42)*.22])
/** A short stroke in the given tip, for the picker. */
export function tipSample(id:string,color:string){
  const defs=new Map<string,string>()
  const s:Shape={id:'sample-'+id,kind:id==='shore'?'coast':'paint',points:sampleLine,weight:.66,color,tip:id,square:id==='square'}
  const art=brush(s,defs,false)
  // Two pickers can be on one page, so the names of patterns are made this sample's own.
  const own=(text:string)=>text.replace(/(id="|url\(#)/g,'$1tip-'+id+'-')
  return `<svg viewBox="0 0 3.96 1.24" aria-hidden="true"><defs>${own([...defs.values()].join(''))}</defs><g stroke-linecap="round" stroke-linejoin="round">${own(art)}</g></svg>`
}

// The visible choice of brush tips. The select next to it holds the value, so the bar above the map can show it too.
export function brushShelf(root:HTMLElement){
  const field=(id:string)=>root.querySelector<HTMLInputElement>('#'+id)!
  const tip=field('tip'),square=field('squareBrush'),tool=field('tool'),ink=field('ink')
  const shelf=document.createElement('div')
  shelf.className='brush-shelf';shelf.setAttribute('role','group');shelf.setAttribute('aria-label','Brush tip')
  function draw(){
    const kind=tool.value
    shelf.replaceChildren(...tips.map(t=>{
      const b=document.createElement('button')
      b.type='button';b.dataset.tip=t.id;b.title=t.name+' · '+t.hint
      b.setAttribute('aria-pressed',String(tip.value===t.id))
      b.disabled=t.id!=='round'&&!t.only&&['paint','coast','erase','cutout'].includes(kind)&&!tipFor(t.id,kind)
      b.innerHTML=tipSample(t.id,ink.value)+'<span></span>'
      b.querySelector('span')!.textContent=t.name
      b.onclick=()=>{
        // The coast brush makes land, whatever was in hand. The tool comes first, because land and paint each keep a brush.
        if(t.only&&!t.only.includes(tool.value)){tool.value=t.only[0];tool.dispatchEvent(new Event('change',{bubbles:true}))}
        tip.value=t.id;tip.dispatchEvent(new Event('change',{bubbles:true}))
        // Choosing a brush means painting with it, unless a tool that already uses tips is in hand.
        if(!['paint','coast','erase','cutout'].includes(tool.value)){
          tool.value='paint';tool.dispatchEvent(new Event('change',{bubbles:true}))
        }
        root.querySelector<HTMLElement>('.atlas-stage')!.focus({preventScroll:true})
      }
      return b
    }))
  }
  tip.addEventListener('change',()=>{square.checked=tip.value==='square';draw()})
  square.addEventListener('change',()=>{tip.value=square.checked?'square':'round';draw()})
  ink.addEventListener('change',draw)
  tool.addEventListener('change',draw)
  draw()
  return shelf
}
