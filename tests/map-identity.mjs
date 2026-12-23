// Prove that two builds of the map editor behave the same. Not part of the
// suite: use it when files are moved around without changing behaviour.
// Usage: node tests/map-identity.mjs <old dist> <new dist> [mode ...]
// Both builds receive the same input with fixed ids, dates and random numbers.
// After every step their HTML, canvas pixels, status messages, timers,
// listeners, observers, downloads and stored records are compared.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pack} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'

const [before,after,...wanted]=process.argv.slice(2)
if(!before||!after)throw Error('Give the old and the new dist folder')
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4780
const android='Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36'
const modes={
  desktop:{viewport:{width:1440,height:1000}},
  studio:{viewport:{width:1920,height:1080}},
  phone:{viewport:{width:390,height:844},hasTouch:true},
  android:{viewport:{width:412,height:915},hasTouch:true,userAgent:android}
}

// Runs in the page before the app starts.
function probe(){
  let ids=0,seed=17
  crypto.randomUUID=()=>'00000000-0000-4000-8000-'+String(++ids).padStart(12,'0')
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const log=window.probeLog=[]
  window.probeClosed=0
  const name=n=>n===window?'window':n===document?'document':n instanceof Element?
    n.tagName.toLowerCase()+(n.id?'#'+n.id:'')+(typeof n.className==='string'&&n.className?'.'+n.className.split(' ')[0]:''):n?.constructor?.name
  for(const method of ['addEventListener','removeEventListener']){
    const original=EventTarget.prototype[method]
    EventTarget.prototype[method]=function(type,fn,options){
      if(this instanceof Element||this===window||this===document)log.push([method,name(this),type,JSON.stringify(options)??''].join(' '))
      return original.call(this,type,fn,options)
    }
  }
  const timer=window.setTimeout
  window.setTimeout=(fn,delay,...rest)=>{log.push('timer '+delay);return timer(fn,delay,...rest)}
  const follow=MutationObserver.prototype.observe
  for(const kind of ['MutationObserver','ResizeObserver']){
    const {observe,disconnect}=window[kind].prototype
    window[kind].prototype.observe=function(node,options){
      log.push([kind,name(node),JSON.stringify(options)??''].join(' '))
      // Follow the status line from the moment the editor does.
      if(node.className==='atlas-status'&&!node.probed){
        node.probed=true
        follow.call(new MutationObserver(list=>{
          for(const m of list)for(const n of m.addedNodes)log.push('status '+n.textContent)
        }),node,{childList:true})
      }
      return observe.call(this,node,options)
    }
    window[kind].prototype.disconnect=function(){window.probeClosed++;return disconnect.call(this)}
  }
  document.addEventListener('DOMContentLoaded',()=>follow.call(new MutationObserver(list=>{
    for(const m of list)if(m.target.id==='notice')for(const n of m.addedNodes)log.push('notice '+n.textContent)
  }),document.body,{childList:true,subtree:true}),{once:true})
  const click=HTMLAnchorElement.prototype.click
  HTMLAnchorElement.prototype.click=function(){
    if(this.download){
      const label=this.download
      window.probeFile=fetch(this.href).then(r=>r.arrayBuffer()).then(b=>crypto.subtle.digest('SHA-256',b))
        .then(d=>log.push('file '+label+' '+new Uint8Array(d).slice(0,8).join('.')))
      return
    }
    click.call(this)
  }
}

function capture(ignoreRasters){
  const root=document.querySelector('.atlas'),canvas=root?.querySelector('.atlas-stage canvas')
  const props=['click','input','change','keydown','keyup','blur','wheel','contextmenu','dragstart','dragover','drop',
    'pointerdown','pointermove','pointerup','pointercancel']
  const handlers=root?[root,...root.querySelectorAll('*')].map((n,i)=>
    props.filter(p=>n['on'+p]).map(p=>i+p).join()).filter(Boolean).join(' '):''
  const fields=root?Array.from(root.querySelectorAll('input:not([type=file]),select,textarea'),f=>
    [f.id,f.value,f.checked,f.disabled].join('=')).join('\n'):''
  // A hidden cursor keeps whatever the last animation frame happened to draw.
  const copy=(root??document.body).cloneNode(true),cursor=copy.querySelector('.atlas-cursor')
  if(cursor?.style.display==='none'){cursor.replaceChildren();cursor.removeAttribute('transform')}
  // Set IGNORE_RASTERS to compare builds that draw a different number of tiles.
  if(ignoreRasters)copy.querySelector('.atlas-stage canvas')?.removeAttribute('data-rasters')
  return {html:copy.outerHTML.replace(/blob:http[^"]+/g,'blob:'),fields,handlers,
    pixels:canvas?.toDataURL()??'',
    focus:[document.activeElement?.tagName,document.activeElement?.id].join('#'),
    dirty:!window.dispatchEvent(new Event('beforeunload',{cancelable:true})),
    // Observers of a replaced editor close when layout next runs, in any order.
    closed:window.probeClosed,log:window.probeLog.splice(0).join('\n')}
}

async function stored(){
  const result={}
  for(const {name} of await indexedDB.databases()){
    const db=await new Promise((done,fail)=>{const r=indexedDB.open(name);r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error)})
    for(const store of db.objectStoreNames){
      result[name+'/'+store]=await new Promise((done,fail)=>{
        const r=db.transaction(store).objectStore(store).getAll()
        r.onsuccess=()=>done(r.result);r.onerror=()=>fail(r.error)
      })
    }
    db.close()
  }
  return JSON.stringify(result)
}

async function open(browser,url,options){
  const context=await browser.newContext({...options,reducedMotion:'reduce',serviceWorkers:'block'})
  const page=await context.newPage()
  const errors=[]
  page.setDefaultTimeout(4000)
  page.on('pageerror',err=>errors.push(String(err)))
  page.on('dialog',d=>{errors.push('dialog '+d.message());d.accept()})
  await page.clock.setFixedTime(new Date('2030-01-02T03:04:05Z'))
  await page.addInitScript(probe)
  await page.goto(url)
  return {page,errors}
}

// Count colour channels that differ by more than two steps. Two runs of the same
// build differ in a few pixels at the edge of a layer or an icon now and then,
// so up to 200 pixels are counted and reported instead of failing the run. The
// map canvas itself is compared exactly in capture().
const allowance=600
async function distance(images){
  const pixels=await Promise.all(images.map(async data=>{
    const image=new Image()
    image.src='data:image/png;base64,'+data
    await image.decode()
    const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    return ctx.getImageData(0,0,image.width,image.height).data
  }))
  const count=pixels[0].reduce((n,v,i)=>n+(Math.abs(v-pixels[1][i])>2),0)
  return pixels[0].length===pixels[1].length?count:Infinity
}

// Give every input its own frame, or the number of redraws depends on luck.
const frames=page=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))

const settle=page=>page.evaluate(async()=>{
  const frame=()=>new Promise(done=>requestAnimationFrame(done))
  for(let i=0;i<3;i++)await frame()
  for(let i=0;i<600;i++){
    const state=document.querySelector('.atlas-stage canvas')?.dataset.ready
    if((!state||state==='true'||state==='error')&&!document.querySelector('.atlas')?.inert)break
    await frame()
  }
  await window.probeFile
  // Imported stamps, drafts and the overview arrive on their own time.
  const shape=()=>[document.body.innerHTML.length,window.probeLog.length,document.querySelector('.atlas-stage canvas')?.dataset.rasters].join()
  for(let same=0,last='';same<5;await frame()){
    const now=shape()
    same=now===last?same+1:0;last=now
  }
})

async function run(browser,mode){
  const judge=await browser.newPage()
  const sides=await Promise.all([port,port+1].map(p=>open(browser,'http://127.0.0.1:'+p+'/',modes[mode])))
  let steps=0,shots=0
  const specks=[]
  async function step(title,work,{shot=false,store=false}={}){
    steps++
    const results=await Promise.all(sides.map(async({page,errors})=>{
      let failure=''
      try{await work(page)}catch(error){failure=String(error).split('\n')[0]}
      await settle(page)
      if(store)await page.waitForTimeout(700)
      const state=await page.evaluate(capture,!!process.env.IGNORE_RASTERS)
      state.failure=failure;state.errors=errors.splice(0).join('\n')
      if(store)state.stored=await page.evaluate(stored)
      return state
    }))
    const [a,b]=results
    // Cross fades and the overview raster may still be running. Ask again.
    let off=shot?Infinity:0
    for(let tries=0;off&&tries<12;tries++){
      if(tries)await sides[0].page.waitForTimeout(150)
      const images=await Promise.all(sides.map(s=>s.page.screenshot({animations:'disabled',caret:'hide',style:'#notice{visibility:hidden}'})))
      off=await judge.evaluate(distance,images.map(i=>i.toString('base64')))
      if(tries===11&&off>allowance)images.forEach((image,i)=>writeFileSync(join(tmpdir(),'map-identity-'+i+'.png'),image))
    }
    if(off>allowance)throw Error(`${mode} · ${title} · screen: ${off} channels differ`)
    if(off)specks.push(title+' '+off)
    for(const key of Object.keys(a)){
      if(a[key]===b[key])continue
      let i=0
      while(a[key][i]===b[key][i])i++
      throw Error(`${mode} · ${title} · ${key} differs at ${i}\n- ${a[key].slice?.(Math.max(0,i-80),i+160)}\n+ ${b[key].slice?.(Math.max(0,i-80),i+160)}`)
    }
    if(shot)shots++
    if(process.env.VERBOSE)console.log(mode,title,a.failure||'',a.errors||'',a.log.length)
    return a
  }
  const press=async(p,key)=>{
    await p.evaluate(k=>document.querySelector('[data-map="'+k+'"]')?.click(),key)
    if(['export','bundle'].includes(key))await p.waitForFunction(()=>window.probeLog.some(l=>/^(file|notice)/.test(l)))
  }
  const act=(key,title=key,options)=>step(title,p=>press(p,key),options)
  const field=(id,value,title=id+' '+value)=>step(title,p=>p.evaluate(([id,value])=>{
    const f=document.getElementById(id)
    if(typeof value==='boolean')f.checked=value;else f.value=value
    f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))
  },[id,value]))
  const point=async(p,x,y)=>{
    await p.locator('.atlas-stage').evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}))
    const b=await p.locator('.atlas-overlay').boundingBox()
    return [b.x+b.width*x,b.y+b.height*y]
  }
  // Coordinates are fractions of the visible map.
  const drag=async(p,points,{button='left',keys=[]}={})=>{
    for(const k of keys)await p.keyboard.down(k)
    for(const [i,[x,y]] of points.entries()){
      const [u,v]=await point(p,x,y)
      await p.mouse.move(u,v,{steps:i?4:1})
      await frames(p)
      if(!i)await p.mouse.down({button})
    }
    await p.mouse.up({button})
    for(const k of keys)await p.keyboard.up(k)
  }
  const draw=(tool,points,options)=>step('draw '+tool,async p=>{
    await p.evaluate(tool=>{
      const f=document.querySelector('#tool')
      f.value=tool;f.dispatchEvent(new Event('change',{bubbles:true}))
    },tool)
    await drag(p,points)
  },options)
  const gesture=(title,points,options)=>step(title,p=>drag(p,points,options),{shot:true})
  const keys=(...list)=>step('keys '+list.join(' '),async p=>{
    await p.locator('.atlas-stage').focus()
    for(const k of list)await p.keyboard.press(k)
  })
  const wheel=(title,dy,modifier)=>step(title,async p=>{
    await p.mouse.move(...await point(p,.6,.4))
    if(modifier)await p.keyboard.down(modifier)
    await p.mouse.wheel(0,dy)
    if(modifier)await p.keyboard.up(modifier)
  },{shot:true})
  const box=[[.02,.02],[.98,.98]],shot={shot:true}

  await step('open maps',p=>p.locator('nav [data-id="Maps"]').first().click(),shot)
  if(mode==='studio')await step('open studio',p=>p.locator('[data-map="expand"]').click(),shot)
  // The session named in the plan.
  await draw('coast',[[.2,.2],[.5,.3],[.7,.6],[.3,.7]],shot)
  await draw('land',[[.1,.1],[.4,.1],[.4,.4],[.1,.5]],shot)
  await draw('tree',[[.3,.3],[.6,.35]],shot)
  await draw('road',[[.2,.8],[.5,.6],[.8,.8]],shot)
  await draw('river',[[.6,.1],[.55,.5],[.6,.9]],shot)
  await draw('room',[[.65,.2],[.85,.4]],shot)
  await draw('label',[[.5,.15]],shot)
  await draw('pin',[[.45,.5]],shot)
  for(const key of ['undo','undo','undo','redo','redo','redo'])await act(key)
  await field('sheetName','Upper');await act('newLayer')
  await draw('house',[[.75,.75]],shot)
  await field('sheetOpacity','.5');await act('cloneLayer');await act('lower');await act('raise')
  await field('sheetHidden',true);await field('sheetHidden',false)
  await field('sheet','')
  await draw('select',box,shot)
  await act('group');await gesture('move group',[[.75,.75],[.8,.7]]);await act('ungroup')
  await act('above');await draw('room',[[.3,.3],[.6,.6]],shot);await act('below')
  await field('floor','0')
  await draw('stairLink',[[.7,.3]],shot)
  await act('in','zoom in',shot);await act('out','zoom out',shot)
  for(const i of [1,2,3])await wheel('wheel in '+i,-240)
  await gesture('middle pan',[[.5,.5],[.4,.45]],{button:'middle'})
  await gesture('right pan',[[.5,.5],[.55,.6]],{button:'right'})
  await gesture('alt pan',[[.5,.5],[.45,.6]],{keys:['Alt']})
  await wheel('wheel out',200);await wheel('size',-120,'Shift');await wheel('turn',120,'Control')
  await act('fit','fit',shot)
  await step('map title',p=>p.locator('#mapTitle').fill('The Briar Sea'))
  await act('checkpoint','unnamed checkpoint')
  await field('checkpointName','First');await act('checkpoint')
  await step('draft',()=>{},{store:true})
  await act('save','save',{shot:true,store:true})
  await step('reload',async p=>{await p.reload();await p.locator('nav [data-id="Maps"]').first().click()},{shot:true,store:true})
  // Unsaved work comes back as a draft.
  await draw('tower',[[.5,.5]])
  await step('draft written',()=>{},{store:true})
  await step('reload with a draft',async p=>{await p.reload();await p.locator('nav [data-id="Maps"]').first().click()},{shot:true,store:true})
  await draw('well',[[.4,.4]]);await step('no new draft while one waits',()=>{},{store:true})
  await act('resume','resume',{store:true});await act('save','save draft',{store:true})
  // Every tool: a tap, a drag and a longer stroke.
  const tools=await sides[0].page.locator('#tool option').evaluateAll(list=>list.map(o=>o.value))
  for(const [i,tool] of tools.entries()){
    const x=.1+.8*(i%9)/9,y=.15+.7*(i%7)/7
    await draw(tool,[[x,y]])
    if(!repeatedStamp(i,tool))await draw(tool,[[x,y],[x+.1,y+.05],[x+.03,y+.14]])
  }
  await act('fit')
  for(const mode of ['Single','Trail','Line','Brush','Area']){
    await field('placement',mode)
    for(const box of ['noOverlap','mix','upright','depth','stampShade','magnet','snap'])await field(box,steps%2===0)
    await draw('motif',[[.2,.3],[.4,.5],[.7,.4]])
    await draw('castle',[[.3,.6],[.6,.7]])
  }
  await step('hold a stamp stroke',async p=>{
    await p.mouse.move(...await point(p,.3,.3));await p.mouse.down()
    await p.mouse.move(...await point(p,.6,.6),{steps:5})
  },shot)
  await step('release it',p=>p.mouse.up(),shot)
  await step('cancel a stroke',async p=>{
    await p.mouse.move(...await point(p,.3,.3));await p.mouse.down()
    await p.mouse.move(...await point(p,.6,.6),{steps:5});await p.keyboard.press('Escape');await p.mouse.up()
  },shot)
  await field('grid',true)
  for(const type of ['hex','isometric','square']){await field('gridType',type);await draw('pine',[[.33,.41]],shot)}
  // Selection, transforms, nodes and the context menu.
  await act('fit');await field('multi',false)
  await draw('select',box);await act('delete','clear the map',shot)
  await draw('tower',[[.5,.5]]);await draw('road',[[.2,.2],[.4,.3],[.6,.2]]);await draw('road',[[.6,.3],[.8,.4]])
  await draw('select',[[.5,.5]],shot)
  await step('hover handles',async p=>p.mouse.move(...await point(p,.55,.45)),shot)
  for(const handle of ['rotate','scale'])for(const key of ['','Shift'])await step(handle+key,async p=>{
    const b=await p.locator('[data-transform="'+handle+'"]').boundingBox({timeout:1000})
    if(key)await p.keyboard.down(key)
    await p.mouse.move(b.x+b.width/2,b.y+b.height/2);await p.mouse.down()
    await p.mouse.move(b.x+60,b.y+40,{steps:4});await p.mouse.up()
    if(key)await p.keyboard.up(key)
  },shot)
  await step('context menu',async p=>p.mouse.click(...await point(p,.5,.5),{button:'right'}),shot)
  await step('menu keys',async p=>{for(const k of ['ArrowDown','ArrowDown','ArrowUp','Enter'])await p.keyboard.press(k)},shot)
  await step('empty menu',async p=>p.mouse.click(...await point(p,.05,.9),{button:'right'}),shot)
  await step('close menu',p=>p.keyboard.press('Escape'),shot)
  await step('double click',async p=>p.mouse.dblclick(...await point(p,.5,.5)),shot)
  await act('fit')
  for(const list of [['ArrowRight','Shift+ArrowDown','Alt+ArrowLeft'],['Control+d'],['Control+c','Control+v'],['Control+z','Control+y'],
    ['Control+]','Control+['],['h','j'],['w','s','Shift+w','e','d','.',','],['Control+g','Control+Shift+g'],['Delete'],['Control+z'],
    ['b'],['m','x','x'],['t'],['o'],['v'],['f'],['Escape'],['Control+k'],['Escape'],['?'],['Escape'],['Tab'],['Tab']])await keys(...list)
  await keys('l')
  for(const [x,y] of [[.2,.6],[.4,.7],[.6,.6]])await step('plot '+x,async p=>p.mouse.click(...await point(p,x,y)),shot)
  await keys('Backspace');await keys('Enter');await keys('r')
  for(const [x,y] of [[.2,.6],[.4,.7],[.6,.6]])await step('region '+x,async p=>p.mouse.click(...await point(p,x,y)))
  await step('finish region',async p=>p.mouse.click(...await point(p,.62,.6),{button:'right'}),shot)
  await step('stop plotting',p=>p.evaluate(()=>{const f=document.querySelector('#plotPath');if(f?.checked)f.click()}))
  await draw('nodes',[[.4,.3]]);await gesture('drag node',[[.4,.3],[.42,.4]])
  for(const key of ['insert','removeNode','curve','applyWidth','splitPath','joinPaths'])
    await step('node '+key,p=>p.evaluate(k=>document.querySelector('[data-map="'+k+'"]')?.click(),key),shot)
  if(modes[mode].hasTouch)await step('pinch',async p=>{
    const client=await p.context().newCDPSession(p),[x,y]=await point(p,.5,.5)
    const send=(type,d)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
      {x:x-d,y:y-d/2,id:1},{x:x+d,y:y+d/2,id:2}]})
    await send('touchStart',20)
    for(const d of [30,40,55,70]){await send('touchMove',d);await frames(p)}
    await send('touchEnd',0)
  },shot)
  await act('fit')
  // Every other button, with one mark selected and then with all of them.
  const skip=['wizard','new','child','cropChild','discard','present','expand','save','notes','journal','duplicateBranch','realmChildren']
  for(const pass of ['one','all']){
    const list=await sides[0].page.locator('[data-map]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.map))])
    await act('fit')
    for(const key of list.filter(k=>!skip.includes(k))){
      await draw('select',pass==='one'?[[.5,.5]]:box)
      await act(key,pass+' · '+key)
    }
  }
  // Every field once.
  const fields=await sides[0].page.locator('.atlas input[id]:not([type=file]),.atlas select[id],.atlas textarea[id]').evaluateAll(nodes=>nodes.map(f=>
    [f.id,f.type==='checkbox'?!f.checked:f.tagName==='SELECT'?f.options[Math.min(1,f.options.length-1)]?.value:
      f.type==='color'?'#446688':f.type==='range'||f.type==='number'?f.min||'1':'Bramble']))
  for(const [id,value] of fields)if(value!==undefined&&!['parent','tool'].includes(id))await field(id,value)
  for(const list of ['data-layer','data-lock'])for(let i=0;i<4;i++)
    await step(list+i,p=>p.evaluate(([a,i])=>{for(let n=0;n<2;n++)document.querySelectorAll('['+a+']')[i].click()},[list,i]))
  await field('cols','44');await field('rows','20')
  for(const generator of await sides[0].page.locator('#generator option').evaluateAll(l=>l.map(o=>o.value))){
    await field('generator',generator);await act('generate','generate '+generator,shot);await act('reroll','reroll '+generator)
  }
  await field('historyStep','3','revisit');await act('redo')
  await field('checkpointName','Second');await act('checkpoint');await act('undo');await act('restorePoint')
  const file=(id,name,mimeType,buffer)=>step('file '+id,p=>p.locator('#'+id).setInputFiles({name,mimeType,buffer}),shot)
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
  await file('symbol','dot.png','image/png',png);await draw('custom',[[.5,.6]],shot)
  await file('symbol','dot.txt','text/plain',Buffer.from('no'))
  await file('heightFile','height.png','image/png',png)
  for(const format of ['png','svg','uvtt','dvtt']){await field('format',format);await act('export','export '+format)}
  await act('bundle')
  // Saving, linked maps, party marker and leaving.
  for(const key of ['notes','journal','child','duplicateBranch','realmChildren','present'])await act(key,key+' while unsaved',{store:true,shot:true})
  await step('close dialogs',p=>p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close())),shot)
  await step('open first map',p=>p.evaluate(()=>document.querySelector('[data-chart]')?.click()),{store:true,shot:true})
  await draw('party',[[.5,.5]]);await act('save','save party',{store:true})
  await draw('party',[[.7,.5]]);await act('save','move party',{store:true})
  await draw('select',[[.7,.5]]);await act('delete','lift party');await act('save','drop party',{store:true})
  await draw('city',[[.3,.3]]);await act('develop');await act('save','save town',{store:true})
  await draw('select',box);await act('cropChild','crop child',{store:true,shot:true})
  await draw('tree',[[.3,.3]])
  await step('blocked navigation',p=>p.evaluate(()=>document.querySelector('.atlas-tree [data-chart]').click()))
  await act('discard','discard',{store:true,shot:true})
  if(mode!=='android')await act('wizard','wizard',shot)
  if(mode!=='android')await step('create from the wizard',p=>p.locator('#mapWizard [type=submit]').click(),{store:true,shot:true})
  await step('close wizard',p=>p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close())))
  const stamp=await sides[0].page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=16;return c.toDataURL()})
  const archive=await (await pack({...blank(),shapes:[{id:'a',kind:'tower',points:[[9,9]],link:'elsewhere'}]},
    JSON.stringify({format:'grimoire-stamps',version:1,items:[{name:'Buoy',tags:['sea'],png:stamp}]}))).arrayBuffer()
  await file('bundleFile','Far shore.grimoiremap','application/zip',Buffer.from(archive))
  await step('archive stored',()=>{},{store:true})
  await step('move a branch',p=>p.evaluate(()=>{
    const [a,b]=[...document.querySelectorAll('.atlas-tree [data-chart]')].slice(-2),dataTransfer=new DataTransfer()
    for(const [node,type] of [[a,'dragstart'],[b,'dragover'],[b,'drop']])
      node.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}))
  }),{store:true,shot:true})
  await act('expand','expand',shot);await act('expand','collapse',shot)
  await step('leave maps',p=>p.locator('nav [data-id="NPCs"]').first().click(),{store:true,shot:true})
  await step('return',p=>p.locator('nav [data-id="Maps"]').first().click(),{store:true,shot:true})
  // Maps that an older or damaged vault can hold.
  for(const damage of ['legacy','unreadable'])await step(damage+' maps',async p=>{
    await p.evaluate(async damage=>{
      const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
      const store=db.transaction('records','readwrite').objectStore('records')
      const rows=await new Promise(done=>{const r=store.getAll();r.onsuccess=()=>done(r.result)})
      for(const row of rows.filter(r=>r.kind==='Atlas').slice(0,damage==='legacy'?1:9)){
        if(damage==='legacy'){delete row.fields.chart;row.fields.lines=[]}else row.fields.chart={cols:1}
        store.put(row,row.id)
      }
      await new Promise(done=>{store.transaction.oncomplete=done})
      db.close()
    },damage)
    await p.reload();await p.locator('nav [data-id="Maps"]').first().click()
  },shot)
  await Promise.all(sides.map(s=>s.page.context().close()))
  console.log(`${mode}: ${steps} steps identical, ${shots} full page screenshots identical`+
    (specks.length?', except for specks at: '+specks.join(', ')+' (channels)':''))
}
// Most stamps share one code path. Drag only the first few.
const repeatedStamp=(i,tool)=>i>48&&!'wall corridor door window light token sphere cone cube pin region fog reveal rectangle ellipse circle'.split(' ').includes(tool)

const servers=[]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
try{
  for(const [i,dir] of [before,after].entries())
    servers.push(await preview({logLevel:'error',build:{outDir:resolve(dir)},preview:{host:'127.0.0.1',port:port+i,strictPort:true}}))
  const list=wanted.length?wanted:Object.keys(modes)
  assert.ok(list.every(m=>modes[m]),'Unknown mode')
  for(const mode of list)await run(browser,mode)
}finally{
  await browser.close()
  for(const s of servers)await s.close()
}
