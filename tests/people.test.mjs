// Making up a person and keeping them. Invented names only.
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {gaps,fillDraft,giveFace,plateOf,save,valuesOf} from '../src/features/people/record.ts'
import {addBond,faceOf,faces,follow,keys,lock,newPerson,ownFace,reroll,rerollBond,rollAll,suits} from '../src/features/people/generate.ts'
import {linkedText} from '../src/features/people/bonds.ts'
import {wordTables} from '../src/features/people/words.ts'
import {nameTables} from '../src/features/people/names.ts'
import {starters} from '../src/features/tables/starter.ts'
import {tableLibrary} from '../src/features/tables/sources.ts'

const seeded=seed=>()=>{seed=seed*16807%2147483647;return (seed-1)/2147483646}
const rows=[entry('NPCs','Oda Brand'),entry('Characters','Mira Vane'),entry('Places','The salt chapel'),entry('Factions','The Tide Court')]
const chance=(seed=7,extra={})=>({library:tableLibrary(extra.rows??[]).library,rows,rng:seeded(seed),recent:new Map(),...extra})
const many=[...Array(60).keys()].map(i=>i*31+3)

test('a new person has every field and two ties',()=>{
  for(const seed of many){
    const d=newPerson(chance(seed))
    for(const k of keys)if(k!=='face')assert.ok(d.values[k].trim(),k)
    assert.equal(d.bonds.length,2)
    assert.ok(!d.bonds.some(b=>b.text.includes('@')))
    assert.doesNotMatch(JSON.stringify(d.values),/\[\[|undefined/)
  }
})
test('every field can be locked, and then nothing moves it',()=>{
  for(const key of keys)for(const seed of many.slice(0,20)){
    const c=chance(seed),d=lock(newPerson(c),key,true),all=rollAll(c,d)
    assert.equal(all.values[key],d.values[key],key)
    for(const other of keys)if(other!==key)assert.equal(reroll(c,d,other).values[key],d.values[key],other+' moved '+key)
  }
  const c=chance(),d=newPerson(c),kept=lock(d,d.bonds[0].key,true),all=rollAll(c,kept)
  assert.equal(all.bonds[0].text,d.bonds[0].text)
  assert.notEqual(all.bonds[1].text,d.bonds[1].text)
  const whole=keys.reduce((x,k)=>lock(x,k,true),d)
  assert.deepEqual(rollAll(c,whole).values,d.values)
})
test('every field can be rolled again, and only what follows from it changes too',()=>{
  const may={species:['name','face'],who:['name','face'],age:['face'],calling:['stats','face']}
  for(const key of keys)for(const seed of many.slice(0,20)){
    const c=chance(seed),d=newPerson(c),next=reroll(c,d,key)
    if(key!=='face'&&key!=='stats')assert.notEqual(next.values[key],d.values[key],key)
    for(const other of keys)if(other!==key&&!(may[key]??[]).includes(other))assert.equal(next.values[other],d.values[other],key+' changed '+other)
    assert.deepEqual(next.bonds,d.bonds)
  }
  const c=chance(),d=newPerson(c),other=rerollBond(c,d,d.bonds[1].key)
  assert.equal(other.bonds[0].text,d.bonds[0].text)
  assert.notEqual(other.bonds[1].text,d.bonds[1].text)
  assert.equal(addBond(c,d).bonds.length,3)
})
test('the portrait fits the species and the pronouns, and is left out when none does',()=>{
  for(const seed of many){
    const d=newPerson(chance(seed)),plate=faceOf(d.values.face)
    if(plate)assert.ok(suits(plate,d),d.values.species+' '+plate.id)
    else assert.ok(!faces.some(p=>suits(p,d)),d.values.species+' could have had a face')
  }
  const c=chance(),d=lock(newPerson(c),'species',true)
  d.values.species='Tiefling'
  assert.equal(follow(c,d,'species').values.face,'')
})
test('a roll gives the table of the DM precedence, and changes nothing in the draft it came from',()=>{
  const own=entry('Tables','Elf name','Zzyx\nZzyy'),c=chance(3,{rows:[own]})
  const d=lock(newPerson(c),'species',true)
  d.values.species='Elf'
  const before=structuredClone(d)
  assert.match(reroll(c,d,'name').values.name,/^Zzy[xy]$/)
  assert.deepEqual(d,before)
})
test('nobody gets the name of somebody who is there already',()=>{
  const own=entry('Tables','Elf name','Oda Brand\nZzyy'),c=chance(3,{library:tableLibrary([own]).library}),d=newPerson(c)
  d.values.species='Elf'
  for(let i=0;i<20;i++)assert.equal(reroll(c,{...d,values:{...d.values,name:''}},'name').values.name,'Zzyy')
})
test('a saved person is an ordinary entry: text where the form looks, ties as links',()=>{
  const c=chance(),d=newPerson(c)
  d.bonds=[{key:'a',role:'Enemy',text:'Blames Oda Brand for a fire.',target:rows[0].id},{key:'b',role:'Related',text:'Has a twin, Hild.'}]
  const r=save(d,rows)
  assert.equal(r.kind,'NPCs')
  assert.equal(r.title,d.values.name)
  assert.deepEqual([r.fields.Species,r.fields.Occupation,r.fields.Motive,r.fields.dossier.Secrets,r.fields.dossier.Status],
    [d.values.species,d.values.calling,d.values.motive,d.values.secret,'Active'])
  assert.equal(r.fields.Relationships,'Blames [[Oda Brand]] for a fire.\nHas a twin, Hild.')
  assert.deepEqual(r.fields.relations,[{role:'Enemy',id:rows[0].id}])
  assert.deepEqual(valuesOf(r),d.values)
  assert.deepEqual(valuesOf(JSON.parse(JSON.stringify(r))),d.values)
  assert.throws(()=>save({...d,values:{...d.values,name:'  '}},rows),/name/)
})
test('a tie follows the words as they were typed',()=>{
  assert.equal(linkedText({text:'Hates Oda Brand.'},rows),'Hates [[Oda Brand]].')
  assert.equal(linkedText({text:'Hates Oda Brandt.'},rows),'Hates Oda Brandt.')
  assert.equal(linkedText({text:'Hates [[Oda Brand]].'},rows),'Hates [[Oda Brand]].')
  assert.equal(linkedText({text:'Pays $& to Oda Brand.'},rows),'Pays $& to [[Oda Brand]].')
})
test('filling the gaps writes only what was missing',()=>{
  const old=entry('NPCs','Oda Brand','Keeps the ferry.',{Race:'Dwarf',Motives:'Peace',Weather:'Fog',Relationships:'Sister of nobody.',dossier:{'Hand written':'yes',Secrets:'She sold the bell.'},relations:[{role:'Ally',id:'x'}]})
  assert.deepEqual(['species','motive','secret','name'].filter(k=>gaps(old).includes(k)),[])
  const c=chance(),d=rollAll(c,fillDraft(old)),r=save(d,[old,...rows])
  assert.equal(r.id,old.id)
  assert.equal(r.body,old.body)
  assert.deepEqual([r.fields.Race,r.fields.Species,r.fields.Motives,r.fields.Motive,r.fields.Weather],['Dwarf',undefined,'Peace',undefined,'Fog'])
  assert.deepEqual([r.fields.dossier['Hand written'],r.fields.dossier.Secrets,r.fields.dossier.Status],['yes','She sold the bell.',undefined])
  assert.ok(r.fields.dossier.Dialogue)
  assert.match(r.fields.Relationships,/^Sister of nobody\./)
  assert.ok(r.fields.relations.some(x=>x.id==='x'))
  assert.equal(r.history?.length,(old.history?.length??0)+1)
  assert.throws(()=>save(d,rows),/deleted/)
})
test('a portrait of the app and a picture of the DM take each other’s place',()=>{
  const r=entry('NPCs','Hild'),a=giveFace(r,faces[0].id),b=giveFace(a,ownFace('pic'))
  assert.deepEqual([plateOf(a),a.imageId],[faces[0].id,undefined])
  assert.deepEqual([plateOf(b),b.imageId],['','pic'])
  assert.equal(valuesOf(b).face,'own:pic')
  assert.deepEqual([plateOf(giveFace(b,'')),giveFace(b,'').imageId],['',undefined])
})
test('the word lists hold no copies and no holes',()=>{
  for(const t of [...wordTables,...nameTables]){
    const lines=(t.body??'').split('\n').filter(l=>l.trim())
    assert.equal(new Set(lines).size,lines.length,t.title)
  }
})
test('a person is made in a few milliseconds in a campaign of 10,000',()=>{
  const big=Array.from({length:10000},(_,i)=>entry(i%2?'NPCs':'Places','Name '+i)),c=chance(5,{rows:[]})
  c.rows=big
  const start=performance.now()
  for(let i=0;i<10;i++)newPerson(c)
  const each=(performance.now()-start)/10
  assert.ok(each<100,each+' ms')
})
