// Nothing the DM wrote or tapped may disappear: leaving pages in every way, two windows, stale editors and closing forms.
import {unfold} from './unfold.mjs'
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {blank as blankHero} from '../src/features/characters/draft.ts'
import {blank as blankMap} from '../src/features/maps/model.ts'
import {entry,revise} from '../src/core/journal.ts'
import {readFile} from 'node:fs/promises'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {store} from '../src/homebrew/convert.ts'
import {samples} from './homebrew-samples.mjs'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4180,home='http://127.0.0.1:'+port+'/'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let context,p

const make=(id,kind,title,fields={},extra={})=>({...entry(kind,title,'',fields),id,campaignId:'c1',...extra})
const wizardHero=()=>({...blankHero(),name:'Mira',levels:Array(5).fill('Wizard')})
const base=()=>[make('c1','Campaign','Alpha'),make('c2','Campaign','Beta',{},{campaignId:'c2'}),
  make('h1','Characters','Mira',{hero:wizardHero()}),make('m1','Atlas','Isle',{chart:blankMap('World')}),make('n1','NPCs','Reed')]

async function seed(records){
  await p.goto(home+'LICENSES.md')
  await p.evaluate(async rows=>{
    localStorage.clear()
    await new Promise(done=>{const q=indexedDB.deleteDatabase('grimoire-dm');q.onsuccess=q.onerror=q.onblocked=done})
    const open=indexedDB.open('grimoire-dm',1)
    open.onupgradeneeded=()=>{for(const n of ['meta','records','assets','snapshots','raw'])open.result.createObjectStore(n)}
    await new Promise(done=>{open.onsuccess=done})
    const tx=open.result.transaction(['meta','records'],'readwrite')
    for(const r of rows)tx.objectStore('records').put(r,r.id)
    tx.objectStore('meta').put({version:1,records:rows.map(r=>r.id),assets:[],history:[]},'head')
    tx.objectStore('meta').put({version:2,at:1},'format')
    await new Promise(done=>{tx.oncomplete=done})
    open.result.close()
  },records)
}
async function fresh(records=base()){
  await context?.close()
  context=await browser.newContext({viewport:{width:1366,height:920},acceptDownloads:true})
  await unfold(context)
  p=await newPage()
  await seed(records)
  await p.goto(home)
  await p.locator('body[data-tab=campaign]').waitFor()
}
async function newPage(){
  const page=await context.newPage()
  // The save timer of a sheet waits until the test calls for it.
  await page.addInitScript(()=>{
    const {setTimeout:set,clearTimeout:clear}=window,late=window.lateTimers=new Map()
    let next=0
    window.setTimeout=(run,ms,...rest)=>{
      if(ms!==20000)return set(run,ms,...rest)
      late.set(--next,run)
      return next
    }
    window.clearTimeout=id=>late.delete(id)||clear(id)
  })
  page.on('pageerror',err=>errors.push(err.message))
  page.on('dialog',d=>{errors.push('Unexpected question: '+d.message());d.dismiss()})
  page.setDefaultTimeout(8000)
  return page
}
const records=(page=p)=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('grimoire-dm')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
    const all=open.result.transaction('records').objectStore('records').getAll()
    all.onsuccess=()=>resolve(all.result)
    open.result.close()
  }
}))
const row=async id=>(await records()).find(r=>r.id===id)
const hp=async()=>(await row('h1')).fields.hero.current
const notes=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('grimoire-trackers')).length)
const onTab=(tab,page=p)=>page.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
const go=async(tab,page=p)=>{await page.locator('.bar [data-action=go][data-id="'+tab+'"]').click();await onTab(tab,page)}
const openSheet=async(page=p)=>{await page.locator('[data-hero="open:h1"]').click();await page.locator('.trackers').waitFor()}
const tap=(key='hp:-5',page=p)=>page.locator('.trackers [data-hero="track:'+key+'"]').click()
const said=text=>p.locator('#notice').filter({hasText:text}).waitFor()
// Any timer of a sheet that was left would fire in this time.
const wait=async()=>{
  for(let i=0;i<2;i++){
    await p.evaluate(()=>{for(const [id,run] of [...window.lateTimers]){window.lateTimers.delete(id);run()}})
    await p.waitForTimeout(300)
  }
}
const full=27,after=n=>String(full-5*n)
const maxHp=async()=>Number((await p.locator('.trackers .row').first().innerText()).match(/\/ (\d+)/)[1])
const dialog=()=>p.locator('#modal'),question=()=>p.locator('#discard')
const saveForm=async()=>{await dialog().locator('[type=submit]').click();await dialog().waitFor({state:'hidden'})}

const steps={
  async 'Back saves the taps, and a map saved afterwards keeps them'(){
    await fresh()
    await go('Maps');await p.locator('#atlas canvas').first().waitFor()
    await go('Characters');await openSheet()
    assert.equal(await maxHp(),full)
    await tap()
    // The first step back leaves the page of the character, the second one the chapter.
    await p.goBack();await p.locator('.banners').waitFor()
    await p.goBack();await onTab('Maps')
    assert.equal(await hp(),after(1))
    await p.locator('#mapTitle').fill('Isle of Bells')
    await wait()
    await p.locator('[data-map=save]').first().click()
    await said('Atlas saved')
    const map=await row('m1')
    assert.deepEqual([map.title,await hp(),await notes()],['Isle of Bells',after(1),0])
  },

  async 'every other way out saves them too'(){
    await fresh()
    await go('Characters')
    const ways={
      'a chapter':()=>go('Notes'),
      'a typed address':async()=>{await p.evaluate(()=>{location.hash='#/notes'});await onTab('Notes')},
      Forward:async()=>{await p.goForward();await onTab('Notes')},
      'a search result':async()=>{
        await p.keyboard.press('Control+k')
        await p.locator('#query').fill('Reed')
        await p.locator('#results [data-action=open]').first().click()
        await p.locator('#append').waitFor()
        await p.locator('#modal [data-action=close]').click()
      },
      'the theme button':async()=>{const was=await p.locator('body').getAttribute('data-theme');await p.locator('.bar [data-action=theme]').click();await p.waitForFunction(old=>document.body.dataset.theme!==old,was);await p.locator('.trackers').waitFor()},
      'the ledger':async()=>{await p.locator('[data-hero=back]').click();await p.locator('.trackers').waitFor({state:'detached'})}
    }
    let taps=0
    for(const [name,leave] of Object.entries(ways)){
      // Back from another chapter leads to the page that was open.
      if(name==='Forward'){await go('Characters');await openSheet();await go('Notes');await p.goBack();await p.locator('.trackers').waitFor()}
      else{await go('Characters');await openSheet()}
      await tap('hp:-1');taps++
      await leave()
      assert.equal(await hp(),String(full-taps),name)
      assert.equal(await notes(),0,name)
    }
    await wait()
    assert.equal(await hp(),String(full-taps))
  },

  async 'a hidden window saves them'(){
    await fresh()
    await go('Characters');await openSheet();await tap()
    await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')))
    await p.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('grimoire-trackers')))
    assert.equal(await hp(),after(1))
    await tap()
    await p.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true})
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await p.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('grimoire-trackers')))
    assert.equal(await hp(),after(2))
  },

  async 'newer taps are never replaced by those of an older sheet'(){
    await fresh()
    await go('Monsters');await go('Characters');await openSheet();await tap()
    await p.goBack();await p.locator('.banners').waitFor();await p.goBack();await onTab('Monsters')
    await p.goForward();await onTab('Characters')
    await openSheet();await tap();await tap()
    await p.locator('[data-hero=back]').click()
    await p.locator('.hero-banner-card').first().waitFor()
    assert.equal(await hp(),after(3))
    await wait()
    assert.equal(await hp(),after(3))
  },

  async 'a form that was open during a tracker save can still be saved'(){
    await fresh()
    await go('Gear');await go('Characters');await openSheet();await tap()
    await p.goBack();await p.locator('.banners').waitFor();await p.goBack();await onTab('Gear')
    await p.locator('[data-lib=new]:visible').click()
    await p.locator('[name=title]').fill('Fog lamp')
    await wait()
    await p.locator('#brew-form button.primary').last().click()
    await said('Fog lamp saved')
    assert.ok((await records()).some(r=>r.title==='Fog lamp'))
    assert.equal(await hp(),after(1))
  },

  async 'changing the campaign saves the sheet and ends it'(){
    await fresh()
    await go('Characters');await openSheet();await tap()
    await go('Campaign')
    await p.locator('#campaign-switch').selectOption('c2')
    await p.getByRole('heading',{level:1,name:'Beta'}).waitFor()
    await wait()
    assert.equal(await p.locator('#notice').innerText(),'')
    assert.equal(await hp(),after(1))
  },

  async 'a sheet that cannot be saved holds the page once'(){
    await fresh()
    await go('Characters');await openSheet();await tap()
    // Another window saved in between, so this one has to reload.
    const other=await newPage()
    await other.goto(home)
    await other.locator('[data-action=new][data-id=Notes]').first().click()
    await other.locator('#title').fill('From the other window')
    await other.locator('#modal [type=submit]').click()
    await other.locator('#modal').waitFor({state:'hidden'})
    await other.close()
    await p.locator('.bar [data-action=go][data-id=Notes]').click()
    await said('Try again to leave anyway')
    assert.ok(await p.locator('.trackers').isVisible())
    await go('Notes')
    assert.equal(await notes(),1)
    await p.reload();await onTab('Notes')
    await go('Characters')
    await p.locator('.hero-banner-card').filter({hasText:after(1)+' / '+full}).waitFor()
    assert.deepEqual([await hp(),await notes()],[after(1),0])
  },

  async 'two windows keep their own taps, and the DM decides between them'(){
    await fresh()
    await go('Characters');await openSheet();await tap()
    const other=await newPage()
    await other.goto(home+'#/characters');await onTab('Characters',other)
    await other.locator('.hero-banner-card').first().waitFor()
    await other.waitForTimeout(600)
    assert.deepEqual([await hp(),await notes()],['',1],'the open sheet keeps its note')
    await openSheet(other);await tap('hp:-1',other)
    assert.equal(await notes(),2)
    await other.locator('[data-hero=back]').click()
    await other.locator('.hero-banner-card').first().waitFor()
    assert.equal(await hp(),String(full-1))
    await other.close()
    await tap()
    await p.locator('[data-hero=back]').click()
    await said('Try again to leave anyway')
    await p.reload();await onTab('Characters')
    const box=p.locator('#leftovers')
    await box.getByText('Hit Points '+after(2)).waitFor()
    await box.getByText('Hit Points '+(full-1)).waitFor()
    assert.equal(await hp(),String(full-1))
    await box.getByRole('button',{name:'Use the unsaved values'}).click()
    await box.waitFor({state:'detached'})
    assert.deepEqual([await hp(),await notes()],[after(2),0])
  },

  async 'a link in the homebrew preview does not close the editor'(){
    await fresh()
    await go('Gear')
    await p.locator('[data-lib=new]:visible').click()
    await p.locator('[name=title]').fill('Bog lamp')
    await p.locator('textarea[name=text]').first().fill('A long evening of writing. Made by [[Reed]].')
    await p.locator('#brew-preview [data-link]').click()
    await said('Save or discard changes first')
    assert.equal(await dialog().isVisible(),false)
    await p.locator('#brew-form button.primary').last().click()
    await said('Bog lamp saved')
    await p.locator('.reading [data-link]').click()
    await dialog().getByRole('heading',{name:'Reed'}).waitFor()
  },

  async 'Escape during a save does not ask about input that is being stored'(){
    await fresh()
    for(let i=0;i<12;i++){
      await p.locator('[data-action=new][data-id=Notes]').first().click()
      await p.locator('#title').fill('Quick '+i)
      // Both keys in one go, so the second always meets a running save.
      await p.evaluate(()=>{
        document.querySelector('#modal form').requestSubmit()
        document.querySelector('#title').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))
      })
      assert.equal(await question().count(),0)
      await dialog().waitFor({state:'hidden'})
    }
    // Nothing can be typed into a form that is being stored. When the save fails, everything is still there.
    await p.locator('[data-action=new][data-id=Notes]').first().click()
    await p.locator('#title').fill('Unstored')
    await p.evaluate(()=>{const real=IDBDatabase.prototype.transaction;window.repair=()=>{IDBDatabase.prototype.transaction=real}
      IDBDatabase.prototype.transaction=()=>{throw Error('disk full')}})
    assert.ok(await p.evaluate(()=>{document.querySelector('#modal form').requestSubmit();return document.querySelector('#modal form').inert}))
    await p.locator('#error').filter({hasText:'disk full'}).waitFor()
    await p.locator('#body').fill('Typed after the failure')
    await p.evaluate(()=>window.repair())
    await saveForm()
    assert.equal((await records()).find(r=>r.title==='Unstored').body,'Typed after the failure')
    assert.equal((await records()).filter(r=>r.title.startsWith('Quick ')).length,12)
  },

  async 'closing a form with unsaved input asks first'(){
    await fresh()
    await p.locator('[data-action=new][data-id=Notes]').first().click()
    await p.keyboard.press('Escape')
    await dialog().waitFor({state:'hidden'})
    await p.locator('[data-action=new][data-id=Notes]').first().click()
    await p.locator('#title').fill('Tide table')
    for(const leave of [()=>p.keyboard.press('Escape'),()=>dialog().locator('[data-action=close]').click(),
      ()=>p.evaluate(()=>document.querySelector('#modal').close())]){
      await leave()
      await question().waitFor()
      await p.keyboard.press('Escape')
      await question().waitFor({state:'detached'})
      assert.equal(await p.locator('#title').inputValue(),'Tide table')
    }
    // Clicking beside the form never closes it.
    await p.mouse.click(5,5)
    assert.ok(await dialog().isVisible())
    await saveForm()
    const note=(await records()).find(r=>r.title==='Tide table')
    assert.ok(note)
    // A private note that was typed but not appended counts too, also when another button of the entry is pressed.
    await go('Notes')
    await p.locator('#page [data-action=open]').filter({hasText:'Tide table'}).first().click()
    await p.locator('#append').fill('Half a thought')
    await dialog().locator('[data-action=edit]').click()
    await question().getByRole('button',{name:'Keep editing'}).click()
    assert.equal(await p.locator('#append').inputValue(),'Half a thought')
    await dialog().locator('[data-action=edit]').click()
    await question().getByRole('button',{name:'Discard changes'}).click()
    await p.locator('#title').waitFor()
    await dialog().locator('[data-action=close]').click()
    await dialog().waitFor({state:'hidden'})
    // Searching is not writing.
    await p.keyboard.press('Control+k')
    await p.locator('#query').fill('tide')
    await p.keyboard.press('Escape')
    await dialog().waitFor({state:'hidden'})
  },

  async 'a running encounter is not dropped by Escape'(){
    const foes=[{id:'monsters/rat',name:'Rat',hp:3,xp:10,count:2,actions:'Bite',ac:10,initiative:2}]
    await fresh([...base(),make('e1','Prep','Dock fight',{foes})])
    await go('Prep')
    await p.locator('#page [data-action=open]').filter({hasText:'Dock fight'}).first().click()
    await dialog().locator('[data-action=edit]').click()
    await p.locator('#creature option').nth(3).waitFor({state:'attached'})
    // Only looking at it asks nothing.
    await p.locator('#find-creature').fill('rat')
    await dialog().locator('[data-action=close]').click()
    await dialog().waitFor({state:'hidden'})
    await p.locator('#page [data-action=open]').filter({hasText:'Dock fight'}).first().click()
    await dialog().locator('[data-action=edit]').click()
    await p.locator('#roster input').first().fill('3')
    await p.keyboard.press('Escape')
    await question().getByRole('button',{name:'Keep editing'}).click()
    assert.equal(await p.locator('#roster input').first().inputValue(),'3')
    await saveForm()
    const {fight,foes:saved}=(await row('e1')).fields
    assert.deepEqual([saved[0].count,fight.units.length],[3,3])
  },

  async 'an import with older versions leaves every export working'(){
    await fresh([make('c1','Campaign','Alpha')])
    const pack=await exportPack({records:[revise(make('x1','NPCs','Teal'),{body:'Second thoughts'})],assets:[]})
    await go('Vault')
    await p.locator('[data-action=import]').first().click()
    await p.locator('#source').setInputFiles({name:'x.grimoirepack',mimeType:'application/zip',buffer:Buffer.from(await pack.arrayBuffer())})
    await dialog().locator('[type=submit]').click()
    await dialog().getByText('Review 1 entr').waitFor()
    await saveForm()
    await p.reload()
    await go('Vault')
    await p.locator('[data-action=integrity]').click()
    await said('Verified 2 entries')
    const saved=p.waitForEvent('download')
    await p.locator('[data-action=full]').click()
    assert.match((await saved).suggestedFilename(),/\.grimoirepack$/)
  },

  async 'a map with a large picture and many versions can be backed up, and a restored version keeps its scenes'(){
    const image='data:image/png;base64,iVBORw0KGgo'+'A'.repeat(4*1024*1024+1)
    const chart=n=>({...blankMap('World'),shapes:[{id:'u',kind:'custom',points:[[20,12]],image,imageWidth:40,imageHeight:24},{id:'n',kind:'pin',points:[[n,3]]}]})
    const scenes=[{name:'Before the flood',at:1,chart:chart(0)}]
    let map=make('m1','Atlas','Isle',{chart:chart(0),checkpoints:scenes})
    for(let i=1;i<=12;i++)map=revise(map,{fields:{chart:chart(i),checkpoints:scenes}})
    await fresh([make('c1','Campaign','Alpha')])
    const pack=await exportPack({records:[map],assets:[]})
    await go('Vault')
    await p.locator('[data-action=import]').first().click()
    await p.locator('#source').setInputFiles({name:'x.grimoirepack',mimeType:'application/zip',buffer:Buffer.from(await pack.arrayBuffer())})
    await dialog().locator('[type=submit]').click()
    await dialog().getByText('Review 1 entr').waitFor()
    await saveForm()
    await go('Vault')
    await p.getByText(/\d+ of 1024 MiB used/).waitFor()
    await p.locator('[data-action=integrity]').click()
    await said('Verified 2 entries')
    const saved=p.waitForEvent('download')
    await p.locator('[data-action=full]').click()
    const copy=await importPack(new Blob([await readFile(await (await saved).path())]))
    assert.equal(JSON.stringify(copy.records.find(r=>r.id==='m1').history),JSON.stringify(map.history))
    await p.evaluate(()=>{const b=document.createElement('button');b.dataset.action='revert';b.dataset.id='m1|11';document.body.append(b);b.click();b.remove()})
    await p.waitForFunction(()=>!document.querySelector('#modal').open)
    for(let i=0;i<40&&(await row('m1')).revision!==14;i++)await p.waitForTimeout(100)
    const back=await row('m1')
    assert.equal(back.fields.chart.shapes[1].points[0][0],0)
    assert.equal(back.fields.checkpoints[0].name,'Before the flood')
  },

  async 'journal fields of structured homebrew leave the structure alone'(){
    const made=(id,brew,title)=>({...make(id,'Homebrew',title),...store(undefined,title,brew),id})
    await fresh([...base(),made('b1',samples.class.brew,'Tidecaller')])
    const before=(await row('b1')).fields.brew
    await p.keyboard.press('Control+k')
    await p.locator('#query').fill('Tidecaller')
    await p.locator('#references [data-action=reference]').first().click()
    await onTab('Rules')
    await p.locator('.reading [data-lib=notes]').click()
    await dialog().locator('[data-action=details]').click()
    assert.equal(await p.locator('#title').count(),0)
    assert.equal(await p.locator('#body').count(),0)
    await p.locator('#tags').fill('coast')
    await saveForm()
    const now=await row('b1')
    assert.deepEqual([now.tags,now.title],[['coast'],'Tidecaller'])
    assert.deepEqual(now.fields.brew,before)
    // The guided editor is one press away, and renames without a loss.
    await p.locator('.reading [data-lib=notes]').click()
    await dialog().locator('[data-action=details]').click()
    await dialog().locator('[data-action=guided]').click()
    await p.locator('#brew-form [name=title]').fill('Stormcaller')
    await p.locator('#brew-form button.primary').last().click()
    await said('Stormcaller saved')
    const renamed=await row('b1')
    assert.deepEqual([renamed.title,renamed.fields.brew.die,renamed.fields.brew.features.length],
      ['Stormcaller',before.die,before.features.length])
  },

  async 'paper shows an entry without its status, tags and private notes'(){
    const made=(id,kind,brew,title)=>({...make(id,kind,title),...store(undefined,title,brew),id,tags:['DM secret','smugglers']})
    const secretive={tags:['DM secret','smugglers'],body:'Sells nets to [[Gull Rock]].',notes:[{text:'Killed the ferryman',at:'2026-01-01T00:00:00Z',pinned:false}]}
    await fresh([...base(),make('n2','NPCs','Teal',{},secretive),made('g1','Gear',samples.item.brew,'Gaff')])
    const onPaper=async()=>{
      await p.emulateMedia({media:'print'})
      const text=await p.locator('body').innerText()
      await p.emulateMedia({media:'screen'})
      return text
    }
    await go('NPCs')
    await p.locator('[data-npc=view]').filter({hasText:'Teal'}).first().click()
    await p.locator('.page-end [data-action=open]').click()
    const entryText=await onPaper()
    assert.match(entryText,/Teal[\s\S]*Sells nets to Gull Rock\./)
    assert.doesNotMatch(entryText,/DM secret|smugglers|ferryman|Status/i)
    // The choices of a handout are not a handout yet.
    await dialog().locator('[data-action=handout]').click()
    await p.locator('#handout').waitFor()
    assert.equal((await onPaper()).trim(),'')
    await p.locator('#handout [data-handout=close]').click()
    await go('Gear')
    await p.locator('#filter').fill('Gaff')
    await p.locator('.library [data-lib=view]').filter({hasText:'Gaff'}).first().click()
    const page=await onPaper()
    assert.match(page,/Gaff/)
    assert.doesNotMatch(page,/DM secret|smugglers|Arms, wonders/i)
  },

  async 'a map of the original workbench keeps its picture when the page opens on Maps'(){
    await fresh([make('c1','Campaign','Alpha'),make('m1','Atlas','Old harbour',{cols:24,rows:12,lines:[['Wall',[[128,128],[512,128]],'',64]]},{imageId:'p1'})])
    await p.goto(home+'LICENSES.md')
    await p.evaluate(async()=>{
      const canvas=document.createElement('canvas')
      canvas.width=40;canvas.height=20
      canvas.getContext('2d').fillRect(0,0,20,20)
      const blob=await new Promise(done=>canvas.toBlob(done))
      const open=indexedDB.open('grimoire-dm')
      await new Promise(done=>{open.onsuccess=done})
      const tx=open.result.transaction(['meta','assets'],'readwrite'),meta=tx.objectStore('meta'),get=meta.get('head')
      get.onsuccess=()=>meta.put({...get.result,assets:['p1']},'head')
      tx.objectStore('assets').put({id:'p1',blob},'p1')
      await new Promise(done=>{tx.oncomplete=done})
      open.result.close()
    })
    await p.goto(home+'#/maps');await onTab('Maps')
    await p.locator('#atlas canvas').first().waitFor()
    await p.locator('#mapTitle').fill('Old harbour II')
    await p.locator('[data-map=save]').first().click()
    await said('Atlas saved')
    assert.ok((await row('m1')).fields.chart.shapes.some(s=>s.id==='legacy-background'))
  }
}

const wanted=process.argv.slice(2)
const failed=[]
try{
  for(const [name,step] of Object.entries(steps)){
    if(wanted.length&&!wanted.some(w=>name.includes(w)))continue
    const seen=errors.length
    try{await step();assert.deepEqual(errors.slice(seen),[]);console.log('ok   '+name)}
    catch(err){failed.push(name);console.log('FAIL '+name+'\n  '+String(err.message).slice(0,600)+'\n  notice: '+await p.locator('#notice').innerText().catch(()=>''))}
  }
}finally{
  await browser.close()
  await server.close()
}
process.exit(failed.length?1:0)
