import {fillInk,textures} from './terrain.ts'
import {natureBrushes} from './nature.ts'

const key='grimoire.studio.brushes.1'
type Preset=Record<string,string>
const colours:Record<string,string>={
  Loam:'#b28c65',Mud:'#89674f',Gravel:'#a49888',Parchment:'#e3c88f',Ocean:'#417594',Mountain:'#928778',Flagstone:'#aea598',
  Meadow:'#99ae60',Sand:'#e9cf93',Stone:'#a49d92',Water:'#418d9d',Snow:'#b6cfd5',Marsh:'#748350',Timber:'#b88050',
  Cobble:'#978975',Lava:'#763325',Grassland:'#88a35e','Forest-floor':'#5f794e',Desert:'#d59f58',Tundra:'#a7a996',
  Savanna:'#c7b567',Swamp:'#717345',Volcanic:'#856463',Badlands:'#bd7755',Jungle:'#46845e',Farmland:'#c8ae6b',
  Rocky:'#8d8174',Cobblestone:'#a29d90',Dirt:'#ae865f',Ice:'#7eb8c9',Astral:'#585087',Void:'#625584',
  'Cursed-ground':'#896482',Moss:'#8b9b46',Marble:'#dcd7ca',Glacier:'#91c4c9',Reeds:'#b8ae61'
}
const fields=['squareBrush','texture','diameter','alpha','ink','hardness','flow','scatter','textureScale','textureAngle','useGradient','gradient','pressure']

export function textureShelf(root:HTMLElement){
  const field=(id:string)=>root.querySelector<HTMLInputElement>('#'+id)!
  const texture=field('texture')
  const book=document.createElement('section')
  book.className='studio-textures'
  book.innerHTML=`
    <div class="atlas-pair"><input type="search" placeholder="Textures" aria-label="Search textures">
      <select aria-label="Texture list"><option>All</option><option>Nature</option><option>Recent</option><option>Favourites</option></select></div>
    <div class="studio-swatches"></div>
    <div class="atlas-pair"><button type="button">Favourite</button><label><input type="checkbox">Keep ink</label></div>
    <details><summary>My brushes</summary>
      <select aria-label="Brush preset"></select>
      <div class="atlas-pair"><button type="button">Apply</button><button type="button">Remove</button></div>
      <input placeholder="New brush name" maxlength="36" aria-label="Brush name">
      <button type="button">Save current brush</button>
      <small role="status"></small>
    </details>`
  const [query,keep,name]=Array.from(book.querySelectorAll('input'))
  const [filter,presets]=Array.from(book.querySelectorAll('select'))
  const [fav,apply,remove,store]=Array.from(book.querySelectorAll('button'))
  const list=book.querySelector('.studio-swatches')!,note=book.querySelector('small')!
  const brushes=new Map<string,Preset>()
  const favourites=new Set<string>()
  let recent:string[]=[]
  try{
    const p=JSON.parse(localStorage.getItem(key)??'{}')
    for(const entry of p.brushes??[])if(Array.isArray(entry)&&typeof entry[0]==='string'&&textures.includes(entry[1]?.texture))brushes.set(entry[0],entry[1])
    for(const t of p.favourites??[])if(textures.includes(t))favourites.add(t)
    if(Array.isArray(p.recent))recent=p.recent.filter((t:string)=>textures.includes(t))
  }catch{}
  const persist=()=>{
    try{localStorage.setItem(key,JSON.stringify({brushes:[...brushes],favourites:[...favourites],recent}))}
    catch{note.textContent='Settings available for this session only.'}
  }
  function showPresets(){
    presets.replaceChildren(...Array.from(brushes.keys(),n=>new Option(n,n)))
    apply.disabled=remove.disabled=presets.disabled=!brushes.size
  }
  function draw(){
    const choices=filter.value==='All'?textures:filter.value==='Nature'?Object.keys(natureBrushes):filter.value==='Recent'?recent:[...favourites]
    const matches=choices.filter(t=>t.toLowerCase().includes(query.value.toLowerCase().trim()))
    list.replaceChildren()
    const defs=new Map<string,string>()
    for(const t of matches){
      const color=natureBrushes[t]?.ink??colours[t]??(t==='Plain'?field('ink').value:'#bba484')
      const fill=fillInk({id:'',kind:'paint',points:[[0,0]],texture:t,color},defs)||color
      const btn=document.createElement('button')
      btn.type='button';btn.dataset.texture=t;btn.title=t
      btn.setAttribute('aria-pressed',String(t===texture.value))
      btn.innerHTML='<svg viewBox="0 0 2 1" aria-hidden="true"><rect width="2" height="1" fill="#ead6ad"/><rect width="2" height="1" fill="'+fill+'"/></svg>'
      btn.append(document.createTextNode(t))
      btn.onclick=()=>{
        texture.value=t
        if(!keep.checked)field('ink').value=color
        texture.dispatchEvent(new Event('change',{bubbles:true}))
        root.querySelector<HTMLElement>('.atlas-stage')!.focus({preventScroll:true})
      }
      list.append(btn)
    }
    if(!matches.length)list.textContent='No matching textures.'
    else list.querySelector('svg')!.insertAdjacentHTML('afterbegin','<defs>'+[...defs.values()].join('')+'</defs>')
    fav.textContent=favourites.has(texture.value)?'Unfavourite':'Favourite'
    fav.title='Toggle favourite · '+texture.value
  }
  fav.onclick=()=>{
    if(!favourites.delete(texture.value))favourites.add(texture.value)
    persist();draw()
  }
  texture.addEventListener('change',event=>{
    if(event.isTrusted&&!keep.checked&&natureBrushes[texture.value])field('ink').value=natureBrushes[texture.value].ink
    recent=[texture.value,...recent.filter(t=>t!==texture.value)].slice(0,20)
    persist();if(book.isConnected)draw()
  })
  store.onclick=()=>{
    const label=name.value.trim()
    if(!label||brushes.has(label)){note.textContent='Choose a new brush name.';return}
    const data:Preset={}
    for(const id of fields){
      const el=field(id)
      data[id]=el.type==='checkbox'?String(el.checked):el.value
    }
    brushes.set(label,data);name.value='';showPresets();presets.value=label
    note.textContent='Saved locally.';persist()
  }
  apply.onclick=()=>{
    const data=brushes.get(presets.value)
    if(!data)return
    for(const id of fields){
      const el=field(id)
      if(typeof data[id]!=='string')continue
      if(el.type==='checkbox')el.checked=data[id]==='true'
      else el.value=data[id]
    }
    texture.dispatchEvent(new Event('change',{bubbles:true}))
    note.textContent='Applied '+presets.value
  }
  remove.onclick=()=>{brushes.delete(presets.value);showPresets();note.textContent='Removed.';persist()}
  query.oninput=filter.onchange=draw
  showPresets()
  return {book,draw}
}
