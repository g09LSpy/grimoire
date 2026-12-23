import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {estimate,offence,range,score,typicalFor} from '../src/homebrew/estimate.ts'
import {bench} from '../src/homebrew/benchmarks.ts'
import {challenges} from '../src/homebrew/schema.ts'
import {build,generate,measure} from '../scripts/benchmarks.mjs'

const rows=measure(),step=cr=>challenges.indexOf(cr)
const srd=title=>rows.find(r=>r.title===title).brew
const monster=more=>({schema:1,type:'monster',ac:13,hp:45,...more})
const attack=(name,bonus,dice,more={})=>({name,attack:{kind:'Melee',bonus,damage:[{dice,type:'Slashing'}]},...more})
const claw=attack('Claw',5,'2d6 + 3')
const texts=e=>[...e.defence.steps,...e.offence.steps,...e.adjustments].flatMap(s=>[s.label,s.value,s.note]).concat(e.warnings,e.unread)
const damage=actions=>offence(monster({actions})).damage

test('the committed yardstick is what the script measures',()=>{
  assert.equal(rows.length,330)
  assert.equal(readFileSync(new URL('../src/homebrew/benchmarks.ts',import.meta.url),'utf8').replace(/\r\n/g,'\n'),generate())
  for(const [key,all] of Object.entries(bench.table)){
    assert.equal(all.length,challenges.length)
    assert.ok(all.every((n,i)=>!i||n>=all[i-1]),key+' never falls')
  }
})
test('each SRD monster, left out of the yardstick, lands near its printed rating',t=>{
  const all=rows.map(r=>{
    const s=score(r.facts,build(rows.filter(x=>x!==r))),[low,high]=range(s,r.facts)
    return {at:r.at,off:Math.round(s.total)-r.at,inside:low<=r.at&&r.at<=high,wide:high-low}
  })
  const share=(list,ok)=>list.filter(ok).length/list.length,mean=(list,of)=>list.reduce((n,x)=>n+of(x),0)/list.length
  const exact=share(all,x=>!x.off),one=share(all,x=>Math.abs(x.off)<2),two=share(all,x=>Math.abs(x.off)<3),inside=share(all,x=>x.inside)
  t.diagnostic(`exact ${exact.toFixed(3)}, within 1 step ${one.toFixed(3)}, within 2 ${two.toFixed(3)}, in range ${inside.toFixed(3)}, range width ${mean(all,x=>x.wide).toFixed(2)}`)
  assert.ok(exact>0.67,'exact '+exact)
  assert.ok(one>0.95,'within one '+one)
  assert.ok(two>0.985,'within two '+two)
  assert.ok(inside>0.8&&inside<0.95,'range '+inside)
  assert.ok(mean(all,x=>x.wide)<1.3,'the range stays useful')
  for(const [from,to,limit] of [['0','1/2',0.2],['1','4',0.35],['5','10',0.7],['11','16',0.85],['17','30',0.75]]){
    const band=all.filter(x=>x.at>=step(from)&&x.at<=step(to)),error=mean(band,x=>Math.abs(x.off))
    t.diagnostic(`CR ${from} to ${to}: ${band.length} monsters, mean error ${error.toFixed(2)}, average lean ${mean(band,x=>x.off).toFixed(2)}, in range ${share(band,x=>x.inside).toFixed(2)}`)
    assert.ok(error<limit,from+' to '+to+' '+error)
    assert.ok(share(band,x=>x.inside)>0.7,from+' to '+to)
  }
})
test('Multiattack is read in the wording of the SRD and in older wordings',()=>{
  const bite=attack('Bite',5,'10'),talon=attack('Claw',5,'6'),bow={name:'Longbow',attack:{kind:'Ranged',bonus:5,damage:[{dice:'8'}]}}
  const says=(text,...more)=>damage([{name:'Multiattack',text},bite,talon,bow,...more])
  assert.equal(says('It makes two Claw attacks and one Bite attack.'),22)
  assert.equal(says('It makes two Claw attacks and one Bite.'),22)
  assert.equal(says('It makes three attacks, using Claw or Longbow in any combination.'),24)
  assert.equal(says('It makes two Claw attacks. It can replace one attack with a Bite attack.'),16)
  assert.equal(says('It makes three attacks: one with its bite and two with its claws.'),22)
  assert.equal(says('It makes two attacks with its claws.'),12)
  assert.equal(says('It makes two melee attacks.'),20)
  assert.equal(says('It makes two Claw attacks, or it makes three Longbow attacks.'),24)
  assert.equal(says('It makes two Claw attacks and uses Spit.',{name:'Spit',save:{ability:'DEX',dc:13,damage:[{dice:'9'}]}}),21)
  assert.equal(offence(srd('Hydra')).damage,50)
  const lost=offence(monster({actions:[{name:'Multiattack',text:'It makes two Tentacle attacks.'},bite]}))
  assert.deepEqual(lost.unread,['Multiattack: no action is called “Tentacle”'])
})
test('limited actions, areas, legendary actions and spells are counted with care',()=>{
  const breath=(more,text='_Success:_ Half damage.')=>({name:'Breath',save:{ability:'DEX',dc:13,target:'each creature in a 30-foot Cone',damage:[{dice:'30'}],text},...more})
  assert.equal(damage([breath({})]),45,'two targets, one saves')
  assert.equal(damage([breath({},'')]),30,'nothing on a success')
  assert.equal(damage([breath({uses:{count:1}}),attack('Claw',5,'6')]),(45+12)/3)
  assert.equal(Math.round(damage([breath({recharge:'5-6'})])),25)
  assert.equal(damage([{name:'Spit',save:{ability:'DEX',dc:13,target:'one creature',damage:[{dice:'30'}],text:'_Success:_ Half damage.'}}]),30)
  assert.equal(damage([{name:'Slam',text:'Melee Weapon Attack: +6 to hit, reach 5 ft., one target. Hit: 11 (2d6 + 4) bludgeoning damage.'}]),11)
  const bite=attack('Bite',5,'10'),legend=(legendary,...legendaryActions)=>offence(monster({actions:[bite],legendary,legendaryActions})).damage
  assert.equal(legend({uses:3},{name:'Snap',text:'It makes one Bite attack.'}),40)
  assert.equal(legend({uses:2},{name:'Snap',text:'It makes one Bite attack.'}),30)
  assert.equal(legend({uses:3},{name:'Snap',text:"It makes one Bite attack. It can't take this action again until the start of its next turn."}),20)
  const caster=offence(monster({actions:[{name:'Spellcasting',text:'It casts one of the following spells (spell save DC 15):\n\n- **At Will:** _Light_\n- **1/Day Each:** _Fireball_, _Moonfire Rot_'}]}))
  assert.equal(caster.damage,14)
  assert.equal(caster.dc,15)
  assert.deepEqual(caster.unread,['Spellcasting: the SRD has no spell called Moonfire Rot'])
})
test('partial, odd and absurd input never throws',()=>{
  assert.equal(estimate(monster({hp:undefined})),undefined)
  assert.equal(estimate(monster({hp:0,actions:[]})),undefined)
  for(const nothing of [undefined,null,{},7,'x',[]])assert.equal(estimate(nothing),undefined)
  const only=estimate(monster({}))
  assert.equal(only.offence.damage,undefined)
  assert.match(only.warnings[0],/No damage was found/)
  const hitless=estimate(monster({hp:0,actions:[claw]}))
  assert.equal(hitless.defence.hp,undefined)
  assert.ok(hitless.warnings.includes('Hit points must be above 0.'))
  assert.equal(estimate(monster({hp:undefined,hpFormula:'9d8 + 18',actions:[claw]})).defence.hp,58)
  assert.equal(estimate(monster({ac:undefined,actions:[claw]})).defence.ac,undefined)
  const absurd=estimate(monster({ac:99,hp:99999,actions:[attack('Smite',99,'1000d100')]}))
  assert.equal(absurd.cr,'30')
  assert.ok(absurd.warnings.some(w=>/beyond every SRD monster/.test(w)))
  const odd=[null,undefined,NaN,Infinity,-5,'',' ','12',true,[],[null],['x'],{},[{}],[{name:null,text:7,attack:'no',save:3}],
    [{name:'Multiattack',text:'It makes'}],[{name:'Multiattack',text:'makes as many a attacks as'}],[{name:'(((',text:'d6 d d0 _x_ __',attack:{damage:[{dice:'2x6'},null]}}],
    [{name:'A',text:'It makes two A attacks and uses A.'}],{uses:-3},{uses:'3'}]
  const keys=['ac','hp','hpFormula','resistances','immunities','vulnerabilities','speeds','cr','traits','actions','bonusActions','reactions','legendary','legendaryActions','lairActions']
  for(const base of [{},monster({}),srd('Lich')])for(const key of keys)for(const value of odd){
    const e=estimate({...base,[key]:value})
    if(e)assert.ok(step(e.low)<=step(e.cr)&&step(e.cr)<=step(e.high)&&!texts(e).some(x=>typeof x!=='string'||/NaN|undefined|Infinity/.test(x)),key+' '+JSON.stringify(value))
  }
})
test('a glass cannon is called one and gets a wide range',()=>{
  const e=estimate(monster({hp:20,cr:'1',actions:[{name:'Multiattack',text:'It makes three Claw attacks.'},attack('Claw',12,'6d10 + 6')]}))
  assert.ok(step(e.offence.cr)-step(e.defence.cr)>=8)
  assert.ok(step(e.high)-step(e.low)>=4)
  assert.ok(e.warnings.some(w=>/holds out like/.test(w)))
  assert.ok(e.warnings.some(w=>/One hit deals about 39 damage/.test(w)))
  assert.ok(e.warnings.some(w=>/^The stated CR 1 is far/.test(w)))
  assert.equal(e.stated,'1')
})
test('legendary creatures, resistances and regeneration move the result and say so',()=>{
  const dragon=estimate(srd('Adult Red Dragon')),labels=dragon.adjustments.map(a=>a.label)
  for(const label of ['Legendary actions','Legendary Resistance','Flight'])assert.ok(labels.includes(label),label)
  assert.ok(dragon.offence.steps.some(s=>s.label==='Legendary actions'))
  const plain=estimate(monster({actions:[claw]}))
  const tough=estimate(monster({actions:[claw],resistances:['Bludgeoning','Piercing','Slashing'],traits:[{name:'Regeneration',text:'It regains 10 Hit Points at the start of each of its turns.'}]}))
  assert.ok(tough.defence.effectiveHp>1.8*plain.defence.effectiveHp)
  assert.ok(tough.adjustments.some(a=>a.label==='Regeneration'&&a.value==='+30 hit points'))
  const old=(high,dice)=>estimate(monster({hp:high,resistances:['Bludgeoning, Piercing, Slashing'],actions:[attack('Claw',9,dice)]}))
  assert.ok(old(500,'20d10').defence.effectiveHp/500<old(30,'2d6').defence.effectiveHp/30,'resistances fade')
  assert.ok(estimate(monster({actions:[{name:'Gaze',save:{ability:'CON',dc:21,damage:[{dice:'2d6'}],text:'The target has the Stunned condition.'}}]})).warnings.some(w=>/^Save DC 21/.test(w)))
})
test('typical values are given for every rating',()=>{
  for(const cr of challenges)assert.deepEqual(Object.keys(typicalFor(cr)),['ac','hp','attack','dc','damage'])
  assert.equal(typicalFor('31'),undefined)
})
test('the words stay careful and plain',()=>{
  for(const {brew,title} of rows){
    const e=estimate(brew)
    for(const text of texts(e))assert.doesNotMatch(text,/\bDPR\b|\bAoE\b|definitely|certainly|guarantee|exactly|proves?\b|\bwill (?:kill|win|die)|—/i,title+': '+text)
    assert.match(e.adjustments.at(-1).note,/no table.*330 monsters/)
  }
})
test('it keeps up with typing',()=>{
  for(let i=0;i<3;i++)for(const {brew} of rows)estimate(brew)
  const start=performance.now()
  for(const {brew} of rows)estimate(brew)
  assert.ok((performance.now()-start)/rows.length<2)
  const long=Array.from({length:60},(_,i)=>({name:'Claw '+i,text:'makes two Claw '+i+' attacks and uses Claw '+(i+1)+' or one with '+'1 (1d6 a '.repeat(500)}))
  const hostile=performance.now()
  estimate(monster({actions:[{name:'Multiattack',text:'makes one '.repeat(600)},...long],legendaryActions:long,bonusActions:long}))
  assert.ok(performance.now()-hostile<1000,'took '+(performance.now()-hostile))
})
