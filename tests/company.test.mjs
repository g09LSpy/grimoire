// The party overview, rests for everybody, hooks, and the pages that show a character. Without a browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {entry} from '../src/core/journal.ts'
import {read} from '../src/features/characters/draft.ts'
import {heroFromEntry} from '../src/features/characters/convert.ts'
import {loadCatalog} from '../src/features/characters/lists.ts'
import {classes} from '../src/features/characters/engine.ts'
import {chooseClass,setBackground,trainedWith} from '../src/features/characters/build.ts'
import {choices} from '../src/features/characters/choices.ts'
import {choicePanel} from '../src/features/characters/choice-view.ts'
import {addXp,fillSpells,gainLevel,pick,reconcile,setPath,suggest,xpOf} from '../src/features/characters/growth.ts'
import {newBuilder} from '../src/features/characters/state.ts'
import {companyView,health} from '../src/features/characters/company-view.ts'
import {byLight,daysSince,hooksView,lightWords,setHook,today} from '../src/features/characters/hooks-view.ts'
import {differences,levelView,raised,riseFrom,typedProblem} from '../src/features/characters/level-view.ts'
import {award,memberOf,partyRows,ranking,readyFor,rested,restFor,setParty,unrested,withParty} from '../src/features/characters/overview.ts'
import {pageView} from '../src/features/characters/page-view.ts'
import {damage,recordTrackers} from '../src/features/characters/trackers.ts'

const reference=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
async function library(t){
  t.mock.method(globalThis,'fetch',reference)
  return loadCatalog([])
}
function hero(data,klass,level=1,scores=[15,13,14,8,12,10]){
  const c=heroFromEntry();c.method='Manual';chooseClass(c,klass);c.scores=[...scores];c.species='Orc';c.background='Soldier'
  while(c.levels.length<level)gainLevel(c,data,klass,0)
  reconcile(c,data)
  return c
}
const row=(title,h,kind='Characters',tags=[])=>({...entry(kind,title,'',{hero:h}),tags})
const wounded=(r,n)=>{const m=memberOf(r);return recordTrackers(r,{...m.t,hp:n,current:String(n)},m.max)}

test('players travel with the party, others when the DM says so',async t=>{
  const data=await library(t),pc=row('Ada',hero(data,'Fighter')),ally=row('Ben',{...hero(data,'Bard'),type:'NPC'},'NPCs')
  const gone=row('Cy',hero(data,'Rogue'),'Characters',['Discarded']),plain=entry('Characters','Dee','')
  const names=rows=>partyRows(rows).map(r=>r.title)
  assert.deepEqual(names([pc,ally,gone,plain,entry('Notes','X','')]),['Ada','Dee'])
  assert.deepEqual(names([setParty(pc,false),setParty(ally,true)]),['Ben'])
  assert.equal(withParty(row('Bad',{type:5})),false)
  assert.equal(memberOf(row('Bad',{levels:[]})),undefined)
})

test('a member shows AC, hit points and all three passive scores',async t=>{
  const data=await library(t),h=hero(data,'Cleric',3,[10,14,12,8,16,13]);h.bonus=[0,0,0,0,0,0]
  h.proficient=['Perception','Insight'];h.expertise=['Insight']
  const m=memberOf(row('Ada',h))
  assert.deepEqual([m.d.passive,m.d.insight,m.d.investigation],[15,17,9])
  assert.equal(m.hp,m.max.hp)
  const html=companyView([m.row],data,{},()=>'')
  for(const s of ['Passive Perception','Passive Insight','Passive Investigation','Armor Class'])assert.ok(html.includes(s),s)
})

test('the overview escapes what the DM typed and survives a damaged sheet',async t=>{
  const data=await library(t),h=hero(data,'Wizard');h.player='<img src=x>';h.languages='Common, <b>Elvish</b>'
  const rows=[row('<script>x</script>',h),row('Broken',{levels:[]})]
  const html=companyView(rows,data,{},()=>'')
  assert.doesNotMatch(html,/<script>|<img src=x>|<b>Elvish/)
  assert.match(html,/Broken/)
  assert.doesNotMatch(hooksView([setHook(rows[0],{hooks:'<script>y</script>'})],''),/<script>/)
})

test('two characters with one first name are told apart',async t=>{
  const data=await library(t),speaker=(title,languages)=>row(title,{...hero(data,'Fighter'),languages})
  const html=companyView([speaker('Ann Reed','Elvish'),speaker('Ann Vale','Elvish'),speaker('Bo Marsh','Elvish')],data,{},()=>'')
  assert.match(html,/Ann Reed, Ann Vale, Bo</)
})

test('the highest bonus is found, ties included',async t=>{
  const data=await library(t),a=memberOf(row('A',hero(data,'Fighter'))),b=memberOf(row('B',hero(data,'Fighter')))
  const [r]=ranking([a,b],['STR'],(m,k)=>m.d.saves[k])
  assert.equal(r.values[0],r.values[1]);assert.equal(r.best,r.values[0])
})

test('a rest for everybody heals, leaves out who is down, and can be read before it happens',async t=>{
  const data=await library(t),up=wounded(row('Ada',hero(data,'Fighter',4)),10),down=wounded(row('Ben',hero(data,'Rogue',4)),0)
  const night={kind:'short',spend:{[up.id]:{d10:2}},healed:{[up.id]:9}}
  assert.match(restFor(memberOf(up),night).changes.join(),/Hit Points 10 → 19/)
  const after=memberOf(rested(up,night))
  assert.deepEqual([after.hp,after.t.dice.d10],[19,2])
  const long={kind:'long',spend:{},healed:{}}
  assert.ok(restFor(memberOf(down),long).problem)
  assert.equal(rested(down,long),down)
  assert.equal(memberOf(rested(up,long)).hp,memberOf(up).max.hp)
})

test('undoing a rest leaves alone what happened after it',async t=>{
  const data=await library(t),tired=wounded(row('Ada',hero(data,'Fighter',4)),10)
  const awake=rested(tired,{kind:'long',spend:{},healed:{}}),slept={id:tired.id,was:memberOf(tired).t,after:memberOf(awake).t}
  assert.equal(memberOf(unrested(awake,slept)).hp,10)
  const hit=wounded(awake,20)
  assert.equal(unrested(hit,slept),hit)
})

test('experience adds up and announces the next level',async t=>{
  const data=await library(t),r=row('Ada',hero(data,'Fighter',1))
  assert.equal(readyFor(read(r.fields.hero)),0)
  const next=award(award(r,250),50)
  assert.equal(readyFor(read(next.fields.hero)),2)
  assert.equal(next.history.length,(r.history?.length??0)+2)
})

test('points are read beside the letters XP and added there',()=>{
  const cases={'Level 3, 2700 XP':[2700,'Level 3, 3000 XP'],'Chapter 2 · 900 XP':[900,'Chapter 2 · 1200 XP'],'Session 12: 900 XP':[900,'Session 12: 1200 XP'],
    '2,700':[2700,'3000'],'XP: 1.200, two milestones':[1200,'XP: 1500, two milestones'],'Milestone 3':[undefined,'1200 XP · Milestone 3'],'':[undefined,'1200 XP']}
  for(const [text,[n,after]] of Object.entries(cases)){assert.equal(xpOf(text),n,text);assert.equal(addXp(text,300,3),after)}
})

test('homebrew that is gone keeps what it gave',async t=>{
  const data=await library(t),c=hero(data,'Fighter',4)
  suggest(c,data)
  c.growth={...c.growth,'Mossfolk/1/Lore':{kind:'skill',picks:['Arcana']},'Fighter/3/Moss Study':{kind:'skill',picks:['Nature']}}
  c.species='Mossfolk';c.proficient=[...c.proficient,'Arcana','Nature'];setPath(c,'Fighter','Moss Knight')
  const before=[...c.proficient].sort()
  reconcile(c,data)
  assert.deepEqual([...c.proficient].sort(),before)
  // With official options in their place the same choices have no ground any more.
  c.species='Orc';setPath(c,'Fighter','Champion');reconcile(c,data)
  assert.ok(!c.growth['Mossfolk/1/Lore']&&!c.growth['Fighter/3/Moss Study'])
})

test('Expertise opens again when its skill goes, and a feat with two sources stays',async t=>{
  const data=await library(t),c=hero(data,'Rogue')
  const at=name=>choices(c,data).find(x=>x.id===name)
  pick(c,data,at('Rogue/1/Skills'),'Stealth');pick(c,data,at('Rogue/1/Expertise'),'Stealth')
  pick(c,data,at('Rogue/1/Skills'),'Stealth')
  assert.deepEqual([c.expertise,c.growth['Rogue/1/Expertise']],[[],undefined])
  c.species='Human';reconcile(c,data);pick(c,data,choices(c,data).find(x=>x.name==='Versatile'),'Alert')
  setBackground(c,'Criminal');setBackground(c,'Sage')
  assert.ok(c.feats.includes('Alert'))
})

test('numbers written by hand win on every screen and are named on the level page',async t=>{
  const data=await library(t),c=hero(data,'Wizard',3);c.overrides={dc:17,hp:40,speed:25,insight:19}
  const m=memberOf(row('Ada',c))
  assert.deepEqual([m.d.casters[0].dc,m.d.speed,m.d.insight],[17,25,19])
  const rise=riseFrom(c),b=newBuilder([]);Object.assign(b,{data,hero:raised(rise,data),title:'Ada',existing:m.row})
  assert.match(levelView(b,rise),/Written by hand[\s\S]*Hit Points 40/)
  assert.match(typedProblem({...rise,mode:'Typed',typed:9}),/1 to 6/);assert.equal(typedProblem({...rise,mode:'Typed',typed:6}),'')
})

test('a class chosen after the level counts for every level, with a weapon it can use',async t=>{
  const data=await library(t),c=hero(data,'Fighter',5)
  chooseClass(c,'Rogue')
  assert.deepEqual([...new Set(c.levels)],['Rogue']);assert.equal(c.weapon,'Shortsword')
  assert.ok(trainedWith(c,data,'Shortsword')&&!trainedWith(c,data,'Longsword'))
  assert.ok(!trainedWith(hero(data,'Wizard'),data,'Longsword')&&trainedWith(hero(data,'Fighter'),data,'Longsword'))
})

test('a blow past the whole maximum kills at once',async t=>{
  const data=await library(t),m=memberOf(row('Ada',hero(data,'Fighter',4)))
  assert.equal(damage(m.t,m.max,m.max.hp).failures,0)
  assert.equal(damage(m.t,m.max,m.max.hp*2).failures,3)
})

test('the spotlight goes round',()=>{
  const now=new Date(2026,2,30,1)
  assert.equal(today(now),'2026-03-30')
  assert.equal(daysSince('2026-03-28',now),2)
  assert.equal(daysSince('nonsense',now),undefined)
  assert.match(lightWords('2026-03-30',now),/today/);assert.match(lightWords('2026-02-28',now),/4 weeks/);assert.match(lightWords('',now),/No moment/)
  const r=(title,spotlight)=>({title,fields:{hero:{spotlight}}})
  assert.deepEqual(byLight([r('A','2026-03-01'),r('B',''),r('C','2026-01-01')]).map(x=>x.title),['B','C','A'])
})

test('hooks change only the hooks',async t=>{
  const data=await library(t),r=row('Ada',hero(data,'Fighter',2)),next=setHook(r,{hooks:'A debt'})
  assert.deepEqual({...next.fields.hero,hooks:''},read(r.fields.hero))
  assert.equal(next.fields.hero.hooks,'A debt')
})

test('the level page and the character page draw for every class at every level',async t=>{
  const data=await library(t)
  for(const klass of Object.keys(classes)){
    const c=hero(data,klass)
    suggest(c,data);fillSpells(c,data)
    for(let n=2;n<=20;n++){
      const rise=riseFrom(c),b=newBuilder([])
      Object.assign(b,{data,hero:raised(rise,data),title:'Ada',existing:row('Ada',c)})
      const before=JSON.stringify(rise.base),html=levelView(b,rise)
      assert.equal(JSON.stringify(rise.base),before,'looking changes nothing')
      assert.match(html,new RegExp('reaches level '+n+'<'));assert.doesNotMatch(html,/undefined|NaN|\[object/)
      assert.ok(differences(rise.base,b.hero).some(([k])=>k==='Hit Points'),klass+' '+n)
      gainLevel(c,data,klass,0);suggest(c,data)
    }
    const b=newBuilder([]),existing=row('Ada',c)
    Object.assign(b,{data,hero:c,title:'Ada',existing})
    const page=pageView(b)
    assert.doesNotMatch(page,/undefined|NaN|\[object/,klass)
    assert.doesNotMatch(choicePanel(c,data),/open-choice/,klass)
  }
})

test('the health bar has words as well as a colour',async t=>{
  const data=await library(t),r=row('Ada',hero(data,'Fighter',4))
  assert.match(health(memberOf(wounded(r,0))),/Down/);assert.match(health(memberOf(wounded(r,5))),/Bloodied/);assert.doesNotMatch(health(memberOf(r)),/Bloodied|Down/)
})
