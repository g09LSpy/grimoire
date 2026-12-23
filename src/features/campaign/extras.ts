// What the entry form adds for campaign records, and how it is read back on save.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {links,validateLinks,type Link} from './engine.ts'
import {bindCombat,combat} from './encounter.ts'
import {bindReferences,citations,referenceSection,type Citation} from './references.ts'
import {bindRelations,relationSection} from './relations.ts'
import {dossierInputs,readDossier,templatePicker,templateText} from './dossier.ts'
import {bindDraw,drawPicker} from './tables.ts'
import {assertNoPendingEvent,bindSession,sessionLog} from './sessions.ts'
import {bindNote,noteTools} from './drafts.ts'
import {q} from './ui.ts'

const tableHelp='<p>Put one choice per line in Description. Write [[Tavern name]] in a line to roll on the table with that name, and {2d6} to roll dice. '+
  'Lines that all begin with a number or a range, such as 1-3: Wolves, come up that much more often. Roll them in Prep under Random tables.</p>'+
  '<p><small>With the purpose Names or Encounters you can also draw from the forms of NPCs and Prep. Those draws go through the lines in turn, from the numbered entry on.</small></p>'

const flags=(r:Row)=>`<div class="actions"><label><input id="spotlight" type="checkbox" `+
  `${r.fields.spotlight?'checked':''}>Pin on dashboard</label><label><input id="starred" type="checkbox" `+
  `${r.fields.starred?'checked':''}>Favourite</label></div>`

export function editExtras(r:Row,rows:Row[]){
  const k=r.kind
  if(k==='Campaign'&&!rows.some(x=>x.id===r.id))rows=[]
  return `<div class="stack" id="dossier">
    ${templatePicker(k)}
    ${k==='NPCs'?drawPicker(rows,'Names'):k==='Prep'?drawPicker(rows,'Encounters'):''}
    ${k==='Tables'?tableHelp:''}
    ${k==='Notes'?noteTools():''}
    ${k==='Sessions'?sessionLog():''}
    ${k==='Prep'?combat(r,rows):''}
    <div class="form-grid">${dossierInputs(r)}</div>
    ${flags(r)}
    ${relationSection(r,rows)}
    ${referenceSection()}
    </div>`
}

type Values=Record<string,unknown>
type Edited={relations:Link[],chosen:Citation[],field:(key:string)=>HTMLInputElement}
const readers=new WeakMap<HTMLElement,(v:Values)=>void>()

function readLinks(r:Row,values:Values,rows:Row[],{relations,chosen}:Edited){
  validateLinks(r,relations,rows)
  if(chosen.length||r.fields.citations)values.citations=chosen
  if(relations.length||r.fields.relations)values.relations=relations
}

function readFlags(values:Values){
  for(const key of ['starred','spotlight']){
    if(q(key).checked)values[key]=true
    else delete values[key]
  }
}

export function bindExtras(r:Row,rows:Row[]){
  const form=q('dossier'),body=q('body')
  if(!form)return
  const edited:Edited={
    relations:links(r),chosen:citations(r),
    field:s=>form.querySelector<HTMLInputElement>('[data-dossier="'+s+'"]')!
  }
  const append=(line:string)=>{body.value+=(body.value?'\n':'')+line;body.dispatchEvent(new Event('input'))}
  bindReferences(edited.chosen)
  bindRelations(edited.relations,rows,form,body)
  if(q('insert-template'))q('insert-template').onclick=()=>append(templateText(q('template').value))
  bindDraw(r,rows,append)
  if(r.kind==='Sessions')bindSession(r,rows,edited.field,body)
  if(r.kind==='Notes')bindNote(r,rows,append)
  const saveCombat=r.kind==='Prep'?bindCombat(r,rows):undefined
  readers.set(form,values=>{
    readLinks(r,values,rows,edited)
    readFlags(values)
    assertNoPendingEvent(r)
    readDossier(r,values,key=>edited.field(key).value)
    saveCombat?.(values)
  })
}

export function readExtras(r:Row,values:Values,rows:Row[]){
  readers.get(q('dossier'))?.(values)
}
