import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pasteMonster} from '../src/homebrew/paste.ts'
import {body,fromOfficial} from '../src/homebrew/convert.ts'
import {validate} from '../src/homebrew/validate.ts'
import {renderEntry} from '../src/homebrew/monster-text.ts'
import {average,modifier,proficiency,saveBonus,signed} from '../src/homebrew/calc.ts'
import {abilityKeys as keys,abilityNames} from '../src/homebrew/schema.ts'

const rows=JSON.parse(readFileSync(new URL('../src/data/rules/monsters.json',import.meta.url)))
const official=rows.map(row=>({row,...fromOfficial('monsters',row)}))
const headings={traits:'Traits',actions:'Actions',bonusActions:'Bonus Actions',reactions:'Reactions',legendaryActions:'Legendary Actions'}
const lists=Object.keys(headings)

// ---- The library printed in the forms people copy
function random(seed){return ()=>((seed=Math.imul(seed^seed>>>15,seed|1),seed^=seed+Math.imul(seed^seed>>>7,seed|61))>>>0)/2**32}
const plain=s=>s.replace(/_?\*\*_?/g,'').replace(/(?<![\p{L}\d])_|_(?![\p{L}\d])/gu,'').replace(/^- /gm,'• ')
const value=(row,label)=>row.body.match(new RegExp('^- \\*\\*'+label+'\\*\\* (.*)$','m'))?.[1]
const paragraphs=s=>s.split(/\n+/)
const third=[...Array(3)].map((_,i)=>i)
const tables=[
  m=>[keys.map(k=>k[0]+k.slice(1).toLowerCase()+' '+m.scores[k]+' '+signed(modifier(m.scores[k]))+' '+signed(saveBonus(m,k))).join(' ')],
  m=>['MOD SAVE MOD SAVE MOD SAVE',...[0,3].map(at=>third.map(i=>keys[at+i]).map(k=>k+' '+m.scores[k]+' '+signed(modifier(m.scores[k]))+' '+signed(saveBonus(m,k))).join(' '))],
  m=>keys.flatMap(k=>[k,m.scores[k],signed(modifier(m.scores[k])),signed(saveBonus(m,k))].map(String)),
  m=>[keys.join(' '),keys.map(k=>m.scores[k]).join(' '),keys.map(k=>signed(modifier(m.scores[k])).replace('-','−')).join(' '),keys.map(k=>signed(saveBonus(m,k)).replace('-','–')).join(' ')],
  m=>[0,1,2].map(i=>[keys[i],keys[i+3]].map(k=>k+' '+m.scores[k]+' '+signed(modifier(m.scores[k]))+' '+signed(saveBonus(m,k))).join(' '))
]
function head2024(row,m,table){
  const line=label=>value(row,label)?[label+' '+value(row,label)]:[]
  return [row.title,row.body.match(/^_(.*)_$/m)[1],'AC '+value(row,'AC')+' Initiative '+value(row,'Initiative'),...line('HP'),...line('Speed'),...table(m),
    ...['Skills','Vulnerabilities','Resistances','Immunities','Gear','Senses','Languages','CR'].flatMap(line)]
}
const intro=m=>m.legendary?['Legendary Action Uses: '+m.legendary.uses+(m.legendary.lairUses?' ('+m.legendary.lairUses+' in Lair)':'')+'. '+m.legendary.text]:[]
const sectionLines=(m,write)=>lists.flatMap(key=>m[key]?.length?[headings[key],...(key==='legendaryActions'?intro(m):[]),...m[key].flatMap(write)]:[])
const entry2024=e=>paragraphs(plain(renderEntry(e)))
function wrap(line,width){
  const out=['']
  for(const word of line.split(' ')){
    if(out.at(-1)&&(out.at(-1)+' '+word).length>width)out.push(word)
    else out[out.length-1]+=(out.at(-1)?' ':'')+word
  }
  return out
}
const oneLine=({row,brew:m},i)=>[...head2024(row,m,tables[i%tables.length]),...sectionLines(m,entry2024)].join('\n')
const widths=[60,34,45,75,95,120]
function wrapped({row,brew:m},i){
  const width=widths[i%6]
  const next=random(i+7),top=head2024(row,m,tables[i%tables.length]).flatMap(l=>wrap(l,width))
  const rest=sectionLines(m,entry2024).flatMap(l=>wrap(l,width))
  for(const noise of ['System Reference Document 5.2.1',String(250+i%90),'Creatures of the Vale '+(i+11)])
    if(rest.length>4&&next()<.6)rest.splice(1+Math.floor(next()*(rest.length-1)),0,noise)
  return [...top,...rest].join('\r\n')
}
const starred=s=>s.replace(/_\*\*(.+?)\*\*_/g,'***$1***').replace(/(?<![\p{L}\d*])_([^_\n]+)_(?![\p{L}\d*])/gu,'*$1*')
function markdown({row,brew:m}){
  const line=label=>value(row,label)?['> **'+label+'** :: '+value(row,label)]:[]
  return ['{{monster,frame','> ## '+row.title,'> *'+row.body.match(/^_(.*)_$/m)[1]+'*','> ___',...['AC','Initiative','HP','Speed'].flatMap(line),'> ___',
    '> |'+keys.join('|')+'|','> |:---:|:---:|:---:|:---:|:---:|:---:|',
    '> |'+keys.map(k=>m.scores[k]+' ('+signed(modifier(m.scores[k])).replace('-','−')+')').join('|')+'|','> ___',
    ...(m.saves?['> **Saving Throws** '+Object.entries(m.saves).map(([k,n])=>k[0]+k.slice(1).toLowerCase()+' '+signed(n)).join(', ')]:[]),
    ...['Skills','Vulnerabilities','Resistances','Immunities','Gear','Senses','Languages','CR'].flatMap(line),'> ___',
    ...lists.flatMap(key=>m[key]?.length?['> ### '+headings[key],...(key==='legendaryActions'?intro(m).map(s=>'> '+s):[]),
      ...m[key].flatMap(e=>starred(renderEntry(e)).split('\n').map(l=>'> '+l).concat('>'))]:[]),'}}'].join('\n')
}
const web=({row,brew:m})=>'<div class="stat-block"><h1>'+row.title+'</h1><p><i>'+row.body.match(/^_(.*)_$/m)[1]+'</i></p>'+
  ['AC','Initiative','HP','Speed'].map(l=>'<p><strong>'+l+'</strong>&nbsp;'+value(row,l)+'</p>').join('')+
  '<table><tr>'+keys.map(k=>'<th>'+k+'</th>').join('')+'</tr><tr>'+keys.map(k=>'<td>'+m.scores[k]+' ('+signed(modifier(m.scores[k]))+')</td>').join('')+'</tr></table>'+
  (m.saves?'<p><strong>Saving Throws</strong> '+Object.entries(m.saves).map(([k,n])=>k+' '+signed(n)).join(', ')+'</p>':'')+
  ['Skills','Vulnerabilities','Resistances','Immunities','Gear','Senses','Languages','CR'].filter(l=>value(row,l)).map(l=>'<p><strong>'+l+'</strong> '+value(row,l)+'</p>').join('')+
  lists.map(key=>m[key]?.length?'<h3>'+headings[key]+'</h3>'+(key==='legendaryActions'?intro(m).map(s=>'<p>'+s+'</p>').join(''):'')+
    m[key].map(e=>'<p>'+plain(renderEntry(e).replace(/^_\*\*(.+?)\*\*_/,'\u0001$1\u0002')).replace('\u0001','<b><i>').replace('\u0002','</i></b>').replaceAll('\n','<br/>')+'</p>').join(''):'').join('')+'</div>'

const lower=list=>list.join(', ').toLowerCase()
const hurt=d=>(d.average??average(d.dice))+(/d/.test(d.dice)?' ('+d.dice+')':'')+' '+(d.type??'').toLowerCase()+' damage'
function entry2014(e){
  const limits=[e.recharge&&(/^\d/.test(e.recharge)?'Recharge '+e.recharge.replace('-','–'):'Recharges after a '+e.recharge),e.uses&&e.uses.count+'/Day',e.note].filter(Boolean)
  const a=e.attack,s=e.save
  let text=plain(e.text??'')
  if(a){
    const where=[a.reach===undefined?'':'reach '+a.reach+' ft.',a.range?'range '+a.range+' ft.':''].filter(Boolean).join(' or ')
    const damage=(a.damage??[]).map(hurt).join(' plus ')
    text=a.kind+' Weapon Attack: '+signed(a.bonus)+' to hit'+(a.note?' ('+a.note+')':'')+', '+where+', one target. Hit: '+damage+
      (text?(damage?(/^,/.test(text)?'':/^[a-z]/.test(text)?', ':'. '):'')+text:'.')
  }
  if(s){
    const who=s.target??'the target',rest=plain(s.text??''),whole=/^Success: Half damage\.? ?/.test(rest)&&s.damage?.length
    const save=who[0].toUpperCase()+who.slice(1).replace(/\./g,'')+(whole?' must make a DC '+s.dc+' '+abilityNames[s.ability]+' saving throw, taking '+
      s.damage.map(hurt).join(' plus ')+' on a failed save, or half as much damage on a successful one. '+rest.replace(/^Success: Half damage\.? ?/,''):
      ' must succeed on a DC '+s.dc+' '+abilityNames[s.ability]+' saving throw'+(s.damage?.length?' or take '+s.damage.map(hurt).join(' plus '):'')+'. '+rest)
    text+=(text?' ':'')+save.trim()
  }
  return paragraphs(e.name+(limits.length?' ('+limits.join('; ')+')':'')+'. '+text.trim())
}
function older({row,brew:m},i){
  const line=(label,text)=>text?[label+' '+text]:[],n=m.legendary?.uses??3
  return [row.title.toUpperCase(),row.body.match(/^_(.*)_$/m)[1].toLowerCase().replace(/^./,c=>c.toUpperCase()),'Armor Class '+m.ac+' (natural armor)','Hit Points '+m.hp+' ('+m.hpFormula+')',
    'Speed '+value(row,'Speed').toLowerCase(),keys.join(' '),keys.map(k=>m.scores[k]+' ('+signed(modifier(m.scores[k])).replace('-','−')+')').join(' '),
    ...line('Saving Throws',m.saves&&Object.entries(m.saves).map(([k,v])=>k[0]+k.slice(1).toLowerCase()+' '+signed(v)).join(', ')),...line('Skills',value(row,'Skills')),
    ...line('Damage Vulnerabilities',lower(m.vulnerabilities??[])),...line('Damage Resistances',lower(m.resistances??[])),
    ...line('Damage Immunities',lower(m.immunities??[])),...line('Condition Immunities',lower(m.conditionImmunities??[])),
    ...line('Senses',value(row,'Senses').replace(';',',').replace(/^(?=[A-Z])/,'').replace(/Blindsight|Darkvision|Tremorsense|Truesight/g,s=>s.toLowerCase()).replace('Passive','passive')),
    ...line('Languages',m.languages),'Challenge '+m.cr+' ('+m.xp.toLocaleString('en-US')+' XP)',
    ...lists.flatMap(key=>m[key]?.length?[...(key==='traits'?[]:[headings[key].toUpperCase()]),
      ...(key==='legendaryActions'?['The '+row.title.toLowerCase()+' can take '+n+' legendary actions, choosing from the options below. Only one legendary action option can be used at a time.']:[]),
      ...m[key].flatMap(entry2014)]:[])].flatMap(l=>wrap(l,widths[(i+3)%6])).join('\n')
}

// ---- Accuracy, field by field
const sorted=o=>o&&keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]])
const fold=v=>JSON.stringify(v??null).toLowerCase()
const bracketless=list=>list?.map(s=>s.toLowerCase().replace(/_/g,''))
const fields={
  title:x=>x.title,ac:x=>x.brew.ac,hp:x=>x.brew.hp,formula:x=>x.brew.hpFormula,initiative:x=>x.brew.initiative,
  kind:x=>[x.brew.size,x.brew.swarm,x.brew.creature,x.brew.tags,x.brew.alignment],
  scores:x=>sorted(x.brew.scores),saves:x=>sorted(x.brew.saves),speeds:x=>x.brew.speeds,senses:x=>x.brew.senses,passive:x=>x.brew.passive,skills:x=>x.brew.skills,
  resistances:x=>[bracketless(x.brew.resistances),bracketless(x.brew.vulnerabilities)],immunities:x=>[bracketless(x.brew.immunities),bracketless(x.brew.conditionImmunities)],
  languages:x=>x.brew.languages,cr:x=>x.brew.cr,xp:x=>[x.brew.xp,x.brew.xpLair]
}
const perSection={entries:list=>list.length,names:list=>list.map(e=>e.name)}
const perEntry={
  limits:e=>[e.recharge,e.uses,e.note],'attack bonus':e=>e.attack&&[e.attack.kind,e.attack.bonus,e.attack.reach,e.attack.range],'attack damage':e=>e.attack&&(e.attack.damage??[]),
  'save DC':e=>e.save&&[e.save.ability,e.save.dc],text:e=>[e.text,e.save?.target,e.save?.text].map(s=>(s??'').toLowerCase().match(/[\p{L}\p{N}]+/gu))
}
const skip={markdown:[],web:[],older:['initiative','xp','limits','text']}
function measure(shape,name){
  const good={},all={},misses=[]
  const tally=(field,at,a,b)=>{
    if((skip[name]??[]).includes(field)||fold(a)==='null'&&fold(b)==='null')return
    all[field]=(all[field]??0)+1
    if(fold(a)===fold(b))good[field]=(good[field]??0)+1
    else misses.push(field+' · '+at+' · '+fold(a).slice(0,90)+' · '+fold(b).slice(0,90))
  }
  official.forEach((x,i)=>{
    const got=pasteMonster(shape(x,i)),want={title:x.row.title,brew:x.brew}
    for(const [field,read] of Object.entries(fields))tally(field,x.row.title,read(want),read(got))
    for(const key of lists){
      const a=x.brew[key]??[],b=got.brew[key]??[]
      if(!a.length&&!b.length)continue
      for(const [field,read] of Object.entries(perSection))tally(field,x.row.title+' '+key,read(a),read(b))
      for(const e of a){
        const other=b.find(o=>o.name===e.name)??{}
        for(const [field,read] of Object.entries(perEntry))tally(field,x.row.title+' '+e.name,read(e),read(other))
      }
    }
  })
  return {misses,rate:Object.fromEntries(Object.keys(all).map(k=>[k,(good[k]??0)/all[k]]))}
}
const shapes={'one line':oneLine,wrapped,markdown,web,older}
for(const [name,shape] of Object.entries(shapes))test('330 official monsters are read back from the '+name+' form',t=>{
  const {rate,misses}=measure(shape,name)
  t.diagnostic(Object.entries(rate).map(([k,v])=>k+' '+(v*100).toFixed(1)).join(', '))
  if(process.env.MISSES)console.log(name+'\n'+misses.slice(0,Number(process.env.MISSES)).join('\n'))
  for(const [field,v] of Object.entries(rate))assert.ok(v>=(name==='older'?.99:.995),name+': '+field+' '+v+'\n'+misses.filter(s=>s.startsWith(field)).slice(0,5).join('\n'))
})

test('nothing pasted is lost',()=>{
  // Words of the printed form itself, which the fields stand for.
  const form=new Set(`armor class hit points hp ac speed str dex con int wis cha mod save saving throws damage condition immunities resistances vulnerabilities
    skills senses languages challenge cr xp pb initiative weapon attack to one target ft or a an must make taking on failed half as much successful gear trait traits
    vulnerability nonmagical and`.match(/\w+/g))
  const words=s=>s.replace(/(\d),(?=\d{3})/g,'$1').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
  for(const [name,shape] of Object.entries(shapes).filter(([n])=>n!=='web'&&n!=='markdown'))official.forEach((x,i)=>{
    const text=shape(x,i),got=pasteMonster(text),have=new Set(words(got.title+' '+body(got.brew)+' '+got.unread.join(' ')))
    assert.deepEqual([...new Set(words(text))].filter(w=>!form.has(w)&&!have.has(w)&&!have.has(w.replace(/^recharges$/,'recharge'))),[],name+' '+x.row.title)
    assert.deepEqual(validate(got.brew).filter(i=>i.level==='error'),[],name+' '+x.row.title)
    for(const line of got.unread)assert.ok(got.brew.extra.some(e=>e.text.includes(line.replace(/^#+ */,'')))||got.brew.text?.includes(line),name+' '+line)
  })
})
test('hostile and useless input is answered quickly',()=>{
  const max=60000,fill=s=>s.repeat(Math.ceil(max/s.length)).slice(0,max)
  const top='Ooze\nLarge Ooze, Unaligned\nAC 8\nHP 45 (6d10 + 12)\nSpeed 10 ft.\nStr 15 Dex 6 Con 16 Int 1 Wis 6 Cha 1\nCR 1 (XP 200; PB +2)\nActions\nSlam. '
  const seeds=[' ','a','a ','A ','A. ','A.\n','(','((a)','*','***a','**a* ','_','_**','_a','#','-','a-\n','1','1 ','+1 ','1d6 ','|','|a','<','<b','<div ','&','&#','. A','Aa Aa ','Aa (','Aa, ',',',';',':','\n','\n\n','a\n',
    'Hit: ','Failure: ','_Failure:_ ','Melee Attack Roll: +1 ','Melee Weapon Attack: +1 ','Melee Weapon Attack: +1 to hit, ','DC 1 Wisdom Saving Throw: DC 1 ','AC 1 ','AC 1\nHP 1\n','Str ','STR 1 ','Actions ','Actions\n','Trait. The ','The a must make a DC 1 ',
    'Skills A +1, ','Immunities Fire, ','Senses darkvision 1 ft., ','Languages Common\n','CR 1 (','At Will: ','1/Day: ','• a\n','<script>alert(1)</script>','\u00AD\n','\u200B','é','☃','0-0-','Large ','Large Ooze, ','12 (2d6 + 5) fire damage plus ']
  for(const seed of seeds)for(const text of [fill(seed),(top+fill(seed)).slice(0,max),(top.replace(/Actions[^]*/,'')+fill(seed)).slice(0,max),('AC 1 HP 1 Languages '+fill(seed)).slice(0,max)]){
    let got,ms=Infinity
    // A second try, so that a busy machine does not count as a slow reader.
    for(let run=0;run<2&&ms>=1000;run++){
      const from=performance.now()
      try{got=pasteMonster(text)}catch(error){assert.match(error.message,/stat block/,JSON.stringify(seed))}
      ms=performance.now()-from
    }
    assert.ok(ms<1000,JSON.stringify(seed)+' took '+ms.toFixed(0)+' ms')
    if(got)assert.ok(!validate(got.brew).some(i=>i.shape),JSON.stringify(seed))
  }
  for(const bad of ['','  \n ','Dear Anna, thank you for the lovely evening. We rolled dice.','x'.repeat(60001),undefined])assert.throws(()=>pasteMonster(bad),/^Error: [A-Z].+\.$/)
})

// ---- Invented creatures, copied in messy ways
const messy={
// 1: D&D-site copy, label and value on separate lines, 2014
site:`Lantern Heron
Medium Beast, Unaligned
Armor Class
13
Hit Points
27
(5d8 + 5)
Speed
20 ft., fly 60 ft.

STR
12 (+1)
DEX
16 (+3)
CON
12 (+1)
INT
3 (-4)
WIS
14 (+2)
CHA
7 (-2)
Skills
Perception +4
Senses
Darkvision 60 ft., Passive Perception 14
Languages
--
Challenge
1/2 (100 XP)
Proficiency Bonus
+2

Traits

Glowing Crop. The heron sheds bright light in a 10-foot radius and dim light for an additional 10 feet.

Actions

Beak. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 6 (1d6 + 3) piercing damage.`,
// 2: OCR, small caps, ligatures, soft hyphens, page number and head
scan:`T\u200BHE GLASS WIDOW
Large monstrosity, chaotic evil
Armor Class 16 (natural armor)
Hit Points 114 (12d10 + 48)
Speed 40 ft., climb 40 ft.
STR DEX CON INT WIS CHA
18 (+4) 17 (+3) 18 (+4) 8 (–1) 13 (+1) 10 (+0)
Saving Throws Dex +6, Con +7
Skills Perception +4, Stealth +9
Damage Vulnerabilities thunder
Damage Immunities poison
Condition Immunities poisoned
Senses blindsight 30 ft., darkvision 120 ft.,
passive Perception 14
Languages understands Undercommon but can’t
speak
Challenge 7 (2,900 XP)
Glass Web. The widow’s web is hard to see. A crea\u00ADture
that doesn’t know where it is must succeed on a DC
15 Wisdom (Perception) check to notice it.
143
Spider Climb. The widow can climb diﬃcult surfaces,
including upside down on ceilings, without needing to
make an ability check.
A CTIONS
Multiattack. The widow makes three attacks: one with
its bite and two with its legs.
Bite. Melee Weapon Attack: +7 to hit, reach 5 ft., one
creature. Hit: 9 (1d10 + 4) piercing damage plus 14
(4d6) poison damage. The target must succeed on a DC
15 Constitution saving throw or be poisoned for 1 min-
ute.
Creatures of the Deep Halls 144
Leg. Melee Weapon Attack: +7 to hit, reach 10 ft., one
target. Hit: 13 (2d8 + 4) slashing damage.
Shard Spray (Recharge 5–6). The widow hurls splin-
ters in a 30-foot cone. Each creature in that area must
make a DC 15 Dexterity saving throw, taking 35
(10d6) slashing damage on a failed save, or half as much
damage on a successful one.
R EACTIONS
Refract. The widow adds 3 to its AC against one attack
that would hit it.`,
// 3: 2014 legendary with lair actions, spellcasting
queen:`Queen Under the Salt
Medium undead, lawful evil

Armor Class 18 (coral plate)
Hit Points 153 (18d8 + 72)
Speed 30 ft., swim 60 ft.

STR DEX CON INT WIS CHA
14 (+2) 14 (+2) 18 (+4) 16 (+3) 17 (+3) 22 (+6)

Saving Throws Con +9, Wis +8, Cha +11
Damage Resistances cold, lightning; bludgeoning, piercing, and slashing from nonmagical attacks
Damage Immunities necrotic, poison
Condition Immunities charmed, exhaustion, frightened, poisoned
Senses truesight 60 ft., passive Perception 13
Languages Aquan, Common
Challenge 14 (11,500 XP)

Innate Spellcasting. The queen's spellcasting ability is Charisma (spell save DC 19, +11 to hit with spell attacks). She can innately cast the following spells, requiring no material components:
At will: fog cloud, minor illusion
3/day each: control water, fear
1/day: tsunami

Legendary Resistance (3/Day). If the queen fails a saving throw, she can choose to succeed instead.

Actions

Drowning Touch. Melee Spell Attack: +11 to hit, reach 5 ft., one creature. Hit: 22 (4d10) necrotic damage.

Brine Lance. Ranged Spell Attack: +11 to hit, range 120 ft., one target. Hit: 21 (6d6) cold damage.

Legendary Actions

The queen can take 3 legendary actions, choosing from the options below. Only one legendary action option can be used at a time and only at the end of another creature's turn.

Glide. The queen moves up to her speed.

Drowning Touch (Costs 2 Actions). The queen uses Drowning Touch.

Lair Actions

On initiative count 20 (losing initiative ties), the queen takes a lair action to cause one of the following effects:
• Salt water rises in a 20-foot-radius circle.
• Every flame within 120 feet goes out.

Regional Effects

Rain within 3 miles of the lair tastes of salt.`,
// 4: homebrewery v3
brewery:`{{monster,frame,wide
## Ember Tortoise
*Large elemental, neutral*
___
**Armor Class** :: 19 (shell)
**Hit Points**  :: 95 (10d10 + 40)
**Speed**       :: 20 ft.
___
|  STR  |  DEX  |  CON  |  INT  |  WIS  |  CHA  |
|:-----:|:-----:|:-----:|:-----:|:-----:|:-----:|
|20 (+5)|8 (-1)|18 (+4)|5 (-3)|12 (+1)|6 (-2)|
___
**Damage Immunities** :: fire
**Senses** :: darkvision 60 ft., passive Perception 11
**Languages** :: Ignan
**Challenge** :: 5 (1,800 XP) {{bonus **Proficiency Bonus** +3}}
___
***Heated Shell.*** A creature that touches the tortoise takes 5 (1d10) fire damage.
:
***Slow Burn (1/Day).*** The tortoise regains 20 hit points.
### Actions
***Snap.*** *Melee Weapon Attack:* +8 to hit, reach 5 ft., one target. *Hit:* 16 (2d10 + 5) piercing damage.
:
***Steam Vent (Recharge 6).*** Each creature within 10 feet must make a DC 15 Constitution saving throw, taking 21 (6d6) fire damage on a failed save, or half as much damage on a successful one.
}}`,
// 5: GM Binder / older markdown, with quotes
binder:`___
> ## Moss Knight
>*Medium plant, neutral good*
> ___
> - **Armor Class** 16 (bark)
> - **Hit Points** 52 (8d8 + 16)
> - **Speed** 30 ft.
>___
>|STR|DEX|CON|INT|WIS|CHA|
>|:---:|:---:|:---:|:---:|:---:|:---:|
>|16 (+3)|10 (+0)|14 (+2)|10 (+0)|14 (+2)|11 (+0)|
>___
> - **Skills** Nature +2, Sleight of Hand +2
> - **Damage Vulnerabilities** fire
> - **Senses** passive Perception 12
> - **Languages** Sylvan
> - **Challenge** 2 (450 XP)
> ___
> **False Appearance.** While the knight stays still, it looks like a mossy statue.
>
> ### Actions
> **Multiattack.** The knight makes two attacks.
>
> **Greatsword.** *Melee Weapon Attack:* +5 to hit, reach 5 ft., one target. *Hit:* 10 (2d6 + 3) slashing damage.
> ### Reactions
> **Parry.** The knight adds 2 to its AC against one melee attack that would hit it.`,
// 6: 2024, everything in one line
flat:`Bog Hag Matron Medium Fey, Chaotic Evil AC 15 Initiative +3 (13) HP 82 (11d8 + 33) Speed 30 ft., Swim 30 ft. MOD SAVE MOD SAVE MOD SAVE Str 16 +3 +3 Dex 16 +3 +3 Con 17 +3 +3 Int 13 +1 +1 Wis 14 +2 +5 Cha 15 +2 +2 Skills Deception +5, Stealth +6 Resistances Cold Senses Darkvision 60 ft.; Passive Perception 12 Languages Common, Sylvan CR 5 (XP 1,800; PB +3) Traits Amphibious. The hag can breathe air and water. Mire Step. The hag ignores Difficult Terrain made of mud. Actions Multiattack. The hag makes two Claw attacks. Claw. Melee Attack Roll: +6, reach 5 ft. Hit: 12 (2d8 + 3) Slashing damage. Croak of Dread (Recharge 5–6). Wisdom Saving Throw: DC 13, each creature in a 30-foot Emanation originating from the hag. Failure: The target has the Frightened condition for 1 minute. Success: The target is immune for 24 hours. Bonus Actions Sink. The hag moves up to half its Speed through mud.`,
// 7: 2024 wrapped narrow with a wrapped name, a capital-heavy wrap, unusual order
narrow:`CLOCKWORK MAGPIE SWARM
Medium Swarm of Tiny Constructs,
Unaligned
CR 3 (XP 700;
PB +2)
AC 14    Initiative +4 (14)
HP 49 (9d8 + 9)
Speed 10 ft., Fly 50 ft. (hover)
          MOD  SAVE
Str   6   −2   −2
Dex  18   +4   +4
Con  12   +1   +1
Int   4   −3   −3
Wis  12   +1   +3
Cha   5   −3   −3
Resistances Bludgeoning, Piercing,
Slashing
Immunities Poison, Psychic; Charmed,
Exhaustion, Frightened, Grappled,
Paralyzed, Petrified, Poisoned,
Prone, Restrained, Stunned
Senses Darkvision 60 ft.; Passive
Perception 11
Languages None
Actions
Gears and Talons. Melee Attack
Roll: +6, reach 5 ft. Hit: 14
(4d6) Slashing damage, or 7 (2d6)
Slashing damage if the swarm is
Bloodied.
Scatter of Bright and Stolen
Things (Recharge 4–6). Dexterity
Saving Throw: DC 14, each creature
in a 20-foot Cone. Failure: 17
(5d6) Piercing damage. Success:
Half damage. Failure or Success:
Hit Points can't be regained until
the start of the swarm's next turn.
Traits
Swarm. The swarm can occupy
another creature's space and vice
versa. It can't regain Hit Points.
Wound Spring. The swarm is
Bloodied. It ticks loudly.
Reactions
Pilfer. Trigger: A creature drops a
coin. Response: The swarm takes the
coin.`,
// 8: two blocks
two:`Gravel Imp
Small Fiend, Lawful Evil
AC 13 Initiative +2 (12)
HP 18 (4d6 + 4)
Speed 25 ft., Burrow 10 ft.
Str 10 +0 +0 Dex 14 +2 +2 Con 12 +1 +1
Int 9 -1 -1 Wis 10 +0 +0 Cha 8 -1 -1
Senses Darkvision 60 ft.; Passive Perception 10
Languages Infernal
CR 1/4 (XP 50; PB +2)
Actions
Pebble. Ranged Attack Roll: +4, range 30/90 ft. Hit: 4 (1d4 + 2) Bludgeoning damage.

Boulder Imp
Medium Fiend, Lawful Evil
AC 15 Initiative +0 (10)
HP 60 (8d8 + 24)
Speed 25 ft.
Str 17 +3 +3 Dex 10 +0 +0 Con 16 +3 +3
Int 9 -1 -1 Wis 10 +0 +0 Cha 8 -1 -1
CR 3 (XP 700; PB +2)
Actions
Slam. Melee Attack Roll: +5, reach 5 ft. Hit: 12 (2d8 + 3) Bludgeoning damage.`,
// 9: DM shorthand notes
notes:`Old Tomas, the ferryman
AC 12, HP 22, Speed 30 ft.
STR 14 DEX 11 CON 13 INT 10 WIS 15 CHA 12
Skills: Insight +4, Athletics +4
CR: 1/8

Actions:
Oar: Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) bludgeoning damage.
Whistle: The ferryman calls his boat. It arrives in 1d4 rounds.

He owes the party a favour.`,
// 10: missing parts and script
broken:`<h2>Whisper &amp; Bone</h2>
<p><em>Tiny Undead, Neutral</em></p>
<p><b>Armor Class</b> 14<br><b>Hit Points</b> 10 (4d4)<br><b>Speed</b> 5 ft., fly 30 ft. (hover)</p>
<script>alert('boo')</script>
<p><b>Challenge</b> ½ (100 XP)</p>
<p><b><i>Rattle.</i></b> The bone rattles &lt;loudly&gt; when lies are told.</p>
<h3>Actions</h3>
<p><b><i>Chill.</i></b> <i>Melee or Ranged Weapon Attack:</i> +4 to hit, reach 5 ft. or range 20/60 ft., one target. <i>Hit:</i> 5 (1d6 + 2) cold damage.</p>`,
// 11: lore before and after, breath options, unknown lines
drake:`These drakes nest in bell towers. Townsfolk leave them copper.

Bell Drake
Huge Dragon (Metallic), Neutral Good
Habitat: Urban
Treasure: Relics
AC 17   Initiative +5 (15)
HP 136 (13d12 + 52)
Speed 40 ft., Climb 40 ft., Fly 80 ft.
STR DEX CON INT WIS CHA
21 12 19 14 15 16
+5 +1 +4 +2 +2 +3
+5 +4 +7 +2 +5 +3
Skills Perception +8, Stealth +4
Immunities Thunder
Senses Blindsight 30 ft., Darkvision 120 ft.; Passive Perception 18
Languages Common, Draconic
CR 9 (XP 5,000, or 5,900 in lair; PB +4)
Traits
Legendary Resistance (2/Day, or 3/Day in Lair). If the drake fails a saving throw, it can choose to succeed instead.
Actions
Multiattack. The drake makes two Rend attacks.
Rend. Melee Attack Roll: +9, reach 10 ft. Hit: 14 (2d8 + 5) Slashing damage plus 4 (1d8) Thunder damage.
Breath Weapons (Recharge 5–6). The drake uses one of the following options:
Tolling Breath. Constitution Saving Throw: DC 16, each creature in a 30-foot Cone. Failure: 36 (8d8) Thunder damage. Success: Half damage.
Hushing Breath. The drake silences a 30-foot Cone until the end of its next turn.
Spellcasting. The drake casts one of the following spells, using Charisma as the spellcasting ability (spell save DC 15):
At Will: Message, Thaumaturgy
1/Day Each: Shatter, Zone of Truth
Legendary Actions
Legendary Action Uses: 2 (3 in Lair). Immediately after another creature's turn, the drake can expend a use to take one of the following actions.
Peal. The drake makes one Rend attack.`,
// 12: capitals everywhere, blank lines between wrapped lines
shout:`IRON SCARECROW

Medium construct, unaligned

ARMOR CLASS 15 (natural armor)

HIT POINTS 45 (6d8 + 18)

SPEED 30 ft.

STR 16 (+3) DEX 8 (-1) CON 16 (+3) INT 3 (-4) WIS 10 (+0) CHA 5 (-3)

DAMAGE IMMUNITIES poison, psychic

CONDITION IMMUNITIES charmed, frightened, poisoned

SENSES darkvision 60 ft., passive Perception 10

LANGUAGES -

CHALLENGE 2 (450 XP)

Dread Stance. Any creature that starts its turn within 10 feet of the

scarecrow can't take reactions.

ACTIONS

Rusted Claw. Melee Weapon Attack: +5 to hit, reach 5 ft., one target.

Hit: 8 (1d10 + 3) slashing damage. If the target is a creature, it

must make a DC 13 Constitution saving throw or its speed is halved.`
}
Object.assign(messy,{
// sentence-case names, short lines, no trait heading, stats after actions
plainnotes:`Mudhound
Medium beast, unaligned

Actions
Bite. Melee Weapon Attack: +4 to hit, reach 5 ft., one target.
Hit: 7 (2d4 + 2) piercing damage.
Keen howl (recharge 5-6). Every hound within 60 feet
moves up to its speed.
Rolling charge. The hound runs 20 feet and bites.

AC 12
HP 26 (4d8+8)
Speed 40 ft
STR 14, DEX 12, CON 14, INT 3, WIS 12, CHA 6
Skills Perception +3
Senses passive Perception 13
CR 1 (200 XP)`,
threes:`**Hollow Choir**
_Medium Undead, Neutral Evil_

**AC** 12 **Initiative** +1 (11)
**HP** 66 (12d8 + 12)
**Speed** 0 ft., Fly 40 ft. (hover)

| | | MOD | SAVE | | | MOD | SAVE | | | MOD | SAVE |
|--|--|--|--|--|--|--|--|--|--|--|--|
| Str | 6 | -2 | -2 | Dex | 12 | +1 | +1 | Con | 12 | +1 | +1 |
| Int | 8 | -1 | -1 | Wis | 14 | +2 | +4 | Cha | 17 | +3 | +5 |

**Immunities** Necrotic, Poison; Charmed, Exhaustion, Frightened, Poisoned
**Senses** Darkvision 60 ft.; Passive Perception 12
**Languages** The languages it knew in life
**CR** 4 (XP 1,100; PB +2)

## Traits

**_Incorporeal Movement._** The choir can move through creatures and objects.

## Actions

**_Multiattack._** The choir uses Dirge twice.

**_Dirge._** _Wisdom Saving Throw_: DC 13, one creature within 60 feet. _Failure_: 13 (3d6 + 3) Psychic damage. _Success_: Half damage.`
})
const brief=b=>[b.ac,b.hp,b.hpFormula,b.cr,b.xp,keys.map(k=>b.scores?.[k]??'?').join(' '),(b.speeds??[]).map(s=>s.mode+' '+s.feet).join(', ')].join(' | ')
const namesOf=b=>[...lists,'lairActions'].flatMap(k=>b[k]?.length?[k+': '+b[k].map(e=>e.name).join(', ')]:[])
const expected={
  site:['Lantern Heron','13 | 27 | 5d8 + 5 | 1/2 | 100 | 12 16 12 3 14 7 | Walk 20, Fly 60',['traits: Glowing Crop','actions: Beak']],
  scan:['The Glass Widow','16 | 114 | 12d10 + 48 | 7 | 2900 | 18 17 18 8 13 10 | Walk 40, Climb 40',['traits: Glass Web, Spider Climb','actions: Multiattack, Bite, Leg, Shard Spray','reactions: Refract']],
  queen:['Queen Under the Salt','18 | 153 | 18d8 + 72 | 14 | 11500 | 14 14 18 16 17 22 | Walk 30, Swim 60',
    ['traits: Innate Spellcasting, Legendary Resistance','actions: Drowning Touch, Brine Lance','legendaryActions: Glide, Drowning Touch','lairActions: Lair Actions']],
  brewery:['Ember Tortoise','19 | 95 | 10d10 + 40 | 5 | 1800 | 20 8 18 5 12 6 | Walk 20',['traits: Heated Shell, Slow Burn','actions: Snap, Steam Vent']],
  binder:['Moss Knight','16 | 52 | 8d8 + 16 | 2 | 450 | 16 10 14 10 14 11 | Walk 30',['traits: False Appearance','actions: Multiattack, Greatsword','reactions: Parry']],
  flat:['Bog Hag Matron','15 | 82 | 11d8 + 33 | 5 | 1800 | 16 16 17 13 14 15 | Walk 30, Swim 30',['traits: Amphibious, Mire Step','actions: Multiattack, Claw, Croak of Dread','bonusActions: Sink']],
  narrow:['Clockwork Magpie Swarm','14 | 49 | 9d8 + 9 | 3 | 700 | 6 18 12 4 12 5 | Walk 10, Fly 50',['traits: Swarm, Wound Spring','actions: Gears and Talons, Scatter of Bright and Stolen Things','reactions: Pilfer']],
  two:['Gravel Imp','13 | 18 | 4d6 + 4 | 1/4 | 50 | 10 14 12 9 10 8 | Walk 25, Burrow 10',['actions: Pebble']],
  notes:['Old Tomas, the ferryman','12 | 22 |  | 1/8 |  | 14 11 13 10 15 12 | Walk 30',['actions: Oar, Whistle']],
  broken:['Whisper & Bone','14 | 10 | 4d4 | 1/2 | 100 | ? ? ? ? ? ? | Walk 5, Fly 30',['traits: Rattle','actions: Chill']],
  drake:['Bell Drake','17 | 136 | 13d12 + 52 | 9 | 5000 | 21 12 19 14 15 16 | Walk 40, Climb 40, Fly 80',
    ['traits: Legendary Resistance','actions: Multiattack, Rend, Breath Weapons, Spellcasting','legendaryActions: Peal']],
  shout:['Iron Scarecrow','15 | 45 | 6d8 + 18 | 2 | 450 | 16 8 16 3 10 5 | Walk 30',['traits: Dread Stance','actions: Rusted Claw']],
  plainnotes:['Mudhound','12 | 26 | 4d8 + 8 | 1 | 200 | 14 12 14 3 12 6 | Walk 40',['actions: Bite, Keen howl, Rolling charge']],
  threes:['Hollow Choir','12 | 66 | 12d8 + 12 | 4 | 1100 | 6 12 12 8 14 17 | Walk 0, Fly 40',['traits: Incorporeal Movement','actions: Multiattack, Dirge']]
}
test('invented stat blocks in messy forms are read',()=>{
  for(const [key,text] of Object.entries(messy)){
    const {title,brew}=pasteMonster(text)
    assert.deepEqual([title,brief(brew),namesOf(brew)],expected[key],key)
    assert.deepEqual(validate(brew).filter(i=>i.level==='error'&&!/^(?:Size|Creature type|Ability scores) is missing/.test(i.message)),[],key)
  }
})
const entry=(key,name)=>{const {brew}=pasteMonster(messy[key]);return [...lists,'lairActions'].flatMap(k=>brew[k]??[]).find(e=>e.name===name)}
test('nothing is lost from the messy forms either',()=>{
  const words=s=>s.replace(/½/g,'1/2').replace(/(\d),(?=\d{3})/g,'$1').toLowerCase().match(/[\p{L}\p{N}']+/gu)
  for(const key of Object.keys(messy).filter(k=>!['scan','brewery','binder','broken'].includes(k))){
    const {title,brew,unread}=pasteMonster(messy[key]),have=new Set(words(title+' '+body(brew)+' '+unread.join(' '))),text=messy[key].slice(Math.max(0,messy[key].search(/^(?:Traits|Actions|ACTIONS)$/m)))
    assert.deepEqual(words(text).filter(w=>!have.has(w)&&!/^(?:one|target|weapon|spell|attack|to|bonus|damage|mod|passive|str|dex|con|int|wis|cha|cr|xp|save|\d)$/.test(w)),[],key)
  }
})
test('older attacks and saving throws become the structured kind',()=>{
  assert.deepEqual(entry('scan','Bite').attack,{kind:'Melee',bonus:7,note:'one creature',reach:5,damage:[{dice:'1d10 + 4',type:'Piercing'},{dice:'4d6',type:'Poison'}]})
  assert.deepEqual(entry('scan','Bite').save,{ability:'CON',dc:15})
  assert.match(entry('scan','Bite').text,/^The target must succeed on a DC 15 Constitution saving throw or be poisoned for 1 minute\.$/)
  assert.deepEqual(entry('scan','Shard Spray'),{name:'Shard Spray',recharge:'5-6',text:'The widow hurls splinters in a 30-foot cone.',
    save:{ability:'DEX',dc:15,target:'each creature in that area',damage:[{dice:'10d6',type:'Slashing'}],text:'_Success:_ Half damage.'}})
  assert.equal(entry('queen','Brine Lance').attack.note,'spell attack')
  assert.equal(entry('broken','Chill').attack.range,'20/60')
  assert.equal(entry('narrow','Scatter of Bright and Stolen Things').save.dc,14)
  const breath=entry('drake','Breath Weapons')
  assert.match(breath.text,/following options:\n\nTolling Breath\.$/)
  assert.equal(breath.save.dc,16)
  assert.match(breath.save.text,/Half damage\.\n\nHushing Breath\. The drake/)
  assert.match(entry('queen','Innate Spellcasting').text,/:\n\n- \*\*At will:\*\* fog cloud, minor illusion\n- \*\*3\/day each:\*\* control water, fear\n/)
  const queen=pasteMonster(messy.queen).brew
  assert.deepEqual(queen.resistances,['Cold','Lightning',...['Bludgeoning','Piercing','Slashing'].map(s=>s+' (from nonmagical attacks)')])
  assert.equal(queen.legendary.uses,3)
})
test('the notes say in plain words what was done',()=>{
  const older=pasteMonster(messy.site),two=pasteMonster(messy.two),scan=pasteMonster(messy.scan),broken=pasteMonster(messy.broken)
  assert.deepEqual(older.notes,['Written in the 2014 layout. Initiative was worked out from Dexterity.'])
  assert.equal(older.brew.initiative,3)
  assert.match(two.notes.join(' '),/More than one stat block was pasted.*Boulder Imp/)
  assert.match(two.brew.extra[0].text,/Boulder Imp[^]*Slam\./)
  assert.deepEqual(scan.unread,['143','Creatures of the Deep Halls 144'])
  assert.match(broken.notes.join(' '),/Not found in the text: ability scores\./)
  assert.equal(broken.brew.scores,undefined)
  assert.equal(broken.brew.initiative,undefined)
  assert.equal(pasteMonster(messy.drake).brew.extra.find(x=>x.label==='Habitat').text,'Urban')
  assert.equal(pasteMonster(messy.flat).notes.length,0)
})
test('two official monsters pasted together give the first one unchanged',()=>{
  for(let i=0;i+1<official.length;i+=7){
    const one=oneLine(official[i],i),both=pasteMonster(one+'\n\n'+oneLine(official[i+1],i+1)),alone=pasteMonster(one)
    const {extra,...first}=both.brew,{extra:own,...expect}=alone.brew
    assert.deepEqual(first,expect,official[i].row.title)
    assert.match(extra.find(x=>x.label==='Second stat block').text,/^.+\n/)
  }
})

const goat=({ac='13',hp='22 (4d8 + 4)',cr='1/2 (XP 100; PB +2)',table='STR 14 +2 +2 DEX 15 +2 +2 CON 12 +1 +1 INT 3 −4 −4 WIS 12 +1 +1 CHA 7 −2 −2'}={})=>
  `Cliff Goat\nMedium Beast, Unaligned\nAC ${ac}\nHP ${hp}\nSpeed 40 ft.\n${table}\nCR ${cr}\nActions\nRam. Melee Attack Roll: +4, reach 5 ft. Hit: 7 (2d4 + 2) Bludgeoning damage.`
test('a wrong printed modifier does not move the scores, and is pointed out',()=>{
  const scores=[18,14,16,10,12,8],names=keys.join(' ')
  for(const table of [names+'\n18 (+5) 14 (+2) 16 (+3) 10 (+0) 12 (+1) 8 (-1)',names+'\n18 14 16 10 12 8\n+5 +2 +3 +0 +1 -1',
    names+'\n18 +5 +5 14 +2 +2 16 +3 +3 10 +0 +0 12 +1 +1 8 -1 -1']){
    const {brew,notes}=pasteMonster(goat({table}))
    assert.deepEqual(keys.map(k=>brew.scores[k]),scores,table)
    assert.ok(notes.some(n=>n.includes('does not fit the score of STR')&&n.includes('STR 18 gives +4')),notes.join())
  }
  assert.ok(!pasteMonster(goat()).notes.some(n=>n.includes('does not fit')))
})
test('a number that was copied in pieces is read right or left open, never cut short',()=>{
  assert.equal(pasteMonster(goat({cr:'1 /2 (XP 100)'})).brew.cr,'1/2')
  assert.equal(pasteMonster(goat({hp:'1.250 (100d20 + 200)'})).brew.hp,1250)
  assert.equal(pasteMonster(goat({hp:'1,250'})).brew.hp,1250)
  assert.equal(pasteMonster(goat({cr:'5 1,800 XP'})).brew.cr,'5')
  for(const [field,value] of [['hp','1 36 (16d10 + 48)'],['ac','1 7'],['cr','1 0 (XP 5,900)']]){
    const {brew,unread,notes}=pasteMonster(goat({[field]:value}))
    assert.equal(brew[field],undefined,field)
    assert.ok(unread.some(l=>l.includes(value))&&notes.some(n=>n.startsWith('Not found')),field)
  }
})
