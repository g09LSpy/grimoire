// The review page for the design system. It is not part of the app.
//   node docs/design/gallery.mjs                  write docs/design/gallery.html
//   node docs/design/gallery.mjs --serve [port]   write it and serve it, 4800 by default
//   node docs/design/gallery.mjs --shoot <dir>    write it and photograph it (CHROMIUM picks a browser)
import http from 'node:http'
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,extname,normalize} from 'node:path'
import * as ui from '../../src/ui/components.ts'
import * as art from '../../src/ui/art.ts'

const root=fileURLToPath(new URL('../../',import.meta.url))
const chapters=[
  ['campaign','Campaign','A record of the Drowned Bell'],['maps','Maps','Every coast and cellar you have drawn'],['characters','Characters','The company and its allies'],
  ['sessions','Sessions','What happened, in order'],['story','Story','Arcs, clues and loose threads'],['notes','Notes','Everything else you wrote down'],
  ['world','World','Places, factions and old wars'],['npcs','NPCs','Everyone who might remember them'],['gear','Gear','Arms, wonders and what they cost'],
  ['monsters','Monsters','Three hundred ways to end an evening'],['prep','Prep','Before the table fills'],['rules','Rules','The 2024 rules, close at hand'],
  ['vault','Vault','Backups, snapshots and packs'],['legal','Legal','Licences and thanks']
].map(([id,label,lede])=>({id,label,lede,icon:id}))
const button=(text,cls='')=>`<button type="button" class="${cls}">${text}</button>`
const view=(id,title,html)=>`<section class="view" id="${id}"><p class="caption">${title}</p>${html}</section>`

const hydra={
  name:'Hydra',kind:'Huge Monstrosity, Unaligned',ac:15,initiative:'+4 (14)',hp:'184 (16d12 + 80)',speed:'40 ft., Swim 40 ft.',
  abilities:{Str:{score:20,save:5},Dex:{score:12,save:4},Con:{score:20,save:8},Int:{score:2},Wis:{score:10},Cha:{score:7}},
  facts:[['Skills','Perception +6'],['Immunities','Blinded, Charmed, Deafened, Frightened, Stunned, Unconscious'],['Senses','Darkvision 60 ft.; Passive Perception 16'],['Languages','None'],['CR','8 (XP 3,900; PB +3)']],
  sections:[{title:'Traits',passages:[{name:'Hold Breath',text:'The hydra can hold its breath for 1 hour.'},
    {name:'Reactive Heads',text:'For each head the hydra has beyond one, it gets an extra Reaction that can be used only for Opportunity Attacks.'}]},
  {title:'Actions',passages:[{name:'Multiattack',text:'The hydra makes as many Bite attacks as it has heads.'},{name:'Bite',text:'Melee Attack Roll: +8, reach 10 ft. Hit: 10 (1d10 + 5) Piercing damage.'}]}],
  source:'SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0. Saves are changed here to show the mark for proficiency.'
}
const beasts=[['Hydra','Huge Monstrosity','8'],['Merrow','Large Monstrosity','2'],['Wight','Medium Undead','3'],['Aboleth','Large Aberration','10'],['Knight','Medium Humanoid','3'],['Young Red Dragon','Large Dragon','10'],['Gelatinous Cube','Large Ooze','2'],['Griffon','Large Monstrosity','2'],['Skeleton','Medium Undead','1/4']]
const beast=([title,about,figure],i)=>{
  const plate=art.forCreature(title,about)
  return {title,about,figure,figureLabel:'CR',figureTitle:'Challenge Rating',plate,glyph:plate?'':'type-'+about.split(' ').at(-1).toLowerCase(),current:!i}
}
const filters=ui.filterBar({placeholder:'Search names and text',count:'330 creatures',choices:[
  {name:'cr',label:'CR',value:'',options:[['','Any'],['1','1'],['8','8']]},{name:'type',label:'Type',value:'',options:[['','Any'],['Dragon','Dragon'],['Undead','Undead']]}]})

const scene=(key,title,place,text)=>`<li class="scene">${ui.plateFigure(art.sceneFor(key),'framed',false)}<h3>${title}</h3><p class="place">${place}</p><p>${text}</p></li>`
const hero=(name,kind,hp,ac,pp,who)=>`<li><div class="portrait"><img src="${art.classPortrait(who).file}" alt=""></div><div><h3>${name}</h3><p class="kind">${kind}</p>${ui.statLine([['HP',hp],['AC',ac],['PP',pp,'Passive Perception']],true)}</div></li>`
const dashboard=ui.pageHeader({title:'The Drowned Bell',eyebrow:'Session 14 · Harrowmere, the Low Quay · 9th of Thaw',lede:'The Tithe of Saint Orrin',plate:art.headerFor('campaign'),embers:true,
  asideHtml:'<h2>Last time</h2><p>The tide went out on the eighth and did not come back. The party walked the harbour floor by lantern, and learned that someone had filed the saint’s name from the seventh bell.</p><p>Tamsin rang it once. Every lamp in Harrowmere went dark.</p>'})+
  `<div id="page"><div class="spread"><section>${ui.sectionHead('Next scenes','Three ready')}<ol class="scenes">
  ${scene('harbour','The empty harbour','Low Quay, dusk','Ships lie on their sides, and something moves in the last deep pool.')}
  ${scene('caverns','The tithe stair','Under Saint Orrin’s','Nine drawbridges, one winch. The bell rope runs down into black water.')}
  ${scene('storm','The keeper’s bargain','Saltmarsh Light','Hesper trades the lamp key for a true account of what Tamsin heard.')}</ol></section>
  <aside><section>${ui.sectionHead('Open threads')}${ui.list([{title:'Who filed the name from the bell?',about:'Three clues found'},{title:'Brannoc’s tithe falls due',about:'In two days'},{title:'Return the clapper, or sell it?',about:'Nimmet has not told the others'}])}</section>
  <form class="capture">${ui.sectionHead('Quick capture')}<label><span class="sr">What just happened?</span><textarea placeholder="What just happened?"></textarea></label>
  <div class="split">${ui.pills('kind-THEME',[['note','Note'],['npc','NPC'],['place','Place']],'note','Keep it as')}${button('Keep','primary')}</div></form></aside></div>
  <ul class="party" aria-label="The party">${hero('Ysolde Fenn','Human Ranger 7','52/61',16,17,'ranger')}${hero('Brannoc Tull','Dwarf Cleric 7','58/58',18,16,'cleric')}${hero('Odrick Vane','Human Paladin 7','60/67',20,12,'paladin')}${hero('Nimmet Sparrow','Halfling Rogue 7','38/45',16,18,'rogue')}</ul></div>`
const monsters=`<div class="triptych"><section class="index"><h1>Monsters</h1>${filters}<br>${ui.sectionHead('For tonight')}${ui.list(beasts.map(beast))}</section>
  <div class="beside">${ui.plateFigure(art.plateFor('hydra'),'tall')}</div><section class="reading">${button(ui.icon('back')+'Back to the list','quiet return')}${ui.statBlock(hydra)}</section></div>`

const recap='The tide went out on the eighth and did not come back. The party walked the harbour floor by lantern, found the seventh bell half buried in silt, and learned that someone had filed the saint’s name from its lip. Nobody in Harrowmere will say who.'
const legacy=`<div class="columns"><div><section class="panel"><h3>${ui.icon('story')}Open quests</h3>
  <button class="row"><div><strong>Find the missing bell</strong><small>Quests · harbour</small></div><span class="badge">Review</span></button><button class="row"><div><strong>Pay the tithe</strong><small>Quests</small></div></button>
  <div class="actions">${button('Add quest')}${button('View all','quiet')}</div></section>
  <section class="panel stack"><div class="split"><h3>Knight</h3>${button('Back')}</div><div class="actions"><div class="stat"><small>AC</small>18</div><div class="stat"><small>HP</small>52</div><div class="stat"><small>CR</small>3</div></div>
  <div class="writing">Keeps the <button type="button">Low Quay</button>. <strong>Owes a debt.</strong>\n☐ Ask about the bell  ☑ Paid ★</div></section></div>
  <div><form class="panel stack"><h3>Homebrew</h3><div class="form-grid"><label>Name<input value="Tidewater Drake"></label><label>Size<select><option>Large</option></select></label><label class="wide">Description<textarea>Sleeps under the pier.</textarea></label></div>
  <label><input type="checkbox" checked>Add to tonight’s encounter</label><div class="actions">${button('Save homebrew','primary')}${button('Discard')}${button('Delete','danger')}<button disabled>Saving</button></div></form>
  <section class="panel"><h3>Prices</h3><div class="scroll-table"><table><thead><tr><th>Item</th><th>Weight</th><th>Cost</th></tr></thead><tbody><tr><td>Rope, hempen</td><td>10 lb.</td><td>1 GP</td></tr><tr><td>Lantern, hooded</td><td>2 lb.</td><td>5 GP</td></tr></tbody></table></div></section></div></div>`
const components=`<div id="page" class="components">
  <div class="columns"><div><section>${ui.sectionHead('Last session','Session 13',button('Read all','quiet'))}${ui.dropCap(recap)}${ui.ornament()}</section>
  <section>${ui.sectionHead('Statistics')}${ui.statLine([['AC',15],['Initiative','+4 (14)'],['HP','184'],['Speed','40 ft.']])}<br>${ui.abilityTable(hydra.abilities)}</section>
  <section>${ui.tabs([{id:'a',label:'Traits',count:3},{id:'b',label:'Actions',count:2},{id:'c',label:'Lore'}],'a','Parts')}<br>${ui.pills('size-THEME',[['s','Small'],['m','Medium'],['l','Large']],'m','Size')}</section><div style="max-width:20rem">${ui.plateFigure(art.sceneFor('storm'))}</div></div>
  <div><div class="shelf">${ui.itemCard({name:'Amulet of Health',kind:'Wondrous Item, Rare',attunement:'requires Attunement',price:'4,000 GP',text:'Your Constitution is 19 while you wear this amulet.',actionsHtml:button('Give')})}
  ${ui.itemCard({name:'Longsword',kind:'Martial Weapon, Melee',price:'15 GP',weight:'3 lb.',facts:[['Damage','1d8 Slashing'],['Properties','Versatile (1d10)'],['Mastery','Sap']]})}</div>
  <div class="split">${ui.waxSeal('G','Sealed')}${ui.waxSeal('XV')}</div><p>Accents: Dvořák, Łódź, Ĳsselmeer, cañón, Ærøskøbing, ½ ⅓ ⅛ – — “…” → ↑ ☐ ☑ ★ †</p>
  <h3>Dvořák, Łódź &amp; Ĳmker 1234</h3></div></div>${legacy}</div>`
const empties=`<div id="page" class="shelf">${chapters.map(c=>{const plate=art.emptyFor(c.id);return plate?ui.emptyState({title:'No '+c.label.toLowerCase()+' yet',text:'Write the first entry, or bring in the notes you already have.',plate,actionsHtml:button('Add the first','primary')}):''}).join('')}</div>`
const shell=(id,html)=>`<div class="shell">${ui.topBar(chapters,id,button(ui.icon('search')+'<span class="sr">Search</span>','quiet'))}${html}${ui.dock(chapters,id,['campaign','monsters','characters','notes'])}</div>`

const page=`<!doctype html>
<!-- Written by docs/design/gallery.mjs. Paths start at the web root, so open it with: node docs/design/gallery.mjs --serve -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Grimoire design gallery</title>
${['tokens','base','forms','tables','components','plates','pages','shell','maps','heroes','print'].map(f=>`<link rel="stylesheet" href="/src/ui/theme/${f}.css">`).join('\n')}
<style>
.caption{padding:1rem var(--pad);font-style:italic;color:var(--muted);border-top:1px solid var(--rule)}
.switch{display:flex;gap:.5rem;padding:.6rem var(--pad)}
[data-only] :is(.view,.switch,.caption){display:none}
[data-only=dashboard] #dashboard,[data-only=monsters] #monsters,[data-only=headers] #headers,[data-only=components] #components,[data-only=empties] #empties{display:block}
body:not([data-only]) :is(.dock,.bar){position:static}
body:not([data-only]) .triptych{height:60rem}
</style></head>
<body data-theme="dark"><div class="switch"><button type="button" id="switch">Switch theme</button><button type="button" id="motion">Stop motion</button></div>
${view('dashboard','The campaign spread',shell('campaign',dashboard))}
${view('monsters','The library',shell('monsters',monsters))}
${view('headers','Every chapter header',chapters.map(c=>ui.pageHeader({title:c.label,lede:c.lede,plate:art.headerFor(c.id),actionsHtml:button('Add entry','primary')+button('Import')})).join(''))}
${view('components','Components and the markup features write today',components)}
${view('empties','Empty states',empties)}
<script>
const q=new URLSearchParams(location.search),b=document.body
if(q.get('theme'))b.dataset.theme=q.get('theme')
if(q.get('view'))b.dataset.only=q.get('view')
if(q.has('reading'))document.querySelector('.triptych').dataset.reading=''
document.getElementById('switch').onclick=()=>b.dataset.theme=b.dataset.theme==='dark'?'light':'dark'
document.getElementById('motion').onclick=()=>b.dataset.motion=b.dataset.motion==='off'?'on':'off'
</script></body></html>
`.replaceAll('-THEME','')
fs.writeFileSync(join(root,'docs/design/gallery.html'),page)

const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png'}
export function serve(port){
  return new Promise(done=>{
    const server=http.createServer((req,res)=>{
      const path=normalize(decodeURIComponent(new URL(req.url,'http://x').pathname)).replace(/^[/\\]+/,'')||'docs/design/gallery.html'
      const file=[join(root,'public',path),join(root,path)].find(f=>f.startsWith(root)&&types[extname(f)]&&fs.existsSync(f))
      res.writeHead(file?200:404,{'content-type':types[extname(file??'')]??'text/plain'})
      res.end(file?fs.readFileSync(file):'Not found')
    }).listen(port,'127.0.0.1',()=>done(server))
  })
}
const [mode,arg]=process.argv.slice(2)
if(mode==='--serve')await serve(Number(arg)||4800).then(()=>console.log('http://127.0.0.1:'+(Number(arg)||4800)))
if(mode==='--shoot'){
  const {chromium}=await import('playwright')
  const server=await serve(4800),browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
  const only=process.argv[4]
  for(const [size,width,height] of [['desktop',1440,900],['phone',390,844]])for(const theme of ['dark','light']){
    const p=await browser.newPage({viewport:{width,height}})
    for(const [name,query,full] of [['dashboard','view=dashboard'],['monsters','view=monsters'],['reading','view=monsters&reading'],['headers','view=headers',true],['components','view=components',true],['empties','view=empties',true]]){
      if(only&&!only.split(',').includes(name)||name==='reading'&&size==='desktop')continue
      await p.goto('http://127.0.0.1:4800/?theme='+theme+'&'+query,{waitUntil:'networkidle'})
      await p.evaluate(async()=>{document.querySelectorAll('img').forEach(i=>i.loading='eager');await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>0)))})
      const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      if(wide>0)console.log('WIDER than the screen by',wide,name,size,theme)
      await p.screenshot({path:join(arg,`theme-${name}-${size}-${theme}.png`),fullPage:Boolean(full)})
    }
    await p.close()
  }
  await browser.close();server.close()
}
