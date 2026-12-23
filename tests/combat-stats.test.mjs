import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {statsOf} from '../src/features/combat/stats.ts'
import {body} from '../src/homebrew/convert.ts'
import {samples} from './homebrew-samples.mjs'

const file=JSON.parse(readFileSync(new URL('../src/data/rules/monsters.json',import.meta.url),'utf8'))
const monsters=Array.isArray(file)?file:Object.values(file).find(Array.isArray)
const stats=title=>statsOf(monsters.find(m=>m.title===title).body)
const power=(s,name)=>s.powers.find(p=>p.name===name)
const turns=s=>s.turnly.map(t=>t.name+' '+t.at)
const empty={scores:{},saves:{},powers:[],turnly:[]}

test('every monster of the rules gives its numbers',()=>{
  assert.equal(monsters.length,330)
  const without=[]
  for(const m of monsters){
    const s=statsOf(m.body),say=m.title
    assert.deepEqual([s.ac,s.hp,s.initiative,s.cr],[m.ac,m.hp,m.initiative,m.cr],say)
    assert.equal(s.hpFormula,/\*\*HP\*\* \d+ \((.*?)\)/.exec(m.body)?.[1],say)
    const xp=/\*\*CR\*\* .*?(?:XP ([\d,]+)|([\d,]+) XP)/.exec(m.body)
    assert.equal(s.xp,Number((xp[1]??xp[2]).replaceAll(',','')),say)
    assert.ok(s.speed&&Number.isInteger(s.passive),say)
    for(const [label,got] of [['Score',s.scores],['Saving Throw',s.saves]]){
      const row=m.body.split('\n').find(l=>l.startsWith('| **'+label+'**')).split('|').slice(2,8).map(Number)
      assert.deepEqual(Object.values(got),row,say)
      assert.deepEqual(Object.keys(got),['STR','DEX','CON','INT','WIS','CHA'],say)
    }
    if(!s.powers.some(p=>p.section==='actions'))without.push(say)
  }
  // The shrieker really has nothing but a Reaction.
  assert.deepEqual(without,['Shrieker Fungus'])
})
test('no entry and no limited use of the rules is missed',()=>{
  let recharge=0,rest=0,uses=0,legendary=0,once=0
  for(const m of monsters){
    const s=statsOf(m.body),count=re=>(m.body.match(re)??[]).length
    const tally=f=>s.powers.filter(f).length
    assert.equal(s.powers.length,count(/^_\*\*/gm),m.title)
    assert.equal(tally(p=>p.recharge),count(/\(Recharge \d/g),m.title)
    assert.equal(tally(p=>p.rest),count(/Recharge after/g),m.title)
    assert.equal(tally(p=>p.uses),count(/^_\*\*[^*]*\d\/Day/gm),m.title)
    assert.equal(tally(p=>p.once),count(/can't take this action again until/g),m.title)
    assert.equal(s.legendary?1:0,count(/Legendary Action Uses/g),m.title)
    assert.equal(s.legendary?.lair,Number(/Uses: \d \((\d) in Lair/.exec(m.body)?.[1])||undefined,m.title)
    assert.equal(s.xpLair,Number(/([\d,]+) in lair;/.exec(m.body)?.[1].replaceAll(',',''))||undefined,m.title)
    assert.ok(s.powers.every(p=>p.name&&p.text&&!/Recharge|\/Day/.test(p.name)),m.title)
    recharge+=tally(p=>p.recharge);rest+=tally(p=>p.rest);uses+=tally(p=>p.uses);once+=tally(p=>p.once);legendary+=s.legendary?1:0
  }
  assert.deepEqual([recharge,rest,uses,legendary],[86,1,60,30])
  assert.ok(once>30)
})
test('a dragon with other numbers in its lair',()=>{
  const s=stats('Adult Black Dragon')
  assert.deepEqual([s.ac,s.hp,s.hpFormula,s.initiative,s.cr,s.xp,s.xpLair,s.passive],[19,195,'17d12 + 85',12,'14',11500,13000,21])
  assert.deepEqual([s.legendary,s.resist],[{uses:3,lair:4},{count:3,lair:4}])
  assert.equal(power(s,'Acid Breath').recharge,5)
  assert.match(power(s,'Spellcasting').text,/At Will[^]*1\/Day Each/)
  assert.deepEqual(s.powers.filter(p=>p.section==='legendaryActions').map(p=>[p.name,p.once]),
    [['Cloud of Insects',true],['Frightful Presence',true],['Pounce',undefined]])
  assert.equal(s.immunities,'Acid')
  assert.deepEqual(s.turnly,[])
})
test('regeneration, weaknesses and auras on its own turns',()=>{
  const troll=stats('Troll')
  assert.equal(troll.regeneration.amount,15)
  assert.match(troll.regeneration.text,/Acid or Fire[^]*doesn't regenerate/)
  assert.deepEqual(troll.turnly,[])
  const vampire=stats('Vampire')
  assert.deepEqual(turns(vampire),['Vampire Weakness end','Vampire Weakness start'])
  assert.ok(power(vampire,'Multiattack (Vampire Form Only)'))
  assert.deepEqual(turns(stats('Balor')),['Fire Aura end'])
  assert.deepEqual(turns(stats('Barbed Devil')),['Barbed Hide start'])
  assert.deepEqual(turns(stats('Ghost')),['Incorporeal Movement end'])
  assert.deepEqual(turns(stats('Behir')),['Swallow start'])
  // These happen on the turns of a victim.
  for(const name of ['Kraken','Ghast','Quasit','Shambling Mound','Pit Fiend','Adult Gold Dragon','Lich','Octopus'])
    assert.deepEqual(stats(name).turnly,[],name)
})
test('other ways to limit a power',()=>{
  const {name,rest,recharge,uses}=power(stats('Cloaker'),'Phantasms')
  assert.deepEqual([name,rest,recharge,uses],['Phantasms',true,undefined,undefined])
  assert.deepEqual(power(stats('Night Hag'),'Nightmare Haunting').uses,{count:1})
  assert.ok(power(stats('Erinyes'),'Entangling Rope (Requires Magic Rope)'))
  // The library lost the heading of these actions.
  assert.deepEqual(stats('Young Green Dragon').powers.map(p=>p.section),['traits','actions','actions','actions'])
})
test('homebrew',()=>{
  const s=statsOf(body(samples.monster.brew))
  assert.deepEqual([s.ac,s.hp,s.hpFormula,s.initiative,s.cr,s.xp,s.xpLair],[15,85,'10d10 + 30',5,'5',1800,2300])
  assert.deepEqual([s.legendary,s.resist],[{uses:2,lair:3},{count:1,lair:2}])
  assert.deepEqual([s.vulnerabilities,s.resistances,s.immunities],['Fire','Cold','Poison; Poisoned, Prone'])
  assert.deepEqual([s.scores.STR,s.saves.DEX,s.saves.CHA],[18,5,-1])
  assert.deepEqual([...new Set(s.powers.map(p=>p.section))],['traits','actions','bonusActions','reactions','legendaryActions','lairActions'])
  assert.deepEqual([power(s,'Fen Breath').recharge,power(s,'Reed Veil (Marsh Only)').section],[5,'traits'])
  assert.deepEqual(statsOf(body({schema:1,type:'monster'})),empty)
  const half=statsOf(body({schema:1,type:'monster',hp:9,scores:{STR:12},actions:[{name:'Bite',text:'It bites.'}]}))
  assert.deepEqual([half.hp,half.scores,half.saves,half.powers.length,'ac' in half],[9,{STR:12},{STR:1},1,false])
})
test('dashes, minus signs and Windows line ends',()=>{
  const s=statsOf(['- **Initiative** −5 (5)','- **HP** 1 (1d4 – 1)','','#### Actions','','_**Gust (Recharge 4–6).**_ Wind.','Still wind.',
    '','#### Habitat','','_**Nothing.**_ Not a power.'].join('\r\n'))
  assert.deepEqual([s.initiative,s.hp,s.hpFormula],[-5,1,'1d4 - 1'])
  assert.deepEqual(s.powers,[{name:'Gust',section:'actions',text:'Wind.\nStill wind.',recharge:4}])
})
test('odd input gives what can be read and never throws',()=>{
  for(const odd of ['',undefined,null,5,{},[],'Just a story.','| a |','#### Actions','_**','**HP** many\n**AC**'])assert.deepEqual(statsOf(odd),empty)
  assert.deepEqual(statsOf('**HP** many\n**AC** 12'),{...empty,ac:12})
  const start=performance.now()
  for(const hostile of ['**','_**','(','|','_**A.**_ its turn ','end of each of the ','- ','\n#'])statsOf(hostile.repeat(20000))
  assert.ok(performance.now()-start<2000)
})
test('the same text is read once, and old texts are forgotten',()=>{
  const first=statsOf('**AC** 11')
  assert.equal(statsOf('**AC** 11'),first)
  for(let i=0;i<1000;i++)statsOf('**AC** 11 '+i)
  assert.notEqual(statsOf('**AC** 11'),first)
  assert.deepEqual(statsOf('**AC** 11'),first)
})
