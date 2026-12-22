// Make tests/fixtures with the real code of every released version. All campaign data here is invented.
// Usage: node scripts/fixtures.mjs [empty work folder outside the repository]
// Read one with: zcat tests/fixtures/v0.7.0.json.gz
// Needs the release tags. The output is deterministic, so a second run must leave git clean.
import fs from 'node:fs'
import os from 'node:os'
import {gzipSync} from 'node:zlib'
import {join,dirname} from 'node:path'
import {execFileSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {dump,digest} from '../tests/fixtures/codec.mjs'

const self=fileURLToPath(import.meta.url)
const root=dirname(dirname(self))
const out=join(root,'tests/fixtures')
const split='\n⟡GRIMOIRE⟡'
const png='iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAMAAABFaP0WAAAAA1BMVEWqMyJSnsG4AAAAC0lEQVQI12NgAAEAAAYAAWb0yWwAAAAASUVORK5CYII='
const bluePng='iVBORw0KGgoAAAANSUhEUgAAAAMAAAACCAMAAACqqpYoAAAAA1BMVEUiVaptfEyzAAAAC0lEQVQI12NggAAAAAgAAS8g3TEAAAAASUVORK5CYII='
const jpeg='/9j/4AAQSkZJRgABAQAAAAAAAAD/2wBDAFA3PEY8MlBGQUZaVVBfeMiCeG5uePWvuZHI//////////////////////////////////////////'+
  '//////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AF//Z'
const webp='UklGRjgAAABXRUJQVlA4ICwAAACwAQCdASoCAAIAAgA0JaACdLoABDAAAP7uCmf7FnLYF4//kGPJT0NZrgAAAA=='

// Rows as the original workbench stores them: kind, tag, title, text with an optional sheet.
const legacyRows=[
  ['Guide','Canon','How we play','Rule of cool. [[Gull Rock]]'],
  ['Sessions','Player knowledge','Session 1','The ferry sank.\n\n“Åska” swam ashore.'+split+JSON.stringify({Date:'2026-01-10','Actual decisions':'Saved the ferryman'})],
  ['Characters','Canon','Bram Oakhand','Son of a cooper'+split+JSON.stringify({
    Race:'Dwarf','Class and levels':'Fighter 4',Level:'4',STR:'16','Max HP':'38','Current HP':'21',AC:'17',Athletics:'Proficient',
    image:'data:image/jpeg;base64,'+jpeg,custom:[1,'α',null]})],
  ['NPCs','DM secret','Mother Teal','Knows the way below.'+split+JSON.stringify({Role:'Smuggler'})],
  ['Places','Canon','Gull Rock','@pin 25 50\nA lighthouse without a light.'+split+JSON.stringify({map:'World'})],
  ['Gear','Mystery','Tide lantern','Burns under water.'+split+JSON.stringify({Owner:'Bram',Weight:'1.5',Quantity:'2',Value:'1',Rarity:'Rare'})],
  ['Notes','Discarded','','Untitled, and ends with a literal marker'+split+'not json'],
  ['Story','Future','The drowned bell','It rings at [[Gull Rock]].'],
  ['Prep','Proposal','Print the bell','PLA'+split+JSON.stringify({'Filament g':'50','Cost per kg':'24'})],
  ['Monsters','Preference','Brine hound','AC 13, HP 22'],
  ['Atlas','Canon','World',JSON.stringify({cols:32,rows:20,image:'data:image/png;base64,'+png,
    lines:[['Pin',[[64,128]],'Gull Rock',64],['River',[[0,0],[10.5,20],[90,64]],'',32]]})],
  ['Atlas','DM secret','Under the light',JSON.stringify({parent:'World',cols:28,rows:20,lines:[['Room',[[64,64],[320,256]],'Cistern']]})]
]
const journals={
  'journal-array':()=>JSON.stringify(legacyRows),
  'journal-export':()=>JSON.stringify({grimoire:1,data:legacyRows},null,2),
  'journal-host':()=>JSON.stringify({base:'rev-6',rev:'rev-7',data:legacyRows}),
  'journal-bom':()=>'\uFEFF'+JSON.stringify({grimoire:1,data:legacyRows.slice(0,3)})
}

const hero=tag=>({
  type:'PC',player:'Player one',levels:['Rogue','Rogue','Wizard'],species:'Halfling',background:'Criminal',subclass:'Thief',
  scores:[8,15,12,14,10,13],bonus:[0,2,0,1,0,0],armor:'Leather',shield:false,weapon:'Dagger',weaponAbility:'DEX',casting:'INT',
  equipment:'Rope, chalk',mastery:'Nick',languages:'Common, Halfling',conditions:'',resources:'',features:'Sneak Attack',current:'14',
  secrets:'Owes the harbour master',hooks:'A stolen chart',beats:'',proficient:['Stealth','Acrobatics'],expertise:['Stealth'],
  feats:['Alert'],spells:['Mage Hand'],history:['4d6dl1 · total 72 · attempt 1'],overrides:{ac:15},rolls:[0],
  brew:[{title:'Salt Step',body:'Move through water.'}],method:'Standard array',
  ...(tag==='v0.3.0'?{}:{portrait:'data:image/jpeg;base64,'+jpeg,temporary:'3',movement:'',hitDice:'',progress:'',attuned:'',
    defenses:'',goals:'Buy back the ship',relationships:''})
})

/** Runs in its own process: the clock and IDs are fixed, and every write goes through the old modules. */
async function make(tag,dir){
  const load=p=>import(pathToFileURL(join(dir,p)).href)
  const NativeDate=Date
  let now=NativeDate.parse('2026-03-01T10:00:00Z'),ids=0
  globalThis.Date=class extends NativeDate{
    constructor(...args){super(...(args.length?args:[now+=1000]))}
    static now(){return now+=1000}
  }
  globalThis.crypto.randomUUID=()=>'f1c70000-0000-4000-8000-'+String(++ids).padStart(12,'0')
  await import('fake-indexeddb/auto')
  const vault=await load('src/sync/vault.ts')
  const {entry,revise,splitNotes}=await load('src/core/journal.ts')
  const {migrate}=await load('src/core/migrate.ts')
  const {exportPack,importPack}=await load('src/packs/pack.ts')
  const app=fs.readFileSync(join(dir,'src/app.ts'),'utf8')
  const tabs=/^const tabs[^=]*=\s*(\{[\s\S]*?^\})/m.exec(app)[1]
  const kinds=[...new Set(Object.values(Function('return '+tabs)()).flatMap(t=>t.slice(1)))]
  const maps=fs.existsSync(join(dir,'src/features/maps/model.ts'))?await load('src/features/maps/model.ts'):undefined
  const heroes=fs.existsSync(join(dir,'src/features/characters/engine.ts'))
  const campaigns=fs.existsSync(join(dir,'src/core/scope.ts'))
  const blob=(data,type)=>new Blob([Buffer.from(data,'base64')],{type})
  const note=(text,extra={})=>({text,at:new Date().toISOString(),pinned:false,...extra})

  const states=[]
  let v=await vault.readVault()
  async function save(records,assets){
    v={records,assets,version:await vault.writeVault({records,assets,version:v.version})}
    v=await vault.readVault()
    states.push({snapshot:'snapshot:'+v.version,records:v.records.length,assets:v.assets.length,digest:await digest(v)})
  }
  const edit=(title,patch)=>v.records.map(r=>r.title===title?revise(r,typeof patch==='function'?patch(r):patch):r)

  // 1. The first run: a campaign, an imported workbench journal and pasted notes.
  const raw=journals['journal-host']()
  const old=await migrate(raw,vault.backupRaw)
  const pasted='Session 2: Low tide\nThey found [[Mother Teal]].\n\nNPC: The ferryman\nOwes a debt.'
  await vault.backupRaw(pasted)
  const campaign=entry('Campaign','The Drowned Bell','A coast of wrecks',{Arc:'Low tide',Location:'Gull Rock'})
  await save([campaign,...old.records,...splitNotes(pasted)],old.assets)

  // 2. One record of every kind this version offers, with notes, tags and pictures.
  const rows=kinds.filter(k=>k!=='Campaign').map(kind=>{
    const row=entry(kind,'Sample '+kind,'About **'+kind+'** & [[Gull Rock]]\n- [ ] <check>',{detail:kind+' field',count:3})
    row.tags.push('invented',kind.toLowerCase())
    row.notes.push(note('Private note on '+kind,{pinned:true}))
    return row
  })
  const sample=kind=>rows.find(r=>r.title==='Sample '+kind)
  const assets=[{id:'asset-token',blob:blob(png,'image/png')},{id:'asset-sketch',blob:blob(webp,'image/webp')},
    {id:'asset-orphan',blob:blob(jpeg,'image/jpeg')}]
  sample('NPCs').imageId='asset-token'
  sample('Notes').notes.push(note('A picture in a note',{imageId:'asset-sketch'}))
  sample('Monsters').fields={type:'Beast',cr:'1/2',ac:13,hp:22,xp:100,initiative:2}
  sample('Homebrew').fields={group:'spells',level:2,school:'Evocation'}
  if(heroes)sample('Characters').fields={hero:hero(tag)}
  if(maps){
    const chart=maps.blank('City')
    chart.shapes.push({id:'s1',kind:'house',points:[[4,5],[6,7]],label:'Harbour office',dm:true},
      {id:'s2',kind:'pin',points:[[3,3]],pinId:sample('Pins').id,note:'Secret door',link:sample('Places').id},
      {id:'s3',kind:'custom',points:[[8,8]],image:'data:image/png;base64,'+png,size:2,angle:45,color:'#aa3322'})
    if(maps.MAP_VERSION)Object.assign(chart,{sheets:[{id:'l1',name:'Ground',opacity:.5}],weather:'None',frame:'None',floors:[0,1],floor:1})
    sample('Atlas').fields={chart}
    maps.chartOf(sample('Atlas'),[])
  }
  if(campaigns){
    sample('Gear').fields={group:'Wondrous item',rarity:'Rare',price:5000,weight:'2 lb',derivedFrom:'magic-items/lantern-of-revealing'}
    sample('Recipes').fields={item:sample('Gear').id,days:5,cost:2500,progress:2}
    Object.assign(sample('Characters').fields,{purse:1250,pack:[{id:sample('Gear').id,title:'Sample Gear',qty:2},{id:'equipment/rope',title:'Rope',qty:1}]})
    sample('Prep').fields={foes:[{id:sample('Monsters').id,name:'Sample Monsters',hp:22,xp:100,count:3,actions:'Bite'}],
      fight:{party:'3, 4',round:2,units:[{key:'a',name:'Bram',hp:21,temp:0,initiative:14,conditions:'Prone'}]},
      dossier:{Outcome:'Fled',Terrain:'Wet stone'},starred:true}
    sample('Quests').fields={relations:[{role:'Parent',id:sample('Arcs').id},{role:'Prerequisite',id:sample('Clues').id}],spotlight:true,
      citations:[{id:'rules/actions',title:'Actions'}],dossier:{Reward:'A favour'}}
    sample('Tables').fields={dossier:{Purpose:'Names'},seed:7}
  }
  await save([...v.records,...rows],[...v.assets,...assets])

  // 3. Edits, a changed picture, more revisions than one, and a task that is ticked.
  await save(edit('Sample NPCs',r=>({body:'Turned coat',imageId:'asset-new',notes:[...r.notes,note('Lies about the bell')]})),
    [...v.assets,{id:'asset-new',blob:blob(bluePng,'image/png')}])
  for(const [i,body] of ['Draft','Second draft','Final'].entries())await save(edit('Sample Quests',r=>({body,fields:{...r.fields,done:i===2}})),v.assets)

  // 4. Deleting entries leaves the picture behind, as the app does.
  await save(v.records.filter(r=>!['Sample Monsters','The ferryman'].includes(r.title)),v.assets)

  if(campaigns){
    // 5. A second campaign through the version's own merge. This gives every record a campaignId.
    const {merge}=await load('src/core/scope.ts')
    const second=entry('Campaign','Ashes of Venn','',{favourites:['monsters/wolf',sample('Homebrew').id]})
    let next=merge(v,campaign.id,[...v.records,second],[])
    await save(next.records,next.assets)
    const spy=entry('NPCs','Sample NPCs','The same name in another campaign')
    next=merge(v,second.id,[second,{...spy,imageId:'asset-venn'}],[{id:'asset-venn',blob:blob(png,'image/png')}])
    await save(next.records,next.assets)
    // An older version may still add a record without a campaign.
    await save([...v.records,entry('Notes','Left unscoped','Belongs to the first campaign')],v.assets)
  }
  // 6. A careless deletion that is undone, so the history also holds a restore.
  await save(v.records.filter(r=>r.kind!=='Atlas'),v.assets)
  await vault.restore('snapshot:'+(v.version-1),v.version)
  v=await vault.readVault()
  states.push({snapshot:'snapshot:'+v.version,records:v.records.length,assets:v.assets.length,digest:await digest(v)})

  // Later versions keep unused pictures in a full pack, earlier ones drop them.
  const pack=await exportPack(v,campaigns)
  const copy=await importPack(pack)
  const info={records:copy.records.length,assets:copy.assets.length,digest:await digest(copy)}
  fs.writeFileSync(join(out,tag+'.pack.gz'),gzipSync(Buffer.from(await pack.arrayBuffer()),{level:9}))
  const fixture=JSON.stringify({tag,kinds,pack:info,states,stores:await dump()})
  fs.writeFileSync(join(out,tag+'.json.gz'),gzipSync(fixture,{level:9}))
}

if(process.argv[2]==='--one')await make(process.argv[3],process.argv[4])
else{
  const work=process.argv[2]||fs.mkdtempSync(join(os.tmpdir(),'grimoire-old-'))
  const git=(...args)=>execFileSync('git',args,{cwd:root,maxBuffer:1<<28})
  const tags=String(git('tag','--sort=version:refname','--list','v*')).trim().split('\n')
  for(const tag of tags.filter(t=>/^v0\.[1-7]\./.test(t))){
    const dir=join(work,tag)
    if(!fs.existsSync(dir)){
      fs.mkdirSync(dir,{recursive:true})
      execFileSync('tar',['-x','-C',dir],{input:git('archive',tag,'src','package.json')})
    }
    execFileSync(process.execPath,[self,'--one',tag,dir],{stdio:'inherit',env:{...process.env,TZ:'UTC',LC_ALL:'en_US.UTF-8'}})
    console.log(tag)
  }
  for(const [name,text] of Object.entries(journals))fs.writeFileSync(join(out,name+'.json'),text())
  // The last release without a format number, to prove that it still opens what we write.
  const kept=['src/sync/vault.ts','src/sync/history.ts','src/packs/pack.ts','src/core/scope.ts','src/core/migrate.ts','src/core/journal.ts']
  for(const p of kept){
    const target=join(out,'app-0.7.0',p)
    fs.mkdirSync(dirname(target),{recursive:true})
    fs.writeFileSync(target,git('show','v0.7.0:'+p))
  }
}
