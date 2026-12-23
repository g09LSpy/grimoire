// What gear is worth, what shops and treasures hold, and that nothing gets lost when it changes hands.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {forItem} from '../src/ui/art.ts'
import {custom,hydrate} from '../src/features/library/data.ts'
import {gearTotals} from '../src/features/campaign/totals.ts'
import {importRows} from '../src/app/remap.ts'
import {tableLibrary} from '../src/features/tables/sources.ts'
import {faceOf} from '../src/features/gear/face.ts'
import {gearKind,isMagic,shelfOf,shelves} from '../src/features/gear/kinds.ts'
import {added,giftsOf,holdingOf,shares} from '../src/features/gear/holding.ts'
import {basesOf,isSpent,madeFrom,tierOf,versions,worthOf} from '../src/features/gear/worth.ts'
import {openStore} from '../src/features/gear/parts.ts'
import {duplicate} from '../src/features/campaign/duplicate.ts'
import {pick} from '../src/features/gear/pool.ts'
import {asked,newName,newShop,newStock,newTill,offered,setKeeper,setShop,shopOf,stocked,towns} from '../src/features/gear/shop.ts'
import {budgetOf,hoardOf,hoardText,purseOf,rerollLine,rollTreasure,sizes,worthOfLine} from '../src/features/gear/treasure.ts'
import {buy,handOut,handOver,putIn,sell,setPurse,setHoard,setStack,splitCoins,takeBack,together,undoOf} from '../src/features/gear/trades.ts'
import {gearTables,places,shopKinds} from '../src/features/gear/words.ts'

const load=k=>JSON.parse(readFileSync(new URL('../src/data/rules/'+k+'.json',import.meta.url))).map(hydrate)
const equipment=load('equipment'),magic=load('magic-items'),book=[...equipment,...magic]
const named=t=>book.find(x=>x.title===t)
/** The same dice every time. */
const seeded=(n=1)=>()=>{n=(n*48271)%2147483647;return n/2147483647}
const own=(title,fields)=>custom(entry('Gear',title,'',fields))
const lantern=own('Gull Lantern',{group:'Wondrous Item',rarity:'Uncommon'}),salt=own('Harbour Salt',{group:'Trade Goods',price:500})
const chance=(items=book,more={})=>({library:tableLibrary([]).library,items,equipment,source:'mixed',recent:[],rng:seeded(7),...more})
const valueIn=items=>s=>{const x=items.find(i=>i.id===s.id);return s.worth??(x?worthOf(x,s.as):undefined)}
const save=(rows,changes)=>rows.map(r=>changes.reduce((now,c)=>c.id===r.id?c.change(now):now,r))
const goods=rows=>rows.map(r=>[r.title,holdingOf(r).purse,holdingOf(r).pack.map(s=>s.qty+' '+(s.as??s.title))])

test('every item of the rule book has a shelf, and a picture or a symbol',()=>{
  const ids=shelves.map(([id])=>id)
  for(const x of book){
    assert.ok(ids.includes(shelfOf(x)),x.title)
    assert.ok(faceOf(x).plate||gearKind(x),x.title)
  }
  assert.ok(faceOf(lantern).kind,'a picture of something alike says so')
  assert.ok(book.filter(x=>forItem(x.id)).length>200)
})

test('prices follow the rule book, also for items with several strengths',()=>{
  assert.equal(worthOf(named('Longsword')),1500)
  assert.equal(worthOf(named('Cloak of Protection')),40000)
  const weapon=named('Weapon, +1, +2, or +3')
  assert.deepEqual(versions(weapon).map(v=>[v.as,v.tier]),[['+1 Weapon','Uncommon'],['+2 Weapon','Rare'],['+3 Weapon','Very Rare']])
  const sword=madeFrom(weapon,versions(weapon)[0],named('Longsword'))
  assert.deepEqual([sword.as,worthOf(weapon,sword)],['+1 Longsword',41500])
  assert.equal(tierOf(weapon,'+2 Longsword'),'Rare')
  assert.ok(basesOf(weapon,equipment).length>30)
  assert.equal(isSpent(named('Potion of Climbing')),true)
  assert.equal(worthOf(named('Potion of Climbing')),5000)
  // Homebrew: a price of its own first, then its rarity, and otherwise nobody can say.
  assert.equal(worthOf(lantern),40000)
  assert.equal(worthOf(salt),500)
  assert.equal(worthOf(own('Odd thing',{group:'Oddments'})),undefined)
  for(const x of book)for(const v of versions(x)){const n=worthOf(x,v);assert.ok(n===undefined||Number.isSafeInteger(n)&&n>=0,x.title)}
})

test('homebrew turns up in shops and treasure, alone or among the rest, and never when it is left out',()=>{
  const items=[lantern,salt,...book],ids=[lantern.id,salt.id]
  const seen=source=>{
    const c=chance(items,{source}),found=new Set()
    for(let i=0;i<60;i++){
      for(const [kind] of [['arcane'],['market']])for(const g of newStock(c,{kind,town:'city'}))found.add(g.id)
      for(const l of rollTreasure(c,{place:'',size:'hoard',party:[4,4,4,4],generosity:100},[],valueIn(items)))found.add(l.id)
    }
    return found
  }
  const mixed=seen('mixed'),mine=seen('own'),official=seen('book')
  assert.ok(ids.every(id=>mixed.has(id)),'mixed')
  assert.ok(ids.every(id=>mine.has(id)),'own')
  assert.ok([...mine].every(id=>ids.includes(id)||id.startsWith('loot:')||!id),'only homebrew')
  assert.ok(ids.every(id=>!official.has(id)),'book')
})

test('every shop in every town has goods with a price, a name and coins in the till',()=>{
  const c=chance()
  for(const [kind] of shopKinds)for(const [town] of towns){
    const stock=newStock(c,{kind,town})
    assert.ok(stock.length>=3,kind+' '+town+': '+stock.length)
    assert.equal(new Set(stock.map(g=>g.id+'|'+g.as)).size,stock.length,kind+' sells something twice')
    for(const g of stock){
      assert.ok(g.price>0&&g.qty>0,g.title)
      const tier=g.id.startsWith('loot:')?undefined:tierOf(book.find(x=>x.id===g.id),g.as)
      if(town==='village')assert.ok(!tier||tier==='Common',town+' '+g.title)
      if(town==='town')assert.ok(!tier||tier==='Common',town+' '+g.title)
      assert.ok(!['Very Rare','Legendary','Artifact'].includes(tier),g.title)
    }
    assert.ok(newName(c,kind).length>2)
    assert.ok(Number.isSafeInteger(newTill(c,town)))
  }
  const kept=newStock(c,{kind:'smithy',town:'town'}).slice(0,2).map(g=>({...g,locked:true}))
  const next=newStock(c,{kind:'smithy',town:'town'},kept)
  assert.ok(kept.every(k=>next.some(g=>g.id===k.id&&g.price===k.price)),'locked goods stay')
})

test('a treasure is worth about what the party should find, and grows with its level',()=>{
  const value=valueIn(book)
  let last=0
  for(const level of [3,8,13,18]){
    const ask={place:'tomb',size:'hoard',party:[level,level,level,level],generosity:100},b=budgetOf(ask),c=chance(book,{rng:seeded(level+3)})
    let sum=0
    for(let i=0;i<80;i++){
      const lines=rollTreasure(c,ask,[],value)
      sum+=lines.filter(l=>l.kind!=='magic').reduce((n,l)=>n+worthOfLine(l,value),0)
      assert.equal(new Set(lines.map(l=>l.key)).size,lines.length)
      for(const l of lines)assert.ok(l.title&&l.qty>0,JSON.stringify(l))
    }
    assert.ok(Math.abs(sum/80/b.value-1)<.25,level+': '+sum/80+' for '+b.value)
    assert.ok(b.value>last)
    last=b.value
  }
  for(const [size] of sizes)for(const [place] of places){
    const lines=rollTreasure(chance(),{place,size,party:[1],xp:50,generosity:50},[],value)
    assert.ok(Array.isArray(lines))
  }
})

test('a locked line stays, and one die changes one line',()=>{
  const c=chance(),value=valueIn(book),ask={place:'',size:'hoard',party:[6,6,6,6],generosity:100}
  const lines=rollTreasure(c,ask,[],value),held=lines.map((l,i)=>i?l:{...l,locked:true})
  assert.deepEqual(rollTreasure(c,ask,held,value).find(l=>l.key===held[0].key),held[0])
  assert.equal(rerollLine(c,held,held[0].key,ask,value),held)
  const other=rerollLine(c,lines,lines[1].key,ask,value)
  assert.deepEqual(other.filter((_,i)=>i!==1),lines.filter((_,i)=>i!==1))
  assert.equal(other[1].kind,lines[1].kind)
})

test('buying and selling move the goods and the coins, and nothing else',()=>{
  const shop=newShop('The Tin Goose',{kind:'market',town:'town',stock:[{id:salt.id,title:salt.title,qty:3,price:500}],rate:100,till:2000}),good=shopOf(shop).stock[0]
  const hero={...entry('Characters','Mira','Her notes.',{purse:1200}),id:'mira'}
  let rows=save([hero,shop],buy(shop,good,2,500,hero))
  assert.deepEqual(goods(rows)[0],['Mira',200,['2 Harbour Salt']])
  assert.deepEqual([shopOf(rows[1]).till,shopOf(rows[1]).stock[0].qty],[3000,1])
  assert.equal(rows[0].body,'Her notes.')
  assert.throws(()=>save(rows,buy(rows[1],good,1,500,rows[0])),/not enough coin/)
  assert.throws(()=>save([hero,shop],buy(shop,good,4,1,hero)),/only 3 left/)
  rows=save(rows,sell(rows[1],rows[0],{key:salt.id+'|',nth:0},1,250,salt))
  assert.deepEqual(goods(rows)[0],['Mira',450,['1 Harbour Salt']])
  assert.deepEqual([shopOf(rows[1]).till,shopOf(rows[1]).stock.map(g=>[g.qty,g.price])],[2750,[[2,500]]])
  assert.throws(()=>sell(rows[1],rows[0],{key:salt.id+'|',nth:0},1,9999,salt),/that much coin/)
  assert.deepEqual([offered({id:salt.id,title:'x',qty:1},salt),offered({id:'loot:1',title:'Ruby',qty:1,worth:700}),asked(good,150),asked({...good,price:1},50)],[500,700,750,1])
  assert.equal(offered({id:lantern.id,title:'x',qty:1},lantern),20000)
})

test('handing over from the stash remembers who got it, and coins are shared without losing any',()=>{
  const camp=entry('Campaign','C','',{Location:'Vell',stash:{pack:[{id:lantern.id,title:lantern.title,qty:2}],purse:1000}})
  const heroes=['Mira','Tomas','Ysolde'].map(t=>entry('Characters',t))
  let rows=save([camp,...heroes],handOver(camp,heroes[0],{key:lantern.id+'|',nth:0},1,lantern))
  assert.deepEqual(goods(rows).slice(0,2),[['C',1000,['1 Gull Lantern']],['Mira',0,['1 Gull Lantern']]])
  assert.deepEqual(giftsOf(rows[0]).map(g=>[g.name,g.what,g.magic]),[['Mira','Gull Lantern',true]])
  assert.equal(rows[0].fields.Location,'Vell')
  const split=splitCoins(rows[0],rows.slice(1))
  rows=save(rows,split.changes)
  assert.deepEqual([split.each,split.rest,goods(rows).map(g=>g[1])],[333,1,[1,333,333,333]])
  assert.throws(()=>splitCoins(rows[0],rows.slice(1)),/not enough/)
  assert.deepEqual(shares(10,0),{each:0,rest:10})
  rows=save(rows,[setStack(rows[1].id,{key:lantern.id+'|',nth:0},0,'')])
  assert.deepEqual(holdingOf(rows[1]).pack,[])
})

test('a deal can be taken back until the same goods change again',()=>{
  const camp=entry('Campaign','C','',{stash:{purse:500}}),hero=entry('Characters','Mira','',{purse:5})
  const before=[camp,hero],changes=splitCoins(camp,[hero]).changes,after=save(before,changes)
  const undo=undoOf('Shared',changes.map(c=>c.id),before,after)
  // Something else about the character may change in between.
  const noted=after.map(r=>r===after[1]?{...r,body:'New words',revision:r.revision+1}:r)
  const back=save(noted,takeBack(undo,noted))
  assert.deepEqual([holdingOf(back[0]).purse,holdingOf(back[1]).purse,back[1].body],[500,5,'New words'])
  const spent=save(after,[{id:hero.id,change:r=>({...r,fields:{...r.fields,purse:1}})}])
  assert.throws(()=>takeBack(undo,spent),/cannot be undone/)
})

test('many small deals in one evening leave the older versions of an entry alone',()=>{
  let hero=entry('Characters','Mira','Her story.',{purse:10000})
  hero=save([hero],[{id:hero.id,change:r=>({...r,revision:r.revision+1,history:[...r.history??[],{...r,history:[]}]})}])[0]
  const written=hero.history.length
  for(let i=0;i<30;i++)hero=save([hero],[{id:hero.id,change:r=>setStackless(r,i)}])[0]
  assert.equal(holdingOf(hero).pack.length,30)
  assert.ok(hero.history.length<=written+1,'one version for the whole evening, not '+hero.history.length)
})
const setStackless=(r,i)=>handOut([{key:'k',kind:'thing',id:'loot:'+i,title:'Thing '+i,qty:1}],r,r,()=>undefined)[0].change(r)

test('what a deal throws away stays in the history, and buying and undoing does not fill it',()=>{
  const stock=['a','b','c'].map(id=>({id,title:id.toUpperCase(),qty:1,price:10}))
  let shop={...newShop('S',{kind:'market',town:'town',stock:[],rate:100,till:0}),body:'Careful words.'}
  for(const g of stock)shop=setShop(shop,{stock:[...shopOf(shop).stock,g]})
  shop=setShop(shop,{stock:[]},{whole:true})
  assert.equal(shopOf(shop.history[0]).stock.length,3,'the shelf from before the new stock')
  for(let i=0;i<40;i++)shop=setShop({...shop,fields:{...shop.fields,trade:{...shop.fields.trade,at:'2020-01-01T00:00:00Z'}}},{till:i})
  assert.ok(shop.history.some(v=>shopOf(v).stock.length===3))
  let hero=entry('Characters','Mira','Her story.',{purse:1000})
  hero={...hero,revision:2,history:[{...hero,history:undefined,body:'First words'}]}
  for(let i=0;i<20;i++){
    const after=putIn(hero.id,{id:'x',title:'X',qty:1},-10).change(hero)
    hero=takeBack(undoOf('',[hero.id],[hero],[after]),[after])[0].change(after)
  }
  assert.deepEqual([holdingOf(hero),hero.fields.pack],[{pack:[],purse:1000},undefined])
  assert.ok(hero.history.some(v=>v.body==='First words'))
})

test('a treasure is handed out whole, and what the DM wrote under its list stays',()=>{
  const lines=[{key:'a',kind:'coins',id:'loot:c',title:'Coins',qty:1,worth:4200},{key:'b',kind:'gem',id:'loot:g',title:'Ruby',qty:2,worth:5000},
    {key:'c',kind:'magic',id:lantern.id,title:lantern.title,qty:1}]
  const camp=entry('Campaign','C'),mira=entry('Characters','Mira')
  assert.equal(purseOf(lines),4200)
  let rows=save([camp],handOut(lines,camp,camp,()=>lantern))
  assert.deepEqual(goods(rows)[0],['C',4200,['2 Ruby','1 Gull Lantern']])
  assert.deepEqual(giftsOf(rows[0]),[])
  rows=save([camp,mira],handOut(lines,mira,camp,id=>id===lantern.id?lantern:undefined))
  assert.deepEqual(giftsOf(rows[0]).map(g=>g.what).sort(),['2 × Ruby','Gull Lantern'])
  const text=hoardText(lines),note=entry('Notes','Under the altar',text+'\n\nThe altar is trapped.',{hoard:{lines,place:'tomb'}})
  const less=setHoard(note,{lines:lines.slice(1)})
  assert.ok(less.body.endsWith('The altar is trapped.')&&!less.body.includes('42 gp'),less.body)
  assert.equal(hoardOf(less).lines.length,2)
  assert.equal(hoardOf(entry('Notes','x','',{hoard:'broken'})),undefined)
  assert.equal(together([{id:'a',change:r=>r},{id:'a',change:r=>r}]).length,1)
})

test('two gems of different value stay two piles, and broken packs are read without trouble',()=>{
  const ruby={id:'loot:r',title:'Ruby'}
  assert.deepEqual(added([{...ruby,qty:1,worth:100}],{...ruby,worth:200},1).length,2)
  assert.deepEqual(added([{...ruby,qty:1,worth:100}],{...ruby,worth:100},3)[0].qty,4)
  assert.throws(()=>added([],ruby,1.5),/whole number/)
  assert.deepEqual(holdingOf(entry('Campaign','C','',{stash:[1]})),{pack:[],purse:0})
  assert.deepEqual(holdingOf(entry('Characters','C','',{pack:[null,{id:3},{id:'a',title:'A',qty:0}],purse:'x'})),{pack:[],purse:0})
  for(const bad of [undefined,7,[],{kind:'nonsense',stock:'x'}])assert.doesNotThrow(()=>shopOf(entry('Places','P','',{shop:bad})))
})

test('damaged goods from elsewhere do not break a page, and stay in their entry',()=>{
  const odd=[{id:'a'},{id:'b',title:7,as:3,look:4,note:{},worth:'x',qty:'2'},{title:'no id',qty:1},'text',{id:'c',title:'C',qty:-1}]
  const hero=entry('Characters','M','',{pack:odd.map(x=>x.id==='a'?{...x,qty:1}:x),purse:'1,234'})
  assert.deepEqual(holdingOf(hero),{pack:[{id:'a',title:'Something without a name',qty:1},{id:'b',title:'Something without a name',qty:2,worthText:'x'}],purse:1234})
  const more=putIn('m',{id:'b',title:'x',qty:1},6).change(hero)
  assert.equal(more.fields.purse,1240)
  assert.deepEqual(more.fields.pack.slice(-3),odd.slice(2),'what cannot be read is not thrown away')
  assert.equal(holdingOf(more).pack.find(s=>s.id==='b').qty,3)
  assert.throws(()=>putIn('m',{id:'b',title:'x',qty:1},6).change(entry('Characters','M','',{purse:'a lot'})),/does not hold a number/)
  assert.equal(holdingOf(setPurse('m',50).change(entry('Characters','M','',{purse:'a lot'}))).purse,50)
  const shop=entry('Places','S','',{shop:{kind:'market',stock:[...odd,{id:'d',title:'D',qty:1,price:12.5}]}})
  assert.deepEqual(shopOf(shop).stock.map(g=>[g.qty,g.price]),[[2,undefined],[1,13]])
  assert.equal(setShop(shop,{stock:[]}).fields.shop.stock.length,4)
})

test('a keeper keeps the other ties to the shop, and new stock leaves what was put there by hand',()=>{
  const ties=[{role:'Enemy',id:'n1'},{odd:true}],shop=entry('Places','S','',{relations:ties,shop:{kind:'market'}})
  assert.deepEqual(setKeeper(setKeeper(shop,'n1'),'n2').fields.relations,[...ties,{role:'Keeper',id:'n2'}])
  assert.deepEqual(setKeeper(setKeeper(shop,'n1')).fields.relations,ties)
  const mine={id:lantern.id,title:lantern.title,qty:1,price:40000,kept:true}
  assert.ok(newStock(chance(),{kind:'smithy',town:'village'},[mine]).some(g=>g.id===lantern.id))
  assert.equal(stocked([{...mine,note:'cracked'}],mine).length,2)
  const many=Array.from({length:12},(_,i)=>({...mine,note:'no. '+i}))
  assert.ok(newStock(chance(),{kind:'smithy',town:'village'},many,4).length>=16,'full shelves still get something new')
})

test('a treasure for a very large party holds as many magic items as it says',()=>{
  const ask={party:Array(12).fill(20),size:'hoard',generosity:200,place:''},{magic}=budgetOf(ask)
  assert.ok(magic>12&&magic<=30)
  assert.ok(rollTreasure(chance(),ask,[],()=>100).filter(l=>l.kind==='magic').length>=Math.floor(magic)-1)
})

test('a worth written as words is read, and one that cannot be read is kept',()=>{
  const pack=[{id:'loot:1',title:'Ruby',qty:1,worth:'2,500'},{id:'loot:2',title:'Pearl',qty:1,worth:'a lot'},{id:'loot:3',title:'Rock',qty:1,worth:''},{id:'loot:4',title:'Bone',qty:1,worth:'1,2345'}]
  const after=putIn('m',{id:'rope',title:'Rope',qty:1}).change(entry('Characters','M','',{pack})).fields.pack
  assert.deepEqual(after.slice(0,4).map(s=>[s.worth,s.worthText]),[[2500,undefined],[undefined,'a lot'],[undefined,undefined],[undefined,'1,2345']])
})

test('homebrew under a new name keeps its value, and a workbench entry its price in gold',()=>{
  const record=entry('Gear','Moon Lamp','',{group:'Wondrous Item',rarity:'Rare'}),bench=entry('Gear','Old chest','',{Value:'25'})
  const store=openStore([record,bench],[],[],()=>undefined),old={id:record.id,title:'Gull Lantern',qty:1}
  assert.deepEqual([store.name(old),store.name({...old,as:'Gull Lantern (silver)'}),store.value(old)],['Moon Lamp','Moon Lamp (silver)',400000])
  assert.equal(store.value({id:bench.id,title:'Old chest',qty:1}),2500)
})

test('the list in a kept treasure follows its goods, also after a price has changed',()=>{
  const lines=[{key:'a',kind:'thing',id:salt.id,title:salt.title,qty:2},{key:'b',kind:'thing',id:'loot:x',title:'Map',qty:1}]
  let note=entry('Notes','T',hoardText(lines,()=>500),{hoard:{lines,place:'',text:hoardText(lines,()=>500)}})
  note=setHoard({...note,body:note.body+'\nMine.'},{lines:lines.slice(1)},()=>900)
  assert.equal(note.body,hoardText(lines.slice(1),()=>900)+'\nMine.')
  // Taking a deal back leaves what was written since.
  const later={...note,body:note.body+'\nThe cat saw it.'},undo=undoOf('',[note.id],[{...note,...setHoard(note,{lines},()=>500)}],[note])
  assert.equal(takeBack(undo,[later])[0].change(later).body,hoardText(lines,()=>500)+'\nMine.\nThe cat saw it.')
  assert.equal(hoardOf(setHoard(setHoard(note,{given:'2026-01-01'}),{given:undefined})).given,undefined)
  assert.equal(hoardOf(duplicate(setHoard(note,{given:'2026-01-01'}))).given,undefined)
})

test('copies of a campaign point at their own goods, buyers and shops',()=>{
  const item=entry('Gear','Gull Lantern'),hero=entry('Characters','Mira'),stack={id:item.id,title:item.title,qty:1}
  const camp=entry('Campaign','C','',{stash:{pack:[stack,{id:'equipment/rope',title:'Rope',qty:1}],purse:1,gifts:[{at:'x',to:hero.id,name:'Mira',what:'Rope'}]}})
  const shop=newShop('S',{kind:'market',town:'town',stock:[{...stack,price:5}],rate:100,till:0}),hoard=entry('Notes','H','',{hoard:{place:'',lines:[{...stack,key:'k',kind:'magic'}]}})
  const rows=[camp,item,hero,shop,hoard]
  const {rows:list}=importRows({draft:rows,choices:rows.map(r=>({include:true,title:r.title,kind:r.kind})),existing:new Set(rows.map(r=>r.id)),conflicts:'copy'},[])
  const by=t=>list.find(r=>r.title.startsWith(t))
  const id=by('Gull').id
  assert.notEqual(id,item.id)
  assert.deepEqual(holdingOf(by('C')).pack.map(s=>s.id),[id,'equipment/rope'])
  assert.equal(giftsOf(by('C'))[0].to,by('Mira').id)
  assert.equal(shopOf(by('S')).stock[0].id,id)
  assert.equal(hoardOf(by('H')).lines[0].id,id)
})

test('the totals of the campaign count the stash',()=>{
  const record=entry('Gear','Gull Lantern','',{group:'Wondrous Item',rarity:'Uncommon'})
  const camp=entry('Campaign','C','',{stash:{purse:300,pack:[{id:record.id,title:record.title,qty:2},{id:'loot:r',title:'Ruby',qty:1,worth:700}]}})
  const [total]=gearTotals([camp,record],id=>book.find(x=>x.id===id))
  assert.deepEqual([total.owner,total.items,total.value,total.purse],['Party stash',3,80700,300])
})

test('the tables of shops and treasure are filled and have no doubles',()=>{
  assert.ok(gearTables.length>=shopKinds.length)
  assert.ok(magic.every(isMagic)&&!equipment.some(isMagic))
  assert.equal(pick(chance(),{suits:x=>x.id===lantern.id?1:0}),undefined)
  for(const [title,,text] of gearTables){
    const lines=text.trim().split('\n')
    assert.ok(lines.length>=8,title)
    assert.equal(new Set(lines).size,lines.length,title)
  }
})
