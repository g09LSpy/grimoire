import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {entry,revise} from '../src/core/journal.ts'
import {blank,heroRecord} from '../src/features/characters/draft.ts'
import {derive,useHomebrew} from '../src/features/characters/engine.ts'
import {loadCatalog} from '../src/features/characters/lists.ts'
import {isWorkbenchSheet,rebuild} from '../src/features/characters/rebuild.ts'
import {newBuilder} from '../src/features/characters/state.ts'
import {trackerPanel,sheetOf,leftovers} from '../src/features/characters/tracker-panel.ts'
import {trackerAction} from '../src/features/characters/tracker-actions.ts'
import {bridge} from '../src/features/characters/tracker-bridge.ts'
import {recoverTrackers,trackerSession,useNote} from '../src/features/characters/tracker-session.ts'
import * as T from '../src/features/characters/trackers.ts'

const hero=(patch={})=>({...blank(),levels:Array(5).fill('Wizard'),species:'Elf',method:'Manual',scores:[10,10,14,16,10,10],bonus:Array(6).fill(0),...patch})
const limitsOf=h=>T.limits(h,derive(h))
const start=(patch={},fields={})=>{
  const h=hero(patch),max=limitsOf(h),row=entry('Characters','Ila','Text',{...fields,hero:h})
  return {h,max,row,t:T.readTrackers(row,h,max)}
}
/** Counters the DM made. Those of the class are tested in growth.test.mjs. */
const own=t=>t.counters.filter(c=>!T.isResource(c))
const at=minute=>new Date(Date.UTC(2026,0,1,20,minute))

test('damage takes temporary hit points first, healing stops at the maximum and clears death saves',()=>{
  const {max,t}=start()
  assert.equal(max.hp,32)
  assert.equal(T.hitPoints(t,max),32)
  const hurt=T.damage({...t,temp:4},max,10)
  assert.deepEqual([hurt.temp,hurt.hp],[0,26])
  const down={...T.damage(hurt,max,99),successes:1,failures:2}
  assert.equal(down.hp,0)
  const up=T.heal(down,max,1)
  assert.deepEqual([up.hp,up.successes,up.failures],[1,0,0])
  // Full is stored as "blank", so a level-up keeps a healthy character healthy.
  assert.equal(T.heal(up,max,500).hp,null)
  // Hit points above the maximum, set by hand, are not cut down by healing.
  assert.equal(T.heal({...t,hp:40},max,5).hp,40)
})

test('a short rest spends chosen Hit Dice and renews Pact Magic and short counters only',()=>{
  const {max,t}=start({levels:['Wizard','Wizard','Warlock','Warlock']})
  assert.deepEqual([max.pact,max.pactLevel,max.dice],[2,1,{d6:2,d8:2}])
  const counters=[{id:'a',name:'Focus',current:0,max:3,reset:'short'},{id:'b',name:'Ward',current:0,max:2,reset:'long'},
    {id:'c',name:'Fame',current:7,max:null,reset:'none'}]
  const tired={...t,hp:5,pact:2,slots:[1,0,0,0,0,0,0,0,0],counters}
  const rest=T.shortRest(tired,max,{d6:1,d8:9},6)
  assert.equal(rest.next.hp,11)
  assert.deepEqual(rest.next.dice,{d6:1,d8:2})
  assert.equal(rest.next.pact,0)
  assert.equal(rest.next.slots[0],1)
  assert.deepEqual(rest.next.counters.map(c=>c.current),[3,0,7])
  assert.deepEqual(rest.changes,['Hit Points 5 → 11','Hit Dice d8 2 → 0','Hit Dice d6 2 → 1','Pact Magic slots 0 → 2','Focus 0 → 3'])
  assert.equal(tired.pact,2)
})

test('a long rest follows the 2024 rules and needs a conscious start',()=>{
  const {max,t}=start()
  const tired={...t,hp:3,temp:5,slots:[4,2,2,0,0,0,0,0,0],dice:{d6:5},exhaustion:2,failures:1,conditions:'Poisoned',
    counters:[{id:'a',name:'Recovery',current:0,max:1,reset:'long'}]}
  const {next,changes,problem}=T.longRest(tired,max,'Human')
  assert.equal(problem,'')
  assert.equal(next.hp,null)
  assert.deepEqual([next.temp,next.exhaustion,next.failures,next.inspired,next.conditions],[0,1,0,true,'Poisoned'])
  assert.deepEqual(next.slots,Array(9).fill(0))
  assert.ok(changes.includes('Hit Dice d6 0 → 5')&&changes.includes('Exhaustion 2 → 1')&&changes.includes('Level 3 slots 0 → 2'))
  assert.equal(T.longRest(tired,max,'Elf').next.inspired,false)
  assert.match(T.longRest({...t,hp:0},max).problem,/1 Hit Point/)
  assert.deepEqual(T.longRest(t,max,'Elf').changes,[])
})

test('Hit Dice roll at least one each',()=>{
  assert.equal(T.rollDice({d6:2,d8:1},-3,()=>0),3)
  assert.equal(T.rollDice({d6:2},2,()=>.999),16)
})

test('pips spend and return, conditions keep free text, counters stop at their ends',()=>{
  assert.deepEqual([T.togglePip(0,3,0),T.togglePip(1,3,2),T.togglePip(3,3,0),T.togglePip(9,3,2)],[1,0,2,2])
  const {t,max}=start({conditions:'Cursed by the bell, prone'})
  assert.equal(T.hasCondition(t,'Prone'),true)
  assert.equal(T.toggleCondition(t,'Prone').conditions,'Cursed by the bell')
  assert.equal(T.toggleCondition(t,'Blinded').conditions,'Cursed by the bell, prone, Blinded')
  const c={...t,counters:[{id:'a',name:'Luck',current:1,max:2,reset:'long'}]}
  assert.equal(T.stepCounter(T.stepCounter(c,'a',1),'a',1).counters[0].current,2)
  assert.equal(T.stepCounter(T.stepCounter(c,'a',-1),'a',-1).counters[0].current,0)
  assert.deepEqual(T.readDice('3',max),{d6:2})
  assert.deepEqual(T.readDice('3/5',max),{d6:2})
  assert.deepEqual(T.readDice('4d6',max),{d6:1})
  assert.equal(T.readDice('two from the ring',max),undefined)
})

test('taps close together share one version, and real edits stay in the history',()=>{
  const {max,row,t}=start()
  let now=T.recordTrackers(row,T.damage(t,max,1),max,at(0))
  for(let i=1;i<9;i++)now=T.recordTrackers(now,T.damage(t,max,i+1),max,at(i))
  assert.equal(now.history.length,1)
  assert.equal(now.history[0].revision,1)
  assert.equal(now.revision,10)
  assert.equal(now.fields.hero.current,'23')
  // After ten minutes from the first tap a new version begins.
  const later=T.recordTrackers(now,t,max,at(11))
  assert.deepEqual(later.history.map(h=>h.revision),[10,1])
  // A normal edit always gets its own version, and a tap after it does too.
  const edited=revise(later,{body:'New text'})
  assert.equal(T.isTrackerVersion(edited),false)
  const tapped=T.recordTrackers(edited,T.damage(t,max,2),max,at(12))
  assert.equal(tapped.history[0].body,'New text')
  assert.equal(tapped.history[0].revision,edited.revision)
})

test('a whole evening of taps leaves every real edit of the entry in place',()=>{
  const {max,row,t}=start()
  let now=row
  for(let i=1;i<=9;i++)now=revise(now,{body:'Edit '+i})
  for(let i=0;i<40;i++)now=T.recordTrackers(now,T.damage(t,max,i%7+1),max,at(i*15))
  const bodies=now.history.map(h=>h.body)
  assert.equal(now.history.length,12)
  assert.equal(now.history.filter(T.isTrackerVersion).length,2)
  assert.deepEqual([...new Set(bodies)],['Edit 9','Edit 8','Edit 7','Edit 6','Edit 5','Edit 4','Edit 3','Edit 2','Edit 1','Text'])
  // Edits between taps are kept as well.
  now=revise(now,{body:'Edit 10'})
  for(let i=0;i<10;i++)now=T.recordTrackers(now,t,max,at(1000+i*15))
  assert.deepEqual(now.history.slice(0,4).map(h=>[h.body,T.isTrackerVersion(h)]),
    [['Edit 10',true],['Edit 10',true],['Edit 10',false],['Edit 9',false]])
})

test('restoring an old version is a real edit, not a tap',()=>{
  const {max,row,t}=start()
  const now=T.recordTrackers(T.recordTrackers(row,T.damage(t,max,3),max,at(0)),t,max,at(20))
  const restored=revise(now,now.history[0])
  assert.equal(T.isTrackerVersion(restored),false)
  assert.equal(restored.fields.hero.current,'29')
})

test('values survive storage, workbench fields stay in step and remarks are kept',()=>{
  const {h,max,row,t}=start({hitDice:'two from the ring'},{AP:'3',Ascension:'II, of the flame','Spent 1':'2','Death failures':'1',
    Inspiration:'yes','Temp HP':'4',STR:'10'})
  assert.deepEqual(own(t).map(c=>[c.name,c.current,c.text]),[['AP',3,undefined],['Ascension',0,'II, of the flame']])
  assert.deepEqual([t.slots[0],t.failures,t.inspired,t.temp],[2,1,true,4])
  const next={...T.stepCounter(t,'field:AP',2),slots:[3,0,0,0,0,0,0,0,0],inspired:false,temp:0,dice:{d6:1},exhaustion:1}
  const saved=T.recordTrackers(row,next,max,at(0))
  assert.deepEqual([saved.fields.AP,saved.fields.Ascension,saved.fields['Spent 1'],saved.fields.Inspiration,saved.fields['Temp HP'],saved.fields.STR],
    ['5','II, of the flame','3','0','0','10'])
  assert.equal(saved.fields.hero.hitDice,'two from the ring')
  const again=T.readTrackers(JSON.parse(JSON.stringify(saved)),saved.fields.hero,max)
  assert.deepEqual(again,JSON.parse(JSON.stringify(next)))
  // Hit Dice typed on the Journal step win over the count.
  const plain=T.recordTrackers({...row,fields:{hero:h}},{...t,dice:{d6:2}},max)
  assert.equal(T.readTrackers(plain,{...plain.fields.hero,hitDice:'1d6'},max).dice.d6,4)
})

test('damaged tracker data never breaks a sheet',()=>{
  const {h,max}=start()
  for(const trackers of [[],7,'x',{slots:'no',dice:null,counters:[null,{},{id:1},{id:'a',name:'<b>',current:'9e99',max:-4,reset:'x'}],successes:99}]){
    const t=T.readTrackers(entry('Characters','x','',{trackers}),h,max)
    assert.equal(t.slots.length,9)
    assert.ok(t.successes<=3)
    for(const c of own(t))assert.deepEqual([c.current,c.max,c.reset],[99999,0,'none'])
  }
})

const reference=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
const sheet={
  Player:'Noor','Class and levels':'Warlock (Fiend Patron) 5',Level:'5',Race:'Tiefling',Species:'Tiefling',Background:'Sage',Subclass:'Fiend Patron',
  AP:'2',Ascension:'1/3',Inspiration:'1',AC:'16',Speed:'30 ft','Initiative bonus':'2','Max HP':'41','Current HP':'19','Temp HP':'3','Hit dice':'3/5',
  'Death successes':'1','Death failures':'2',Conditions:'Poisoned',STR:'8',DEX:'14',CON:'14',INT:'11',WIS:'12',CHA:'18',
  'WIS save':'Proficient','CHA save':'Proficient',Arcana:'Expertise',Deception:'Proficient','Casting ability':'CHA','Slots 3':'2','Spent 3':'1',
  'Slots 1':'','Cantrips and spells':'Eldritch Blast, Fireball\nWhisper of the Bell (own)','Features and traits':'Dark blessing',
  'Attacks and damage':'Pact blade 1d8','Equipment and currency':'Rope','Personality and bonds':'Owes the bell','Proficiencies and languages':'Common, Infernal',
  Backstory:'Born at sea.',custom:[1]
}
test('a workbench sheet is rebuilt with everything it said',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const data=await loadCatalog([])
  const row=entry('Characters','Ves','Notes',structuredClone(sheet))
  assert.equal(isWorkbenchSheet(row),true)
  const {hero:c,body,notes}=rebuild(row,data),d=derive(c),max=T.limits(c,d)
  assert.deepEqual(c.levels,Array(5).fill('Warlock'))
  assert.deepEqual([c.player,c.species,c.background,c.subclass,c.movement,c.casting],['Noor','Tiefling','Sage','Fiend Patron','30 ft','CHA'])
  assert.deepEqual(c.scores.map((n,i)=>n+c.bonus[i]),[8,14,14,11,12,18])
  assert.deepEqual([d.hp,d.ac,d.initiative,d.saves.WIS,d.saves.CHA,d.saves.STR],[41,16,4,4,7,-1])
  assert.deepEqual([d.skills.Arcana,d.skills.Deception,d.skills.History],[6,7,0])
  // One table held Pact Magic too, so it does not become extra slots.
  assert.deepEqual([max.pact,max.pactLevel,d.slots[2]],[2,3,0])
  assert.deepEqual(c.spells,['Eldritch Blast','Fireball'])
  assert.match(c.features,/Dark blessing[\s\S]*Pact blade 1d8[\s\S]*Whisper of the Bell/)
  assert.deepEqual([c.equipment,c.goals,c.languages],['Rope','Owes the bell','Common, Infernal'])
  assert.equal(body,'Notes\n\n## Backstory\nBorn at sea.')
  assert.ok(notes.some(n=>/Whisper of the Bell/.test(n)))
  const saved=heroRecord({hero:c,title:row.title,body,existing:row,data})
  assert.deepEqual(saved.fields.originalCharacter,sheet)
  assert.equal(saved.fields.originalBody,'Notes')
  for(const [k,v] of Object.entries(sheet))if(!['AC','Current HP','Max HP','Class and levels'].includes(k))assert.deepEqual(saved.fields[k],v,k)
  const tr=T.readTrackers(saved,saved.fields.hero,max)
  assert.deepEqual([T.hitPoints(tr,max),tr.temp,tr.pact,tr.slots[2],tr.successes,tr.failures,tr.inspired,tr.conditions,tr.dice],
    [19,3,1,0,1,2,true,'Poisoned',{d8:2}])
  assert.deepEqual(own(tr).map(x=>[x.name,x.current,x.max]),[['AP',2,null],['Ascension',1,3]])
})

test('a sparse workbench sheet invents nothing',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const data=await loadCatalog([])
  const {hero:c,notes}=rebuild(entry('Characters','Old','',{'Class and levels':'fighter','Level':'4',STR:'16'}),data)
  assert.deepEqual(c.levels,Array(4).fill('Fighter'))
  assert.deepEqual([c.species,c.background,c.feats,c.proficient],['','',[],[]])
  assert.equal(rebuild(entry('Characters','Odd','',{'Class and levels':'Bell Warden 3',Level:'5'}),data).hero.levels.length,3)
  assert.ok(notes.length)
  assert.equal(isWorkbenchSheet(entry('Characters','Plain')),false)
})

test('the panel escapes what the DM typed and acts on every button',()=>{
  const b=newBuilder([entry('Homebrew','Bell-touched','',{group:'conditions'})])
  assert.match(trackerPanel(b,b.panel),/Save the character/)
  const {h,row}=start({conditions:'<img>'})
  Object.assign(b,{hero:h,existing:row})
  const form={'#counter-name':'<b>Luck</b>','#counter-now':'2','#counter-max':'3','#counter-reset':'long','#hp-amount':'5'}
  const page={b,panel:b.panel,field:s=>form[s]??'',form:()=>{}}
  const made=trackerAction('keep:',page).next
  const luck=t=>own(t)[0]
  assert.deepEqual([luck(made).current,luck(made).max,luck(made).reset],[2,3,'long'])
  b.existing=T.recordTrackers(row,made,sheetOf(b).limits)
  const html=trackerPanel(b,b.panel)
  assert.doesNotMatch(html,/<img>|<b>Luck/)
  assert.match(html,/Bell-touched/)
  const id=luck(made).id
  assert.equal(trackerAction('count:'+id+':1',page).next.counters.find(c=>c.id===id).current,3)
  assert.equal(own(trackerAction('drop:'+id,page).next).length,0)
  assert.equal(trackerAction('damage',page).next.hp,27)
  assert.equal(trackerAction('temp',page).next.temp,5)
  assert.equal(trackerAction('slot:2:1',page).next.slots[2],1)
  assert.equal(trackerAction('failures:1',page).next.failures,2)
  assert.equal(trackerAction('die:d6:1',page).next.dice.d6,1)
  assert.equal(trackerAction('exhaustion:1',page).next.exhaustion,1)
  assert.match(trackerAction('roll',page).message,/how many/)
  assert.deepEqual(trackerAction('long',page),{redraw:true})
  assert.match(trackerPanel(b,b.panel),/This will change/)
  assert.ok(trackerAction('apply',page).next)
  assert.equal(b.panel.rest,undefined)
})

/** Notes on the device, an entry in a vault, and sheets that open on it. */
function table(t){
  const notes=new Map()
  globalThis.localStorage={getItem:k=>notes.get(k)??null,setItem:(k,v)=>notes.set(k,v),removeItem:k=>notes.delete(k),
    get length(){return notes.size},key:i=>[...notes.keys()][i]}
  t.after(async()=>{await bridge.leave();delete globalThis.localStorage})
  t.mock.timers.enable({apis:['setTimeout']})
  const {max,row,t:first}=start()
  const state={rows:[row],saves:0,now:first,stored:row,said:[],fail:false}
  t.mock.method(bridge,'saveQuietly',async(id,change)=>{
    if(state.fail)throw Error('No room')
    state.saves++
    return state.rows=state.rows.map(r=>r.id===id?change(r):r)
  })
  t.mock.method(bridge,'notify',text=>state.said.push(text))
  const open=()=>{
    state.stored=state.rows[0]
    return trackerSession({trackers:()=>state.now,limits:()=>max,row:()=>state.stored,saved:next=>{state.stored=next[0]}})
  }
  const tap=(session,next)=>{session.change(next);state.now=next}
  const hp=()=>state.rows[0].fields.hero.current
  /** The note as another window would have left it. */
  const strand=owner=>{
    const [[key,text]]=notes
    notes.delete(key)
    notes.set(key.replace(/[^/]+$/,owner),JSON.stringify({...JSON.parse(text),owner}))
  }
  return {notes,max,first,state,open,tap,hp,strand}
}

test('taps are saved together, kept through a crash and never laid over a newer entry',async t=>{
  const {notes,max,first,state,open,tap,hp}=table(t),session=open()
  for(let i=1;i<=5;i++)tap(session,T.damage(first,max,i))
  assert.equal(state.saves,0)
  state.now=session.undo()
  assert.equal(state.now.hp,28)
  t.mock.timers.tick(20000)
  await session.flush()
  assert.equal(state.saves,1)
  assert.equal(hp(),'28')
  assert.equal(notes.size,0)
  // The window closes before the next save: the note brings the change back.
  tap(session,T.damage(state.now,max,8))
  assert.deepEqual((await recoverTrackers(state.rows)).rows,undefined,'the note of an open sheet is left alone')
  session.end()
  assert.equal((await recoverTrackers(state.rows)).rows[0].fields.hero.current,'20')
  assert.equal(notes.size,0)
  // The entry got other values in the meantime, for example from a restored version.
  const second=open()
  tap(second,T.damage(state.now,max,1));second.end()
  state.rows=[revise(state.rows[0],{fields:{...state.rows[0].fields,hero:{...state.rows[0].fields.hero,current:'7'}}})]
  const {rows,outdated}=await recoverTrackers(state.rows)
  assert.equal(rows,undefined)
  assert.equal(hp(),'7')
  assert.deepEqual([outdated.length,notes.size],[1,1],'the DM is asked, and nothing is thrown away')
  assert.match(leftovers(outdated,state.rows),/Hit Points 19[\s\S]*Hit Points 7/)
  await useNote(outdated[0])
  assert.deepEqual([hp(),notes.size],['19',0])
})

test('a sheet that is left never saves again',async t=>{
  const {max,first,state,open,tap,hp}=table(t),session=open()
  tap(session,T.damage(first,max,5))
  await bridge.leave()
  assert.equal(hp(),'27')
  state.rows=[revise(state.rows[0],{body:'Changed later'})]
  t.mock.timers.tick(60000)
  await bridge.leave()
  assert.deepEqual([state.saves,session.pending()],[1,false])
  // Opening another sheet ends the one before it.
  const older=open()
  tap(older,T.damage(first,max,9))
  open()
  t.mock.timers.tick(60000)
  assert.equal(state.saves,1)
})

test('a failed save holds the page once, keeps the sheet working and keeps the note',async t=>{
  const {notes,max,first,state,open,tap,hp}=table(t),session=open()
  state.fail=true
  tap(session,T.damage(first,max,5))
  assert.equal(await bridge.settle(),false)
  assert.match(state.said[0],/kept on this device.*No room.*Try again to leave anyway/)
  assert.equal(await bridge.settle(),true)
  tap(session,T.damage(first,max,6))
  assert.ok(session.pending()&&notes.size===1)
  state.fail=false
  assert.equal(await bridge.settle(),true)
  assert.deepEqual([hp(),notes.size],['26',0])
})

test('notes belong to one vault, one character and one window',async t=>{
  const {notes,max,first,state,open,tap,hp,strand}=table(t),session=open()
  tap(session,T.damage(first,max,5))
  strand('other window')
  session.end()
  // The other window is still open, so its note is not ours to save.
  const query=async()=>({held:[{name:'grimoire-sheet/other window'}]})
  const was=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{query,request:async()=>{}}}})
  t.after(()=>was?Object.defineProperty(globalThis,'navigator',was):delete globalThis.navigator)
  assert.deepEqual(await recoverTrackers(state.rows),{outdated:[]})
  globalThis.navigator.locks.query=async()=>({held:[]})
  // The same character in another vault is another character.
  t.mock.method(bridge,'vault',()=>'D:/Grimoire')
  assert.deepEqual(await recoverTrackers(state.rows),{outdated:[]})
  t.mock.method(bridge,'vault',()=>'default')
  assert.equal(notes.size,1)
  assert.ok((await recoverTrackers(state.rows)).rows)
  assert.deepEqual([hp(),notes.size],['27',0])
})

test('homebrew classes bring their own hit die to the tracker',t=>{
  t.after(()=>useHomebrew())
  const levels=['Tidecaller','Tidecaller','Wizard']
  assert.deepEqual(T.hitDice(levels),{d8:2,d6:1})
  const classOf=name=>name==='Tidecaller'?{die:12,saves:[],primary:'WIS'}:undefined
  useHomebrew({classOf,subclassOf:()=>undefined,armorOf:()=>undefined,weaponBonus:()=>0})
  const {t:trackers,max}=start({levels})
  assert.deepEqual(max.dice,{d12:2,d6:1})
  assert.equal(T.shortRest({...trackers,hp:1},max,{d12:1},5).next.dice.d12,1)
})

test('homebrew conditions join the choices once, with a name the sheet can store',()=>{
  const own=(title,group='conditions')=>entry('Homebrew',title,'Text',{group})
  const rows=[own('Salt-blind'),own('salt-BLIND'),own('prone'),own('Cold, wet'),own('Rope Dancer','feats'),entry('Notes','Tired')]
  const choices=T.conditionChoices(rows)
  assert.deepEqual(choices.slice(T.conditionNames.length),[{name:'Salt-blind',id:rows[0].id},{name:'Cold wet',id:rows[3].id}])
  assert.deepEqual(choices.slice(0,T.conditionNames.length).map(c=>c.name),T.conditionNames)
  const {t}=start(),on=T.toggleCondition(t,choices.at(-1).name)
  assert.equal(T.hasCondition(on,'Cold wet'),true)
  assert.equal(T.toggleCondition(on,'Cold wet').conditions,'')
})

test('the panel offers homebrew conditions once, and death saves say which is which',async()=>{
  const {row}=start(),b=newBuilder([
    {...entry('Homebrew','Bell-touched, twice','',{group:'conditions'}),id:'c1'},{...entry('Homebrew','prone','',{group:'conditions'}),id:'c2'}])
  b.existing=row;b.hero=row.fields.hero
  const {conditions}=sheetOf(b)
  assert.ok(conditions.includes('Bell-touched twice'))
  assert.equal(conditions.filter(c=>c.toLowerCase()==='prone').length,1)
  const html=trackerPanel(b,b.panel)
  assert.match(html,/<span class="saves"><small>Successes<\/small>[\s\S]*<span class="saves"><small>Failures<\/small>/)
})

test('Hit Dice are not spent for nothing',async()=>{
  const {row}=start({current:'5'}),b=newBuilder([row])
  b.existing=row;b.hero=row.fields.hero
  const page={b,panel:b.panel,field:()=>'',form:()=>{}}
  trackerAction('short',page)
  const [die]=Object.keys(sheetOf(b).limits.dice)
  b.panel.spend={[die]:1}
  assert.match(trackerAction('apply',page).message,/Roll the dice/)
  assert.equal(b.panel.rest,'short')
  b.panel.healed=4
  assert.ok(trackerAction('apply',page).next)
})
