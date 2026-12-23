// The Monsters chapter without a browser: order, filters, cards, rolls, fights and the DM's own pictures.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {importRows} from '../src/app/remap.ts'
import {entry} from '../src/core/journal.ts'
import {arrange,card,faceOf,inSequence,kindFigure,kindRow} from '../src/features/library/bestiary.ts'
import {homebrewItems,lookup} from '../src/features/library/catalog.ts'
import {countOf,encounterName,fightNow,runningFight,withFoes} from '../src/features/library/combat-link.ts'
import {custom,hydrate} from '../src/features/library/data.ts'
import {neighbour} from '../src/features/library/keys.ts'
import {isPicture,pictureRows} from '../src/features/library/pictures.ts'
import {fitted as fit,pictureChanges} from '../src/features/pictures/own.ts'
// As the window for pictures calls it.
const pictureChange=(rows,x,id)=>pictureChanges(rows,x.id,x.title,id?'own:'+id:'')
const fitted=(w,h)=>fit(w,h,1400)
import {pageOf,sheetOf} from '../src/features/library/pages.ts'
import {rollInto,rollIt,rollsIn,skillRolls,trayView} from '../src/features/library/stat-rolls.ts'
import {average} from '../src/homebrew/calc.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'

const monsters=JSON.parse(readFileSync(new URL('../src/data/rules/monsters.json',import.meta.url))).map(hydrate)
const srd=id=>monsters.find(x=>x.id==='monsters/'+id)
const shelf=(more={})=>({items:monsters,favourites:[],used:[],picture:()=>undefined,campaign:entry('Campaign','Salt'),...more})
const search=(filters={},query='')=>({section:'',query,filters})
/** Hands out these die results in turn. */
const dice=(sides,...faces)=>()=>(faces.shift()-1)/sides+1e-9

test('the bestiary is sorted by name or rating, and a creature without a rating comes last',()=>{
  const odd=custom(entry('Monsters','Aardwyrm','',{type:'Dragon'}))
  const all=[odd,...monsters]
  assert.equal(inSequence(all)[0],odd)
  for(const order of ['rising','falling'])assert.equal(inSequence(all,order).at(-1),odd,order)
  assert.equal(inSequence(all,'falling')[0].title,'Tarrasque')
  const ratings=inSequence(monsters,'rising').map(x=>x.cr)
  assert.deepEqual([ratings[0],ratings.at(-1)],['0','30'])
  assert.ok(ratings.indexOf('1/8')<ratings.indexOf('1/4')&&ratings.indexOf('1/2')<ratings.indexOf('1'))
})
test('a range of ratings narrows the list, also when it is entered backwards',()=>{
  const ratings=f=>[...new Set(arrange(shelf(),search(f)).hits.map(x=>x.cr))].sort()
  assert.deepEqual(ratings({crFrom:'1/4',crTo:'1'}),['1','1/2','1/4'])
  assert.deepEqual(ratings({crFrom:'1',crTo:'1/4'}),['1','1/2','1/4'])
  assert.deepEqual(ratings({crFrom:'24'}),['24','30'])
  assert.deepEqual(ratings({crTo:'0'}),['0'])
})
test('kinds are counted before a kind is chosen',()=>{
  const {hits,counts}=arrange(shelf(),search({kind:'ooze'}))
  assert.deepEqual([hits.length,counts.get('ooze'),[...counts.values()].reduce((a,b)=>a+b)],[4,4,330])
  const row=kindRow(counts,'ooze')
  assert.equal(row.match(/<button/g).length,14)
  assert.match(row,/data-key="ooze" aria-pressed="true"/)
})
test('10,000 creatures are searched well within 100 ms',()=>{
  const items=Array.from({length:10000},(_,i)=>({...monsters[i%330],id:'monsters/x'+i,title:monsters[i%330].title+' '+i}))
  const big=shelf({items})
  arrange(big,search())
  const started=performance.now()
  for(const q of ['d','dr','dragon','dragon 7'])arrange(big,search({},q))
  assert.ok((performance.now()-started)/4<100)
})

test('a creature nobody painted shows its kind and says so',()=>{
  const cube=srd('gelatinous-cube'),red=srd('adult-red-dragon')
  const unpainted=monsters.find(x=>faceOf(shelf(),x).kind)
  if(unpainted){
    assert.match(kindFigure(unpainted),/No picture of this creature yet/)
    assert.match(card(shelf(),unpainted),/of-kind/)
  }
  assert.ok(!faceOf(shelf(),red).kind)
  assert.equal(faceOf(shelf({picture:()=>'blob:x'}),cube).src,'blob:x')
  const own=card(shelf(),custom(entry('Monsters','<b>Bog</b>','',{type:'Ooze'})))
  assert.ok(own.includes('&lt;b&gt;Bog')&&!own.includes('<b>Bog'))
})

test('every attack, damage and recharge of the rule book can be rolled, with the printed average',()=>{
  const count={attacks:0,damage:0,recharge:0},wrong=[]
  for(const x of monsters){
    // The passage as it stands on the page.
    const text=pageOf('monster',sheetOf(x),{}).replace(/<\/(p|li|h3|h4|dd)>/g,'\n').replace(/<[^>]+>/g,'').replaceAll('&#39;',"'")
    for(const line of text.split('\n')){
      const spots=rollsIn(line)
      const all=pattern=>(line.match(pattern)??[]).length
      for(const [key,pattern,kind] of [['attacks',/Attack Roll: *[+-]\d/g,s=>s.attack&&/Attack Roll: *$/.test(line.slice(0,s.start))],
        ['recharge',/Recharge \d/g,s=>s.kind==='recharge']]){
        const found=spots.filter(kind).length
        count[key]+=found
        if(found!==all(pattern))wrong.push(x.title+' '+key+': '+line.slice(0,90))
      }
      for(const s of spots.filter(s=>s.formula)){
        const printed=/^(\d+) \(/.exec(line.slice(s.start,s.end))?.[1]
        if(s.kind==='damage')count.damage++
        if(printed&&Math.abs(Number(printed)-average(s.formula))>0)wrong.push(x.title+': '+line.slice(s.start,s.end))
      }
    }
  }
  if(wrong.length)console.log(wrong.join('\n'))
  assert.ok(count.attacks>300&&count.damage>400&&count.recharge>50,JSON.stringify(count))
  // The rule book itself rounds or prints a few averages differently.
  assert.ok(wrong.length<=3,wrong.join('\n'))
})
test('a passage is read in full',()=>{
  const text='Hook (Recharge 5-6). Melee Attack Roll: +7, reach 10 ft. Hit: 11 (2d6 + 4) Piercing damage plus 3 (1d6) Poison damage.'
  const spots=rollsIn(text,'Hook')
  assert.deepEqual(spots.map(s=>text.slice(s.start,s.end)),['Recharge 5-6','+7','11 (2d6 + 4)','3 (1d6)'])
  assert.deepEqual(spots.map(s=>s.label),['Hook','Hook to hit','Hook, piercing damage','Hook, poison damage'])
  assert.deepEqual(rollsIn('Spell save DC 20, +12 to hit with spell attacks').map(s=>s.bonus),[12])
  assert.deepEqual(rollsIn('It has 3 heads and AC 15.'),[])
  assert.deepEqual(skillRolls('Sleight of Hand +5, Stealth −1').map(s=>[s.label,s.bonus]),[['Sleight of Hand',5],['Stealth',-1]])
})
test('advantage, critical hits and recharge follow the 2024 rules',()=>{
  const hit={kind:'d20',label:'Hook to hit',bonus:7,attack:true},hurt={kind:'damage',label:'Hook',formula:'2d6 + 4'}
  assert.equal(rollIt(hit,{mode:'advantage'},dice(20,3,15)).total,22)
  assert.equal(rollIt(hit,{mode:'disadvantage'},dice(20,3,15)).total,10)
  assert.equal(rollIt(hurt,{},dice(6,1,2)).total,7)
  const crit=rollIt(hurt,{critical:true},dice(6,1,2,3,4))
  assert.deepEqual([crit.total,crit.note],[14,'Critical: dice doubled'])
  assert.equal(rollIt({kind:'recharge',label:'Breath',bonus:5},{},dice(6,5)).note,'It recharges')
  assert.equal(rollIt({kind:'recharge',label:'Breath',bonus:5},{},dice(6,4)).note,'Not yet')
  // Damage does not go below 0, and only dice of damage double.
  assert.equal(rollIt({kind:'damage',label:'x',formula:'1d4 - 9'},{},dice(4,1)).total,0)
  assert.equal(rollIt({kind:'dice',label:'days',formula:'1d10'},{critical:true},dice(10,3)).total,3)
})
test('a natural 20 arms the damage of that attack, and the next attack clears it',()=>{
  const tray={mode:'normal',critical:false,log:[]},hit={kind:'d20',label:'Hook',bonus:7,attack:true}
  rollInto(tray,'Lurker',hit,dice(20,20))
  assert.equal(tray.critical,true)
  rollInto(tray,'Lurker',{kind:'d20',label:'Stealth',bonus:2},dice(20,4))
  assert.equal(tray.critical,true)
  rollInto(tray,'Lurker',hit,dice(20,2))
  assert.equal(tray.critical,false)
  for(let i=0;i<12;i++)rollInto(tray,'<i>',hit,dice(20,9))
  assert.equal(tray.log.length,8)
  assert.ok(!trayView(tray).includes('<i>'))
})

test('damage is found however its type is written, and a saving throw has no critical hit',()=>{
  const kinds=text=>rollsIn(text,'Hex').map(s=>[s.kind,s.label,Boolean(s.save)])
  assert.deepEqual(kinds('Hit: 5 (1d6 + 2) slashing damage and an extra 7 (2d6) extra poison damage.'),[['damage','Hex, slashing damage',false],['damage','Hex, extra poison damage',false]])
  assert.deepEqual(kinds('3 (1d6) Acid or Cold damage, or 4 (1d8) damage'),[['damage','Hex, acid or cold damage',false],['damage','Hex, damage',false]])
  assert.deepEqual(kinds('It lasts 2d4 rounds and it takes damage.'),[['dice','Hex',false]])
  const breath='Dexterity Saving Throw: DC 18. Failure: 54 (12d8) Acid damage.'
  assert.deepEqual(kinds(breath),[['damage','Hex, acid damage',true]])
  const [roll]=rollsIn(breath,'Hex'),result=rollIt(roll,{critical:true},()=>0)
  assert.equal(result.total,12)
  assert.match(result.note,/Not doubled/)
  assert.equal(rollsIn('Melee Attack Roll: –2, reach 5 ft.')[0].bonus,-2)
})
test('new encounters get names of their own, and a resolved one opens again',()=>{
  const wolf=srd('wolf'),first=fightNow(wolf,1,undefined,[]),second=fightNow(wolf,1,undefined,[first])
  assert.equal(second.title,'Wolf encounter 2')
  assert.equal(encounterName(wolf,[first,second]),'Wolf encounter 3')
  const again=fightNow(wolf,1,{...first,fields:{...first.fields,done:true}},[])
  assert.equal(again.fields.done,false)
  assert.equal(runningFight([again]),again)
})
test('a creature between two versions of itself never trades hit points',()=>{
  const rat=srd('rat'),list=withFoes(withFoes(undefined,rat,2),{...rat,hp:9},1)
  assert.deepEqual(withFoes(list,rat,1).map(f=>[f.hp,f.count]),[[rat.hp,2],[9,1],[rat.hp,1]])
})
test('a size finds the creatures that may have it',()=>{
  const medium=arrange(shelf(),search({size:'Medium'})).hits
  assert.ok(medium.some(x=>x.size==='Medium or Small'))
  assert.ok(!medium.some(x=>x.size==='Small'))
})

test('fight now starts, joins and never disturbs a running fight',()=>{
  const rat=srd('rat'),wolf=srd('wolf')
  const first=fightNow(wolf,3,undefined,[],dice(20,10))
  assert.equal(first.title,'Wolf encounter')
  assert.deepEqual(first.fields.fight.units.map(u=>[u.key,u.name,u.hp]),[1,2,3].map(n=>['monsters/wolf#'+n,'Wolf '+n,wolf.hp]))
  assert.deepEqual(first.fields.fight.units.map(u=>u.initiative),[10,10,10].map(n=>n+wolf.initiative))
  assert.equal(runningFight([entry('Prep','Plan','',{foes:first.fields.foes}),first]),first)
  // Half-way: wounded, one down, an own initiative of 0.
  const fight={...first.fields.fight,round:4}
  fight.units=[{...fight.units[0],hp:2,conditions:'Prone'},{...fight.units[1],hp:0},{...fight.units[2],initiative:0,placed:true}]
  const under={...first,fields:{...first.fields,fight,Notes:'keep'}}
  const second=fightNow(rat,2,under,[under],dice(20,5,6))
  assert.deepEqual(second.fields.fight.units.slice(0,3),fight.units)
  assert.deepEqual([second.fields.fight.round,second.fields.Notes,second.fields.fight.units.length,second.revision],[4,'keep',5,under.revision+1])
  // More of the same joins its row and is numbered on.
  const third=fightNow(wolf,1,second,[second],dice(20,7))
  assert.deepEqual(third.fields.foes.map(f=>[f.name,f.count]),[['Wolf',4],['Rat',2]])
  assert.deepEqual(third.fields.fight.units.map(u=>u.key),['wolf#1','wolf#2','wolf#3','wolf#4','rat#1','rat#2'].map(k=>'monsters/'+k))
  assert.deepEqual(third.fields.fight.units.slice(0,3),fight.units)
  const over={...first,fields:{...first.fields,fight:{...fight,units:fight.units.map(u=>({...u,hp:0}))}}}
  assert.equal(runningFight([over,{...first,fields:{...first.fields,done:true}}]),undefined)
})
test('amounts are checked, and a changed creature gets a row of its own',()=>{
  assert.deepEqual([countOf(''),countOf('12')],[1,12])
  for(const bad of ['0','-1','1.5','101','x'])assert.throws(()=>countOf(bad),/between 1 and 100/)
  const rat=srd('rat')
  assert.equal(withFoes(withFoes(undefined,rat,2),{...rat,hp:9},1).length,2)
  assert.deepEqual(withFoes(withFoes([],rat,99),rat,2).map(f=>f.count),[99,2])
})

test('arrows walk through a wall of cards',()=>{
  // Three cards in a row, two in the last.
  const boxes=[0,1,2,3,4].map(i=>({left:i%3*100,top:Math.floor(i/3)*50}))
  const go=(at,key)=>neighbour(boxes,at,key)
  assert.deepEqual([go(0,'ArrowRight'),go(0,'ArrowLeft'),go(1,'ArrowDown'),go(2,'ArrowDown'),go(4,'ArrowUp'),go(4,'ArrowDown'),go(1,'End'),go(3,'Home')],
    [1,0,4,4,1,4,4,0])
})

const png=new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13])],{type:'image/png'})
test('a picture of an SRD creature has one record, which looks like no rule',async()=>{
  const dragon=srd('adult-red-dragon')
  const [made]=pictureChange([],dragon,'p1')
  assert.deepEqual([made.kind,made.imageId,made.fields.pictureOf,isPicture(made)],['Homebrew','p1',dragon.id,true])
  const [again]=pictureChange([made],dragon,'p2')
  assert.deepEqual([again.id,again.imageId],[made.id,'p2'])
  const [gone]=pictureChange([again],dragon)
  assert.equal(gone.imageId,undefined)
  assert.deepEqual(pictureChange([gone],dragon),[])
  assert.equal(pictureChange([gone],dragon,'p3')[0].id,made.id)
  assert.deepEqual(homebrewItems([made]),[])
  const all=globalThis.fetch
  globalThis.fetch=async()=>({ok:true,json:async()=>[]})
  try{assert.deepEqual(await lookup('picture of',[made]),[])}finally{globalThis.fetch=all}
  // Two records after an import: a removed picture does not come back, and a held one wins over an empty one.
  const other={...pictureChange([],dragon,'p9')[0],updatedAt:'2020-01-01T00:00:00.000Z'}
  assert.equal(pictureRows([gone,other]).get(dragon.id),other)
  assert.equal(pictureChange([made,other],dragon).length,2)
})
test('homebrew keeps its own picture',()=>{
  const row=entry('Monsters','Bog'),[changed]=pictureChange([row],custom(row),'p1')
  assert.deepEqual([changed.id,changed.imageId,pictureChange([changed],custom(changed))[0].imageId],[row.id,'p1',undefined])
})
test('pictures survive a pack, a second copy and an import beside the original',async()=>{
  const camp=entry('Campaign','Salt'),row={...pictureChange([],srd('hydra'),crypto.randomUUID())[0],campaignId:camp.id}
  camp.campaignId=camp.id
  const vault={records:[camp,row],assets:[{id:row.imageId,blob:png}],version:1}
  const back=await importPack(await exportPack(vault,true))
  const same=back.records.find(r=>r.id===row.id)
  assert.deepEqual([same.fields,same.imageId,same.title],[row.fields,row.imageId,row.title])
  const {rows,assets}=importRows({draft:back.records,choices:back.records.map(r=>({include:true,title:r.title,kind:r.kind})),
    existing:new Set(back.records.map(r=>r.id)),conflicts:'copy'},back.assets)
  const copy=rows.find(isPicture)
  assert.notEqual(copy.id,row.id)
  assert.deepEqual([copy.fields.pictureOf,assets[0].id],['monsters/hydra',copy.imageId])
  assert.equal(pictureRows([...back.records,...rows]).size,1)
})
test('large pictures are made smaller, small ones stay',()=>{
  assert.deepEqual([fitted(4000,3000),fitted(300,1400),fitted(9000,2)],[[1400,1050],[300,1400],[1400,1]])
})
