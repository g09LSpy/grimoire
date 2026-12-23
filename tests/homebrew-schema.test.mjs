import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {descriptors,brewTypes,typeOf,conditionNames,xpByCR,challenges} from '../src/homebrew/schema.ts'
import {validate,usable,limits} from '../src/homebrew/validate.ts'
import {samples,linkedTable} from './homebrew-samples.mjs'

const load=k=>JSON.parse(readFileSync(new URL('../src/data/rules/'+k+'.json',import.meta.url)))
const errors=brew=>validate(brew).filter(i=>i.level==='error')
const change=(type,part)=>({...structuredClone(samples[type].brew),...part})

test('every type has one descriptor with sound fields, and a complete sample',()=>{
  assert.equal(brewTypes.length,11)
  assert.deepEqual(Object.keys(samples).sort(),[...brewTypes].sort())
  const walk=(fields,path)=>{
    const keys=fields.map(f=>f.key)
    assert.equal(new Set(keys).size,keys.length,path)
    for(const f of fields){
      const where=path+'.'+f.key
      assert.ok(f.label,where)
      if(f.control==='select')assert.ok(f.options?.length,where)
      if(f.control==='number'||f.control==='scores')assert.ok(f.min<=f.max,where)
      if(f.control==='group'||f.control==='list'){assert.ok(f.fields?.length,where);walk(f.fields,where)}
      if(f.control==='list')assert.ok(f.item,where)
    }
  }
  for(const [type,d] of Object.entries(descriptors)){
    walk(d.fields,type)
    assert.ok(d.fields.every(f=>f.section),type+' sections')
    assert.deepEqual(validate(samples[type].brew),[],type)
    // A sample uses every top-level field of its type, apart from the few that exclude each other.
    const unused=d.fields.map(f=>f.key).filter(k=>!(k in samples[type].brew))
    const allowed={monster:['swarm'],spell:['attack','extra'],item:['group','rarityNote','armor','extra']}[type]??['extra']
    assert.deepEqual(unused.sort(),allowed.sort(),type)
  }
  assert.deepEqual(validate(linkedTable),[])
})
test('rules lists agree with the reference library',()=>{
  assert.deepEqual(load('conditions').map(c=>c.title).sort(),[...conditionNames].sort())
  assert.deepEqual(challenges.filter(c=>!(c in xpByCR)),[])
  // One SRD entry, the Archmage, prints another value than its Challenge Rating gives.
  const odd=load('monsters').filter(m=>{
    const xp=Number(m.body.match(/\*\*CR\*\* [^(]+\((?:XP )?([\d,]+)/)[1].replaceAll(',',''))
    return xp!==xpByCR[m.cr]&&!(m.cr==='0'&&xp===0)
  })
  assert.deepEqual(odd.map(m=>m.title),['Archmage'])
})
test('records map to their type by kind and group',()=>{
  assert.equal(typeOf({kind:'Monsters',fields:{group:'anything'}}),'monster')
  assert.equal(typeOf({kind:'Gear',fields:{group:'Weapon'}}),'item')
  assert.equal(typeOf({kind:'Recipes'}),'recipe')
  assert.equal(typeOf({kind:'Homebrew',fields:{group:'subclasses'}}),'subclass')
  assert.equal(typeOf({kind:'Homebrew',fields:{Type:'Feat'}}),'feat')
  for(const fields of [{group:'rules'},{group:'glossary'},{},{group:'__proto__'}])assert.equal(typeOf({kind:'Homebrew',fields}),undefined)
  assert.equal(typeOf({kind:'NPCs',fields:{group:'spells'}}),undefined)
})
test('unusable values are errors and odd values are warnings',()=>{
  const at=(brew,path)=>validate(brew).filter(i=>i.path===path).map(i=>i.level)
  assert.deepEqual(at(change('monster',{cr:'banana'}),'cr'),['error'])
  assert.deepEqual(at(change('monster',{hp:undefined}),'hp'),['error'])
  assert.deepEqual(at(change('monster',{hp:0}),'hp'),['error','warning'])
  assert.deepEqual(at(change('monster',{hp:90}),'hp'),['warning'])
  assert.deepEqual(at(change('monster',{xp:5}),'xp'),['warning'])
  assert.deepEqual(at(change('monster',{hpFormula:'lots'}),'hpFormula'),['error'])
  assert.deepEqual(at(change('monster',{scores:{STR:10}}),'scores.DEX'),['error'])
  assert.deepEqual(at(change('monster',{size:['Vast']}),'size[0]'),['error'])
  assert.deepEqual(at(change('spell',{level:2.5}),'level'),['error'])
  assert.deepEqual(at(change('spell',{level:0}),'level'),[])
  assert.deepEqual(at(change('spell',{material:undefined}),'material'),['warning'])
  assert.deepEqual(at(change('recipe',{progress:9}),'progress'),['error'])
  assert.deepEqual(at(change('table',{dice:'1d8'}),'rows'),['warning'])
  assert.deepEqual(at(change('table',{dice:undefined}),'dice'),['warning'])
  assert.deepEqual(at(change('class',{resources:[{name:'Tides',values:['1']}]}),'resources[0].values'),['warning'])
  assert.deepEqual(at(change('feat',{future:1}),'future'),['warning'])
  assert.deepEqual(errors(change('monster',{creature:'Clockwork Saint',immunities:['Shadow']})),[],'a DM may invent types')
})
test('validate survives anything and marks what cannot be read',()=>{
  const hostile=[undefined,null,0,'',NaN,[],()=>1,Symbol('x'),{},{schema:1},{schema:'1',type:'monster'},{schema:1,type:'constructor'},
    {schema:1,type:'__proto__'},{schema:1.5,type:'spell'},{schema:0,type:'spell'},{schema:1,type:['monster']},
    {schema:1,type:'monster',traits:{length:9}},{schema:1,type:'monster',traits:[null]},{schema:1,type:'monster',scores:[1]},
    {schema:1,type:'monster',hp:'58'},{schema:1,type:'monster',hp:Infinity},{schema:1,type:'monster',size:'Large'},
    {schema:1,type:'monster',actions:[{name:'x',attack:'big'}]},{schema:1,type:'table',rows:[[]]},
    JSON.parse('{"schema":1,"type":"feat","__proto__":{"x":1}}'),JSON.parse('{"schema":1,"type":"feat","benefits":[{"constructor":1}]}'),
    {schema:1,type:'feat',get text(){throw Error('trap')}},new Proxy({},{ownKeys(){throw Error('trap')}})]
  for(const value of hostile){
    const issues=validate(value)
    assert.ok(issues.some(i=>i.level==='error'&&i.shape))
    assert.equal(usable(value),false)
  }
  assert.match(validate({schema:2,type:'monster'})[0].message,/newer version/)
  // A wrong value is reported even after a flood of lesser problems.
  assert.equal(usable({schema:1,type:'table',rows:[...Array(400).fill({text:''}),{text:5}]}),false)
})
test('validate refuses huge and deep data quickly',()=>{
  const deep={schema:1,type:'feat'}
  let x=deep
  for(let i=0;i<200000;i++)x=x.text={}
  const loop={schema:1,type:'feat'}
  loop.text=loop
  const start=performance.now()
  for(const value of [deep,loop,change('table',{rows:Array(limits.nodes+1).fill({text:'x'})}),change('feat',{text:'x'.repeat(limits.chars+1)}),
    {schema:1,type:'feat',...Object.fromEntries(Array.from({length:limits.nodes+1},(_,i)=>['k'+i,i]))}]){
    const issues=validate(value)
    assert.equal(issues.length,1)
    assert.ok(issues[0].shape)
  }
  assert.ok(performance.now()-start<3000)
})
