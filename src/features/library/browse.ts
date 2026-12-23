// The searchable list: toolbar, filters and one page of results.
import {escape as e} from '../../core/journal.ts'
import type {Item} from './data.ts'
import {textOf} from './catalog.ts'
import type {Shelf} from './shelf.ts'
import {btn,input,label,select} from './ui.ts'

export type Filters=Record<string,string>
export const filterKeys=['source','cr','type','size','group','ability','damage']
const damageTypes='Acid Bludgeoning Cold Fire Force Lightning Necrotic Piercing Poison Psychic Radiant Slashing Thunder'
const abilities=['Spellcasting','Legendary Actions','Reactions','Multiattack','Bonus Actions']

type Search={section:string,query:string,filters:Filters}

export function filterItems(all:Item[],{section,query,filters}:Search,favourites:string[],used:string[]){
  const {source,damage,ability}=filters
  const inSection=(x:Item)=>!section||section==='recipes'||x.id.startsWith(section+'/')||x.group===section
  const fromSource=(x:Item)=>!source||(source==='Favourites'?favourites.includes(x.id):
    source==='Recently used'?used.includes(x.id):Boolean(x.custom)===(source==='Homebrew'))
  const words=query.trim().toLowerCase(),hurts=damage?.toLowerCase()+' damage'
  const hits=all.filter(x=>
    inSection(x)&&textOf(x).includes(words)&&fromSource(x)&&
    ['cr','type','size','group'].every(k=>!filters[k]||String(x[k])===filters[k])&&
    (!damage||textOf(x).includes(hurts))&&(!ability||x.body.includes(ability)))
  if(source==='Recently used')hits.sort((a,b)=>used.indexOf(a.id)-used.indexOf(b.id))
  return hits
}

function filterFields({items,monster,gear}:Shelf,filters:Filters){
  const filter=(key:string,opts:string[])=>select(key,label(key),[['','All'],...opts.map(x=>[x,x])],filters[key])
  const values=(key:string)=>[...new Set(items.map(x=>String(x[key]??'')).filter(Boolean))].sort()
  const source=filter('source',['SRD 5.2.1','Homebrew','Favourites',...(monster?['Recently used']:[])])
  if(monster){
    return source+filter('cr',values('cr').sort((a,b)=>parseFloat(a)-parseFloat(b)))+filter('type',values('type'))+
      filter('size',values('size'))+filter('damage',damageTypes.split(' '))+filter('ability',abilities)
  }
  return source+(gear?filter('group',values('group')):'')
}

const sectionButtons=(groups:string[],section:string)=>groups.map(k=>
  '<button data-lib="category" data-action="rules" data-id="'+k+'" data-key="'+k+'" class="'+(k===section?'active':'')+'">'+
  label(k)+'</button>').join('')

function header(shelf:Shelf,section:string){
  const {tab,monster,gear}=shelf
  return '<div class="split"><h3>'+e(section?label(section):tab+' library')+'</h3><div class="actions">'+
    btn('new',monster?'New monster':gear?'New item':'New rule')+
    (gear?btn('category','Recipes','recipes')+btn('new-type','New recipe','recipe')+btn('packs','Inventory'):'')+btn('clear','Show all')+'</div></div>'
}

export function browseView(shelf:Shelf,{section,query,filters}:Search){
  const categories=shelf.tab==='Rules'?'<div class="actions">'+sectionButtons(shelf.groups,section)+'</div>':''
  return '<section class="panel stack">'+header(shelf,section)+categories+
    '<div class="form-grid">'+input('q','Search names & text',query,false,'id="filter" type="search"')+
    (section==='recipes'?'':filterFields(shelf,filters))+
    '</div><div id="matches"></div><small>SRD 5.2.1 · Wizards of the Coast LLC · CC BY 4.0 · See Legal for attribution. '+
    'Options beyond the SRD require manual entry.</small></section>'
}

function note({monster,favourites}:Shelf,section:string,x:Item){
  const detail=monster?'CR '+(x.cr??'—')+' · '+(x.type||'Creature'):
    section==='recipes'?(x.finished?'Delivered':(x.progress||0)+' / '+x.days+' days'):x.group
  return [favourites.includes(x.id)?'★':'',x.custom?'Homebrew':'',detail].filter(Boolean).join(' · ')
}

export const pageSize=50
export function resultsView(shelf:Shelf,section:string,hits:Item[],offset:number){
  const count=hits.length?(offset+1)+'–'+Math.min(offset+pageSize,hits.length)+' of '+hits.length:
    'No matches. Try Show all or create a record.'
  return '<div class="split"><small aria-live="polite">'+count+'</small><div class="actions">'+
    (offset?btn('prev','Previous'):'')+(hits.length>offset+pageSize?btn('next','Next'):'')+'</div></div>'+
    hits.slice(offset,offset+pageSize).map(x=>'<button class="row" data-lib="view" data-key="'+e(x.id)+'"><strong>'+
      e(x.title)+'</strong><small>'+e(note(shelf,section,x))+'</small></button>').join('')
}
