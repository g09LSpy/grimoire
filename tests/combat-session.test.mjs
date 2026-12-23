import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {blank} from '../src/features/characters/draft.ts'
import {bridge} from '../src/features/characters/tracker-bridge.ts'
import {recordTrackers} from '../src/features/characters/trackers.ts'
import {castOf,isFightVersion,openState,recordFight,trackersOf} from '../src/features/combat/cast.ts'
import * as M from '../src/features/combat/model.ts'
import {dropNote,fightSession,recoverFights,useNote} from '../src/features/combat/session.ts'

const noStats={scores:{},saves:{},powers:[],turnly:[]}
const cast=rows=>({...castOf(rows),stats:()=>noStats})
const sheet=(name,patch={})=>entry('Characters',name,'',{hero:{...blank(),levels:Array(5).fill('Wizard'),species:'Elf',
  method:'Manual',scores:[10,10,14,16,10,10],bonus:Array(6).fill(0),...patch}})
const goblin={id:'goblin',name:'Goblin',hp:10,xp:50,count:2,actions:'**AC** 12'}
const prep=(title,fields={})=>entry('Prep',title,'Text',{foes:[goblin],...fields})
const find=(rows,row)=>rows.find(r=>r.id===row.id)
const at=minute=>new Date(Date.UTC(2026,0,1,20,minute))

/** A vault with two characters and a fight, a device for the notes, and the tab that opens on it. */
function table(t,extra=[]){
  const notes=new Map(),room={left:true}
  globalThis.localStorage={getItem:k=>notes.get(k)??null,removeItem:k=>notes.delete(k),
    setItem(k,v){if(!room.left)throw Error('Quota');notes.set(k,v)},get length(){return notes.size},key:i=>[...notes.keys()][i]}
  t.after(async()=>{await bridge.leave();delete globalThis.localStorage})
  t.mock.timers.enable({apis:['setTimeout']})
  const ila=sheet('Ila'),bo=sheet('Bo'),fight=prep('Bridge')
  const state={rows:[ila,bo,fight,...extra],saves:[],said:[],fail:false,during:undefined}
  t.mock.method(bridge,'saveRows',async changes=>{
    if(state.fail&&changes.length)throw Error('No room')
    const next=changes.map(c=>{
      const row=state.rows.find(r=>r.id===c.id)
      if(!row)throw Error('Entry no longer available.')
      return [row,c.change(row)]
    })
    if(changes.length)await state.during?.()
    if(changes.length)state.saves.push(next.filter(([a,b])=>a!==b).map(([a])=>a.title))
    // The vault keeps copies, not the objects of the page.
    for(const [row,now] of next)if(row!==now)state.rows=state.rows.map(r=>r===row?JSON.parse(JSON.stringify(now)):r)
    return state.rows
  })
  t.mock.method(bridge,'notify',text=>state.said.push(text))
  const start=(row=fight)=>{
    let rows=state.rows
    return fightSession({row:()=>find(rows,row),cast:()=>cast(rows),saved:next=>{rows=next}},
      openState(find(rows,row),rows,cast(rows)))
  }
  const hurt=(s,row,n)=>s.change(M.hurt(s.state(),cast(state.rows),row.id+'#1',n))
  const hp=row=>trackersOf(find(state.rows,row),cast(state.rows)).hp
  const edit=(row,fields)=>{state.rows=state.rows.map(r=>r.id===row.id?revise(r,{fields:{...r.fields,...fields}}):r)}
  return {notes,room,state,ila,bo,fight,start,hurt,hp,edit}
}

test('opening gathers the party and the foes, and changes nothing',()=>{
  const ila=sheet('Ila',{current:'12',conditions:'Prone'}),bad=entry('Characters','Bad','',{hero:{levels:7,scores:'x'},'Max HP':21,AC:'15 (chain)'})
  const plain=entry('Characters','Plain'),away=sheet('Away'),npc={...sheet('Ally'),kind:'NPCs'}
  const older={...prep('Older',{fight:{party:'',round:1,units:[],absent:[]}}),updatedAt:'2026-01-01T00:00:00Z'}
  const last={...prep('Last',{fight:{party:'',round:1,units:[],absent:[away.id]}}),updatedAt:'2026-02-01T00:00:00Z'}
  const row=prep('New'),rows=[ila,bad,plain,away,npc,older,last,row],was=structuredClone(rows),c=cast(rows)
  assert.deepEqual([c.heroes.get(ila.id).hp,c.heroes.get(ila.id).max,c.heroes.get(ila.id).level],[12,32,5])
  assert.deepEqual([c.heroes.get(bad.id).max,c.heroes.get(bad.id).ac,c.heroes.get(bad.id).limits],[21,15,undefined])
  assert.deepEqual([c.heroes.get(plain.id).max,c.heroes.get(plain.id).hp],[1,1])
  const s=openState(row,rows,c)
  assert.deepEqual(s.fight.units.map(u=>u.name),['Goblin 1','Goblin 2','Ila','Bad','Plain'])
  assert.deepEqual(s.fight.absent,[away.id])
  assert.deepEqual([Object.keys(s.heroes),s.heroes[ila.id].hp],[[ila.id],12])
  assert.deepEqual(rows,was)
  // A fight that is over does not gather anyone new.
  const over={...row,fields:{...row.fields,fight:{party:'',round:3,units:[],ended:true}}}
  assert.equal(openState(over,rows,c).fight.units.length,2)
})

test('a fight of an older version, or a damaged one, opens with its numbers',()=>{
  const units=[{key:'goblin#1',name:'Goblin 1',hp:3,temp:0,initiative:14,conditions:'Prone'},null,{key:4},{key:'goblin#2',name:'Goblin 2'}]
  const row=prep('Old',{fight:{party:'3, 3',round:'x',units,absent:'no',log:7}}),s=openState(row,[row],cast([row]))
  assert.deepEqual([s.fight.round,s.fight.units[0].hp,s.fight.units[1].conditions,s.fight.absent,s.fight.log],[1,3,'',undefined,undefined])
  assert.equal(recordFight(row,s,cast([row])).fields.fight.party,'3, 3')
})

test('changes of one evening share versions, and every real edit stays in the history',()=>{
  const ila=sheet('Ila')
  let row=prep('Fight')
  const c=cast([ila]),s=openState(row,[ila,row],c)
  for(let i=1;i<=11;i++)row=revise(row,{body:'Edit '+i})
  row=revise(row,{fields:{...row.fields,done:true}})
  let now=row
  for(let i=0;i<9;i++)now=recordFight(now,s,c,at(i))
  assert.equal(now.history[0].revision,row.revision)
  for(let i=0;i<30;i++)now=recordFight(now,s,c,at(20+i*15))
  assert.equal(now.history.length,12)
  assert.equal(now.history.filter(isFightVersion).length,0)
  assert.deepEqual([now.history[11].body,now.fields.done,now.fields.fight.party],['Edit 1',false,'5'],'an encounter that is fought again is open again')
  let short=prep('Short')
  for(let i=0;i<30;i++)short=recordFight(short,s,c,at(i*15))
  assert.deepEqual(short.history.map(isFightVersion),[true,true,false])
  assert.equal(isFightVersion(revise(short,{body:'x'})),false)
})

test('a fight and its characters are saved together, and only what changed',async t=>{
  const {notes,state,ila,bo,fight,start,hurt,hp}=table(t),s=start()
  hurt(s,ila,5);hurt(s,ila,2)
  assert.deepEqual([state.saves.length,notes.size,s.pending()],[0,1,true])
  t.mock.timers.tick(20000)
  await s.flush()
  assert.deepEqual([state.saves,notes.size,hp(ila),hp(bo)],[[['Bridge','Ila']],0,25,null])
  // Undoing after the save puts the sheet back too.
  assert.ok(s.undo()&&s.undo())
  assert.equal(s.undo(),false)
  await s.flush()
  assert.equal(hp(ila),null)
  assert.ok(s.redo())
  await s.flush()
  assert.deepEqual([hp(ila),find(state.rows,fight).fields.fight.units[2].hp],[27,27])
})

test('someone who joins and is hurt gets their hit points back when both are undone',async t=>{
  const {state,ila,bo,fight,start,hurt,hp,edit}=table(t)
  edit(fight,{fight:{party:'',round:1,units:[],absent:[bo.id]}})
  const s=start(),c=cast(state.rows)
  s.change(M.hurt(M.addHero(s.state(),c.heroes.get(bo.id),trackersOf(bo,c)),c,bo.id+'#1',9))
  await s.flush()
  assert.equal(hp(bo),23)
  s.undo()
  assert.equal(s.state().heroes[bo.id],undefined)
  await s.flush()
  assert.deepEqual([hp(bo),hp(ila)],[null,null])
})

test('spell slots changed on the sheet in between stay',async t=>{
  const {state,ila,start,hurt,hp}=table(t),spend=row=>{
    const c=cast(state.rows),r=find(state.rows,row),x=trackersOf(r,c)
    state.rows=state.rows.map(o=>o===r?recordTrackers(r,{...x,slots:[3,1,0,0,0,0,0,0,0]},c.heroes.get(row.id).limits):o)
  }
  const s=start(),slots=()=>trackersOf(find(state.rows,ila),cast(state.rows)).slots.slice(0,2)
  hurt(s,ila,5)
  spend(ila)
  await bridge.leave()
  assert.deepEqual([hp(ila),slots()],[27,[3,1]])
  const again=start()
  assert.ok(again.canUndo()&&again.undo())
  assert.deepEqual(again.state().heroes[ila.id].slots.slice(0,2),[3,1])
  await again.flush()
  assert.deepEqual([hp(ila),slots()],[null,[3,1]])
})

test('undo survives leaving the tab, but not a change made elsewhere',async t=>{
  const {ila,fight,start,hurt,edit,state}=table(t),s=start()
  hurt(s,ila,5);hurt(s,ila,5)
  s.undo()
  await bridge.leave()
  let next=start()
  assert.deepEqual([next.canUndo(),next.canRedo()],[true,true])
  next.redo()
  assert.equal(next.state().heroes[ila.id].hp,22)
  await bridge.leave()
  // Healed on the sheet: a step back would take that away.
  edit(ila,{hero:{...find(state.rows,ila).fields.hero,current:'30'}})
  next=start()
  assert.deepEqual([next.canUndo(),next.state().heroes[ila.id].hp],[false,30])
  hurt(next,ila,1)
  await bridge.leave()
  edit(fight,{foes:[{...goblin,count:3}]})
  assert.equal(start().canUndo(),false)
  // At most a hundred steps.
  const long=start()
  for(let i=0;i<120;i++)long.change({...long.state()})
  let steps=0
  while(long.undo())steps++
  assert.equal(steps,100)
})

test('a crash loses nothing, and newer changes are never overwritten without asking',async t=>{
  const {notes,state,ila,bo,start,hurt,hp,edit}=table(t),s=start()
  hurt(s,ila,8)
  assert.deepEqual(await recoverFights(state.rows),{outdated:[]},'an open fight is left alone')
  s.end()
  const {rows,outdated}=await recoverFights(state.rows)
  assert.deepEqual([find(rows,ila).fields.hero.current,outdated.length,notes.size],['24',0,0])
  const second=start()
  assert.ok(second.canUndo(),'the steps fit again after the recovery')
  hurt(second,ila,1);second.end()
  edit(bo,{hero:{...bo.fields.hero,current:'7'}})
  const found=await recoverFights(state.rows)
  assert.deepEqual([found.rows,found.outdated.length,notes.size,hp(ila)],[undefined,1,1,24])
  await useNote(found.outdated[0])
  assert.deepEqual([hp(ila),hp(bo),notes.size],[23,7,0])
  const third=start()
  hurt(third,ila,1);third.end()
  const [text]=notes.values(),key=[...notes.keys()][0]
  await recoverFights(state.rows)
  // The save went through, but the window closed before the note was dropped.
  notes.set(key,text)
  assert.deepEqual([await recoverFights(state.rows),notes.size],[{outdated:[]},0])
  hurt(start(),ila,1);await bridge.leave()
  notes.set(key,text)
  dropNote((await recoverFights(state.rows)).outdated[0])
  assert.equal(notes.size,0)
})

test('a failed save holds the page once, and a later one saves everything',async t=>{
  const {notes,state,ila,start,hurt,hp}=table(t),s=start()
  state.fail=true
  hurt(s,ila,5)
  assert.equal(await bridge.settle(),false)
  assert.match(state.said[0],/kept on this device.*No room.*Try again to leave anyway/)
  assert.equal(await bridge.settle(),true)
  hurt(s,ila,1)
  assert.deepEqual([s.pending(),notes.size,hp(ila)],[true,1,null])
  state.fail=false
  assert.equal(await bridge.settle(),true)
  assert.deepEqual([hp(ila),notes.size],[26,0])
  // Leaving after a failure keeps the note, also when the fight is played on before the DM decided.
  state.fail=true
  hurt(s,ila,1)
  await bridge.leave()
  const next=start()
  hurt(next,ila,20)
  assert.equal(notes.size,2)
  state.fail=false
  await bridge.leave()
  assert.deepEqual([hp(ila),(await recoverFights(state.rows)).outdated.length],[6,1])
})

test('a change during a save is saved in the next round',async t=>{
  const {notes,state,ila,bo,start,hurt,hp}=table(t),s=start()
  hurt(s,ila,5)
  state.during=()=>{state.during=undefined;hurt(s,bo,3)}
  await s.flush()
  assert.deepEqual([state.saves,hp(ila),hp(bo),notes.size,s.pending()],[[['Bridge','Ila'],['Bridge','Bo']],27,29,0,false])
})

test('a fight changed elsewhere is not overwritten',async t=>{
  const {notes,state,ila,fight,start,hurt,edit}=table(t),s=start()
  hurt(s,ila,5)
  edit(fight,{foes:[{...goblin,count:5}]})
  await assert.rejects(s.flush(),/changed elsewhere/)
  await bridge.leave()
  assert.deepEqual([find(state.rows,fight).fields.foes[0].count,notes.size],[5,1])
  assert.equal((await recoverFights(state.rows)).outdated.length,1)
})

test('without room on the device the vault gets it at once, or else this window keeps it',async t=>{
  const {room,state,ila,start,hurt,hp}=table(t),s=start()
  room.left=false
  hurt(s,ila,5)
  await s.flush()
  assert.equal(hp(ila),27)
  state.fail=true
  hurt(s,ila,5)
  await bridge.leave()
  assert.match(state.said.at(-1),/no room to keep them/)
  state.fail=false
  await recoverFights(state.rows)
  assert.equal(hp(ila),22)
})

test('notes of other campaigns, other vaults, open windows and deleted fights are left alone, damaged ones are no notes',async t=>{
  const {notes,state,ila,fight,start,hurt,hp}=table(t),s=start()
  hurt(s,ila,5);s.end()
  notes.set('grimoire-fight/x','{"id"');notes.set('grimoire-fight/y',JSON.stringify({id:fight.id,vault:'default',foes:[],fight:{}}))
  assert.deepEqual(await recoverFights([sheet('Other'),prep('Other campaign')]),{outdated:[]})
  assert.deepEqual(await recoverFights(state.rows.filter(r=>r.id!==fight.id)),{outdated:[]})
  const place=t.mock.method(bridge,'vault',()=>'D:/Grimoire')
  assert.deepEqual(await recoverFights(state.rows),{outdated:[]})
  place.mock.restore()
  // Another window that still holds its lock, or without locks one that was busy a moment ago.
  const key=[...notes.keys()].find(k=>notes.get(k).includes('vitals')),mine=notes.get(key)
  notes.set(key,JSON.stringify({...JSON.parse(mine),owner:'other window'}))
  const was=Object.getOwnPropertyDescriptor(globalThis,'navigator'),locks={query:async()=>({held:[{name:'grimoire-fight/other window'}]})}
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks}})
  t.after(()=>was?Object.defineProperty(globalThis,'navigator',was):delete globalThis.navigator)
  assert.deepEqual(await recoverFights(state.rows),{outdated:[]})
  assert.equal(hp(ila),null)
  locks.query=async()=>({held:[]})
  await recoverFights(state.rows)
  assert.deepEqual([hp(ila),notes.size],[27,2])
})

test('a deleted character stays as a fighter, and does not stop the fight from being saved',async t=>{
  const {notes,state,ila,bo,fight,start,hurt}=table(t),s=start()
  hurt(s,ila,5);hurt(s,bo,4)
  state.rows=state.rows.filter(r=>r.id!==ila.id)
  await bridge.leave()
  assert.deepEqual([state.saves,notes.size],[[['Bridge','Bo']],0])
  const unit=start().state().fight.units.find(u=>u.key===ila.id+'#1')
  assert.deepEqual([unit.name,unit.hp,unit.is],['Ila',27,'hero'])
  assert.equal(find(state.rows,fight).fields.fight.units.length,4)
})

test('a hidden page saves at once',async t=>{
  const page=new EventTarget()
  page.hidden=true
  globalThis.document=page
  const {ila,start,hurt,hp}=table(t),s=start()
  t.after(()=>{delete globalThis.document})
  hurt(s,ila,5)
  page.dispatchEvent(new Event('visibilitychange'))
  await s.flush()
  assert.equal(hp(ila),27)
})
