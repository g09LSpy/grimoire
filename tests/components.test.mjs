import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as ui from '../src/ui/components.ts'
import {plates} from '../src/ui/art.ts'

const bad='<img src=x onerror=1>"\''
const safe=html=>{
  assert.ok(!html.includes('<img src=x'),html)
  assert.ok(!html.includes('undefined'),html)
  assert.ok(html.includes('&lt;img src=x'),html)
}
const print={...plates[0],alt:bad,title:bad,artist:bad,date:bad}
const scores=Object.fromEntries(ui.abilities.map(k=>[k,{score:10}]))

test('every component escapes what it is given',()=>{
  safe(ui.pageHeader({title:bad,eyebrow:bad,lede:bad,plate:print}))
  safe(ui.plateFigure(print))
  safe(ui.sectionHead(bad,bad))
  safe(ui.listRow({title:bad,about:bad,figure:bad,figureLabel:bad,figureTitle:bad,glyph:bad,attrs:{'data-id':bad}}))
  safe(ui.listRow({title:bad,picture:bad,badge:bad}))
  safe(ui.statLine([[bad,bad,bad]]))
  safe(ui.factList([[bad,bad]]))
  safe(ui.statBlock({name:bad,kind:bad,ac:bad,hp:bad,speed:bad,abilities:scores,facts:[[bad,bad]],sections:[{title:bad,lead:bad,passages:[{name:bad,text:bad}]}],source:bad}))
  safe(ui.itemCard({name:bad,kind:bad,price:bad,weight:bad,attunement:bad,facts:[[bad,bad]],text:bad}))
  safe(ui.entryPage({name:bad,eyebrow:bad,kind:bad,price:bad,weight:bad,stats:[[bad,bad]],source:bad}))
  safe(ui.dropCap(bad))
  safe(ui.waxSeal('G',bad))
  safe(ui.emptyState({title:bad,text:bad,plate:print}))
  safe(ui.tabs([{id:bad,label:bad}],bad,bad))
  safe(ui.pills(bad,[[bad,bad]],bad,bad))
  safe(ui.filterBar({placeholder:bad,query:bad,count:bad,choices:[{name:bad,label:bad,options:[[bad,bad]],value:bad}]}))
  safe(ui.topBar([{id:bad,label:bad,icon:bad}],bad))
  safe(ui.dock([{id:bad,label:bad,icon:bad}],bad,[bad]))
})
test('ability table prints modifiers and marks proficient saves',()=>{
  assert.equal(ui.modifier(1),-5)
  assert.equal(ui.modifier(20),5)
  assert.equal(ui.signed(-2),'−2')
  assert.equal(ui.signed(0),'+0')
  const html=ui.abilityTable({...scores,Str:{score:7},Con:{score:20,save:8}})
  assert.match(html,/<td>−2<\/td>/)
  assert.equal(html.match(/proficient/g).length,1)
  assert.match(html,/class="proficient">\+8/)
})
test('missing art and empty values leave nothing behind',()=>{
  assert.equal(ui.plateFigure(undefined),'')
  assert.doesNotMatch(ui.pageHeader({title:'Notes'}),/class="plate"|credit/)
  assert.doesNotMatch(ui.emptyState({title:'None',text:'Yet'}),/figure|credit/)
  assert.doesNotMatch(ui.statLine([['AC',15],['Initiative',undefined]]),/Initiative/)
  assert.match(ui.statLine([['Bonus',0]]),/<dd>0<\/dd>/)
  assert.equal(ui.factList([['Skills','']]),'')
})
test('state reaches assistive technology',()=>{
  assert.match(ui.listRow({title:'Hydra',current:true}),/aria-current="true"/)
  assert.doesNotMatch(ui.listRow({title:'Hydra'}),/aria-current/)
  const filters=ui.filterBar({placeholder:'Search',choices:[{name:'cr',label:'CR',options:[['','Any'],['8','8']],value:'8'}]})
  assert.match(filters,/Filters \(1\)/)
  assert.match(filters,/value="8" selected/)
  assert.match(ui.pageHeader({title:'Notes',plate:plates[0]}),/alt=""/)
})
test('icons used by name exist in the sprite',()=>{
  const sprite=fs.readFileSync('src/assets/icons.svg','utf8')
  const types=['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead']
  for(const id of ['search','filter','menu','back',...types.map(t=>'type-'+t)])assert.ok(sprite.includes(`id="${id}"`),id)
})
