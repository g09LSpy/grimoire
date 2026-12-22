import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {recordChanges} from '../src/features/library/actions.ts'
import {filterItems} from '../src/features/library/browse.ts'
import {formProblem,formRecord} from '../src/features/library/form.ts'
import {magicEstimate,newRecipe} from '../src/features/library/recipes.ts'
import {favouritesOf,recentFoes} from '../src/features/library/shelf.ts'

const item=(id,title,more={})=>({id,title,body:'',group:'',...more})

test('filters search text, source and fields, and order recently used creatures',()=>{
  const all=[
    item('monsters/a','Aboleth',{cr:'10',body:'Cold damage. Multiattack'}),
    item('u1','Brine',{cr:'2',custom:true}),
    item('monsters/c','Cat',{cr:'0'})
  ]
  const titles=(filters,extra={})=>filterItems(all,{section:'',query:'',filters,...extra},['u1'],['monsters/c','monsters/a'])
    .map(x=>x.title)
  assert.deepEqual(titles({},{query:' ABO '}),['Aboleth'])
  assert.deepEqual(titles({source:'Homebrew'}),['Brine'])
  assert.deepEqual(titles({source:'SRD 5.2.1'}),['Aboleth','Cat'])
  assert.deepEqual(titles({source:'Favourites'}),['Brine'])
  assert.deepEqual(titles({source:'Recently used'}),['Cat','Aboleth'])
  assert.deepEqual(titles({cr:'2'}),['Brine'])
  assert.deepEqual(titles({damage:'Cold',ability:'Multiattack'}),['Aboleth'])
  assert.deepEqual(titles({},{section:'monsters'}),['Aboleth','Cat'])
})

test('recipe estimates follow price first, then rarity',()=>{
  const rules=[item('rules/crafting-magic-items','Crafting',{body:'| Rarity | Time | Cost |\n| Rare | 50 Days | 2,000 GP |'})]
  const ring=item('magic-items/ring','Ring',{rarity:'Rare'})
  assert.deepEqual(magicEstimate(ring,rules),{days:50,cost:200000})
  assert.equal(magicEstimate({...ring,group:'Scroll'},rules),null)
  assert.equal(magicEstimate({...ring,rarity:'Legendary'},rules),null)
  assert.deepEqual(newRecipe(item('equipment/x','X',{price:5000}),rules).fields.days,5)
  assert.equal(newRecipe(ring,rules).fields.item,'magic-items/ring')
  assert.match(newRecipe(item('u','Own'),rules).note,/DM-defined/)
})

test('the form validates and writes numbers, keeping unknown fields on edit',()=>{
  const values={title:' Whistle ',body:'Loud',price:'5',weight:'1 lb.',charges:''}
  const val=name=>values[name]??''
  const shelf={tab:'Gear',kind:'Gear'}
  const made=formRecord(shelf,{recipe:false,copy:true,x:item('equipment/whistle','Whistle'),fields:item('','')},val)
  assert.equal(made.title,'Whistle')
  assert.equal(made.fields.price,5)
  assert.equal(made.fields.charges,'')
  assert.equal(made.fields.derivedFrom,'equipment/whistle')
  const original=entry('Gear','Old','',{extra:'keep'})
  const edited=formRecord(shelf,{recipe:false,copy:false,original,fields:item('','')},val)
  assert.equal(edited.id,original.id)
  assert.equal(edited.fields.extra,'keep')
  assert.equal(formProblem(false,()=>''),'Enter a name.')
  assert.equal(formProblem(true,name=>({title:'a',days:'2',progress:'3'})[name]),'Check total days and progress.')
})

test('inventory and encounter buttons return the records to save',()=>{
  const hero=entry('Characters','Mira','',{purse:10,pack:[{id:'gone',title:'Lost',qty:1}]})
  const other=entry('Characters','Edric')
  const prep=entry('Prep','Ambush')
  const club=item('equipment/club','Club')
  const recipe=item('r','Recipe',{item:club.id,days:3,progress:1})
  const stored=entry('Recipes','Recipe','',{item:club.id})
  stored.id='r'
  const rows=[hero,other,prep,stored]
  const shelf={row:id=>rows.find(r=>r.id===id),find:id=>[club,recipe].find(x=>x.id===id),
    favourites:['a'],campaign:entry('Campaign','C')}
  const form=(values,answer='5',ok=true)=>({val:n=>values[n]??'',confirm:()=>ok,prompt:()=>answer})
  const run=(op,id,values={},answer,ok)=>recordChanges(shelf,op,id,form(values,answer,ok))
  assert.deepEqual(run('star','a')[0].fields.favourites,[])
  assert.equal(run('add',club.id,{prep:prep.id})[0].fields.foes.length,1)
  assert.equal(run('add',club.id)[0].title,'Club encounter')
  assert.equal(run('finish','r',{hero:hero.id},'',false),undefined)
  assert.equal(run('finish','r',{hero:hero.id})[1].fields.finished,hero.id)
  assert.equal(run('fund','',{owner:hero.id,funds:'7'})[0].fields.purse,7)
  assert.throws(()=>run('fund','',{owner:hero.id,funds:'-1'}),/whole copper/)
  assert.equal(run('buy',club.id,{hero:hero.id,qty:'2',amount:'3'})[0].fields.purse,4)
  assert.throws(()=>run('buy',club.id,{hero:hero.id,qty:'1'}),/valid price/)
  assert.equal(run('sell','gone',{owner:hero.id})[0].fields.purse,15)
  assert.equal(run('sell','gone',{owner:hero.id},null),undefined)
  assert.equal(run('move','gone',{owner:hero.id,other:other.id})[1].fields.pack[0].title,'Lost')
})

test('favourites and recent creatures are read defensively',()=>{
  assert.deepEqual(favouritesOf(undefined),[])
  const old={...entry('Prep','a','',{foes:[{id:'x'}]}),updatedAt:'2025'}
  const fresh={...entry('Prep','b','',{foes:[{id:'y'}]}),updatedAt:'2026'}
  assert.deepEqual(recentFoes([old,fresh,entry('Prep','c')]),['y','x'])
})
