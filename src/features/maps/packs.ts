import {isPicture} from './pictures.ts'
import {saveFile} from '../../ui/save-file.ts'
import {framePicture} from '../pictures/frame.ts'
type Stamp={id:string,name:string,tags:string[],png:string}
type Pack={format:'grimoire-stamps',version:1,items:Stamp[]}
const maxBytes=24*1024*1024,perPage=12,smallest=256,largest=512
// Pictures kept for the ground, not for stamping, share the store and carry this tag.
const groundTag='grimoire:ground'
function check(value:unknown,reason:string):asserts value{
  if(!value)throw Error(reason)
}
const prefix='data:image/png;base64,'
export function readPack(raw:string):Pack{
  check(raw.length<=maxBytes,'Pack exceeds 24 MiB.')
  const data=JSON.parse(raw)
  check(data?.format==='grimoire-stamps'&&data.version===1&&Array.isArray(data.items)&&data.items.length>0&&data.items.length<=512,'Choose a Grimoire stamp pack with 1–512 items.')
  const items=data.items.map((item:Stamp)=>{
    check(typeof item?.name==='string'&&item.name.trim()&&item.name.length<=100,'Invalid stamp name.')
    check(Array.isArray(item.tags)&&item.tags.length<=24&&item.tags.every(t=>typeof t==='string'&&t.length<=48),'Invalid stamp tags.')
    check(typeof item.png==='string'&&item.png.length<=1500000&&/^data:image\/png;base64,iVBORw0KGgo[a-zA-Z0-9+/]+=*$/.test(item.png),'Invalid embedded PNG.')
    const header=atob(item.png.slice(prefix.length,prefix.length+32))
    const dim=new DataView(Uint8Array.from(header,c=>c.charCodeAt(0)).buffer)
    check(header.length===24&&header.slice(12,16)==='IHDR'&&[16,20].every(i=>dim.getUint32(i)>0&&dim.getUint32(i)<=largest),'Only PNGs up to 512 px are supported in packs.')
    return {id:crypto.randomUUID(),name:item.name.trim(),tags:[...item.tags],png:item.png}
  })
  return {format:'grimoire-stamps',version:1,items}
}

export function slices(width:number,height:number,cols:number,rows:number){
  check([width,height,cols,rows].every(n=>Number.isSafeInteger(n)&&n>0)&&cols<=width&&rows<=height&&cols*rows<=128,'Choose positive grid dimensions with at most 128 cells.')
  return Array.from({length:cols*rows},(_,i)=>{
    const x=i%cols,y=Math.floor(i/cols)
    const l=Math.round(x*width/cols),t=Math.round(y*height/rows)
    return [l,t,Math.round((x+1)*width/cols)-l,Math.round((y+1)*height/rows)-t] as const
  })
}

// Only static local paths and simple paint servers reach the image decoder.
// Neither the input document nor imported metadata is inserted into the page.
export function safeVector(text:string){
  check(text.length<=1000000&&!/<!(DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(text),'SVG must use standalone vector geometry.')
  const svg=new DOMParser().parseFromString(text,'image/svg+xml').documentElement
  check(svg.localName==='svg'&&svg.namespaceURI==='http://www.w3.org/2000/svg','Expected a complete SVG image.')
  const allowed=new Set('svg g defs linearGradient radialGradient stop clipPath rect path circle ellipse line polyline polygon title desc'.split(' '))
  const nodes=[svg,...Array.from(svg.querySelectorAll('*'))]
  check(nodes.length<=5000,'Simplify this SVG before importing.')
  for(const node of nodes){
    check(allowed.has(node.localName)&&node.namespaceURI===svg.namespaceURI,'Unsupported SVG element. Use outlined static artwork.')
    for(const attr of Array.from(node.attributes)){
      check(!/^(on|style$|href$|base$|src$)/i.test(attr.localName)&&!/[\\]|\/\*/.test(attr.value)&&
        (!/url\s*\(/i.test(attr.value)||/^url\(#[\w.-]+\)$/.test(attr.value)),'Remove scripts, external references and CSS from the SVG.')
    }
  }
  const view=(svg.getAttribute('viewBox')??'').trim().split(/[ ,]+/).map(Number)
  const w=view[2]||parseFloat(svg.getAttribute('width')||'256'),h=view[3]||parseFloat(svg.getAttribute('height')||'256')
  check([w,h].every(n=>Number.isFinite(n)&&n>0),'Invalid SVG dimensions.')
  if(!svg.hasAttribute('viewBox'))svg.setAttribute('viewBox','0 0 '+w+' '+h)
  svg.setAttribute('width',String(Math.max(1,Math.round(w*2048/Math.max(w,h)))))
  svg.setAttribute('height',String(Math.max(1,Math.round(h*2048/Math.max(w,h)))))
  return new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'})
}

async function decode(blob:Blob){
  const img=new Image(),url=URL.createObjectURL(blob)
  try{
    img.src=url
    await img.decode()
    check(img.naturalWidth*img.naturalHeight<=16777216,'Limit the source to 16 megapixels.')
    return img
  }finally{URL.revokeObjectURL(url)}
}
function raster(img:HTMLImageElement,rect:readonly [number,number,number,number],tint?:string){
  const [x,y,w,h]=rect,edge=Math.max(smallest,Math.min(largest,Math.max(w,h))),scale=edge/Math.max(w,h)
  const c=document.createElement('canvas')
  c.width=c.height=edge
  const g=c.getContext('2d')!
  g.imageSmoothingQuality='high'
  g.drawImage(img,x,y,w,h,(edge-w*scale)/2,(edge-h*scale)/2,w*scale,h*scale)
  if(tint){
    g.globalCompositeOperation='source-atop'
    g.globalAlpha=.52;g.fillStyle=tint;g.fillRect(0,0,edge,edge)
  }
  return c.toDataURL('image/png')
}
/** The same picture in fewer bytes, for the map itself. Browsers without WebP encoding keep the PNG. */
export async function compact(png:string){
  const img=new Image();img.src=png
  await img.decode()
  const c=document.createElement('canvas')
  c.width=img.naturalWidth;c.height=img.naturalHeight
  c.getContext('2d')!.drawImage(img,0,0)
  const small=c.toDataURL('image/webp',.9)
  return isPicture(small)&&small.length<png.length?small:png
}
// The middle square of a picture, as a tile for the ground.
function tile(img:HTMLImageElement){
  const side=Math.min(img.naturalWidth,img.naturalHeight)
  return raster(img,[(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side])
}
/** Let the DM frame a picture first. Gives nothing when they think better of it. */
export async function framed(file:File,title:string,shape:'whole'|'square'){
  const kept=await framePicture(file,{title,shape,most:largest})
  return kept&&new File([kept.blob],file.name,{type:kept.blob.type})
}
async function identity(png:string){
  const digest=await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(png.slice(prefix.length)),c=>c.charCodeAt(0)))
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
}
function store(changes:Stamp[]=[],remove?:string):Promise<Stamp[]>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('grimoire-personal-stamps',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('art',{keyPath:'id'})
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      try{
        const tx=db.transaction('art',changes.length||remove?'readwrite':'readonly'),table=tx.objectStore('art')
        for(const s of changes)table.put(s)
        if(remove)table.delete(remove)
        const read=table.getAll()
        tx.oncomplete=()=>{db.close();resolve(read.result)}
        tx.onabort=()=>{db.close();reject(tx.error)}
      }catch(err){db.close();reject(err)}
    }
  })
}

export function packs(root:HTMLElement,choose:(png:string)=>void,message:(s:string)=>void){
  root.innerHTML=`<details><summary>My pictures</summary>
    <label>Name<input name="title" maxlength="80"></label>
    <label>Tags, separated by commas<input name="tags" maxlength="300"></label>
    <div class="atlas-pair"><label>Columns<input name="columns" type="number" min="1" max="128" value="1"></label>
    <label>Rows<input name="rows" type="number" min="1" max="128" value="1"></label></div>
    <label>Add pictures, a sheet or a pack<input name="upload" type="file" multiple accept=".png,.webp,.jpg,.jpeg,.svg,.json"></label>
    <small>Leave columns and rows at 1 for one stamp per picture. See-through PNG pictures look best. They stay on this device, and a map carries a copy of the ones it uses.</small>
    <label>Search my pictures<input name="query" type="search"></label>
    <label><input type="checkbox" name="useTint">Tint when placing</label>
    <label>Tint<input name="tint" type="color" value="#ac593f"></label>
    <output></output><div class="atlas-kit"></div>
    <button type="button" name="prev">Previous</button><button type="button" name="next">Next</button>
    <button type="button" name="export">Export matches</button>
    <button type="button" name="edit">Update selected</button>
    <button type="button" name="remove">Remove selected</button>
    </details>`
  const field=(k:string)=>root.querySelector<HTMLInputElement>('[name="'+k+'"]')!
  const panel=root.querySelector<HTMLElement>('.atlas-kit')!,status=root.querySelector('output')!
  let all:Stamp[]=[],page=0,active=''
  const tags=()=>field('tags').value.split(',').map(t=>t.trim().slice(0,48)).filter(Boolean).slice(0,24)
  const grounds=()=>all.filter(s=>s.tags.includes(groundTag))
  const matches=()=>all.filter(s=>!s.tags.includes(groundTag)&&[s.name,...s.tags].join(' ').toLowerCase().includes(field('query').value.trim().toLowerCase()))
  const fail=(e:unknown)=>message(String(e))
  function use(s:Stamp){
    active=s.id;field('title').value=s.name;field('tags').value=s.tags.join(', ');draw()
    if(!field('useTint').checked)return choose(s.png)
    const img=new Image();img.src=s.png
    img.decode().then(()=>{if(active===s.id)choose(raster(img,[0,0,img.naturalWidth,img.naturalHeight],field('tint').value))}).catch(fail)
  }
  function draw(){
    const list=matches()
    page=Math.max(0,Math.min(page,Math.ceil(list.length/perPage)-1))
    field('prev').disabled=!page;field('next').disabled=(page+1)*perPage>=list.length
    field('remove').disabled=field('edit').disabled=!active
    status.textContent=list.length+' matches'+(list.length?' · Page '+(page+1):'')
    panel.replaceChildren()
    for(const s of list.slice(page*perPage,(page+1)*perPage)){
      const button=document.createElement('button'),icon=document.createElement('img')
      button.type='button';button.title=[s.name,...s.tags].join(' · ')
      button.setAttribute('aria-pressed',String(s.id===active))
      icon.src=s.png;icon.alt='';icon.style.width='100%'
      button.append(icon,s.name)
      button.onclick=()=>{
        use(s)
      }
      panel.append(button)
    }
  }
  async function save(changes:Stamp[],remove?:string){
    all=await store(changes,remove);active='';page=0;draw()
  }
  async function upload(file:File,place=false){
    check(file.size<=maxBytes,'Source exceeds 24 MiB.')
    const items:Stamp[]=[]
    if(/\.json$/i.test(file.name)){
      for(const item of readPack(await file.text()).items){
        const img=new Image();img.src=item.png;await img.decode()
        const png=raster(img,[0,0,img.naturalWidth,img.naturalHeight])
        items.push({...item,id:await identity(png),png})
      }
    }else{
      check(/\.(png|jpe?g|webp|svg)$/i.test(file.name),'Use PNG, JPEG, WebP or static SVG.')
      const img=await decode(/\.svg$/i.test(file.name)?safeVector(await file.text()):file)
      const cells=slices(img.naturalWidth,img.naturalHeight,+field('columns').value,+field('rows').value)
      const name=field('title').value.trim()||file.name.replace(/\.[^.]+$/,'').slice(0,80)||'Stamp'
      for(const [i,cell] of cells.entries()){
        const png=raster(img,cell)
        items.push({id:await identity(png),name:name+(cells.length>1?' '+(i+1):''),tags:tags(),png})
      }
    }
    field('query').value=''
    await save(items)
    message('Imported '+items.length+' stamp cells. Matching artwork shares one entry.')
    if(place)use(items[0])
  }
  field('upload').onchange=()=>{
    const files=Array.from(field('upload').files??[])
    field('upload').value=''
    if(files.length===1)return void upload(files[0],!/\.json$/i.test(files[0].name)).catch(fail)
    const failed:string[]=[]
    files.reduce((queue,file)=>queue.then(()=>upload(file)).catch(()=>{failed.push(file.name)}),Promise.resolve())
      .then(()=>{if(failed.length)message('Added '+(files.length-failed.length)+' of '+files.length+'. These could not be read: '+failed.join(', '))})
  }
  field('query').oninput=()=>{page=0;draw()}
  field('prev').onclick=()=>{page--;draw()}
  field('next').onclick=()=>{page++;draw()}
  field('edit').onclick=()=>{
    const item=all.find(s=>s.id===active)
    if(item)save([{...item,name:field('title').value.trim()||item.name,tags:tags()}]).catch(fail)
  }
  field('remove').onclick=()=>{
    const item=all.find(s=>s.id===active)
    if(item&&confirm('Remove '+item.name+' from personal stamps? Placed stamps stay on their maps.'))save([],active).catch(fail)
  }
  field('export').onclick=()=>{
    const items=matches()
    if(!items.length||items.length>512)return message('Filter the library to 1–512 stamps.')
    const blob=new Blob([JSON.stringify({format:'grimoire-stamps',version:1,items})],{type:'application/json'})
    if(blob.size>maxBytes)return message('Filter the library to export less than 24 MiB.')
    saveFile(blob,'grimoire-stamps.json').then(said=>said&&message(said)).catch(fail)
  }
  const opened=save([]).catch(fail)
  return {
    selection:()=>JSON.stringify({format:'grimoire-stamps',version:1,items:matches()}),
    take:(file:File)=>upload(file,true),
    async grounds(){await opened;return grounds()},
    async addGround(file:File){
      check(file.size<=maxBytes,'Source exceeds 24 MiB.')
      const png=tile(await decode(file)),name=file.name.replace(/\.[^.]+$/,'').slice(0,80)||'Ground'
      const item={id:'ground-'+await identity(png),name,tags:[groundTag],png}
      await save([item])
      return item
    },
    removeGround:(id:string)=>save([],id),
    importPack:(raw:string)=>upload(new File([raw],'homebrew.json',{type:'application/json'}))
  }
}
