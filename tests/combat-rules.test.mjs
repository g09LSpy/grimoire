// What the review of the Combat tab found, and the parts around the model: reminders, saves for many, difficulty.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {blank} from '../src/features/characters/draft.ts'
import {foe,hydrate} from '../src/features/library/data.ts'
import {points,rollSave,saveOf,strike} from '../src/features/combat/area.ts'
import {castOf,openState,recordFight} from '../src/features/combat/cast.ts'
import * as M from '../src/features/combat/model.ts'
import {dailySpells,limitedOf,promptsOf} from '../src/features/combat/prompts.ts'
import {difficulty} from '../src/features/combat/setup-view.ts'

const bestiary=JSON.parse(readFileSync(new URL('../src/data/rules/monsters.json',import.meta.url),'utf8')).map(hydrate)
const beast=(title,count=1)=>({...foe(bestiary.find(x=>x.title===title)),count})
const ila=entry('Characters','Ila','',{hero:{...blank(),levels:Array(5).fill('Wizard'),species:'Elf',method:'Manual',scores:[10,10,14,16,10,10],bonus:Array(6).fill(0)}})
const wren=entry('Characters','Wren','A friend without a sheet',{dossier:{}})
const table=(foes,rows=[ila,wren],fields={})=>{
  const row=entry('Prep','Bridge','',{foes,...fields}),all=[...rows,row],cast=castOf(all)
  return {row,cast,all,s:openState(row,all,cast)}
}
const I=ila.id+'#1',key=(f,n=1)=>f.id+'#'+n
const begun=(foes,first)=>{
  const {cast,s,...rest}=table(foes)
  let out=M.setInitiative(M.setInitiative(s,I,10),wren.id+'#1',5)
  for(const u of out.fight.units)if(!u.is)out=M.setInitiative(out,u.key,20)
  out=M.begin(out,cast)
  while(first&&out.fight.turn!==first)out=M.advance(out,cast)
  return {cast,s:out,...rest}
}

test('a troll at 0 stays in the fight until its turn decides',()=>{
  const troll=beast('Troll'),T=key(troll),{cast,s}=begun([troll],I)
  const down=M.hurt(s,cast,T,500),c=M.combatant(down,cast,T)
  assert.deepEqual([c.state,c.hp],['dying',0])
  const turn=M.advance(M.advance(down,cast),cast)
  assert.equal(turn.fight.turn,T)
  const [prompt]=promptsOf(turn,cast)
  assert.deepEqual([prompt.kind,prompt.amount],['lasts',15])
  assert.equal(M.combatant(M.heal(turn,cast,T,15),cast,T).state,'bloodied')
  assert.equal(M.combatant(M.perish(turn,cast,T),cast,T).state,'dead')
  // More damage changes nothing, and a fight that ends here counts it as beaten.
  assert.equal(M.combatant(M.hurt(down,cast,T,9),cast,T).state,'dying')
  assert.equal(M.summary(M.finish(down),cast).xp,troll.xp)
  assert.deepEqual(M.summary(down,cast).dying,[])
  const goblin=beast('Goblin Warrior'),plain=begun([goblin],I)
  assert.equal(M.combatant(M.hurt(plain.s,plain.cast,key(goblin),500),plain.cast,key(goblin)).state,'dead')
})

test('a reminder that was answered is gone until the next turn',()=>{
  const troll=beast('Troll'),T=key(troll),{cast,s}=begun([troll],T),hurt=M.hurt(s,cast,T,30)
  const kinds=x=>promptsOf(x,cast).map(p=>p.kind)
  assert.ok(kinds(hurt).includes('regeneration'))
  const done=M.answer(M.heal(hurt,cast,T,15),T,'regeneration')
  assert.ok(!kinds(done).includes('regeneration'))
  let later=done
  do later=M.advance(later,cast);while(later.fight.turn!==T)
  assert.ok(kinds(later).includes('regeneration'))
  assert.equal(M.answer(hurt,I,'death'),hurt,'only on their own turn')
})

test('an ended fight keeps its numbers, and goes on in the turn it stopped in',()=>{
  const goblin=beast('Goblin Warrior'),{cast,s,row,all}=begun([goblin],I)
  const end=M.finish(M.hurt(s,cast,I,1000))
  assert.deepEqual(M.summary(end,cast).fallen,['Ila'])
  const stored=recordFight({...row,fields:{...row.fields,done:true}},end,cast)
  assert.equal(stored.fields.done,true)
  // The sheet in the vault is healthy, the finished fight still says how it ended.
  const again=openState(stored,[...all.filter(r=>r!==row),stored],cast)
  assert.deepEqual(M.summary(again,cast).fallen,['Ila'])
  const wounded=M.finish(M.hurt(s,cast,I,1)),on=M.resume(wounded,cast)
  assert.deepEqual([on.fight.turn,on.fight.round,on.fight.ended,on.fight.last],[I,1,undefined,undefined])
  assert.equal(recordFight(stored,on,cast).fields.done,false)
})

test('conditions are kept as they were written',()=>{
  const goblin=beast('Goblin Warrior'),G=key(goblin),{cast,s}=begun([goblin],I)
  const cursed=M.toggleCondition(s,cast,G,'Cursed, doomed',{who:G,when:'end',round:2})
  assert.deepEqual(M.combatant(cursed,cast,G).conditions,['Cursed doomed'])
  let later=cursed
  while(later.fight.round<3)later=M.advance(later,cast)
  assert.deepEqual([M.combatant(later,cast,G).conditions,M.unitOf(later,G).timers],[[],undefined])
  assert.deepEqual(M.combatant(M.toggleCondition(s,cast,G,'Exhaustion of the Void'),cast,G).conditions,['Exhaustion of the Void'])
  // Words on a sheet survive damage to the letter.
  const words='Exhaustion from the desert, cursed by the hag; needs Remove Curse'
  const sheet={...s,heroes:{[ila.id]:{...s.heroes[ila.id],conditions:words}}}
  assert.equal(M.hurt(sheet,cast,I,1).heroes[ila.id].conditions,words)
})

test('saves know Exhaustion and conditions',()=>{
  const ogre=beast('Ogre'),O=key(ogre),{cast,s}=begun([ogre],I),of=x=>M.combatant(x,cast,O)
  const plain=saveOf(of(s),'STR')
  assert.equal(saveOf(of(M.setExhaustion(s,cast,O,3)),'STR'),plain-6)
  const stunned=of(M.toggleCondition(s,cast,O,'Stunned')),held=of(M.toggleCondition(s,cast,O,'Restrained'))
  assert.equal(rollSave(stunned,'DEX',1,()=>.99).saved,false)
  assert.equal(rollSave(stunned,'WIS',1,()=>.99).saved,true)
  const dice=()=>{const all=[.99,0];return()=>all.shift()}
  assert.equal(rollSave(of(s),'DEX',10,dice()).saved,true)
  assert.equal(rollSave(held,'DEX',10,dice()).saved,false)
})

test('damage for many',()=>{
  const goblin=beast('Goblin Warrior',3),{cast,s}=begun([goblin],I),keys=[1,2,3].map(n=>key(goblin,n)),hp=x=>keys.map(k=>M.combatant(x,cast,k).hp)
  const [full]=hp(s)
  const out=strike(s,cast,{amount:5,condition:'Prone',hits:[{key:keys[0],share:'full'},{key:keys[1],share:'half'},{key:keys[2],share:'none'}]})
  assert.deepEqual(hp(out),[full-5,full-2,full])
  assert.deepEqual(keys.map(k=>M.combatant(out,cast,k).conditions.length),[1,0,0])
  assert.deepEqual(hp(strike(s,cast,{amount:full+3,pool:true,hits:keys.map(key=>({key,share:'half'}))})),[0,full-3,full])
  assert.deepEqual([points('12'),points('2d6+1',()=>0)],[12,3])
  assert.throws(()=>points('lots'),/Type a number/)
})

test('counts, surprise, lairs and creatures without hit points',()=>{
  const goblin=beast('Goblin Warrior',2),tough={...goblin,hp:200,count:1},{cast,s}=table([goblin,tough])
  const first=M.hurt(s,cast,key(goblin,1),3),less=M.setCount(first,0,1)
  assert.deepEqual(less.fight.units.filter(u=>!u.is).map(u=>[u.key,u.hp]),[[key(goblin,1),goblin.hp-3],[key(goblin,2),200]])
  assert.equal(M.combatant(less,cast,key(goblin,2)).max,200)
  assert.deepEqual(M.setCount(first,0,0).fight.units.filter(u=>!u.is).map(u=>u.hp),[200])
  assert.equal(M.setCount(s,0,2),s)
  const surprised=M.setSurprised(M.setInitiative(s,key(goblin),12),[key(goblin)],true)
  assert.deepEqual([M.unitOf(surprised,key(goblin)).surprised,M.placed(M.unitOf(surprised,key(goblin)))],[true,false])
  assert.equal(M.setLair(s,cast,false),s)
  let lair=M.begin(M.setLair(s,cast,true,'The floor shakes'),cast)
  while(lair.fight.turn!==M.lairKey)lair=M.advance(lair,cast)
  assert.notEqual(M.setLair(lair,cast,false).fight.turn,M.lairKey)
  const gloop={...goblin,id:'gloop',name:'Gloop',hp:0,count:2,actions:'Nothing known'},odd=table([gloop])
  const known=M.giveHp(odd.s,odd.cast,'gloop',9)
  assert.deepEqual([1,2].map(n=>{const c=M.combatant(known,odd.cast,'gloop#'+n);return [c.hp,c.max,c.state]}),[[9,9,'up'],[9,9,'up']])
})

test('who is missing is remembered, also for a fight that Monsters made',()=>{
  const goblin=beast('Goblin Warrior'),last={...entry('Prep','Last week','',{foes:[goblin],fight:{party:'',round:3,units:[],absent:[ila.id]}}),updatedAt:'2030-01-01T00:00:00.000Z'}
  const {s}=table([goblin],[ila,wren,last],{fight:{party:'',round:1,units:[]}})
  assert.deepEqual(s.fight.units.filter(u=>u.is).map(u=>u.name),['Wren'])
})

test('difficulty, uses and daily spells',()=>{
  const {cast,s}=table([beast('Goblin Warrior',3)]),d=difficulty(s,cast)
  assert.deepEqual([d.xp,d.unknown],[150,['Wren']])
  assert.ok(d.label)
  const mage=cast.stats(beast('Mage')),dragon=cast.stats(beast('Adult Black Dragon'))
  assert.ok(dailySpells(mage.powers).some(x=>x.name==='Cone of Cold'&&x.count===1))
  assert.ok(limitedOf(dragon).some(x=>x.name==='Acid Breath'&&x.recharge===5))
  assert.ok(!limitedOf(dragon).some(x=>/^legendary/i.test(x.name)))
})

test('damaged fight data still opens',()=>{
  const {s,cast}=table([beast('Ogre')],undefined,{fight:{party:7,round:'x',units:[null,3,{key:'nobody#1'}],log:[null,{round:1,text:'Kept'}],absent:[null],turn:''}})
  assert.deepEqual(s.fight.log,[{round:1,text:'Kept'}])
  assert.ok(M.begin(s,cast).fight.turn)
})
