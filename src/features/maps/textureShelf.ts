import {fillInk,textures} from './terrain.ts'
import {natureBrushes} from './nature.ts'
import {grounds} from './painted.ts'
import {brand,branded,keep as keepPicture,sourceOf} from './pictures.ts'
import {compact,framed} from './packs.ts'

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
const painted=Object.keys(grounds).map(id=>brand+id)
type OwnGround={id:string,name:string,png:string}
// Where pictures of the DM's own are kept. packs.ts provides it.
export type Shelf={grounds():Promise<OwnGround[]>,addGround(file:File):Promise<OwnGround>,removeGround(id:string):Promise<unknown>}
const fields=['squareBrush','tip','texture','diameter','alpha','ink','hardness','flow','scatter','textureScale','textureAngle','useGradient','gradient','pressure','coastRough']

export function textureShelf(root:HTMLElement,library:Shelf,say:(text:string)=>void){
  const field=(id:string)=>root.querySelector<HTMLInputElement>('#'+id)!
  const texture=field('texture')
  const book=document.createElement('section')
  book.className='studio-textures'
  book.innerHTML=`
    <div class="atlas-pair"><input type="search" placeholder="Textures" aria-label="Search textures">
      <select aria-label="Texture list"><option>All</option><option>Painted</option><option>My pictures</option><option>Nature</option><option>Recent</option><option>Favourites</option></select></div>
    <div class="studio-swatches"></div>
    <label class="own-ground">Use a picture of my own<input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Use a picture of my own as texture"></label>
    <button type="button" hidden>Remove this picture</button>
    <div class="atlas-pair"><button type="button">Favourite</button><label><input type="checkbox">Keep ink</label></div>
    <details><summary>My brushes</summary>
      <select aria-label="Brush preset"></select>
      <div class="atlas-pair"><button type="button">Apply</button><button type="button">Remove</button></div>
      <input placeholder="New brush name" maxlength="36" aria-label="Brush name">
      <button type="button">Save current brush</button>
      <small role="status"></small>
    </details>`
  const [query,picture,keep,name]=Array.from(book.querySelectorAll('input'))
  const [filter,presets]=Array.from(book.querySelectorAll('select'))
  const [drop,fav,apply,remove,store]=Array.from(book.querySelectorAll('button'))
  const list=book.querySelector('.studio-swatches')!,note=book.querySelector('small')!
  const brushes=new Map<string,Preset>()
  const favourites=new Set<string>()
  let recent:string[]=[]
  const own=new Map<string,OwnGround>()
  const known=(t:unknown):t is string=>typeof t==='string'&&(textures.includes(t)||painted.includes(t)||t.startsWith(brand+'own-'))
  const title=(t:string)=>grounds[branded(t)??'']?.title??own.get(t)?.name??t
  try{
    const p=JSON.parse(localStorage.getItem(key)??'{}')
    for(const entry of p.brushes??[])if(Array.isArray(entry)&&typeof entry[0]==='string'&&known(entry[1]?.texture))brushes.set(entry[0],entry[1])
    for(const t of p.favourites??[])if(known(t))favourites.add(t)
    if(Array.isArray(p.recent))recent=p.recent.filter(known)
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
    const choices=filter.value==='All'?[...painted,...own.keys(),...textures]:filter.value==='Painted'?painted:filter.value==='My pictures'?[...own.keys()]:filter.value==='Nature'?Object.keys(natureBrushes):filter.value==='Recent'?recent:[...favourites]
    const matches=choices.filter(t=>(t.startsWith(brand+'own-')?own.has(t):true)&&title(t).toLowerCase().includes(query.value.toLowerCase().trim()))
    list.replaceChildren()
    const defs=new Map<string,string>()
    for(const t of matches){
      const id=branded(t),color=grounds[id??'']?.ink??natureBrushes[t]?.ink??colours[t]??(t==='Plain'?field('ink').value:'#bba484')
      const fill=id?'':fillInk({id:'',kind:'paint',points:[[0,0]],texture:t,color},defs)||color
      const btn=document.createElement('button')
      btn.type='button';btn.dataset.texture=t;btn.title=title(t)
      btn.setAttribute('aria-pressed',String(t===texture.value))
      if(id){
        const img=document.createElement('img')
        img.src=sourceOf(id);img.alt='';img.loading='lazy';btn.append(img)
      }else btn.innerHTML='<svg viewBox="0 0 2 1" aria-hidden="true"><rect width="2" height="1" fill="#ead6ad"/><rect width="2" height="1" fill="'+fill+'"/></svg>'
      btn.append(document.createTextNode(title(t)))
      btn.onclick=()=>{
        texture.value=t
        if(!keep.checked)field('ink').value=color
        texture.dispatchEvent(new Event('change',{bubbles:true}))
        root.querySelector<HTMLElement>('.atlas-stage')!.focus({preventScroll:true})
      }
      list.append(btn)
    }
    if(!matches.length)list.textContent=filter.value==='My pictures'?'Add a picture below and paint with it.':'No matching textures.'
    else list.querySelector('svg')?.insertAdjacentHTML('afterbegin','<defs>'+[...defs.values()].join('')+'</defs>')
    fav.textContent=favourites.has(texture.value)?'Unfavourite':'Favourite'
    fav.title='Toggle favourite · '+title(texture.value)
    drop.hidden=!own.has(texture.value)
  }
  async function learnOwn(item:OwnGround){
    const value=brand+keepPicture(await compact(item.png))
    if(own.has(value))return value
    own.set(value,item);root.querySelector('#ownGrounds')!.append(new Option(item.name,value))
    return value
  }
  picture.onchange=()=>{
    const file=picture.files?.[0]
    picture.value=''
    if(file)framed(file,'The square repeats across the map.','square').then(tile=>tile&&library.addGround(tile).then(learnOwn)).then(value=>{
      if(!value)return
      query.value='';filter.value='My pictures'
      texture.value=value;texture.dispatchEvent(new Event('change',{bubbles:true}))
      say('Your picture is the texture now. Paint, fill or draw a room with it.')
    }).catch(error=>say(String(error)))
  }
  drop.onclick=()=>{
    const value=texture.value,item=own.get(value)
    if(!item||!confirm('Remove '+item.name+' from my textures? Maps that use it keep it.'))return
    own.delete(value)
    for(const option of root.querySelectorAll<HTMLOptionElement>('#ownGrounds option'))if(option.value===value)option.remove()
    texture.value='Plain';texture.dispatchEvent(new Event('change',{bubbles:true}))
    library.removeGround(item.id).catch(error=>say(String(error)))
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
    const saved=brushes.get(presets.value)
    if(!saved)return
    if(saved.texture.startsWith(brand+'own-')&&!own.has(saved.texture)){note.textContent='The picture of this brush was removed.';return}
    // Brushes saved before there were tips knew only the square one.
    const data:Preset={tip:saved.squareBrush==='true'?'square':'round',...saved}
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
  library.grounds().then(items=>Promise.all(items.map(learnOwn))).then(items=>{if(items.length)draw()}).catch(()=>{})
  return {book,draw}
}
