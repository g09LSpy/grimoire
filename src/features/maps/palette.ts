import {branded,sourceOf} from './pictures.ts'
import {catalogue,engraving,paintedGroups} from './catalogue.ts'
import {symbol} from '../../assets/symbols.ts'

// Original atlas engravings. All coordinates are relative to the centre of one cell.
const ink='#392b25', parchment='#f8e5b3', gold='#e8ae52', umber='#965430', moss='#617f49', water='#417e89'
const p=(fill:string,d:string,stroke=ink)=>`<path fill="${fill}" stroke="${stroke}" d="${d}"/>`
const line=(d:string,stroke=ink)=>p('none',d,stroke)
const dot=(fill:string,r:number,cx=0,cy=0)=>`<circle fill="${fill}" r="${r}" cx="${cx}" cy="${cy}"/>`
const radial=(n:number,art:string)=>Array.from({length:n},(_,i)=>`<g transform="rotate(${i*360/n})">${art}</g>`).join('')
const art:Record<string,string>={
  volcano:p('#765747','M-15 12-7 2-4-7H4L8 3 15 12Z')+
    p('#ea6132','M-11 7-4-7H4L9 5 4 2 2 7-1-2-4 3-5 0Z')+
    line('M-3-7H3M-1-10-4-14M2-11 5-14M-7-8-10-10',gold),
  cave:p('#a09573','M-15 10-12-2-4-11 6-10 13-1 15 10Z')+
    p('#382f2f','M-9 10Q-8-5 0-5T9 10Z')+line('M-12-2-7 0M-4-11-2-5M6-10 4-4M13-1 7 1M-3-4-2 1 0-4',ink)+line('M-9 12H7M-2 8H5',parchment),
  dunes:p('#e3ab57','M-15 4Q-4 1 0-9Q6-3 15 2L8 6Z')+
    p('#f5d894','M-15 8Q-4 7 5-3Q9 5 15 8Q6 6 1 10Z')+line('M5-3Q4 4-3 7M-2-6-4 0M-13 12H-6M5 11H10'),
  marsh:line('M-15 5H-5M-10 9H5M0 5H14M8 11H12M-2 13H3',water)+
    p(moss,'M-4 5-13-6Q-6-4-4 0L-6-13Q0-10-1 2L7-10Q6-1 1 5Z')+
    line('M9 2 11-7M-12 1-13-7')+dot(umber,2,11,-8)+dot(umber,2,-13,-8),
  reef:p('#d67e63','M-4 11-4 6-12 0-13-8-10-8-8-2-3 0-5-13-1-13 1-6 6-10 8-7 2-2 3 4 10 0 11-5 14-4 13 3 5 8 5 11Z')+
    line('M-13 11H-6M6 11H14M-6 14H7',water)+dot(parchment,2,-10,5),
  glacier:p('#76b4bd','M-15 7-10-6-6-4-2-14 3-6 9-9 15 7 5 11-6 11Z')+
    p('#e6f4eb','M-15 7-10-6-6-4-2-14 3-6 9-9 6 4 1 1-2 7-5 1-9 6Z')+
    line('M-2-14-2 5M9-9 10 1M-15 12H-9M6 13H13',water),
  palm:radial(7,p(moss,'M0 0Q-8-10 2-15L1-11 4-12Q6-6 0 0Z')+line('M0-2 1-9','#bfc76c'))+dot(umber,3),
  willow:p('#78533a','M-6 13-2 6-3-6H3L2 7 6 13Z')+
    p('#77975c','M-14 9Q-14-14 0-14T14 9L9 3 9 12 4 6 2 1 0 6-5 0-7 10-10 6Z')+
    line('M-10 2Q-8-9-3-10M-5-3-3-7M10 2Q8-8 3-10M5 0 4-5','#d6d48f'),
  stump:radial(6,p(umber,'M-6-6-4-12 1-15 5-7Z'))+dot('#e3b976',10)+dot('#be8851',7)+dot('#efca89',4)+line('M2-9 0-6 3-5M-8 6-4 4'),
  reeds:p('#809644','M-3 13-14-6-6 0-8-11-1 3 3-14 5 2 14-8 5 13Z')+
    line('M-5 9-11-4M0 10 2-6M7 6 11-2',parchment)+dot(umber,2,-11,-6)+dot(umber,2,3,-11),
  mushrooms:p(parchment,'M-8 11-6-4H-2L0 11ZM5 12 7 2H10L12 12Z')+
    p('#bc5037','M-15-2Q-5-23 5-2Q-4 2-15-2ZM2 4Q8-11 15 4Q9 7 2 4Z')+
    dot(parchment,2,-6,-8)+dot(parchment,1.4,-1,-5)+dot(parchment,1.5,8,1),
  crystal:p('#71569e','M-6 13-14-2-12-8-5-4-1-15 6-7 5-2 11-6 14 0 7 13Z')+
    p('#bbabe8','M-5-4-1-15 1-5 0 11ZM5-2 11-6 6 7Z')+line('M-11-3-6 8M1-5 6-7M5-2 3 10',parchment),
  windmill:p('#ecd5a2','M-9 14-6-4H6L9 14Z')+p(umber,'M-9-4 0-14 9-4ZM-2 14V8H2V14Z')+
    '<g transform="translate(0 -3) rotate(34)">'+radial(4,p(parchment,'M0 0V-12H4V-5H0Z'))+dot(gold,2)+'</g>',
  lighthouse:p(parchment,'M-8 13-4-5H4L8 13Z')+p('#b44834','M-6 1 4-4 5 1-7 6ZM-6-10 0-15 6-10Z')+
    p(gold,'M-5-10H5V-5H-5Z')+line('M-7-5H7M-2 13V9H2V13')+line('M-8-8-15-10M8-8 15-10',gold),
  tavern:p('#ddc08d','M-12-3H12V13H-12Z')+p('currentColor','M-15-2-10-11H10L15-2Z')+
    p(umber,'M-10 13V2H-4V13Z')+line('M1-5V13M-10-6H10')+p(gold,'M4 1H9V9H4ZM9 3H12V7H9'),
  castle:p('#c6b59b','M-14 13V-5H-7V0H-5V-10H5V0H7V-5H14V13Z')+
    p('currentColor','M-15-5-10-13-6-5ZM6-5 10-13 15-5ZM-6-10 0-15 6-10Z')+
    p(ink,'M-4 13V8Q0 1 4 8V13Z')+line('M0-6V-2M-10 0V4M10 0V4M-14 9H-8M8 9H14'),
  fountain:dot('#cabc9d',14)+dot(water,11)+radial(6,line('M0-4Q-4-7 0-10','#bfeedf'))+dot('#e1cd9b',5)+dot('#87c9ca',2),
  wagon:p('#654734','M-14-8H14V-5H-14ZM-14 5H14V8H-14ZM-2-14H2V-8H-2Z')+
    p(umber,'M-10-11H10V12H-10Z')+p(parchment,'M-8-9H8V10H-8Z')+line('M-8-6H8M-8-1H8M-8 4H8M-8 9H8'),
  altar:p('#948b7c','M-14-9H14V10H-14Z')+p('#d8c6a9','M-12-7H12V7H-12Z')+
    p('currentColor','M-5-9H5V13L0 10-5 13Z')+p(gold,'M0-5 3 0 0 5-3 0Z')+dot(gold,2,-9,-3)+dot(gold,2,9,-3),
  throne:p(umber,'M-12-9 0-15 12-9V12H-12Z')+p('currentColor','M-8-6H8V10H-8Z')+
    p(gold,'M-13-6H-8V8H-13ZM8-6H13V8H8ZM0-12 3-9 0-6-3-9Z')+line('M-6 8H6M-6-4H6',parchment),
  crate:p(umber,'M-13-13H13V13H-13Z')+line('M-6-12V12M0-12V12M6-12V12')+
    p('#d7a065','M-12-12H-8L12 8V12H8L-12-8ZM-12 12V8L8-12H12V-8L-8 12Z'),
  bookshelf:p(umber,'M-14-10H14V10H-14Z')+[-7,1].map((y,i)=>Array.from({length:6},(_,j)=>
    p([moss,gold,'currentColor',water][(i+j)%4],`M${j*4-12} ${y}h4v6h-4Z`)).join('')).join('')+line('M-12-5H12M-12 5H12',parchment),
  brazier:radial(3,p('#51463d','M-3-8-2-14H2L3-8Z'))+dot('#473b35',11)+dot('#d75721',8)+
    p('#ffda61','M-6 2-3-4-1-1 2-7 5 0Q5 9-3 6Z'),
  portal:dot('#433657',13)+radial(8,p('#baac9c','M-4-14H4L3-10H-3Z'))+
    line('M-7-2C-6-12 11-7 7 4S-10 6-4 0Q0-6 3 0L1 3','#acdcff')+dot(parchment,1)
}
export const stampKinds=Object.keys(art)
export function stampArt(kind:string):string {
  return Object.hasOwn(art,kind)
    ? `<g transform="scale(.03125)" fill="none" stroke="${ink}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round">${art[kind]}</g>`
    : ''
}

const shelves={
  Terrain:'mountain forest hill volcano cave dunes marsh reef glacier',
  Wilderness:'tree pine rock palm willow stump reeds mushrooms crystal camp',
  Settlements:'city castle windmill lighthouse tavern house roof gate tower temple stall well bridge ship shrine ruin statue fountain wagon',
  Interiors:'bed table rug chest barrel door stairs light altar throne crate bookshelf brazier portal',
  Markers:'token pin party secret trap'
}

const symbols=Object.entries(shelves).flatMap(([category,items])=>items.split(' ').map(id=>({
  id,name:id,category,tags:[id],family:id
})))
const isPainted=(c:{category:string})=>paintedGroups.includes(c.category)
const choices=[...catalogue.filter(isPainted),...catalogue.filter(c=>c.category==='Relief'),...symbols,...catalogue.filter(c=>c.category!=='Relief'&&!isPainted(c))]
/** The picture of a stamp, for a drawing one cell across. */
const portrait=(id:string)=>{
  const painting=branded(id)
  return painting?`<image href="${sourceOf(painting)}" x="-.5" y="-.5" width="1" height="1"/>`:engraving(id)||stampArt(id)||symbol(id)
}
const lookup=new Map(choices.map(c=>[c.id,c]))
const familyOf=(c:typeof choices[number])=>'variants' in c&&c.category!=='Illustrations'?c.category+'/'+c.family:c.id
export function searchStamps(query:string,category:string,list?:string[]){
  const words=query.trim().toLowerCase().split(/\s+/)
  const items=list?list.map(id=>lookup.get(id)).filter((c):c is typeof choices[number]=>!!c):choices
  return items.filter(c=>{
    if(category&&category!==c.category)return false
    const haystack=[c.id,c.name,c.category,...c.tags].join(' ').toLowerCase()
    return words.every(w=>haystack.includes(w)||w.length>3&&w.endsWith('s')&&haystack.includes(w.slice(0,-1)))
  })
}
function remembered(key:string):string[]{
  try{
    const list=JSON.parse(localStorage.getItem('atlas-'+key)??'[]')
    if(Array.isArray(list))return [...new Set(list.filter(id=>lookup.has(id)))]
  }catch{/* Preferences are optional in a private WebView. */}
  return []
}
function remember(key:string,list:string[]){
  try{localStorage.setItem('atlas-'+key,JSON.stringify(list))}catch{/* Keep current session. */}
}
export function palette(root:HTMLElement,choose:(kind:string,asset?:string)=>void){
  root.classList.add('stamp-shelf')
  root.innerHTML=`<style>
    .stamp-shelf :is(input,select){width:100%;min-width:0}
    .stamp-shelf .impressions{display:grid;grid-template-columns:repeat(auto-fill,minmax(3.35rem,1fr));gap:.22rem;max-height:17rem;overflow:auto;scrollbar-width:thin;padding:.2rem}
    .stamp-shelf .impressions button{display:grid;align-content:start;justify-items:center;gap:.12rem;padding:.17rem .05rem;margin:0;font-size:.78rem;line-height:1.1;min-width:0}
    .stamp-shelf .impressions svg{width:2.55rem;height:2.55rem;border-radius:4px;background:radial-gradient(#fff0cc,#e6c997);color:#b56341}
    .stamp-shelf .impressions span{font-size:.76rem;line-height:1.15;letter-spacing:0;text-transform:capitalize}
    .stamp-shelf .stamp-actions{display:grid;grid-template-columns:1fr 1fr;gap:.2rem}
    .stamp-shelf .stamp-actions button{font-size:.86rem;padding:.35rem .1rem}
  </style>
  <input type="search" aria-label="Search stamps" placeholder="Search stamps">
  <div class="atlas-pair"><select aria-label="Stamp collection"><option value="">All stamps</option><option>Favourites</option><option>Recent</option>${[...new Set(choices.map(c=>c.category))].map(k=>`<option>${k}</option>`).join('')}</select>
  <select id="plateStyle" aria-label="Stamp style"><option value="">All styles</option>
  ${[...new Set(catalogue.flatMap(c=>c.styles))].map(id=>'<option value="'+id+'">'+id+'</option>').join('')}</select>
  </div><div class="stamp-index"><button type="button" hidden>‹ Back</button><small aria-live="polite"></small></div><div class="impressions"></div>
  <div class="stamp-actions"><button type="button">Previous</button><button type="button">Next</button><button type="button">Favourite</button><button type="button">Randomise</button></div>`
  const search=root.querySelector('input')!,category=root.querySelector('select')!
  const style=root.querySelector<HTMLSelectElement>('#plateStyle')!
  const panel=root.querySelector<HTMLElement>('.impressions')!,status=root.querySelector('small')!
  const [prev,next,fav,random]=Array.from(root.querySelectorAll<HTMLButtonElement>('.stamp-actions button'))
  const back=root.querySelector<HTMLButtonElement>('.stamp-index button')!
  let family='',returnPage=0,returnTop=0
  let active='',page=0,recent=remembered('recent'),favourites=remembered('favourites')
  const limit=24
  const section=root.closest('#stamps')!
  const presets=section.querySelector<HTMLElement>('#stampPresets')!
  const spacing=section.querySelector<HTMLInputElement>('#spacing')!
  const mode=section.querySelector<HTMLSelectElement>('#placement')!
  const densities=[['Dense',.3],['Natural',.45],['Open',.85]] as const
  function syncDensity(){
    presets.hidden=!active||mode.value==='Single'
    presets.querySelectorAll('button').forEach((btn,i)=>btn.setAttribute('aria-pressed',String(+spacing.value===densities[i][1])))
  }
  function previewDensity(id:string){
    const symbolArt=portrait(id)
    presets.replaceChildren(...densities.map(([name,step])=>{
      const b=document.createElement('button')
      b.type='button';b.title=name+' · '+step+' stamp widths'
      const n=Math.floor(1.9/step)+1
      const marks=Array.from({length:n},(_,i)=>{
        const x=(i-(n-1)/2)*step
        return `<g transform="translate(${x} ${x*.25})">${symbolArt}</g>`
      })
      b.innerHTML=`<svg viewBox="-1.5 -.8 3 1.6" aria-hidden="true">${marks.join('')}</svg>${name}`
      b.onclick=()=>{
        spacing.value=String(step)
        spacing.dispatchEvent(new Event('input',{bubbles:true}))
        spacing.dispatchEvent(new Event('change',{bubbles:true}))
      }
      return b
    }))
    syncDensity()
  }
  spacing.addEventListener('input',syncDensity)
  mode.addEventListener('change',syncDensity)
  function redraw(reset=true){
    const value=category.value
    const list=value==='Recent'?recent:value==='Favourites'?favourites:undefined
    const styled=(c:object)=>!style.value||'styles' in c&&Array.isArray(c.styles)&&c.styles.includes(style.value)
    const matches=searchStamps(search.value,list?'':value,list).filter(styled)
    const groups=new Map<string,typeof matches>()
    for(const c of matches){
      const key=familyOf(c)
      if(family&&family!==key)continue
      const id=family||list?c.id:key
      const group=groups.get(id)
      if(group)group.push(c)
      else groups.set(id,[c])
    }
    back.hidden=!family
    const pages=Math.max(1,Math.ceil(groups.size/limit))
    page=Math.max(0,Math.min(pages-1,page))
    status.textContent=(groups.size?(pages>1?(page+1)+' / '+pages:groups.size+(family?' variants':' results')):'No matches')+(active?' · '+lookup.get(active)?.name:'')
    prev.disabled=page===0;next.disabled=page===pages-1
    fav.disabled=!active;fav.textContent=favourites.includes(active)?'★ Saved':'☆ Favourite'
    random.disabled=!active||!catalogue.some(c=>c.family===lookup.get(active)?.family&&c.id!==active&&c.category===lookup.get(active)?.category)
    const top=panel.scrollTop
    panel.innerHTML=Array.from(groups).slice(page*limit,(page+1)*limit).map(([key,items])=>{
      const {id,name}=items.find(c=>c.id===active)??items[0]
      const title=items.length>1?name.replace(/ \d+$/,''):name
      return `<div><button type="button" title="${name}" data-stamp="${id}" aria-pressed="${id===active}">
        <svg viewBox="-.58 -.58 1.16 1.16" aria-hidden="true">${portrait(id)}</svg><span>${title}</span></button>
        ${items.length>1?`<button type="button" data-family="${key}" aria-label="Show ${items.length} ${title} variants">${items.length} variants</button>`:''}</div>`
    }).join('')
    panel.scrollTop=reset?0:top
  }
  function select(id:string){
    active=id
    recent=[id,...recent.filter(item=>item!==id)].slice(0,48)
    remember('recent',recent)
    redraw(false)
    if(branded(id)||engraving(id))choose('motif',id)
    else choose(id)
    previewDensity(id)
  }
  panel.onclick=event=>{
    const group=(event.target as Element).closest<HTMLButtonElement>('[data-family]')
    if(group){
      returnPage=page;returnTop=panel.scrollTop
      family=group.dataset.family!;page=0;redraw();return
    }
    const button=(event.target as Element).closest<HTMLButtonElement>('[data-stamp]')
    if(button)select(button.dataset.stamp!)
  }
  back.onclick=()=>{family='';page=returnPage;redraw();panel.scrollTop=returnTop}
  prev.onclick=()=>{page--;redraw()}
  next.onclick=()=>{page++;redraw()}
  fav.onclick=()=>{
    favourites=favourites.includes(active)?favourites.filter(id=>id!==active):[active,...favourites]
    remember('favourites',favourites);redraw(false)
  }
  random.onclick=()=>{
    const family=lookup.get(active)?.family
    const others=catalogue.filter(c=>c.family===family&&c.category===lookup.get(active)?.category&&c.id!==active)
    if(others.length)select(others[Math.floor(Math.random()*others.length)].id)
  }
  search.oninput=style.onchange=category.onchange=()=>{family='';page=0;redraw()}
  redraw()
  return select
}
