import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../src/features/combat/model.ts'
import {statsOf} from '../src/features/combat/stats.ts'

// Every state is frozen to the bottom, so a function that changes its input throws at once.
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.freeze(x);Object.values(x).forEach(freeze)}return x}
const act=(s,name,...rest)=>freeze(M[name](freeze(s),...rest))
const rolls=(...list)=>()=>(list.length>1?list.shift():list[0])/20-0.01

const dragonText=`- **CR** 14 (XP 11,500, or 13,000 in lair; PB +5)

#### Traits

_**Legendary Resistance (3/Day, or 4/Day in Lair).**_ It succeeds.

#### Actions

_**Breath (Recharge 5-6).**_ Acid.

#### Legendary Actions

_Legendary Action Uses: 3 (4 in Lair). The dragon regains all expended uses at the start of each of its turns._

_**Cloud.**_ The dragon can't take this action again until the start of its next turn.

_**Pounce.**_ The dragon moves.`
const goblin={id:'goblin',name:'Goblin',hp:10,xp:50,count:2,actions:'- **HP** 10 (3d6)',initiative:2,ac:15}
const dragon={id:'dragon',name:'Dragon',hp:195,xp:11500,count:1,actions:dragonText,initiative:12}
const item=(f,more={})=>({id:f.id,title:f.name,hp:f.hp,xp:f.xp,body:f.actions,ac:f.ac,initiative:f.initiative,...more})
const sheet=(more={})=>({hp:null,temp:0,conditions:'',slots:[],pact:0,dice:{},successes:0,failures:0,inspired:false,exhaustion:0,counters:[],...more})
const ada={id:'ada',name:'Ada',limits:{hp:20,slots:[],pact:0,pactLevel:0,dice:{}},max:20,hp:20,ac:16,bonus:3}
const bo={id:'bo',name:'Bo',max:12,hp:12,bonus:0}
const cast={heroes:new Map([['ada',ada],['bo',bo]]),stats:f=>statsOf(f.actions)}
const A='ada#1',B='bo#1',G1='goblin#1',G2='goblin#2',D='dragon#1'
const blank=()=>freeze({fight:{party:'',round:1,units:[]},foes:[],heroes:{}})
/** Ada 20, goblins 15, Bo 10. */
function ready({foes=[goblin],trackers=sheet()}={}){
  let s=blank()
  for(const f of foes)s=act(s,'addFoes',cast,item(f),f.count)
  s=act(act(s,'addHero',ada,trackers),'addHero',bo)
  for(const [key,n] of [[A,20],[G1,15],[G2,15],[D,5],[B,10]])if(M.unitOf(s,key))s=act(s,'setInitiative',key,n)
  return s
}
const fighting=options=>act(ready(options),'begin',cast)
const who=(s,key)=>M.combatant(s,cast,key)
const last=s=>s.fight.log.at(-1).text
const until=(s,key)=>{do s=act(s,'advance',cast);while(s.fight.turn!==key);return s}

test('damage, temporary hit points and the sheet',()=>{
  let s=act(fighting(),'shield',cast,A,5)
  s=act(s,'hurt',cast,A,7)
  assert.deepEqual([s.heroes.ada.hp,s.heroes.ada.temp,M.unitOf(s,A).hp,M.unitOf(s,A).temp],[18,0,18,0])
  assert.match(last(s),/7 damage \(5 from temporary/)
  s=act(act(s,'shield',cast,A,6),'shield',cast,A,4)
  assert.equal(who(s,A).temp,6)
  assert.equal(who(act(s,'shield',cast,A,0),A).temp,0)
  s=act(s,'heal',cast,A,99)
  assert.deepEqual([s.heroes.ada.hp,M.unitOf(s,A).hp],[null,20])
  for(const nothing of [0,-3,NaN])assert.equal(act(s,'hurt',cast,A,nothing),s)
  assert.equal(act(s,'hurt',cast,'nobody#1',4),s)
  // Bo has no sheet, so his numbers live in the fight.
  s=act(s,'hurt',cast,B,6)
  assert.deepEqual([M.unitOf(s,B).hp,who(s,B).state,Object.keys(s.heroes)],[6,'bloodied',['ada']])
  s=act(s,'hurt',cast,G1,10)
  assert.deepEqual([who(s,G1).state,who(s,G2).hp],['dead',10])
  assert.equal(act(s,'hurt',cast,G1,3),s)
})
test('falling, massive damage and damage while down',()=>{
  const s=fighting(),down=act(s,'hurt',cast,A,39)
  assert.equal(who(down,A).state,'dying')
  assert.deepEqual([who(act(s,'hurt',cast,A,40),A).state,act(s,'hurt',cast,A,40).heroes.ada.failures],['dead',3])
  assert.equal(who(act(down,'hurt',cast,A,1),A).failures,1)
  assert.equal(who(act(down,'hurt',cast,A,1,{critical:true}),A).failures,2)
  assert.equal(who(act(down,'hurt',cast,A,20),A).state,'dead')
  const stable=act(act(down,'setSaves',cast,A,2,2),'deathSave',cast,A,12)
  assert.deepEqual([who(stable,A).state,who(stable,A).failures],['stable',0])
  // Marks of before do not come back.
  for(const again of [stable,act(down,'setSaves',cast,A,3,2)]){
    const hit=who(act(again,'hurt',cast,A,2),A)
    assert.deepEqual([hit.state,hit.successes,hit.failures],['dying',0,1])
  }
  const covered=act(act(down,'shield',cast,A,5),'hurt',cast,A,3)
  assert.deepEqual([who(covered,A).temp,who(covered,A).failures],[2,0])
})
test('death saves',()=>{
  const down=act(fighting(),'hurt',cast,B,12),save=(s,...list)=>list.reduce((s,n)=>act(s,'deathSave',cast,B,n),s)
  const marks=s=>[who(s,B).successes,who(s,B).failures]
  assert.deepEqual([marks(save(down,1)),marks(save(down,9)),marks(save(down,10))],[[0,2],[0,1],[1,0]])
  assert.equal(who(save(down,1,9),B).state,'dead')
  assert.equal(who(save(down,10,9,11,19),B).state,'stable')
  const up=save(down,1,20)
  assert.deepEqual([who(up,B).hp,...marks(up)],[1,0,0])
  for(const odd of [0,21,2.5,NaN])assert.equal(save(down,odd),down)
  assert.equal(act(fighting(),'deathSave',cast,A,5).heroes.ada.failures,0)
  const healed=act(save(down,9),'heal',cast,B,3)
  assert.deepEqual([who(healed,B).hp,...marks(healed)],[3,0,0])
  // Each level of Exhaustion takes 2 from the roll.
  const tired=act(down,'setExhaustion',cast,B,2)
  assert.deepEqual([marks(save(tired,13)),marks(save(tired,14)),who(save(tired,20),B).hp],[[0,1],[1,0],1])
  const foe=fighting()
  assert.equal(act(foe,'setSaves',cast,G1,1,1),foe)
})
test('concentration',()=>{
  assert.deepEqual([5,20,21,22,23,60,900].map(M.checkDC),[10,10,10,11,11,30,30])
  let s=act(fighting(),'concentrate',cast,A,' Bless ')
  s=act(act(s,'hurt',cast,A,4),'hurt',cast,A,5)
  assert.deepEqual(M.unitOf(s,A).checks,[10,10])
  const kept=act(act(s,'keepConcentration',cast,A,true,'14'),'keepConcentration',cast,A,true)
  assert.deepEqual([M.unitOf(kept,A).checks,M.unitOf(kept,A).concentration],[undefined,'Bless'])
  assert.equal(act(kept,'keepConcentration',cast,A,false),kept)
  const lost=act(s,'keepConcentration',cast,A,false,'3')
  assert.deepEqual([M.unitOf(lost,A).concentration,M.unitOf(lost,A).checks],[undefined,undefined])
  assert.equal(M.unitOf(act(s,'concentrate',cast,A,'Fly'),A).concentration,'Fly')
  for(const end of [['concentrate',cast,A],['hurt',cast,A,11],['toggleCondition',cast,A,'Stunned'],['setExhaustion',cast,A,6],
    ['setGone',cast,A,true],['editFighter',cast,A,{hp:0}]])assert.equal(M.unitOf(act(s,...end),A).concentration,undefined,end[0])
  assert.equal(M.unitOf(act(s,'toggleCondition',cast,A,'Prone'),A).concentration,'Bless')
})
test('exhaustion',()=>{
  const s=act(fighting(),'setExhaustion',cast,A,3)
  assert.deepEqual([s.heroes.ada.exhaustion,s.heroes.ada.conditions,M.unitOf(s,A).conditions],[3,'','Exhaustion 3'])
  const goblin=act(act(s,'toggleCondition',cast,G1,'Prone'),'setExhaustion',cast,G1,2)
  assert.deepEqual([M.unitOf(goblin,G1).conditions,who(goblin,G1).exhaustion,who(goblin,G1).conditions],['Prone, Exhaustion 2',2,['Prone']])
  const dead=act(s,'setExhaustion',cast,A,9)
  assert.deepEqual([who(dead,A).exhaustion,who(dead,A).state],[6,'dead'])
  assert.equal(act(dead,'heal',cast,A,5),dead)
  assert.equal(who(act(dead,'setExhaustion',cast,A,5),A).state,'up')
  assert.equal(M.unitOf(act(s,'setExhaustion',cast,A,0),A).conditions,'')
})
test('conditions end on the turn of a named fighter',()=>{
  const add=(s,key,name,by,when)=>act(s,'toggleCondition',cast,key,name,{who:by,when,round:M.nextRound(s,cast,by,when)})
  // Ada's turn in round 1.
  let s=add(fighting(),G1,'Blinded',A,'start')
  s=add(s,G2,'Poisoned',G2,'end')
  s=add(s,B,'Prone',A,'end')
  const has=(key,name)=>who(s,key).conditions.includes(name)
  s=until(s,B)
  assert.deepEqual([has(G1,'Blinded'),has(G2,'Poisoned'),M.unitOf(s,G2).timers],[true,false,undefined])
  s=until(s,A)
  assert.deepEqual([s.fight.round,has(G1,'Blinded'),has(B,'Prone')],[2,false,true])
  s=act(s,'advance',cast)
  assert.equal(has(B,'Prone'),false)
  // The turn of someone dead still passes.
  s=add(s,A,'Charmed',G2,'start')
  s=act(act(s,'hurt',cast,G2,10),'advance',cast)
  assert.deepEqual([s.fight.turn,has(A,'Charmed'),s.heroes.ada.conditions],[B,false,''])
  // Taken away by hand, the timer goes too. A reminder for a save never ends anything.
  s=act(add(s,A,'Stunned',B,'end'),'toggleCondition',cast,A,'stunned')
  assert.equal(M.unitOf(s,A).timers,undefined)
  s=act(s,'toggleCondition',cast,A,'Frightened',{who:A,when:'save',round:s.fight.round})
  s=until(until(s,A),A)
  assert.deepEqual([has(A,'Frightened'),M.unitOf(s,A).timers.length],[true,1])
  // Someone else took the condition away on the sheet: only the timer is left.
  s=add(s,A,'Deafened',B,'end')
  s=until(freeze({...s,heroes:{ada:{...s.heroes.ada,conditions:''}}}),A)
  assert.deepEqual(M.unitOf(s,A).timers.map(t=>t.name),['Frightened'])
})
test('order, ties and the lair',()=>{
  let s=ready()
  assert.deepEqual(M.order(s,cast),[A,G1,G2,B])
  s=act(s,'setInitiative',B,15)
  assert.deepEqual(M.order(s,cast),[A,B,G1,G2])
  s=act(s,'setInitiative',B)
  assert.deepEqual([M.order(s,cast).at(-1),M.placed(M.unitOf(s,B))],[B,false])
  s=act(s,'setInitiative',B,0)
  s=act(s,'setInitiative',G1,-2)
  assert.deepEqual(M.order(s,cast),[A,G2,B,G1])
  assert.equal(M.hasLair(freeze({...s,fight:{...s.fight,lair:true}}),cast),false)
  s=freeze({...s,fight:{...s.fight,lair:true,lairText:'Fog'}})
  assert.deepEqual(M.order(s,cast),[A,M.lairKey,G2,B,G1])
  assert.equal(act(s,'begin',cast).fight.turn,A)
  assert.equal(act(act(s,'begin',cast),'advance',cast).fight.turn,M.lairKey)
  const printed={...goblin,actions:'#### Lair Actions\n\n_**Fog.**_ Fog.'}
  assert.equal(M.hasLair({...s,foes:[printed],fight:{...s.fight,lairText:''}},cast),true)
})
test('moving someone past their neighbour',()=>{
  let s=act(ready(),'shift',cast,B,-1)
  assert.deepEqual([M.order(s,cast),M.unitOf(s,B).initiative],[[A,G1,B,G2],15])
  s=act(s,'shift',cast,B,-1)
  assert.deepEqual(M.order(s,cast),[A,B,G1,G2])
  s=act(s,'shift',cast,A,1)
  assert.deepEqual(M.order(s,cast),[B,A,G1,G2])
  assert.equal(act(s,'shift',cast,B,-1),s)
  assert.equal(act(s,'shift',cast,G2,1),s)
})
test('rolling initiative',()=>{
  let s=blank()
  s=act(act(act(s,'addFoes',cast,item(goblin),3),'addFoes',cast,item(dragon),1),'addHero',ada,sheet())
  const all=(s,...rest)=>act(s,'rollInitiative',cast,...rest).fight.units.map(u=>u.initiative)
  assert.deepEqual(all(s,{},rolls(8,11)),[10,10,10,23,0])
  assert.deepEqual(all(s,{who:'all'},rolls(8,11,20)),[10,10,10,23,23])
  assert.deepEqual(all(s,{who:'all',score:true}),[12,12,12,22,13])
  const ambush=freeze({...s,fight:{...s.fight,units:s.fight.units.map((u,i)=>i===1?{...u,surprised:true}:u)}})
  assert.deepEqual(all(ambush,{},rolls(8,15,4,11)),[10,6,10,23,0])
  assert.deepEqual(all(ambush,{score:true}),[12,7,12,22,0])
  assert.equal(all(act(s,'setInitiative',G2,1),{},rolls(8))[1],1)
})
test('rounds pass over those who cannot act',()=>{
  let s=fighting()
  assert.deepEqual([s.fight.turn,s.fight.round,last(s)],[A,1,'The fight begins'])
  s=act(act(s,'hurt',cast,G1,10),'setGone',cast,G2,true)
  s=act(s,'hurt',cast,B,12)
  s=act(s,'advance',cast)
  assert.equal(s.fight.turn,B,'the dying make their death saves')
  s=act(act(s,'setSaves',cast,B,3,0),'advance',cast)
  assert.deepEqual([s.fight.turn,s.fight.round],[A,2])
  s=act(s,'advance',cast)
  assert.deepEqual([s.fight.turn,s.fight.round],[A,3],'the only one left goes again')
  s=act(act(s,'setGone',cast,G2,false),'advance',cast)
  assert.equal(s.fight.turn,G2)
  let over=act(act(s,'hurt',cast,G2,10),'hurt',cast,A,60)
  assert.equal(act(over,'advance',cast),over)
  assert.equal(act(freeze({...over,fight:{...over.fight,lair:true,lairText:'Fog'}}),'advance',cast).fight.turn,G2)
  assert.equal(act(act(over,'finish'),'begin',cast).fight.turn,undefined)
  assert.equal(act(blank(),'advance',cast).fight.turn,undefined)
})
test('reactions come back, also for someone who was passed over',()=>{
  let s=act(act(fighting(),'setReacted',A,true),'setReacted',B,true)
  s=act(act(s,'hurt',cast,B,12),'setSaves',cast,B,3,0)
  s=act(until(s,A),'heal',cast,B,1)
  assert.deepEqual([M.unitOf(s,A).reacted,M.unitOf(s,B).reacted],[undefined,undefined])
})
test('legendary actions, recharge and daily uses',()=>{
  let s=fighting({foes:[goblin,dragon]})
  const lair=freeze({...s,fight:{...s.fight,lair:true}}),d=who(s,D)
  assert.deepEqual([M.legendaryUses(d),M.legendaryUses(d,true),M.resistUses(d),M.resistUses(d,true)],[3,4,3,4])
  assert.deepEqual([M.legendaryUses(who(s,G1)),M.usesOf({}),M.usesOf({uses:{count:2}},true),M.usesOf({uses:{count:2,lair:3}},true)],[0,1,2,3])
  const times=(s,n)=>{for(let i=0;i<n;i++)s=act(s,'useLegendary',cast,D,'Pounce');return M.unitOf(s,D).legendary}
  assert.deepEqual([times(s,9),times(lair,9)],[3,4])
  s=act(s,'useLegendary',cast,D,'Cloud')
  assert.equal(act(s,'useLegendary',cast,D,'Cloud'),s,'not twice before its next turn')
  s=act(act(s,'setResisted',cast,D,9),'setUsed',cast,D,'Breath',1)
  assert.deepEqual([M.unitOf(s,D).resisted,M.unitOf(s,D).used,M.unitOf(s,D).once],[3,{Breath:1},['Cloud']])
  s=until(s,D)
  const u=M.unitOf(s,D)
  assert.deepEqual([u.legendary,u.once,u.resisted,u.used],[undefined,undefined,3,{Breath:1}])
  s=act(s,'setUsed',cast,D,'Breath',0)
  assert.equal(M.unitOf(s,D).used,undefined)
  assert.equal(act(s,'setUsed',cast,D,'Breath',0),s)
  assert.deepEqual([7,-1].map(n=>M.unitOf(act(s,'setLegendary',cast,D,n),D).legendary),[3,undefined])
})
test('creatures joining leave everyone else alone',()=>{
  let s=act(act(fighting(),'hurt',cast,G1,4),'hurt',cast,G2,1)
  s=act(s,'addFoes',cast,item(dragon),1)
  s=act(s,'addFoes',cast,item(goblin),2)
  // An edited creature gets a row of its own and still counts on.
  s=act(s,'addFoes',cast,item({...goblin,hp:30}),1)
  assert.deepEqual([1,2,3,4,5].map(n=>who(s,'goblin#'+n).hp),[6,9,10,10,30])
  assert.deepEqual([who(s,D).hp,who(s,A).hp,s.fight.turn,s.fight.units.length],[195,20,A,8])
  assert.equal(M.foeOf(s,'goblin#5').hp,30)
  assert.equal(new Set(s.fight.units.map(u=>u.key)).size,8)
  assert.equal(M.unitOf(s,A).initiative,20)
  const one=act(blank(),'addFoes',cast,item(goblin),1)
  assert.equal(who(one,G1).name,'Goblin')
  assert.equal(who(act(one,'addFoes',cast,item(goblin),1),G1).name,'Goblin 1')
})
test('heroes come and go',()=>{
  let s=act(blank(),'addHero',ada,sheet({hp:7,temp:2,exhaustion:1,conditions:'Prone'}))
  const {hp,temp,exhaustion,conditions}=who(s,A)
  assert.deepEqual([hp,temp,exhaustion,conditions,M.unitOf(s,A).conditions],[7,2,1,['Prone'],'Prone, Exhaustion 1'])
  assert.deepEqual([M.idOf(A),M.idOf('a#b#2'),M.idOf('none')],['ada','a#b',''])
  s=act(s,'dropHero','ada')
  assert.deepEqual([s.fight.units,s.fight.absent],[[],['ada']])
  s=fighting()
  s=act(act(s,'hurt',cast,A,5),'dropHero','ada')
  assert.deepEqual([who(s,A).state,s.fight.absent,act(s,'advance',cast).fight.turn],['gone',['ada'],G1])
  s=act(s,'addHero',ada,sheet())
  assert.deepEqual([who(s,A).hp,who(s,A).state,s.fight.absent,s.fight.units.length],[15,'up',undefined,4])
})
test('guests on both sides',()=>{
  let s=act(fighting(),'addGuest',{name:' Mira ',hp:8,side:'party',ac:12,bonus:1},'m')
  s=act(s,'addGuest',{name:'',hp:8,side:'foe'},'x')
  assert.deepEqual([who(s,'guest-m#1').name,who(s,'guest-m#1').ac,who(s,'guest-x#1').name,last(s)],['Mira',12,'Stranger','Stranger joined'])
  s=act(act(s,'hurt',cast,'guest-m#1',8),'hurt',cast,'guest-x#1',8)
  assert.deepEqual([who(s,'guest-m#1').state,who(s,'guest-x#1').state],['dying','dead'])
  s=act(s,'rollInitiative',cast,{},rolls(9))
  assert.deepEqual([M.placed(M.unitOf(s,'guest-m#1')),M.placed(M.unitOf(s,'guest-x#1'))],[false,true])
  assert.equal(act(s,'addFoes',cast,item(goblin),1).fight.units.length,7)
})
test('changing one fighter',()=>{
  const s=act(fighting(),'hurt',cast,G1,4),edit=(key,change,from=s)=>who(act(from,'editFighter',cast,key,change),key)
  assert.deepEqual([edit(G1,{max:20}).hp,edit(G2,{max:20}).hp,edit(G1,{max:3}).hp,edit(G1,{max:20,hp:20}).hp],[16,20,1,20])
  const named=edit(G1,{name:' Snag ',ac:18.7,note:' Has the key '})
  assert.deepEqual([named.name,named.ac,named.unit.note],['Snag',18,'Has the key'])
  assert.equal(edit(G1,{name:' '}).name,'Goblin 1')
  assert.deepEqual([edit(A,{max:99,name:'X',hp:50}).max,edit(A,{name:'X'}).name,edit(A,{hp:3}).hp],[20,'Ada',3])
  assert.equal(act(s,'editFighter',cast,A,{hp:3}).heroes.ada.hp,3)
  const down=act(act(s,'hurt',cast,B,12),'setSaves',cast,B,1,2)
  assert.deepEqual([edit(B,{hp:4},down).state,edit(B,{hp:4},down).failures,edit(B,{max:30},down).hp],['bloodied',0,0])
  assert.equal(who(s,G2).max,10)
})
test('weak and strong creatures',()=>{
  const s=act(fighting(),'hurt',cast,G1,1),max=(how,...rest)=>[G1,G2].map(k=>who(act(s,'toughen',cast,'goblin',how,...rest),k).max)
  assert.deepEqual([max('weak'),max('strong'),max('roll',()=>0.5),max('average')],[[10,3],[10,18],[10,12],[10,10]])
  const frail={...goblin,id:'frail',hp:5,count:1,actions:'- **HP** 5 (2d6 - 2)'}
  assert.equal(who(act(act(blank(),'addFoes',cast,item(frail),1),'toughen',cast,'frail','weak'),'frail#1').max,1)
  const plain={...goblin,id:'plain',actions:''}
  assert.equal(who(act(act(blank(),'addFoes',cast,item(plain),1),'toughen',cast,'plain','strong'),'plain#1').max,10)
})
test('one total for a crowd',()=>{
  let s=act(fighting(),'shield',cast,G1,3)
  s=act(s,'spill',cast,[G1,'nobody#1',G2],17)
  assert.deepEqual([who(s,G1).state,who(s,G2).hp],['dead',6])
  s=act(s,'spill',cast,[G1,G2],500)
  assert.equal(who(s,G2).state,'dead')
})
test('the end of a fight',()=>{
  let s=fighting({foes:[goblin,dragon]})
  s=act(act(act(s,'hurt',cast,G1,10),'hurt',cast,G2,10),'hurt',cast,D,195)
  s=act(act(s,'hurt',cast,A,20),'hurt',cast,B,99)
  let end=M.summary(s,cast)
  assert.deepEqual([end.xp,end.each,end.fallen,end.dying,end.defeated],[11600,5800,['Bo'],['Ada'],[{name:'Goblin',count:2},{name:'Dragon',count:1}]])
  assert.equal(end.text,'1 round. Defeated: 2 × Goblin, Dragon. 11,600 XP, 5,800 each. Fallen: Bo.')
  assert.equal(M.summary({...s,fight:{...s.fight,lair:true}},cast).xp,13100)
  assert.equal(M.summary(fighting(),cast).text,'1 round. Nobody was defeated.')
  s=act(act(s,'editFighter',cast,G2,{max:14,note:'Chief'}),'finish')
  assert.deepEqual([s.fight.ended,s.fight.turn,last(s)],[true,undefined,'The fight ends'])
  s=act(s,'again')
  assert.deepEqual([G1,G2,D,A,B].map(k=>[who(s,k).hp,who(s,k).state]),[[10,'up'],[14,'up'],[195,'up'],[0,'dying'],[0,'dead']])
  assert.deepEqual([s.fight.round,s.fight.ended,s.fight.log,M.unitOf(s,G2).note,s.fight.units.some(M.placed)],[1,undefined,undefined,'Chief',false])
})
test('the log knows the round and stays short',()=>{
  let s=act(blank(),'note','Before')
  assert.equal(s.fight.log[0].round,0)
  s=until(until(fighting(),A),A)
  s=act(s,'note','Now')
  assert.equal(s.fight.log.at(-1).round,3)
  for(let i=0;i<450;i++)s=M.note(s,'Line '+i)
  assert.deepEqual([s.fight.log.length,last(s)],[400,'Line 449'])
})
test('a fight of an older version plays on',()=>{
  const old=freeze({foes:[{id:'goblin',name:'Goblin',hp:10,xp:50,count:3,actions:'Old text'}],heroes:{},fight:{party:'3, 3',round:4,units:[
    {key:G1,name:'Goblin 1',hp:0,temp:0,initiative:18,conditions:''},{key:G2,name:'Goblin 2',hp:6,temp:2,initiative:12,conditions:'Prone; Exhaustion',placed:true},
    {key:'goblin#3',name:'Goblin 3',hp:10,temp:0,initiative:0,conditions:''}]}})
  assert.deepEqual(M.everyone(old,cast).map(c=>c.state),['dead','up','up'])
  assert.deepEqual([who(old,G2).conditions,who(old,G2).exhaustion],[['Prone'],1])
  let s=act(old,'begin',cast,rolls(5))
  assert.deepEqual([s.fight.turn,s.fight.round,s.fight.party,M.unitOf(s,'goblin#3').initiative],[G2,4,'3, 3',5])
  s=act(act(act(s,'addHero',ada,sheet()),'hurt',cast,G2,8),'advance',cast)
  assert.deepEqual([s.fight.turn,who(s,G2).state],['goblin#3','dead'])
  assert.equal(act(s,'advance',cast).fight.turn,A)
  assert.equal(act(old,'advance',cast).fight.turn,G2)
})
