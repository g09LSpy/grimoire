import {grounds,painted} from '../src/features/maps/painted.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {workPage,plates,works,licences,portraits,classPortrait,plate,slug,headerFor,emptyFor,forCreature,plateFor,sceneFor,forKind,forItem,gearPlates,shopPlate} from '../src/ui/art.ts'

const tabs=['Campaign','Combat','Maps','Characters','Sessions','Story','Notes','World','NPCs','Gear','Monsters','Prep','Rules','Vault','Legal']
const spec=JSON.parse(fs.readFileSync('docs/design/art.json','utf8'))
const size=p=>fs.statSync('public'+p.file).size

test('every tab has a header plate and the rest fail quietly',()=>{
  for(const tab of tabs)assert.ok(headerFor(tab)?.roles.includes('header'),tab)
  assert.equal(new Set(tabs.map(t=>headerFor(t).id)).size,tabs.length)
  assert.equal(emptyFor('Legal'),undefined)
  assert.equal(headerFor('Nowhere'),undefined)
})
test('plates are bundled, small enough and match the manifest',()=>{
  const files=fs.readdirSync('public/art').filter(f=>f.includes('.'))
  assert.deepEqual(files.sort(),plates.map(p=>p.file.slice(5)).sort())
  for(const p of plates.filter(p=>p.roles.includes('header')))assert.ok(size(p)<=280_000,p.id)
  assert.ok(plates.reduce((n,p)=>n+size(p),0)<18_500_000)
  assert.equal(new Set(plates.map(p=>p.id)).size,plates.length)
  assert.deepEqual(plates.map(p=>p.id).sort(),spec.plates.map(p=>p.id).sort())
})
test('every painted stamp and ground is bundled, small enough and nothing is left over',()=>{
  const names=dir=>fs.readdirSync('public/art/'+dir).sort(),weight=dir=>names(dir).reduce((n,f)=>n+fs.statSync('public/art/'+dir+'/'+f).size,0)
  assert.deepEqual(names('stamps'),painted.flatMap(p=>Array.from({length:p.count},(_,i)=>p.name+'-'+(i+1)+'.webp')).sort())
  assert.deepEqual(names('grounds'),Object.keys(grounds).map(id=>id+'.webp').sort())
  assert.ok(weight('stamps')<9_000_000&&weight('grounds')<4_000_000)
})
test('every picture names its makers, licences, sources and changes',()=>{
  // One release names no artist for one file. The credit says so instead of guessing.
  const maker=name=>name.startsWith('Unknown')?'unknown':name.replace(/^after /,'').split(/,| \(| and /)[0]
  const assets=fs.readFileSync('ASSETS.md','utf8')
  for(const p of plates){
    assert.ok(p.alt&&p.title&&p.artist&&p.date&&p.changes,p.id)
    assert.ok(licences[p.licence],p.id)
    assert.match(p.source,/^https:\/\//,p.id)
    assert.ok(p.parts.length,p.id)
    assert.ok(assets.includes('`'+p.id+'`'),p.id+' is missing from ASSETS.md')
    for(const work of p.parts.map(i=>works[i])){
      assert.ok(work?.title&&work.artist&&work.from&&work.source&&licences[work.licence],p.id)
      assert.ok(assets.includes(work.title)&&assets.includes(maker(work.artist))&&assets.includes(work.path??work.source),p.id+': '+work.title)
      // An adaptation of a ShareAlike work has to stay under ShareAlike.
      if(work.licence.startsWith('CC BY-SA'))assert.match(p.licence,/^CC BY-SA/,p.id)
    }
  }
  for(const [i,work] of works.entries())assert.ok(plates.some(p=>p.parts.includes(i)),work.title+' is credited but unused')
})
test('creatures resolve by id or name, and only to a picture of their kind',()=>{
  const monsters=JSON.parse(fs.readFileSync('src/data/rules/monsters.json','utf8'))
  const known=new Set(monsters.map(m=>slug(m.id)))
  for(const p of plates)for(const name of p.creatures??[])assert.ok(known.has(name),name+' is not an SRD creature')
  assert.equal(slug('monsters/giant-boar'),'giant-boar')
  assert.equal(forCreature('monsters/hydra'),forCreature('Hydra'))
  assert.ok(plateFor('Hydra'))
  assert.equal(forCreature('Home-made Drake','Medium Dragon (Metallic)').types[0],'dragon')
  assert.equal(forCreature('Gelatinous Cube','Large Ooze'),undefined)
  assert.equal(plateFor('Gelatinous Cube'),undefined)
  assert.ok(monsters.filter(m=>forCreature(m.id)).length>=234)
})
test('every creature type has one painting of its own mood',()=>{
  for(const type of ['aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead']){
    const p=forKind(type)
    assert.deepEqual(p?.kinds,[type]); assert.deepEqual(p.roles,['kind']); assert.equal(p.creatures,undefined)
    assert.ok(size(p)<=80_000&&p.height>p.width&&p.width>=560,p.id)
    assert.equal(forKind(type.toUpperCase()),p)
  }
  assert.equal(new Set(plates.filter(p=>p.kinds)).size,14)
  assert.equal(forKind('Huge Dragon (Chromatic)').id,'kind-dragon')
  assert.equal(forKind('Swarm of Tiny Beasts').id,'kind-beast')
  assert.equal(forKind('Medium vehicle'),undefined)
  assert.equal(forKind(''),undefined)
})
test('portraits put the best match first and a class has its own',()=>{
  assert.ok(portraits('elf ranger')[0].people.includes('ranger'))
  assert.equal(portraits().length,plates.filter(p=>p.people).length)
  assert.equal(classPortrait('Wizard 5').id,'portrait-wizard')
  assert.equal(classPortrait('Lamplighter'),undefined)
})
test('every portrait says who could have sat for it',()=>{
  const trades=['craft','inn','market','farm','water','road','court','temple','guard','scholar','underworld','wild'],
    species=['human','elf','dwarf','halfling','gnome','orc','goliath','tiefling','dragonborn','goblin'],
    sitters=plates.filter(p=>p.roles.includes('portrait'))
  assert.equal(sitters.length,plates.filter(p=>p.sitter).length)
  for(const {id,sitter:s,people} of sitters){
    assert.ok(s&&people?.length,id)
    assert.ok(['she','he','any'].includes(s.who)&&['young','grown','old'].includes(s.age),id)
    assert.ok(s.species.length&&s.species.every(x=>species.includes(x)),id)
    assert.ok(s.trades.length&&s.trades.every(x=>trades.includes(x)),id)
    if('child' in s)assert.ok(s.child===true&&s.age==='young',id)
  }
  const count=pick=>sitters.filter(p=>!p.sitter.child&&pick(p.sitter)).length
  for(const kind of ['dwarf','orc','elf','halfling','dragonborn','goblin'])assert.ok(count(s=>s.species.includes(kind))>=2,kind)
  // One goliath, one gnome and no tiefling: the page says so when nobody suits.
  assert.ok(count(s=>s.species.includes('goliath')))
  for(const trade of trades)for(const who of ['she','he'])assert.ok(count(s=>s.who===who&&s.trades.includes(trade))>=2,who+' '+trade)
  assert.ok(count(s=>s.who==='she')>=35&&count(s=>s.age==='old')>=8)
})
test('portraits stay small and share one shape',()=>{
  for(const p of plates.filter(p=>p.roles[0]==='portrait'))assert.ok(p.width<=480&&Math.abs(p.height-p.width*1.25)<1.5&&size(p)<=38_000,p.id)
})
const gear='sword dagger axe mace polearm bow crossbow firearm ammunition armor shield helm cloak boots gloves belt hat ring amulet gem staff wand rod scroll book potion bottle bag chest lamp rope tool instrument orb figurine mirror carpet mount vehicle ship food holy coins art'.split(' ')
test('items resolve by id or name, and only to a picture that shows them',()=>{
  const known=new Set(['equipment','magic-items'].flatMap(f=>JSON.parse(fs.readFileSync(`src/data/rules/${f}.json`,'utf8'))).map(i=>slug(i.id)))
  const named=plates.flatMap(p=>p.items??[])
  for(const name of named)assert.ok(known.has(name),name+' is not an SRD item')
  assert.equal(new Set(named).size,named.length,'an item has two pictures')
  assert.ok(named.length>=180)
  assert.equal(forItem('magic-items/flame-tongue').id,'item-flame-tongue')
  assert.equal(forItem('Flame Tongue'),forItem('magic-items/flame-tongue'))
  assert.equal(forItem('equipment/potion-of-healing'),forItem('magic-items/potions-of-healing'))
  assert.equal(forItem('equipment/tent'),undefined)
})
test('every kind of gear has stand-ins and a symbol of its own',()=>{
  const symbols=fs.readFileSync('src/assets/icons.svg','utf8'), wanted=fs.readFileSync('docs/design/WANTED.md','utf8')
  for(const kind of gear){
    assert.ok(gearPlates(kind).length||wanted.includes('`'+kind+'`'),kind+' has no picture and is not listed as wanted')
    assert.ok(gearPlates(kind).every(p=>p.gear.includes(kind)),kind)
    assert.equal(symbols.split(`id="gear-${kind}"`).length,2,kind)
  }
  for(const p of plates)for(const kind of p.gear??[])assert.ok(gear.includes(kind),p.id+': '+kind)
  assert.deepEqual(gearPlates('nonsense'),[])
})
test('item pictures are small, upright and have a use',()=>{
  const pictures=plates.filter(p=>p.roles.includes('item'))
  assert.ok(pictures.length>=200)
  for(const p of pictures)assert.ok((p.items?.length||p.gear?.length)&&p.width<=480&&Math.abs(p.height-p.width*1.25)<=2&&size(p)<=25_000,p.id)
})
test('shops have a painting of their own trade',()=>{
  for(const kind of ['smithy','general','alchemist','arcane','temple','jeweller','stable','market','tavern'])assert.ok(shopPlate(kind)?.shops.includes(kind),kind)
  assert.equal(shopPlate('tailor'),undefined)
})
test('scenes are found by their words',()=>{
  assert.ok(sceneFor('Storm off the coast'))
  assert.equal(sceneFor('The old forests'),sceneFor('forest'))
  assert.equal(sceneFor('Nothing in particular'),undefined)
})

test('credits link to a page and never to a download',()=>{
  for(const {source} of [...plates,...works])assert.doesNotMatch(workPage(source),/\.(?:tar|zip|bz2|gz|xz|7z)[^/]*$/i)
  assert.equal(workPage('https://x.org/files/game-1.2/game-1.2.tar.bz2'),'https://x.org/files/game-1.2/')
  assert.equal(workPage('https://x.org/art/12'),'https://x.org/art/12')
})
