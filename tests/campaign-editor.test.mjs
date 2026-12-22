import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,buildIndex} from '../src/core/journal.ts'
import {filterEntries} from '../src/features/campaign/chapters.ts'
import {dossierDetails,readDossier,templateText} from '../src/features/campaign/dossier.ts'
import {duplicate} from '../src/features/campaign/editor.ts'
import {backlinks} from '../src/features/campaign/relations.ts'
import {citations} from '../src/features/campaign/references.ts'
import {drawChoice} from '../src/features/campaign/tables.ts'
import {previousSession} from '../src/features/campaign/sessions.ts'
import {draftKey} from '../src/features/campaign/drafts.ts'

test('chapter filters combine type, collection, timeline order and flags',()=>{
  const a=entry('Places','A','',{dossier:{Date:'10',Collection:'Coast'},starred:true})
  const b=entry('Places','B','',{dossier:{Date:'2'},spotlight:true})
  const c=entry('Lore','C','')
  const entries=[a,b,c],search=buildIndex(entries)
  const titles=patch=>filterEntries(entries,search,{query:'',type:'All entries',collection:undefined,order:'Recent',...patch})
    .map(r=>r.title)
  assert.deepEqual(titles({type:'Places'}),['A','B'])
  assert.deepEqual(titles({collection:'Coast'}),['A'])
  assert.deepEqual(titles({order:'Timeline',type:'Places'}),['B','A'])
  assert.deepEqual(titles({order:'Favourites'}),['A'])
  assert.deepEqual(titles({order:'Pinned'}),['B'])
})

test('a quest status and its resolved box stay in step',()=>{
  const quest=entry('Quests','Q','',{dossier:{Status:'Active'}})
  const save=(row,status,values={})=>{
    readDossier(row,values,key=>key==='Status'?status:'')
    return [values.done,values.dossier.Status]
  }
  assert.deepEqual(save(quest,'Completed'),[true,'Completed'])
  const done=entry('Quests','Q','',{done:true,dossier:{Status:'Completed'}})
  assert.deepEqual(save(done,'Active',{done:true}),[false,'Active'])
  assert.deepEqual(save(done,'Completed',{done:false}),[false,'Active'])
  const plain={}
  readDossier(entry('Homebrew','x'),plain,()=>'')
  assert.deepEqual(plain,{})
})

test('dossier text is escaped and templates become headings',()=>{
  const html=dossierDetails(entry('Places','P','',{dossier:{Ruler:'<img>'}}))
  assert.match(html,/&lt;img&gt;/)
  assert.doesNotMatch(html,/<img>/)
  assert.equal(templateText('Social'),'## Wants\n\n## Leverage\n\n## Concessions\n')
})

test('backlinks find relationships and wiki links in text, notes and fields',()=>{
  const target=entry('Places','Saltwatch')
  const related=entry('NPCs','A','',{relations:[{role:'Located in',id:target.id}]})
  const inBody=entry('Notes','B','See [[Saltwatch]]')
  const inField=entry('Lore','C','',{dossier:{Date:'[[Saltwatch]]'}})
  const inNote=entry('Lore','D')
  inNote.notes=[{text:'[[Saltwatch]]',at:'',pinned:false}]
  const other=entry('Lore','E','Saltwatch')
  assert.deepEqual(backlinks(target,[target,related,inBody,inField,inNote,other]).map(r=>r.title),['A','B','C','D'])
  assert.deepEqual(citations(entry('NPCs','n','',{citations:[{id:'spells/x',title:'X'},{id:'bad/y',title:'Y'},{}]})),
    [{id:'spells/x',title:'X'}])
})

test('table draws start at the seed and wrap, and recaps come from the latest other session',()=>{
  const table=entry('Tables','Names','Ana\n\nBren\nCato',{dossier:{'Next entry':'2'}})
  assert.deepEqual([0,1,2].map(i=>drawChoice(table,i)),['Bren','Cato','Ana'])
  assert.equal(drawChoice(entry('Tables','Empty'),0),undefined)
  const current=entry('Sessions','Now','body')
  const old={...entry('Sessions','Old','old'),updatedAt:'2025-01-01'}
  const later={...entry('Sessions','Later','later'),updatedAt:'2026-01-01'}
  assert.equal(previousSession(current,[current,old,later,entry('Sessions','Blank')]).title,'Later')
})

test('a duplicate starts unplayed and a draft key follows the saved revision',()=>{
  const source=entry('Prep','Ambush','b',{done:true,spotlight:true,fight:{},dossier:{Outcome:'Won',Rewards:'Gold'}})
  source.tags=['combat']
  const copy=duplicate(source)
  assert.equal(copy.title,'Ambush (copy)')
  assert.notEqual(copy.id,source.id)
  assert.deepEqual(copy.fields,{dossier:{Outcome:'',Rewards:'Gold'}})
  assert.deepEqual(copy.tags,['combat'])
  assert.equal(source.fields.done,true)
  const campaign=entry('Campaign','C')
  assert.equal(draftKey(campaign,source,[source]),'note-draft:'+JSON.stringify([campaign.id,source.id,1]))
  assert.equal(draftKey(campaign,source,[]),'note-draft:'+JSON.stringify([campaign.id,'new',1]))
})
