// The searchable list: shelves, filters and one page of results.
import {escape as e} from '../../core/journal.ts'
import {challenge} from '../../homebrew/calc.ts'
import {challenges,sizes} from '../../homebrew/schema.ts'
import {forCreature} from '../../ui/art.ts'
import {filterBar,list,type Choice,type ListRow} from '../../ui/components.ts'
import {bestiaryFrame,type BestiarySearch} from './bestiary.ts'
import {choicesFor,suits} from '../gear/cards.ts'
import {faceOf} from '../gear/face.ts'
import {gearKind,shelfOf,shelves as wareShelves} from '../gear/kinds.ts'
import {gearParts} from '../gear/nav.ts'
import {versions,worthOf} from '../gear/worth.ts'
import {statuses} from '../campaign/status.ts'
import type {Item} from './data.ts'
import {textOf} from './catalog.ts'
import {excerpt} from './leaf.ts'
import type {Shelf} from './shelf.ts'
import {btn,label,price} from './ui.ts'

export type Filters=Record<string,string>
export const filterKeys=['source','crFrom','crTo','cr','kind','type','size','group','status','ability','damage','rarity','cost']
const damageTypes='Acid Bludgeoning Cold Fire Force Lightning Necrotic Piercing Poison Psychic Radiant Slashing Thunder'
const abilities=['Spellcasting','Legendary Actions','Reactions','Multiattack','Bonus Actions']

export type Search={section:string,query:string,filters:Filters}

/** "Medium or Small" is found under both. */
const sizesOf=(x:Item)=>String(x.size??'').split(/ or |, /).filter(Boolean)

export function filterItems(all:Item[],{section,query,filters}:Search,favourites:string[],used:string[]){
  const {source,damage,ability}=filters
  const inSection=(x:Item)=>!section||section==='recipes'||x.id.startsWith(section+'/')||x.group===section
  const fromSource=(x:Item)=>!source||(source==='Favourites'?favourites.includes(x.id):
    source==='Recently used'?used.includes(x.id):Boolean(x.custom)===(source==='Homebrew'))
  const words=query.trim().toLowerCase(),hurts=damage?.toLowerCase()+' damage'
  const from=filters.crFrom?challenge(filters.crFrom):undefined,to=filters.crTo?challenge(filters.crTo):undefined
  // A range that was entered the wrong way round still means the range.
  const [least,most]=from!==undefined&&to!==undefined&&from>to?[to,from]:[from??-1,to??Infinity]
  const rated=(x:Item)=>{
    if(from===undefined&&to===undefined)return true
    const cr=challenge(String(x.cr??''))
    return cr>=least&&cr<=most
  }
  const hits=all.filter(x=>
    inSection(x)&&rated(x)&&(!filters.kind||placeOf(x,filters.kind)===filters.kind)&&textOf(x).includes(words)&&fromSource(x)&&
    (!filters.size||sizesOf(x).includes(filters.size))&&
    ['cr','type','group','status'].every(k=>!filters[k]||String(x[k])===filters[k])&&
    (!damage||textOf(x).includes(hurts))&&(!ability||x.body.includes(ability))&&
    (!(filters.rarity||filters.cost)||suits(x,filters)))
  if(source==='Recently used')hits.sort((a,b)=>used.indexOf(a.id)-used.indexOf(b.id))
  return hits
}

const wares=new Set<string>(wareShelves.map(([id])=>id))
/** The kind of a creature, or the shelf of an item when `kind` names one. */
const placeOf=(x:Item,kind:string)=>wares.has(kind)?shelfOf(x):kindOf(x)

/** Values in the order the rules give them. What the rules do not know comes last, by name. */
export function inOrder(values:string[],known:readonly string[]=[]){
  const place=(v:string)=>known.includes(v)?known.indexOf(v):known.length
  return [...values].sort((a,b)=>place(a)-place(b)||a.localeCompare(b,undefined,{numeric:true}))
}

export function filterChoices({items,monster,gear}:Shelf,filters:Filters):Choice[]{
  // The closed box says what it filters, so a narrow column needs no labels above the boxes.
  const filter=(name:string,opts:readonly string[]):Choice=>({name,label:label(name),value:filters[name],
    options:[['',label(name)],...opts.map((x):[string,string]=>[x,name==='cr'?'CR '+x:x])]})
  const values=(key:string)=>[...new Set(items.map(x=>String(x[key]??'')).filter(Boolean))]
  const status=values('status').length?[filter('status',inOrder(values('status'),statuses))]:[]
  const source=filter('source',['SRD 5.2.1','Homebrew','Favourites',...(monster?['Recently used']:[])])
  if(monster){
    const ratings=inOrder(values('cr').filter(cr=>challenges.includes(cr)),challenges)
    const range=(name:string,word:string):Choice=>({name,label:word,value:filters[name],
      options:[['',word],...ratings.map((cr):[string,string]=>[cr,word+' '+cr])]})
    const kind:Choice={name:'kind',label:'Type',value:filters.kind,options:[['','Type'],...types.map((t):[string,string]=>[t,label(t)])]}
    return [source,range('crFrom','CR from'),range('crTo','CR to'),kind,
      filter('size',inOrder([...new Set(items.flatMap(sizesOf))],sizes)),filter('damage',damageTypes.split(' ')),filter('ability',abilities),...status]
  }
  return [source,...(gear?[...choicesFor(items,filters),filter('group',inOrder(values('group')))]:[]),...status]
}

const tab=(op:string,key:string,name:string,current:boolean,more='')=>
  '<button type="button" data-lib="'+op+'" data-key="'+key+'"'+more+(current?' aria-current="true"':'')+'>'+e(name)+'</button>'

/** The parts of a chapter, above the list. */
export function shelves({gear,groups}:Shelf,section:string){
  if(gear){
    const recipes=section==='recipes'
    return '<nav class="tabs shelves gear-nav" aria-label="Gear">'+gearParts.map(([id,name])=>id==='wares'?tab('wares','',name,!recipes):id==='recipes'?tab('category',id,name,recipes):tab('part',id,name,false)).join('')+
      '<span class="makers">'+(recipes?btn('new-type','New recipe','recipe'):btn('new','New item'))+'</span></nav>'
  }
  if(!groups.includes('spells'))return ''
  return '<nav class="tabs shelves" aria-label="Rules">'+tab('clear','','All',!section)+groups.map(k=>
    tab('category',k,label(k),k===section,' data-action="rules" data-id="'+k+'"')).join('')+'</nav>'
}

export function browseView(shelf:Shelf,search:BestiarySearch){
  const {monster,gear}=shelf,{section,query,filters}=search
  if(monster||gear&&section!=='recipes')return bestiaryFrame(shelf,search)
  const bar=filterBar({
    id:'filter',query,placeholder:'Search names and text',choices:section==='recipes'?[]:filterChoices(shelf,filters)
  })
  return '<div class="library" data-page="'+shelf.tab.toLowerCase()+'">'+shelves(shelf,section)+'<div class="triptych">'+
    '<div class="return">'+btn('back','‹ Back to the list')+'</div>'+
    '<section class="index" aria-label="Library list">'+bar+
    '<div class="split index-head"><p class="count" id="count" aria-live="polite"></p><div class="actions">'+
    '<span id="narrowed" hidden>'+btn('clear','Show all',section,'quiet')+'</span>'+
    (gear?'':btn('new','New rule'))+'</div></div>'+
    '<div id="matches"></div>'+
    '<p class="credit">SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0. See Legal. Options beyond the SRD are yours to add.</p></section>'+
    '<div class="beside"></div><section class="reading" id="reading" tabindex="-1" aria-label="Entry"></section></div></div>'
}

export const isNarrowed=({query,filters}:Search)=>Boolean(query.trim()||Object.values(filters).some(Boolean))

const levels=(x:Item)=>x.level===0?'Cantrip':x.level?'Level '+x.level:''
/** "Large Dragon", or whatever the entry says about itself. */
export const creatureKind=(x:Item)=>x.custom?[x.size,x.type].filter(Boolean).join(' '):String(x.creature??'').replace(/, [^,()]+$/,'')
const plainGroup=(x:Item)=>String(x.group??'').replace(/ \(.*/,'')

function about(shelf:Shelf,section:string,x:Item){
  if(shelf.monster)return creatureKind(x)
  if(section==='recipes')return x.finished?'Delivered':(x.progress||0)+' of '+x.days+' days worked'
  if(shelf.gear)return [plainGroup(x),x.rarity].filter(Boolean).join(', ')
  const kind=section?'':label(x.group)
  if(x.group==='spells'&&x.school)return [kind,x.school].filter(Boolean).join(' · ')
  if(x.group==='subclasses')return [kind,x.parent].filter(Boolean).join(' · ')
  const text=x.group==='classes'?/Primary Ability\s*\|\s*([^|\n]+?)\s*\|/.exec(x.body)?.[1]??'':
    // Every condition opens with the same sentence.
    excerpt(x.body.replace(/^While you have the .+? following effects?\.\s*/,''),90)
  return [kind,text].filter(Boolean).join(' · ')
}

/** Of an item in several strengths no one price can be given. */
const valueOf=(x:Item)=>versions(x).length===1?worthOf(x):undefined
export function rowOf(shelf:Shelf,section:string,x:Item,shown?:string):ListRow{
  const {monster,gear,favourites}=shelf
  const row:ListRow={
    title:(favourites.includes(x.id)?'★ ':'')+x.title,badge:x.status||undefined,current:x.id===shown,
    about:[x.custom&&section!=='recipes'?'Homebrew':'',about(shelf,section,x)].filter(Boolean).join(' · '),
    picture:shelf.picture(x),attrs:{'data-lib':'view','data-key':x.id}
  }
  if(monster)return {...row,plate:pictureOf(x),glyph:'type-'+kindOf(x),figure:String(x.cr??'')||undefined,figureLabel:'CR',figureTitle:'Challenge Rating'}
  if(gear)return {...row,figure:section==='recipes'?undefined:price(valueOf(x))||undefined,...section==='recipes'?{}:{plate:faceOf(x).plate,glyph:'gear-'+gearKind(x)}}
  return {...row,figure:levels(x)||undefined}
}

export const types=['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead']
const kinds=new WeakMap<Item,string>()
export function kindOf(x:Item){
  let kind=kinds.get(x)
  if(!kind)kinds.set(x,kind=types.find(t=>String(x.type??'').toLowerCase().includes(t))??'monstrosity')
  return kind
}
const originOf=(x:Item)=>typeof x.derivedFrom==='string'&&x.derivedFrom.startsWith('monsters/')?x.derivedFrom:''
/** The picture of this very creature. A copy of an SRD creature keeps the one it was made from. */
export const ownPicture=(x:Item)=>x.custom?forCreature(originOf(x))??forCreature(x.title):forCreature(x.id)
/** The same for lists, where a home-made dragon may borrow the picture of its kind. An SRD creature never does. */
export const pictureOf=(x:Item)=>ownPicture(x)??(x.custom?forCreature('',x.type):undefined)

export const pageSize=50
export function countText(count:number,offset:number){
  if(!count)return 'No matches'
  return count>pageSize?(offset+1)+'–'+Math.min(offset+pageSize,count)+' of '+count:count+(count===1?' entry':' entries')
}
export function resultsView(shelf:Shelf,section:string,hits:Item[],offset:number,shown?:string){
  if(!hits.length)return '<p class="empty">No matches. Try Show all, or create an entry.</p>'
  const rows=hits.slice(offset,offset+pageSize).map(x=>rowOf(shelf,section,x,shown))
  // One entry with a picture gives its neighbours a symbol, so that the names stay in line.
  const mark=section==='recipes'||shelf.gear?'gear':'rules'
  const lined=rows.some(r=>r.picture)?rows.map(r=>({glyph:mark,...r})):rows
  return list(lined)+'<div class="actions">'+(offset?btn('prev','Previous'):'')+
    (hits.length>offset+pageSize?btn('next','Next'):'')+'</div>'
}
