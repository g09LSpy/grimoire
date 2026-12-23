// The per-kind fields of a campaign record and their templates.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'
import {choicesOf,keys,name} from './schema.ts'
import {button,options} from './ui.ts'

export const templates:Record<string,string>={
  Town:'Local authority|Districts|Current trouble',Tavern:'Host|Patrons|Rumours',Dungeon:'Entrance|Hazards|Discoveries|Exit',
  Wilderness:'Terrain|Signs|Complication',Boss:'Opening move|Phases|Escape',Social:'Wants|Leverage|Concessions',
  Exploration:'Route|Obstacles|Discovery',
  Witness:'What they saw|What they hide',Merchant:'Stock|Terms|Contacts',Contact:'Favour owed|Leverage|Meeting place',
  Journal:'Events|Questions|Follow-up',Research:'Sources|Findings|Open questions'
}
export const templateText=(title:string)=>templates[title].split('|').map(s=>'## '+s+'\n').join('\n')

const templatesFor=(kind:string)=>kind==='NPCs'?['Witness','Merchant','Contact']:
  kind==='Prep'?Object.keys(templates).slice(0,7):kind==='Notes'?['Journal','Research']:[]

export function templatePicker(kind:string){
  const names=templatesFor(kind)
  return names.length?`<div class="actions"><select data-choice id="template" aria-label="Template">${options(names)}</select>`+
    `${button('insert-template','Append template')}</div>`:''
}

function control(spec:string,v:string){
  const attrs=`data-dossier="${e(name(spec))}"`,choices=choicesOf(spec)
  if(choices)return `<select ${attrs}>${options(['',...choices],v)}</select>`
  return spec.startsWith('*')?`<textarea ${attrs}>${e(v)}</textarea>`:`<input ${attrs} value="${e(v)}">`
}

export function dossierInputs(r:Row){
  const d=dossier(r)
  return keys(r).map(s=>
    `<label class="${s.startsWith('*')?'wide':''}">${e(name(s))}${control(s,d[name(s)]??'')}</label>`).join('')
}

export function dossierDetails(r:Row){
  return keys(r).map(s=>{
    const key=name(s),v=dossier(r)[key]
    return v?`<div><strong>${e(key)}</strong><div class="writing">${markdown(String(v))}</div></div>`:''
  }).join('')
}

// A quest's status and the entry's "Resolved" box say the same thing. Whichever just changed wins.
function syncQuest(r:Row,values:Record<string,unknown>,details:Record<string,string>){
  if(details.Status==='Completed'&&dossier(r).Status!=='Completed')values.done=true
  if(details.Status!=='Completed'&&dossier(r).Status==='Completed')values.done=false
  if(values.done)details.Status='Completed'
  else if(details.Status==='Completed')details.Status='Active'
}

// Write the edited fields into the record's values.
export function readDossier(r:Row,values:Record<string,unknown>,field:(key:string)=>string){
  const details={...dossier(r)}
  for(const s of keys(r))details[name(s)]=field(name(s))
  if(r.kind==='Quests')syncQuest(r,values,details)
  if(keys(r).length)values.dossier=details
}
