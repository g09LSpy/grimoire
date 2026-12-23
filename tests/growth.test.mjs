// Levels 1 to 20 of every class, checked against the tables printed in the SRD text and not against our own code.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {entry} from '../src/core/journal.ts'
import {blank,exportJson,heroRecord,importJson,read} from '../src/features/characters/draft.ts'
import {heroFromEntry} from '../src/features/characters/convert.ts'
import {classes,derive,picked,subclassIn,useHomebrew} from '../src/features/characters/engine.ts'
import {list,loadCatalog} from '../src/features/characters/lists.ts'
import {chooseClass,setBackground,warnings} from '../src/features/characters/build.ts'
import {choices,offers,openChoices} from '../src/features/characters/choices.ts'
import * as G from '../src/features/characters/growth.ts'
import {alwaysReady,readyIn,spellPlan,spellRemarks} from '../src/features/characters/spell-plan.ts'
import {resourcesOf} from '../src/features/characters/resources.ts'
import {limits,longRest,readTrackers,recordTrackers,shortRest,stepCounter} from '../src/features/characters/trackers.ts'
import {store} from '../src/homebrew/convert.ts'

globalThis.fetch=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
const data=await loadCatalog([])
const names=Object.keys(classes)
/** The same dice every run. */
const dice=(seed=7)=>()=>(seed=(seed*16807)%2147483647)/2147483647

function fresh(klass,patch={}){
  const c={...heroFromEntry(),...patch}
  chooseClass(c,klass)
  G.reconcile(c,data)
  return c
}
/** The class table of the SRD: one row per level, by the names of its columns. */
function tableOf(klass){
  const body=data.classes.find(k=>k.title===klass).body
  const lines=body.split('\n').map(l=>l.split('|').slice(1,-1).map(s=>s.trim()))
  const rows=lines.filter(r=>/^\d{1,2}$/.test(r[0]??'')&&/^\+\d$/.test(r[1]??''))
  const head=lines[lines.indexOf(rows[0])-2]
  return rows.slice(0,20).map(r=>Object.fromEntries(r.map((v,i)=>[head[i],v])))
}
const number=text=>Number(/\d+/.exec(text??'')?.[0]??0)
const slotOf=(row,n)=>Object.entries(row).find(([k])=>new RegExp('(^| )'+n+'(st|nd|rd|th)$').test(k))?.[1]
const resource=(c,name)=>resourcesOf(c,derive(c)).find(r=>r.name.startsWith(name))

for(const klass of names)test(klass+' follows the SRD table from level 1 to 20',()=>{
  const table=tableOf(klass),c=fresh(klass),rng=dice(),die=classes[klass].die
  assert.equal(table.length,20)
  let hp=0
  for(const row of table){
    const n=number(row.Level)
    if(n>1)assert.ok(G.gainLevel(c,data,klass))
    // Everything that is open can be chosen, and then nothing is open.
    G.suggest(c,data,rng)
    assert.deepEqual(openChoices(c,data).map(x=>x.id),[],'level '+n)
    const d=derive(c)
    assert.deepEqual([d.level,'+'+d.pb],[n,row['Proficiency Bonus']])
    // Hit points: the whole die first, then the average, and Constitution for each level.
    const con=d.mods.CON,extra=(c.species==='Dwarf'?n:0)+(c.feats.includes('Tough')?2*n:0)+(klass==='Sorcerer'&&n>=3?n:0)
    hp=die+(n-1)*(die/2+1)
    assert.equal(d.hp,hp+con*n+extra)
    // Spell slots, or Pact Magic.
    if(klass==='Warlock')assert.equal(d.pact,row['Spell Slots']+' × level '+row['Slot Level'])
    else assert.deepEqual(d.slots.map(String),Array.from({length:9},(_,i)=>String(number(slotOf(row,i+1)))),'slots at '+n)
    // Spells: as many as the table says, none of a level it cannot cast.
    const plan=spellPlan(c,data)[0]
    if(row['Prepared Spells']){
      assert.equal(plan.prepares??plan.spells.max,number(row['Prepared Spells']))
      const order=picked(c,'Cleric/1/Divine Order').includes('Thaumaturge')||picked(c,'Druid/1/Primal Order').includes('Magician')?1:0
      if(row.Cantrips)assert.equal(plan.cantrips.max,number(row.Cantrips)+order)
      assert.equal(plan.top,klass==='Warlock'?number(row['Slot Level']):d.slots.filter(Boolean).length)
      assert.deepEqual(spellRemarks([plan]),[],'spells at '+n)
    }else assert.equal(plan,undefined)
    // Uses that the table counts.
    for(const [column,name] of [['Rages','Rage'],['Focus Points','Focus Points'],['Sorcery Points','Sorcery Points'],['Channel Divinity','Channel Divinity'],
      ['Wild Shape','Wild Shape'],['Second Wind','Second Wind'],['Favored Enemy',"Hunter's Mark"]])
      if(column in row)assert.equal(resource(c,name)?.max??0,number(row[column]),column+' at '+n)
    if('Weapon Mastery' in row)assert.equal(Object.values(c.growth).filter(g=>g.kind==='mastery').flatMap(g=>g.picks).length,number(row['Weapon Mastery']))
    if('Eldritch Invocations' in row)assert.equal(Object.keys(c.growth).filter(k=>/Eldritch Invocations$/.test(k)).flatMap(k=>picked(c,k)).length,number(row['Eldritch Invocations']))
    if('Unarmored Movement' in row)assert.equal(d.speed,30+number(row['Unarmored Movement']))
    // One feat for every Ability Score Improvement and Epic Boon the table names.
    const feats=table.slice(0,n).filter(r=>/Ability Score Improvement|Epic Boon/.test(Object.values(r).join())).length
    assert.equal(choices(c,data).filter(x=>x.kind==='feat'&&/\/(Ability Score Improvement|Epic Boon)$/.test(x.id)&&!x.id.includes('>')).length,feats)
    assert.equal(!!subclassIn(c,klass),n>=3)
    assert.ok(c.scores.every((s,i)=>s+c.bonus[i]<=(n===20&&['Barbarian','Monk'].includes(klass)?25:n>=19?30:20)))
    assert.deepEqual(warnings(c,'Test',data),[],'warnings at '+n)
    // What is stored comes back the same.
    assert.deepEqual(read(JSON.parse(JSON.stringify(c))),c)
  }
  assert.equal(G.gainLevel(c,data,klass),false,'there is no level 21')
})

for(const klass of names)test(klass+' can go back to level 1 and leaves nothing behind',()=>{
  const c=fresh(klass,{species:'Elf'}),rng=dice(11)
  const skills=c=>[c.scores,c.proficient,c.expertise,c.feats,c.languages,c.mastery,c.subclass,c.paths].map(x=>JSON.stringify(x))
  G.suggest(c,data,rng)
  const before=skills(c)
  while(c.levels.length<20)G.gainLevel(c,data,klass)
  G.suggest(c,data,rng)
  while(c.levels.length>1)G.loseLevel(c,data)
  assert.deepEqual(skills(c),before)
  assert.ok(Object.keys(c.growth).every(k=>k.split('/')[1]==='1'))
  assert.equal(G.loseLevel(c,data),false)
})

test('each class has the uses and the rests its text gives it',()=>{
  const at=(klass,n,patch)=>{
    const c=fresh(klass,patch)
    while(c.levels.length<n)G.gainLevel(c,data,klass)
    G.suggest(c,data,dice())
    return Object.fromEntries(resourcesOf(c,derive(c)).filter(r=>r.id.startsWith('res:'+klass)).map(r=>[r.name,r.max+r.reset[0]+(r.regain??'')]))
  }
  const has=(got,wanted)=>{for(const [k,v] of Object.entries(wanted))assert.equal(got[k],v,k)}
  has(at('Barbarian',15),{Rage:'5l1','Persistent Rage':'1l','Intimidating Presence':'1l'})
  has(at('Bard',4),{'Bardic Inspiration (d6)':'3l'})
  has(at('Bard',5),{'Bardic Inspiration (d8)':'3s'})
  has(at('Cleric',10),{'Channel Divinity':'3l1','Divine Intervention':'1l'})
  has(at('Druid',6),{'Wild Shape':'3l1','Natural Recovery':'1l'})
  has(at('Fighter',17),{'Action Surge':'2s',Indomitable:'3l','Second Wind':'4l1'})
  has(at('Monk',6),{'Focus Points':'6s','Uncanny Metabolism':'1l','Wholeness of Body':'1l'})
  has(at('Paladin',20),{'Lay On Hands':'100l','Channel Divinity':'3l1','Holy Nimbus':'1l'})
  has(at('Ranger',14),{"Hunter's Mark without a slot":'5l',Tireless:'1l',"Nature's Veil":'1l'})
  has(at('Rogue',20),{'Stroke of Luck':'1s'})
  has(at('Sorcerer',5),{'Sorcery Points':'5l','Innate Sorcery':'2l','Sorcerous Restoration':'1l'})
  has(at('Warlock',17),{'Magical Cunning':'1l','Mystic Arcanum · level 9':'1l',"Dark One's Own Luck":'5l'})
  has(at('Wizard',20),{'Arcane Recovery':'1l','Signature Spells':'2s'})
})

test('spent uses survive a new level and come back with the right rest',()=>{
  const c=fresh('Barbarian'),row=()=>entry('Characters','Bram','',{hero:c})
  while(c.levels.length<5)G.gainLevel(c,data,'Barbarian')
  let max=limits(c,derive(c)),t=readTrackers(row(),c,max)
  const rage=t=>t.counters.find(x=>x.name==='Rage')
  t=stepCounter(t,rage(t).id,-3)
  assert.deepEqual([rage(t).current,rage(t).max],[0,3])
  assert.equal(rage(shortRest(t,max).next).current,1)
  assert.equal(rage(longRest(t,max).next).current,3)
  const saved=recordTrackers(row(),t,max)
  G.gainLevel(saved.fields.hero,data,'Barbarian')
  max=limits(saved.fields.hero,derive(saved.fields.hero))
  assert.deepEqual([rage(readTrackers(saved,saved.fields.hero,max)).current,rage(readTrackers(saved,saved.fields.hero,max)).max],[1,4])
  // A counter the DM made under the same name takes its place.
  saved.fields.trackers.counters=[{id:'mine',name:'rage',current:7,max:9,reset:'none'}]
  assert.deepEqual(readTrackers(saved,saved.fields.hero,max).counters.map(x=>[x.id,x.max]),[['mine',9]])
  const ranger={...fresh('Ranger'),levels:Array(10).fill('Ranger'),rolls:Array(10).fill(0)}
  max=limits(ranger,derive(ranger))
  assert.equal(shortRest({...readTrackers(undefined,ranger,max),exhaustion:2},max).next.exhaustion,1)
})

test('multiclassing asks 13 in both classes and counts slots, saves, skills and hit points by the rules',()=>{
  const c=fresh('Fighter',{method:'Manual'})
  G.setStart(c,[16,12,14,13,10,8]);c.bonus=[0,0,0,0,0,0]
  assert.equal(G.multiclassProblem(c,data,'Wizard'),'')
  assert.match(G.multiclassProblem(c,data,'Cleric'),/Cleric needs WIS 13/)
  assert.match(G.multiclassProblem(c,data,'Paladin'),/Paladin needs CHA 13/)
  G.setStart(c,[10,13,14,13,10,8])
  assert.equal(G.multiclassProblem(c,data,'Wizard'),'','a Fighter may have Dexterity instead of Strength')
  G.setStart(c,[10,10,14,13,10,8])
  assert.match(G.multiclassProblem(c,data,'Wizard'),/Fighter needs STR or DEX 13/)
  assert.equal(G.multiclassProblem(c,data,'Fighter'),'','no question about a class the character has')

  G.setStart(c,[13,16,14,13,10,8])
  G.gainLevel(c,data,'Rogue')
  const ids=choices(c,data).map(x=>x.id)
  assert.ok(ids.includes('Rogue/1/Skill on joining')&&!ids.includes('Rogue/1/Skills'),'one skill, not four')
  const d=derive(c)
  assert.equal(d.hp,10+2+5+2)
  assert.deepEqual([d.saves.STR,d.saves.DEX,d.saves.INT],[1+2,3,1],'saves of the first class only')

  // SRD example of the multiclass table: full levels, half rounded up.
  const mixed=fresh('Ranger',{method:'Manual'})
  for(const k of ['Ranger','Ranger','Ranger','Sorcerer','Sorcerer','Sorcerer'])G.gainLevel(mixed,data,k)
  assert.deepEqual(derive(mixed).slots.slice(0,4),[4,3,2,0],'level 5 of the table')
  const plans=spellPlan(mixed,data)
  assert.deepEqual(plans.map(p=>[p.klass,p.top,p.spells.max]),[['Ranger',1,5],['Sorcerer',2,6]],'each class prepares as if it stood alone')
  G.gainLevel(mixed,data,'Warlock')
  assert.equal(derive(mixed).pact,'1 × level 1','Pact Magic stays apart')
  // Two subclasses.
  G.suggest(mixed,data,dice())
  assert.deepEqual(mixed.paths,{Ranger:'Hunter',Sorcerer:'Draconic Sorcery'})
  assert.equal(mixed.subclass,'Hunter')
  assert.equal(derive(mixed).casters.length,3)
  const both=fresh('Cleric');for(const k of ['Cleric','Paladin','Paladin','Paladin'])G.gainLevel(both,data,k)
  assert.deepEqual(resourcesOf(both,derive(both)).filter(r=>/Channel/.test(r.name)).map(r=>r.name),['Channel Divinity · Cleric','Channel Divinity · Paladin'])
})

test('a choice gives, can be changed, and takes back only what it gave',()=>{
  const c=fresh('Fighter',{species:'Human'}),find=id=>choices(c,data).find(x=>x.id===id)
  assert.ok(c.proficient.includes('Athletics'),'from the Soldier background')
  const skills=find('Fighter/1/Skills')
  assert.ok(!offers(c,skills).includes('Athletics'),'what the background gives is not offered again')
  G.pick(c,data,skills,'Survival');G.pick(c,data,find(skills.id),'Insight')
  G.pick(c,data,find(skills.id),'History')
  assert.deepEqual(picked(c,skills.id),['Survival','Insight'],'a full choice takes no third')
  G.pick(c,data,find(skills.id),'Insight')
  assert.deepEqual([picked(c,skills.id),c.proficient.includes('Insight')],[['Survival'],false])
  // Another background now gives the same skill: the class choice opens again.
  setBackground(c,'Criminal');G.pick(c,data,find(skills.id),'Insight');setBackground(c,'Acolyte');G.reconcile(c,data)
  assert.deepEqual(picked(c,skills.id),['Survival'])
  assert.ok(c.proficient.includes('Insight'))
  // Ability scores go up, stop at 20 and come down again.
  while(c.levels.length<4)G.gainLevel(c,data,'Fighter')
  G.setStart(c,[17,14,13,12,10,8]);c.bonus=[2,1,0,0,0,0]
  const asi='Fighter/4/Ability Score Improvement',raise=asi+'>Ability Score Improvement'
  G.pick(c,data,find(asi),'Ability Score Improvement')
  G.pick(c,data,find(raise),'STR');G.pick(c,data,find(raise),'CON')
  assert.deepEqual([c.scores[0],c.scores[2],G.startScores(c)[0]],[18,14,17])
  c.method='Point buy';assert.equal(G.startScores(c)[2],13,'point buy counts the starting scores');c.method='Manual'
  assert.ok(!offers(c,find(raise)).includes('STR')||picked(c,raise).includes('STR'))
  G.pick(c,data,find(asi),'Grappler')
  assert.deepEqual([c.scores,picked(c,raise),c.feats.includes('Grappler')],[[17,14,13,12,10,8],[],true])
  G.loseLevel(c,data)
  assert.ok(!c.feats.includes('Grappler'))
})

test('ticks and words of the DM answer the choices',()=>{
  const c=fresh('Rogue'),open=()=>openChoices(c,data).map(x=>x.id)
  for(const s of ['Stealth','Acrobatics','Perception','Deception']){c.proficient.push(s);G.adopt(c,data,'skill',s)}
  assert.ok(!open().includes('Rogue/1/Skills'))
  c.proficient=c.proficient.filter(s=>s!=='Stealth');G.follow(c,data)
  assert.ok(open().includes('Rogue/1/Skills'))
  c.languages='Common, Elvish, Dwarvish';G.adoptWritten(c,data)
  assert.ok(!open().includes('Languages/1/Languages'))
})

test('sheets from before this version open as finished and keep every number',()=>{
  const old={...blank(),levels:Array(5).fill('Cleric'),rolls:[0,0,0,0,0],subclass:'Life Domain',species:'Elf',proficient:['Insight'],feats:['Alert']}
  for(const k of ['paths','growth','settled','wishes','spotlight'])delete old[k]
  const c=read(old),d=derive(c)
  assert.equal(c.settled,5)
  assert.deepEqual(openChoices(c,data),[])
  assert.equal(subclassIn(c,'Cleric'),'Life Domain')
  G.reconcile(c,data)
  assert.deepEqual([c.scores,c.proficient,c.feats,derive(c).hp],[old.scores,old.proficient,old.feats,d.hp])
  G.gainLevel(c,data,'Cleric')
  assert.deepEqual(openChoices(c,data),[],'nothing to choose at Cleric 6')
  G.gainLevel(c,data,'Cleric')
  assert.deepEqual(openChoices(c,data).map(x=>x.name),['Blessed Strikes'])
  // And an older version, which drops the new fields, still finds the numbers.
  G.suggest(c,data,dice());G.gainLevel(c,data,'Cleric');G.suggest(c,data,dice())
  const {growth,paths,settled,...left}=JSON.parse(JSON.stringify(c)),again=read(left)
  assert.deepEqual([again.scores,again.feats,again.subclass,derive(again).hp,derive(again).slots],[c.scores,c.feats,c.subclass,derive(c).hp,derive(c).slots])
})

test('damaged choices never break a sheet',()=>{
  const c=read({...blank(),growth:{a:7,constructor:{kind:'feat',picks:['x']},b:{kind:'nope',picks:['x']},'Fighter/1/Skills':{kind:'skill',picks:['Insight',4],raise:[1],had:'x'}},
    paths:{Fighter:3,Wizard:'Evoker'},settled:99,wishes:5})
  assert.deepEqual(c.growth,{'Fighter/1/Skills':{kind:'skill',picks:['Insight']}})
  assert.deepEqual([c.paths,c.settled,c.wishes],[{Wizard:'Evoker'},1,''])
  assert.deepEqual(importJson(exportJson({hero:c,title:'A',body:''})).hero,c)
})

test('species, feats and invocations ask their own questions',()=>{
  const ask=(species,patch={})=>{const c=fresh('Wizard',{species,...patch});return choices(c,data).filter(x=>x.source===species).map(x=>x.name+':'+x.from().length)}
  assert.deepEqual(ask('Dragonborn'),['Draconic Ancestry:10'])
  assert.deepEqual(ask('Elf'),['Elven Lineage:3','Keen Senses:3'])
  assert.deepEqual(ask('Gnome'),['Gnomish Lineage:2'])
  assert.deepEqual(ask('Goliath'),['Giant Ancestry:6'])
  assert.deepEqual(ask('Human'),['Skillful:18','Versatile:4'])
  assert.deepEqual(ask('Tiefling'),['Fiendish Legacy:3'])
  for(const none of ['Dwarf','Halfling','Orc'])assert.deepEqual(ask(none),[])
  const c=fresh('Warlock',{species:'Elf',background:'Sage'}),find=id=>choices(c,data).find(x=>x.id===id)
  G.pick(c,data,find('Elf/1/Elven Lineage'),'Wood Elf')
  assert.equal(derive(c).speed,35)
  assert.ok(alwaysReady(c,data).some(x=>x.spell==='Druidcraft'))
  assert.ok(!find('Warlock/1/Eldritch Invocations').from().includes('Agonizing Blast'),'asks for level 2')
  G.gainLevel(c,data,'Warlock');c.spells=['Eldritch Blast']
  G.pick(c,data,find('Warlock/2/Eldritch Invocations'),'Agonizing Blast')
  assert.deepEqual(find('Warlock/2/Eldritch Invocations>Agonizing Blast').from(),['Eldritch Blast'])
  assert.ok(!find('Warlock/2/Eldritch Invocations').from().includes('Thirsting Blade'))
  assert.deepEqual(readyIn('You always have the _Bless_ and _Aid_ spells prepared.',3),['Bless','Aid'])
})

test('a homebrew class with its own table levels like any other',async t=>{
  const levels=fn=>Array.from({length:20},(_,i)=>String(fn(i+1)))
  const made=(title,brew)=>{const x=store(undefined,title,brew);return entry(x.kind,x.title,x.body,x.fields)}
  const klass=made('Bell Warden',{schema:1,type:'class',die:10,primary:['WIS'],saves:['WIS','CON'],
    skills:{choose:2,from:['Insight','Religion','Survival']},subclassLevels:[3],casting:{progression:'Half',ability:'WIS',list:'Cleric'},
    multiclass:'You gain proficiency in one skill of your choice from the class list.',
    resources:[{name:'Tolls',values:levels(n=>1+Math.floor(n/4))},{name:'Prepared Spells',values:levels(n=>n+1)},{name:'Toll Die',values:levels(()=>'d8')}],
    features:[{level:1,name:'Tolls',text:'You regain all tolls when you finish a Short or Long Rest.'},
      {level:2,name:'Creed',text:'You gain one of the following options of your choice.\n\n_**Dawn.**_ Light.\n\n_**Dusk.**_ Shade.'},
      {level:4,name:'Ability Score Improvement',text:'Feat.'}]})
  const sub=made('Order of the Deep Bell',{schema:1,type:'subclass',parent:'Bell Warden',
    features:[{level:3,name:'Deep Toll',text:'Louder.'}]})
  const own=await loadCatalog([klass,sub])
  t.after(()=>useHomebrew())
  const c={...blank()};chooseClass(c,'Bell Warden');G.reconcile(c,own)
  while(c.levels.length<20)assert.ok(G.gainLevel(c,own,'Bell Warden'))
  const ids=choices(c,own).map(x=>x.id)
  for(const id of ['Bell Warden/1/Skills','Bell Warden/2/Creed','Bell Warden/3/Subclass','Bell Warden/4/Ability Score Improvement'])assert.ok(ids.includes(id),id)
  G.suggest(c,own,dice())
  assert.equal(subclassIn(c,'Bell Warden'),'Order of the Deep Bell')
  assert.deepEqual(openChoices(c,own),[])
  assert.deepEqual(resourcesOf(c,derive(c)).filter(r=>/Bell/.test(r.id)).map(r=>[r.name,r.max,r.reset]),[['Tolls',6,'short']])
  assert.deepEqual(spellPlan(c,own).map(p=>[p.lists,p.top,p.spells]),[[['Cleric'],5,{have:21,max:21}]])
  // On a device without the homebrew the choices stay, and the sheet still opens.
  const bare=await loadCatalog([]),kept=Object.keys(c.growth).length
  G.reconcile(c,bare)
  assert.equal(Object.keys(c.growth).length,kept)
  assert.ok(derive(c).hp>0)
  assert.ok(list(bare,c,'classes').length)
})

test('Expertise stays with the skills that stay, and goes with the one that goes',()=>{
  const c=fresh('Rogue'),skills=()=>choices(c,data).find(x=>x.kind==='skill'&&x.source==='Rogue')
  G.choose(c,data,skills(),['Stealth','Deception','Perception','Acrobatics'])
  G.choose(c,data,choices(c,data).find(x=>x.kind==='expertise'),['Stealth','Perception'])
  G.pick(c,data,skills(),'Acrobatics')
  assert.deepEqual([...c.expertise].sort(),['Perception','Stealth'])
  G.pick(c,data,skills(),'Stealth')
  assert.deepEqual(c.expertise,['Perception'])
  assert.deepEqual(choices(c,data).filter(x=>x.kind==='expertise').flatMap(x=>picked(c,x.id)),['Perception'])
})

test('another first class leaves the subclass of the other class alone, also on an older sheet',()=>{
  const c={...heroFromEntry(),levels:[...Array(3).fill('Fighter'),...Array(3).fill('Wizard')],subclass:'Evoker',paths:{}}
  chooseClass(c,'Paladin')
  assert.equal(subclassIn(c,'Wizard'),'Evoker')
  assert.equal(c.subclass,'Evoker')
})

test('experience points as people write them',()=>{
  for(const [text,n,more] of [['900/2700 XP',900,'1000/2700 XP'],['900 of 2700 XP',900,'1000 of 2700 XP'],['2 500 XP',2500,'2600 XP'],['Level 3 900 XP',900,'Level 3 1000 XP']]){
    assert.equal(G.xpOf(text),n,text);assert.equal(G.addXp(text,100),more)
  }
})

test('experience points in free words',()=>{
  assert.deepEqual(['2,700 XP','900','Milestone after the tower','XP 6500 · next: the tower',''].map(G.xpOf),[2700,900,undefined,6500,undefined])
  assert.equal(G.addXp('2,700 XP · Chapter 2',300),'3000 XP · Chapter 2')
  assert.equal(G.addXp('Milestone',50),'50 XP · Milestone')
  assert.deepEqual([0,299,300,2700,355000].map(G.levelFor),[1,1,2,4,20])
})

test('a saved record keeps the choices and names every subclass as a reference',()=>{
  const c=fresh('Fighter');for(let i=0;i<2;i++)G.gainLevel(c,data,'Fighter')
  for(let i=0;i<3;i++)G.gainLevel(c,data,'Wizard')
  G.suggest(c,data,dice())
  const row=heroRecord({hero:c,title:'Ivo',body:'',data}),ids=row.fields.references.map(r=>r.id)
  assert.ok(ids.includes('subclasses/champion')&&ids.includes('subclasses/evoker'))
  assert.deepEqual(read(row.fields.hero),c)
})

test('a DC written by hand belongs to the casting ability of the sheet, not to a second class',()=>{
  const c={...heroFromEntry(),levels:[...Array(5).fill('Cleric'),...Array(5).fill('Wizard')],casting:'WIS',overrides:{dc:19}},casters=derive(c).casters
  assert.equal(casters.find(x=>x.name==='Cleric').dc,19)
  assert.equal(casters.find(x=>x.name==='Wizard').dc,8+4+derive(c).mods.INT)
  assert.equal(derive({...c,levels:Array(5).fill('Wizard')}).casters[0].dc,19,'one class takes it, whatever its ability')
})
