import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {dirname,resolve} from 'node:path'
import {importRows,assignCampaigns} from '../src/app/remap.ts'
import {formFields,viewFields,isLong,setFieldValues,titleValue,bodyValue,tagsValue} from '../src/app/fields.ts'
import {tabs,recordKinds} from '../src/app/tabs.ts'
import {entry} from '../src/core/journal.ts'

const record=(id,kind,extra={})=>({...entry(kind,id),id,...extra})
const keep=draft=>draft.map(r=>({include:true,title:r.title,kind:r.kind}))
const counter=()=>{let n=0;return()=>'new'+n++}

test('import copies rewrite record links, map links and image IDs',()=>{
  const atlas=record('map','Atlas',{fields:{chart:{parent:'npc',shapes:[{link:'npc',pinId:'other'}]}}})
  const npc=record('npc','NPCs',{
    campaignId:'camp', imageId:'pic',
    fields:{relations:[{id:'map'},{id:'gone'}],item:'map',favourites:['map','x']},
    notes:[{text:'n',at:'2026-01-01',pinned:false,imageId:'lost'}],
    history:[record('npc','NPCs',{imageId:'old'})]
  })
  const draft=[atlas,npc]
  const assets=[{id:'pic',blob:1},{id:'old',blob:2},{id:'unused',blob:3}]
  const out=importRows({draft,choices:keep(draft),existing:new Set(['map','npc']),conflicts:'copy'},assets,counter())
  const [map,copy]=out.rows
  assert.deepEqual([map.id,copy.id],['new3','new4'])
  assert.deepEqual(map.fields.chart,{parent:'new4',shapes:[{link:'new4',pinId:'other'}]})
  assert.deepEqual(copy.fields,{relations:[{id:'new3'},{id:'gone'}],item:'new3',favourites:['new3','x']})
  assert.equal(copy.campaignId,'camp')
  assert.equal(copy.imageId,'new0')
  assert.equal(copy.history[0].id,'new4')
  assert.equal(copy.history[0].imageId,'new1')
  // An image that did not come with the import is dropped from the copy.
  assert.equal(copy.notes[0].imageId,undefined)
  assert.deepEqual(out.assets.map(a=>a.id),['new0','new1'])
  assert.deepEqual(draft[1].fields.relations,[{id:'map'},{id:'gone'}])
})

test('skip leaves existing and unchecked entries out, and applies edited titles and types',()=>{
  const draft=[record('a','Notes'),record('b','Notes'),record('c','Notes',{title:'Two\nlines'}),record('d','Notes')]
  const choices=keep(draft)
  choices[1].include=false
  choices[2].title='Twolines'
  choices[3]={include:true,title:'Renamed',kind:'NPCs'}
  const {rows}=importRows({draft,choices,existing:new Set(['a']),conflicts:'skip'},[])
  assert.deepEqual(rows.map(r=>[r.id,r.title,r.kind]),[['c','Two\nlines','Notes'],['d','Renamed','NPCs']])
})

test('imported rows join an imported campaign, else the active one (includes known bug D2)',()=>{
  const own=[record('c1','Campaign',{campaignId:'c1'}),record('c2','Campaign',{campaignId:'c2'}),
    record('x','NPCs',{campaignId:'c2'}),record('y','NPCs')]
  assert.equal(assignCampaigns(own,'active').length,2)
  assert.deepEqual(own.map(r=>r.campaignId),['c1','c2','c2','c1'])
  // D2: a row of another campaign that was not imported moves to the active one.
  const stray=[record('z','NPCs',{campaignId:'campaign-b'})]
  assert.deepEqual(assignCampaigns(stray,'campaign-a'),[])
  assert.equal(stray[0].campaignId,'campaign-a')
})

test('form and view field lists',()=>{
  assert.deepEqual(formFields('NPCs',{Motive:'x',done:true,Race:'r',partyMap:'m',dossier:{},Age:3}),['Species','Occupation','Motive','Age'])
  assert.deepEqual(formFields('Characters',{hero:{}}),['Ability increases','Origin feat'])
  assert.deepEqual(formFields('Lore',{}),[])
  assert.deepEqual(viewFields({Arc:'a',empty:'',lines:1,starred:true,dossier:{},done:false}),[['Arc','a'],['done',false]])
  assert.equal(isLong('x'.repeat(90)),false)
  assert.equal(isLong('x'.repeat(91)),true)
  assert.equal(isLong('a\nb'),true)
})

test('untouched form text keeps its stored value',()=>{
  const values=setFieldValues({a:'1\r\n2',b:4},{a:'1\r\n2',b:4},[['a','1\n2'],['b','5'],['__proto__','p']])
  assert.equal(values.a,'1\r\n2')
  assert.equal(values.b,'5')
  assert.equal(Object.getOwnPropertyDescriptor(values,'__proto__').value,'p')
  assert.equal(titleValue('ab','a\nb'),'a\nb')
  assert.equal(titleValue('  new  ','old'),'new')
  assert.equal(bodyValue('a\nb','a\r\nb'),'a\r\nb')
  const tags=['x','y']
  assert.equal(tagsValue('x, y',tags),tags)
  assert.deepEqual(tagsValue(' x ,, z',tags),['x','z'])
})

test('chapter table order',()=>{
  assert.deepEqual(Object.keys(tabs),['Campaign','Maps','Characters','Sessions','Story','Notes','World','NPCs','Gear','Monsters','Prep','Rules','Vault','Legal'])
  assert.deepEqual(recordKinds.slice(0,8),['Campaign','Arcs','Quests','Scenes','Guide','Atlas','Places','Pins'])
})

test('app modules import one another in one direction only',()=>{
  const done=new Set()
  const visit=(file,path)=>{
    assert.ok(!path.includes(file),'Import cycle: '+[...path,file].join(' > '))
    if(done.has(file))return
    const source=readFileSync(file,'utf8')
    for(const [,type,target] of source.matchAll(/^import (type )?.*from '(\.[^']+)'/gm)){
      const next=resolve(dirname(file),target)
      if(!type&&next.includes('/src/app/'))visit(next,[...path,file])
    }
    done.add(file)
  }
  visit(resolve('src/app.ts'),[])
})
