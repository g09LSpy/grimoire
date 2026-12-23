import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {doneMessage} from '../src/features/library/actions.ts'
import {countText,filterItems,inOrder,pictureOf,resultsView} from '../src/features/library/browse.ts'
import {custom,hydrate,subclassesOf} from '../src/features/library/data.ts'
import {pageOf,sheetOf} from '../src/features/library/pages.ts'
import {copper,price} from '../src/features/library/ui.ts'
import {challenges} from '../src/homebrew/schema.ts'
import {savedPortrait} from '../src/ui/picture.ts'

const load=k=>JSON.parse(readFileSync(new URL('../src/data/rules/'+k+'.json',import.meta.url))).map(hydrate)
const kinds={monsters:'monster',equipment:'item','magic-items':'item',spells:'rule',conditions:'rule',rules:'rule',glossary:'rule',classes:'rule',
  species:'rule',backgrounds:'rule',feats:'rule',tables:'rule'}
const page=(kind,x)=>pageOf(kind,sheetOf(x),{})
const words=text=>text.replace(/<[^>]+>/g,' ').replace(/&#?\w+;/g,' ').toLowerCase().match(/[a-z0-9]+/g)??[]

test('every SRD entry has a page, and no word of its text is lost',()=>{
  // The ability table and the price line replace these labels. Their values are still checked.
  const own=new Set(['modifier','saving','throw','cost','weight','ac'])
  const lost=[]
  for(const [category,kind] of Object.entries(kinds))for(const x of load(category)){
    const html=page(kind,x),shown=new Set(words(html))
    assert.ok(!/undefined|\[object|NaN/.test(html),x.id)
    const missing=[...new Set(words(x.body))].filter(w=>!shown.has(w)&&!own.has(w))
    // The source prints +2 beside its Wisdom of 13. The page works the modifier out.
    if(missing.length&&x.id!=='monsters/ancient-white-dragon')lost.push(x.id+': '+missing.slice(0,5))
  }
  assert.deepEqual(lost,[])
  for(const x of subclassesOf(load('classes')))assert.ok(page('rule',x).includes('<section>'),x.id)
})

test('no labelled fact stands on a page twice',()=>{
  const twice=[]
  for(const [category,kind] of Object.entries(kinds))for(const x of load(category)){
    const labels=[...page(kind,x).matchAll(/<dt[^>]*>([^<]+)<\/dt>/g)].map(m=>m[1].toLowerCase())
    if(new Set(labels).size!==labels.length)twice.push(x.id+': '+labels)
  }
  assert.deepEqual(twice,[])
})

test('all 234 painted creatures show in the list, the others a symbol of their type',()=>{
  const all=load('monsters')
  assert.equal(all.filter(pictureOf).length,234)
  const shelf={monster:true,gear:false,favourites:[],used:[],picture:()=>undefined}
  const plain=all.filter(x=>!pictureOf(x)).slice(0,5)
  const html=resultsView(shelf,'',plain,0)
  assert.equal(html.match(/#type-/g).length,plain.length)
  assert.doesNotMatch(html,/<img/)
  assert.equal(pictureOf(all.find(x=>x.id==='monsters/kobold-warrior')),undefined)
  const copy={...all.find(pictureOf),id:'u1',custom:true,title:'Another name',derivedFrom:all.find(pictureOf).id}
  assert.equal(pictureOf(copy),pictureOf(all.find(pictureOf)))
})

test('challenge ratings are sorted as numbers',()=>{
  const ratings=[...new Set(load('monsters').map(x=>x.cr))]
  const sorted=inOrder(ratings,challenges)
  assert.deepEqual(sorted.slice(0,6),['0','1/8','1/4','1/2','1','2'])
  assert.equal(sorted.at(-1),'30')
  assert.deepEqual(inOrder(['10','odd','9'],challenges),['9','10','odd'])
})

test('prices are read and written as coins',()=>{
  assert.deepEqual(['2 gp 5 sp','250','1,000 gp','1.5gp','0','0 cp'].map(copper),[250,250,100000,150,0,0])
  for(const wrong of ['','five','2 gp and more','-3','2 zp'])assert.ok(Number.isNaN(copper(wrong)),wrong)
  for(const cp of [0,1,10,250,1234,100000])assert.equal(copper(price(cp)),cp)
  assert.equal(price(undefined),'')
})

test('homebrew is filtered by its status',()=>{
  const canon=custom({...entry('Monsters','Reedback'),tags:['Canon']}),idea=custom(entry('Monsters','Mudmaw'))
  const titles=status=>filterItems([canon,idea],{section:'',query:'',filters:{status}},[],[]).map(x=>x.title)
  assert.deepEqual(titles('Canon'),['Reedback'])
  assert.deepEqual(titles(''),['Reedback','Mudmaw'])
})

test('giving, buying and adding say what happened',()=>{
  const hero=entry('Characters','Mira','',{purse:275}),fight=entry('Prep','Ambush'),club={id:'club',title:'Club',group:'Simple Melee Weapons',body:'',price:10}
  const form={val:name=>name==='qty'?'2':''},shelf={find:()=>club,items:[club]}
  assert.equal(doneMessage(shelf,'give','club',form,[hero]),'2 × Club given to Mira')
  assert.equal(doneMessage(shelf,'buy','club',form,[hero]),'Mira: 2 × Club bought. 2 gp 7 sp 5 cp left')
  assert.equal(doneMessage(shelf,'add','club',form,[fight]),'Club added to Ambush')
})

test('the count names one entry, a few, and a part of many',()=>{
  assert.deepEqual([countText(0,0),countText(1,0),countText(7,0),countText(331,50)],['No matches','1 entry','7 entries','51–100 of 331'])
})

test('only a stored JPEG counts as a portrait',()=>{
  assert.ok(savedPortrait('data:image/jpeg;base64,/9j/4AAQ'))
  for(const bad of [undefined,7,'https://example.com/a.jpg','data:image/svg+xml;base64,AAAA','data:image/jpeg;base64,AA" onerror="x'])
    assert.equal(savedPortrait(bad),undefined)
})
