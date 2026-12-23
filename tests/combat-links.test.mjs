// The ways into and out of a fight that is stored on an encounter: reading, building, joining and importing.
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {combat,combatSummary,fightOf,fightState,withRoster} from '../src/features/campaign/encounter.ts'
import {fightNow,runningFight} from '../src/features/library/combat-link.ts'
import {remapRecord} from '../src/app/remap.ts'

const foe=(id,count,more={})=>({id,name:id,hp:7,xp:50,count,actions:'',...more})
const unit=(key,initiative,more={})=>({key,name:key,hp:7,temp:0,initiative,conditions:'',...more})
const prep=(foes,fight,more={})=>entry('Prep','Docks','',{foes,fight,...more})
const list=[foe('rat',2),foe('ox',1)]
const running=()=>({party:'3, 3',round:3,turn:'rat#2',absent:['h2'],lair:true,lairText:'Rocks',log:[{round:1,text:'Hit'}],later:{x:1},units:[
  unit('rat#1',15,{hp:2,max:9,used:{Bite:1}}),unit('rat#2',12,{timers:[{name:'Prone',who:'h1#1',when:'end',round:4}]}),unit('ox#1',5),
  unit('h1#1',12,{is:'hero',hp:20}),unit('guest-a#1',9,{is:'guest',side:'party',hp:0,failures:1})]})
// As version 0.9 and older wrote it: no turn, and every fighter a foe.
const older={party:'3, 3',round:2,units:[unit('rat#1',15,{hp:0}),unit('rat#2',12,{conditions:'Prone',placed:true}),unit('ox#1',5)]}

test('a stored fight is read whole and as a copy',()=>{
  const r=prep(list,running()),fight=fightOf(r,[])
  assert.deepEqual(fight,running())
  fight.units[1].timers[0].who='x';fight.log.push(1);fight.absent.push(1);fight.later.x=2
  assert.deepEqual(r.fields.fight,running())
  assert.deepEqual(fightOf(prep(list,older),[]),older)
  assert.deepEqual(fightOf(entry('Prep','New'),[]),{party:'',round:1,units:[]})
})
test('damaged fights open',()=>{
  for(const bad of [null,'x',5,[],{units:'x'},{units:[null,5,{},{key:7}]}])assert.deepEqual(fightOf(prep(list,bad),[]).units,[])
  const fight=fightOf(prep(list,{party:3,round:'x',turn:7,absent:'x',log:{},kept:1,units:[{key:'rat#1',timers:'x',hp:'4'},{key:'ox#1',hp:null}]}),[])
  assert.deepEqual(fight,{party:'',round:1,kept:1,units:[{key:'rat#1',name:'rat#1',hp:4,temp:0,initiative:0,conditions:''},
    {key:'ox#1',name:'ox#1',hp:7,temp:0,initiative:0,conditions:''}]})
  assert.match(combatSummary(prep('x',{units:[{key:'rat#1'}]}),[]),/rat#1/)
})

test('saving the builder keeps the fight',()=>{
  assert.deepEqual(withRoster(running(),list),running())
  assert.deepEqual(withRoster(older,list),older)
  const more=withRoster(running(),[foe('rat',3),foe('ox',1)])
  assert.deepEqual(more.units.map(u=>u.key),['rat#1','rat#2','rat#3','ox#1','h1#1','guest-a#1'])
  assert.deepEqual([more.units[0],more.turn,more.log,more.later],[running().units[0],'rat#2',running().log,{x:1}])
  assert.deepEqual(withRoster(running(),[]).units.map(u=>u.key),['h1#1','guest-a#1'])
})
test('the turn of a removed foe goes on to the next one who can act',()=>{
  const turn=(fight,foes)=>{const f=withRoster(fight,foes);return [f.turn,f.round]}
  // The character won the tie and has already acted, the dying guest comes next.
  assert.deepEqual(turn(running(),[foe('rat',1),foe('ox',1)]),['guest-a#1',3])
  // The last one of a round hands over to the first of the next. The fallen and those who left are passed over.
  const last={...running(),turn:'ox#1'}
  last.units[0].hp=0
  last.units[3].gone=true
  last.units[1]={...last.units[1],reacted:true,legendary:2}
  const next=withRoster(last,[foe('rat',2)])
  assert.deepEqual([next.turn,next.round,'reacted' in next.units[1],'legendary' in next.units[1]],['rat#2',4,false,false])
  assert.deepEqual(turn({...running(),turn:'lair'},[]),['lair',3])
  const alone=withRoster({...older,turn:'ox#1'},[])
  assert.deepEqual([alone.units,'turn' in alone],[[],false])
})
test('the encounter says how the fight stands and leads to it',()=>{
  assert.equal(fightState(running()),'Round 3, 4 of 5 still standing')
  assert.equal(fightState(older),'Round 2, 2 of 3 still standing')
  assert.equal(fightState(fightOf(prep(list),[])),'Not begun')
  const r=prep(list,{...running(),units:[...running().units,unit('ox#2',1,{hp:0})]}),html=combatSummary(r,[])
  assert.deepEqual([...html.matchAll(/<strong>(.*?)<\/strong>/g)].map(m=>m[1]),['15 · rat#1','12 · h1#1','12 · rat#2','9 · guest-a#1','5 · ox#1','1 · ox#2'])
  assert.equal(html.match(/Defeated/g).length,1)
  assert.ok(html.includes(`<button type="button" class="primary" data-action="fight" data-id="${r.id}">Open in Combat</button>`))
  assert.match(combatSummary(prep(list),[]),/>Run this fight</)
  assert.equal(combatSummary(entry('Prep','Talk'),[]),'')
  const form=combat(r,[])
  assert.match(form,/<summary>Encounter builder<\/summary>/)
  assert.match(form,/Round 3, 4 of 6 still standing/)
  assert.doesNotMatch(form,/id="(round|new-round|roll-initiative|fighters)"/)
})

test('only foes and turns make a fight a running one',()=>{
  const hero=unit('h1#1',12,{is:'hero'}),guest=unit('guest-a#1',9,{is:'guest'})
  assert.equal(runningFight([prep(list,{units:[unit('rat#1',0),hero,guest]}),prep(list,null),prep(list,{units:[unit('rat#1',4,{gone:true})]})]),undefined)
  const old=prep(list,older),turn=prep(list,{turn:'h1#1',units:[hero]})
  assert.equal(runningFight([old]),old)
  assert.equal(runningFight([turn]),turn)
  assert.equal(runningFight([prep(list,{...running(),ended:true}),prep(list,running(),{done:true})]),undefined)
})
test('joining a fight keeps everyone in it and rolls for foes only',()=>{
  const fight={...running(),ended:true}
  fight.units.push(unit('h3#1',0,{is:'hero'}))
  const r=prep(list,fight),out=fightNow({id:'wolf',title:'Wolf',body:'',group:'monsters',hp:11},2,r,[r],()=>.5).fields.fight
  assert.deepEqual(out.units.map(u=>u.key),['rat#1','rat#2','ox#1','wolf#1','wolf#2','h1#1','guest-a#1','h3#1'])
  assert.deepEqual(out.units.filter(u=>!u.key.startsWith('wolf')),fight.units)
  assert.deepEqual(out.units.slice(3,5).map(u=>[u.initiative,u.placed]),[[11,true],[11,true]])
  assert.deepEqual(['ended' in out,out.turn,out.round,out.absent,out.later],[false,'rat#2',3,['h2'],{x:1}])
  assert.equal(r.fields.fight.ended,true)
})

test('an imported copy points to its own creatures and characters',()=>{
  const copies=new Map([['rat','RAT'],['h1','H1'],['h2','H2']]),copy=fight=>remapRecord(prep(list,fight),'new',copies,x=>x).fields.fight
  const source=running(),out=copy(source)
  assert.deepEqual(out.units.map(u=>u.key),['RAT#1','RAT#2','ox#1','H1#1','guest-a#1'])
  assert.deepEqual([out.turn,out.absent,out.units[1].timers[0].who],['RAT#2',['H2'],'H1#1'])
  assert.deepEqual(source,running())
  assert.equal(copy({turn:'lair'}).turn,'lair')
  assert.equal(copy({turn:'guest-a#1',units:[]}).turn,'guest-a#1')
  assert.deepEqual(copy(older).units.map(u=>u.key),['RAT#1','RAT#2','ox#1'])
  for(const bad of [null,'x',{units:'x',absent:5,turn:3},{units:[null,{key:3,timers:[null]}]}])assert.deepEqual(copy(bad),bad)
})
