import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {remapRecord} from '../src/app/remap.ts'
import {openState,castOf} from '../src/features/combat/cast.ts'
import {recap} from '../src/features/campaign/engine.ts'
import * as P from '../src/features/session/plan.ts'

const when=s=>new Date('2026-05-01T'+s+':00')
const session=(title,dossier={},more={})=>entry('Sessions',title,'',{dossier,...more})

test('tonight is what is in play, or else the earliest session that is planned',()=>{
  const old=session('Session 1',{Stage:'Finished'}),later=session('Session 4',{Stage:'Planning',Date:'2026-06-02'}),
    soon=session('Session 3',{Stage:'Planning',Date:'2026-05-12'}),undated=session('Session 2',{Stage:'Planning'})
  assert.equal(P.tonight([old]),undefined)
  assert.equal(P.tonight([old,undated,later,soon],when('12:00')),soon)
  assert.equal(P.tonight([old,undated,later,soon],new Date('2026-05-20T12:00')),later,'one that passed without being played does not stand in the way')
  assert.equal(P.tonight([soon],new Date('2026-05-20T12:00')),soon)
  const on=P.begin(later,when('19:00'))
  assert.equal(P.tonight([old,undated,on,soon]),on)
  assert.equal(P.lastSession([old,undated,soon]),old)
})
test('the last session is the one that ended last, whatever was edited since',()=>{
  const one=P.finish(P.begin(session('Session 1'),when('19:00')),when('22:00')),two=P.finish(P.begin(session('Session 2'),when('19:30')),when('23:00'))
  const edited=P.setField(one,'Rewards','A corrected sum',when('23:59'))
  assert.equal(P.lastSession([edited,two]),two)
  // Beside an old session stands the one before it, and not a later one.
  assert.equal(P.lastSession([edited,two],edited),undefined)
  assert.equal(P.lastSession([edited,two],two),edited)
})
test('titles go on counting',()=>{
  assert.equal(P.nextTitle([]),'Session 1')
  assert.equal(P.nextTitle([session('Session 9: Old'),session('Session 12: The bell')]),'Session 13')
  assert.equal(P.nextTitle([session('The beginning')]),'Session 2')
})
test('secrets and events are read as people and older versions wrote them',()=>{
  const text='# Tonight\n- [x] The grave is empty\n- [ ] Oda cannot swim\n* loose line\n   goes on\n\nplain'
  assert.deepEqual(P.readLines(text).map(l=>[l.text,l.told]),[['The grave is empty',true],['Oda cannot swim',false],['loose line goes on',false],['plain',false]])
  assert.deepEqual(P.readLines('[21:14] They ran\nNo time here').map(l=>[l.at,l.text]),[['21:14','They ran'],['','No time here']])
  assert.equal(recap('[21:14] They ran\nNo time here'),'• They ran\n• No time here')
  const old=entry('Sessions','Session 1','',{'Actual decisions':'They ran'})
  assert.deepEqual(P.eventsOf(old).map(l=>l.text),['They ran'])
  assert.deepEqual(P.eventsOf(P.jot(old,'And hid',when('20:00'))).map(l=>l.text),['They ran','And hid'])
})
test('a change to one line leaves every other line as it was written',()=>{
  const text='# Tonight\n\n* one\n   goes on\nplain words\n- [ ] two',name='Secrets and clues',value=r=>r.fields.dossier[name]
  let row=session('Session 1',{[name]:text})
  const ref=n=>({raws:[P.secretsOf(row)[n].raw],nth:0})
  row=P.putLine(row,name,ref(1),{told:true})
  assert.equal(value(row),'# Tonight\n\n* one\n   goes on\n- [x] plain words\n- [ ] two')
  const line=P.secretsOf(row)[0],without=P.cutLine(row,name,line)
  assert.equal(value(without),'# Tonight\n\n- [x] plain words\n- [ ] two')
  assert.equal(value(P.pasteLine(without,name,line)),value(row))
  assert.match(value(P.addLines(row,name,['- [x] told already','new'])),/two\n- \[x\] told already\n- \[ \] new$/)
})
test('a line is found by what it says, and its words are kept when it is gone',()=>{
  const name='Secrets and clues',row=session('Session 1',{[name]:'- [ ] a\n- [ ] b\n- [ ] a'}),ref={raws:['- [ ] a'],nth:1}
  const changed=P.putLine(row,name,ref,{text:'a, and more'})
  assert.deepEqual(P.secretsOf(changed).map(l=>l.text),['a','b','a, and more'])
  // Another device took the line away meanwhile.
  assert.deepEqual(P.secretsOf(P.putLine(session('Session 1',{[name]:'- [ ] b'}),name,ref,{text:'my words'})).map(l=>l.text),['b','my words'])
})
test('a heading typed into a line stays one line, and a removed line does not split its neighbour',()=>{
  const name='Events',value=r=>r.fields.dossier[name]
  let row=session('Session 1',{[name]:'wolves'})
  const ref={raws:['wolves'],nth:0}
  for(const text of ['# wolves','# wolves came','# wolves came by'])row=P.putLine(row,name,ref,{text})
  assert.equal(value(row),'wolves came by')
  row=session('Session 1',{[name]:'- a\n  a2\n- b\n- c\n  c2'})
  const b=P.eventsOf(row)[1]
  row=P.putLine(P.cutLine(row,name,b),name,{raws:['- a\n  a2'],nth:0},{text:'short'})
  assert.equal(value(P.pasteLine(row,name,b)),'- short\n- b\n- c\n  c2')
})
test('words that were replaced stay in the history',()=>{
  const long='The company opened the grave at midnight and found nothing in it but a rope.'
  let row=P.setField(session('Session 1'),'Strong start',long,when('10:00'))
  row=P.setField(row,'Strong start',long+' A bell rang.',when('10:01'))
  row=P.setField(row,'Strong start','x',when('10:02'))
  for(let i=0;i<30;i++)row=P.jot(row,'Event '+i,new Date(when('10:03').getTime()+i*20*60000))
  assert.ok(row.history.some(v=>v.fields.dossier?.['Strong start']?.endsWith('A bell rang.')))
})
test('a quick note goes to tonight, or to the session that has just ended',()=>{
  const done=P.finish(P.begin(session('Session 1'),when('19:00')),when('22:00')),planned=session('Session 2',{Stage:'Planning'})
  assert.equal(P.noteTarget([done],when('23:00')),done)
  assert.equal(P.noteTarget([done],new Date('2026-05-03T12:00')),undefined)
  assert.equal(P.noteTarget([done,planned],when('23:00')),planned)
})
test('an evening of small changes takes one place in the history',()=>{
  let row=P.setField(session('Session 1'),'Strong start','Fire',when('10:00'))
  const written=row.history.length
  for(let i=1;i<9;i++)row=P.jot(row,'Event '+i,when('10:0'+i))
  assert.equal(row.history.length,written)
  assert.equal(P.eventsOf(row).length,8)
  let long=entry('Sessions','Session 2','careful words')
  for(let i=0;i<9;i++)long=P.jot({...long,revision:long.revision},'Later '+i,new Date(when('10:00').getTime()+i*20*60000))
  assert.ok(long.history.length<=4,'bursts take at most two places beside the current and the first')
  assert.equal(long.history.at(-1).fields.dossier,undefined,'the first version is still there')
})
test('planning links entries, and moving one leaves the other groups alone',()=>{
  const [a,b,c]=['A','B','C'].map(t=>entry('Scenes',t)),npc=entry('NPCs','Oda'),rows=[a,b,c,npc]
  let row=session('Session 1',{},{relations:[{role:'Parent',id:'arc'}]})
  for(const r of [a,npc,b,c])row=P.plan(row,r.id)
  assert.equal(P.plan(row,a.id),row)
  row=P.shift(row,rows,'scenes',a.id,1)
  assert.deepEqual(P.planned(row,rows,'scenes').map(r=>r.title),['B','A','C'])
  assert.deepEqual(P.planned(row,rows,'people'),[npc])
  assert.equal(row.fields.relations[0].role,'Parent')
  assert.equal(P.shift(row,rows,'scenes',c.id,1),row)
  row=P.unplan(row,a.id)
  assert.deepEqual(P.planned(row,rows,'scenes').map(r=>r.title),['B','C'])
})
test('the next session takes along what was not told, played or fought, once',()=>{
  const played={...entry('Scenes','Played'),fields:{done:true}},open=entry('Scenes','Open'),fight=entry('Prep','Ambush','',{foes:[]}),over=entry('Prep','Won','',{foes:[],fight:{ended:'x',units:[]}})
  let from=session('Session 1',{Stage:'Finished','Secrets and clues':'- [x] Told\n- [ ] Untold'})
  for(const r of [played,open,fight,over])from=P.plan(from,r.id)
  const rows=[from,played,open,fight,over],next=P.nextSession(rows)
  assert.equal(next.title,'Session 2')
  assert.deepEqual(P.secretsOf(next).map(l=>[l.text,l.told]),[['Untold',false]])
  assert.deepEqual(next.fields.relations.map(l=>l.id),[open.id,fight.id])
  assert.equal(next.revision,1)
  assert.equal(next.history,undefined)
  const again=P.carryOver(next,from,rows)
  assert.equal(again.fields.dossier['Secrets and clues'],next.fields.dossier['Secrets and clues'])
  assert.equal(again.fields.relations.length,2)
})
test('a recap tells what was noted, played, told, fought and won',()=>{
  const scene={...entry('Scenes','The ferry'),fields:{done:true}},fight=entry('Prep','Ogres','',{foes:[{id:'monsters/ogre',name:'Ogre',hp:68,xp:450,count:2,actions:''}],
    fight:{round:4,turn:'',ended:'yes',units:[{key:'monsters/ogre#1',hp:0},{key:'monsters/ogre#2',hp:12}]}})
  let row=session('Session 1',{'Secrets and clues':'- [x] Oda cannot swim\n- [ ] Hidden',Rewards:'80 gp'},{citations:[{id:'magic-items/potion',title:'Potion of Healing'},{id:'rules/x',title:'No item'}]})
  row=P.jot(P.plan(P.plan(row,scene.id),fight.id),'They jumped aboard',when('20:10'))
  const text=P.compose(row,[row,scene,fight])
  assert.equal(text,'- They jumped aboard\n\n**Scenes:** The ferry\n\n**What came to light**\n- Oda cannot swim\n\n**Fights**\n- Ogres: 4 rounds, 450 XP\n\n**Rewards:** Potion of Healing, 80 gp')
  assert.equal(P.compose(session('Empty'),[]),'')
})
test('who is away tonight is away in the next fight, and survives an import under a new id',()=>{
  const mira=entry('Characters','Mira'),sable=entry('Characters','Sable'),prep=entry('Prep','Ambush','',{foes:[]})
  const row=P.setAbsent(session('Session 1',{Stage:'Planning'}),sable.id,true),rows=[mira,sable,prep,row]
  assert.deepEqual(openState(prep,rows,castOf(rows)).fight.absent,[sable.id])
  assert.deepEqual(P.absentOf(remapRecord(row,'copy',new Map([[sable.id,'new']]),()=>undefined)),['new'])
  assert.deepEqual(P.absentOf(P.setAbsent(row,sable.id,false)),[])
})
test('damaged fields do no harm',()=>{
  const row={...session('Odd'),fields:{dossier:'text',table:[1],relations:'none',citations:{}}}
  assert.deepEqual([P.stageOf(row),P.absentOf(row),P.secretsOf(row),P.eventsOf(row),P.planned(row,[row],'scenes'),P.compose(row,[row])],['',[],[],[],[],''])
  assert.equal(P.fought(row,[entry('Prep','x','',{foes:[],fight:'broken'})]).length,0)
})
