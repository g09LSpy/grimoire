import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {parseMonster,renderMonster,renderEntry,readEntry,normalise} from '../src/homebrew/monster-text.ts'
import {saveBonus,signed} from '../src/homebrew/calc.ts'
import {abilityKeys} from '../src/homebrew/schema.ts'
import {validate} from '../src/homebrew/validate.ts'
import {keeps} from '../src/homebrew/text.ts'
import {hydrate} from '../src/features/library/data.ts'
import {samples} from './homebrew-samples.mjs'

const rows=JSON.parse(readFileSync(new URL('../src/data/rules/monsters.json',import.meta.url)))
const parsed=rows.map(row=>({row,library:hydrate(row),brew:parseMonster(row.body)}))
const sections={traits:'Traits',actions:'Actions',bonusActions:'Bonus Actions',reactions:'Reactions',legendaryActions:'Legendary Actions'}
const stat=(row,label)=>row.body.match(new RegExp('^- \\*\\*'+label+'\\*\\* (.*)$','m'))?.[1]

test('all 330 official stat blocks give the right numbers',()=>{
  assert.equal(parsed.length,330)
  for(const {row,library,brew:m} of parsed){
    const at=row.title
    assert.deepEqual([m.ac,m.hp,m.initiative,m.cr,m.xp],[row.ac,row.hp,row.initiative,row.cr,library.xp],at)
    assert.equal(m.creature,library.type,at)
    assert.equal(m.size.join(' or '),library.size,at)
    assert.equal(m.alignment,library.alignment,at)
    assert.equal(m.hp+' ('+m.hpFormula+')',stat(row,'HP'),at)
    assert.deepEqual(abilityKeys.map(k=>m.scores[k]),library.scores,at)
    assert.deepEqual(abilityKeys.map(k=>saveBonus(m,k)),library.saves,at)
    const speeds=m.speeds.map(s=>(s.mode==='Walk'?'':s.mode+' ')+s.feet+' ft.'+(s.note?' ('+s.note+')':'')).join(', ')
    assert.equal(speeds,stat(row,'Speed'),at)
    assert.equal(m.skills?.map(s=>s.name+' '+signed(s.bonus)).join(', '),stat(row,'Skills'),at)
    const senses=(m.senses??[]).map(s=>s.name+' '+s.feet+' ft.'+(s.note?' ('+s.note+')':'')).join(', ')
    assert.equal([senses,'Passive Perception '+m.passive].filter(Boolean).join('; '),stat(row,'Senses'),at)
    assert.equal(m.languages,stat(row,'Languages'),at)
    assert.deepEqual([...(m.immunities??[]),...(m.conditionImmunities??[])].join(' '),(stat(row,'Immunities')??'').replace(/[;,](?= )/g,''),at)
    assert.deepEqual(validate(m).filter(i=>i.level==='error'),[],at)
  }
})
test('all official traits and actions are found by name, with their attacks and saves',()=>{
  let attacks=0,saves=0
  for(const {row,brew:m} of parsed){
    for(const [key,title] of Object.entries(sections)){
      const block=row.body.split('#### '+title+'\n')[1]?.split('\n#### ')[0]??''
      const names=[...block.matchAll(/^_\*\*(.+?)\.\*\*_/gm)].map(x=>x[1])
      assert.deepEqual((m[key]??[]).map(e=>renderEntry({...e,attack:undefined,save:undefined,text:undefined}).slice(3,-4)),names,row.title+' '+title)
      for(const e of m[key]??[]){
        attacks+=e.attack?1:0
        saves+=e.save?1:0
        assert.ok(!/Attack Roll:/.test(e.text??''),row.title+' '+e.name)
        assert.equal(e.name.includes('('),false,row.title+' '+e.name)
      }
    }
  }
  const printed=pattern=>rows.reduce((n,r)=>n+(r.body.match(pattern)??[]).length,0)
  assert.equal(attacks,printed(/Attack Roll:/g))
  assert.equal(attacks,423)
  // Five stay in the text: three listed in the Roar of the Sphinx of Valor, and two printed in another form
  // (Unnerving Gaze of the Chain Devil, Create Whirlwind of the Djinni).
  assert.equal(printed(/Saving Throw:_/g)-saves,5)
})
test('rendering returns the official text',()=>{
  const inexact=[],uneven=[]
  for(const {row,brew} of parsed){
    const text=renderMonster(brew)
    if(text!==row.body)inexact.push(row.title)
    if(normalise(text)!==normalise(row.body))uneven.push(row.title)
    assert.ok(keeps(normalise(row.body),text),row.title+' lost text')
    assert.deepEqual(parseMonster(text),brew,row.title+' reads back the same')
  }
  assert.equal(rows.length-inexact.length,302,'identical, byte for byte')
  // Misprints in the source. The printed value is kept in `extra`, or only the layout differs.
  assert.deepEqual(uneven.sort(),['Ancient White Dragon','Gray Ooze','Invisible Stalker','Night Hag','Young White Dragon'])
  const extras=Object.fromEntries(parsed.filter(x=>x.brew.extra).map(x=>[x.row.title,x.brew.extra]))
  assert.deepEqual(extras,{
    'Ancient White Dragon':[{label:'Printed WIS modifier',text:'+2'}],
    'Gray Ooze':[{label:'Printed Initiative score',text:'13'}],
    'Invisible Stalker':[{label:'Printed Initiative score',text:'22'}]
  })
})
test('structure of attacks, saves and limits',()=>{
  const find=(title,key,name)=>parsed.find(x=>x.row.title===title).brew[key].find(e=>e.name===name)
  assert.deepEqual(find('Aboleth','actions','Tentacle').attack,{kind:'Melee',bonus:9,reach:15,damage:[{dice:'2d6 + 5',type:'Bludgeoning'}]})
  assert.deepEqual(find('Aboleth','traits','Legendary Resistance').uses,{count:3,lair:4})
  const breath=find('Hell Hound','actions','Fire Breath')
  assert.equal(breath.recharge,'5-6')
  assert.deepEqual(breath.save,{ability:'DEX',dc:12,target:'each creature in a 15-foot Cone',damage:[{dice:'5d6',type:'Fire'}],text:'_Success:_ Half damage.'})
  assert.equal(find('Weretiger','actions','Longbow').note,'Humanoid or Hybrid Form Only')
  assert.equal(find('Weretiger','actions','Longbow').attack.range,'150/600')
  assert.equal(find('Weretiger','actions','Bite').save.dc,13)
  assert.deepEqual(parsed.find(x=>x.row.title==='Aboleth').brew.legendary.lairUses,4)
  const swarm=parsed.find(x=>x.row.title==='Swarm of Rats').brew
  assert.deepEqual([swarm.size,swarm.swarm,swarm.creature],[['Medium'],'Tiny','Beast'])
})
test('the sample survives printing and reading, and odd text stays text',()=>{
  const brew=samples.monster.brew
  assert.deepEqual(parseMonster(renderMonster(brew)),brew)
  const odd='_Melee Attack Roll:_ as the DM decides. _Hit:_ ouch.'
  assert.deepEqual(readEntry('Swing',odd),{name:'Swing',text:odd})
  assert.deepEqual(readEntry('Roar (Recharge on a whim)','Loud.'),{name:'Roar',note:'Recharge on a whim',text:'Loud.'})
  const free=parseMonster('A quiet beast.\n\n#### Tactics\n\nIt hides.\n\n#### Actions\n\nIt bites.\n\n***Bite.*** Ouch.\n\n#### Hoard\n\nTwo pearls.\nOne ring.')
  assert.equal(free.text,'A quiet beast.\n\n#### Tactics\n\nIt hides.')
  assert.deepEqual(free.actions,[{name:'',text:'It bites.'},{name:'Bite',text:'Ouch.'}])
  assert.deepEqual(free.extra,[{label:'Hoard',text:'Two pearls.\nOne ring.'}])
  assert.deepEqual(parseMonster(renderMonster(free)),free)
})
