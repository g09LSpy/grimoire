import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4173

const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
try {
  const origin='http://127.0.0.1:'+port
  const entry=JSON.parse(readFileSync('src-tauri/tauri.conf.json')).app.windows[0].url
  const upgrade=await browser.newPage()
  upgrade.setDefaultTimeout(7500)
  await upgrade.goto(origin+'/')
  await upgrade.waitForFunction(()=>navigator.serviceWorker.controller)
  await upgrade.evaluate(async()=>{
    localStorage.setItem('test-setting','preserved')
    const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('grimoire-')))
    await cache.put('/',new Response('Old interface'))
    await cache.delete('/native.html')
    await cache.delete('/native.js')
  })
  await upgrade.reload()
  await upgrade.getByText('Old interface').waitFor()
  await upgrade.addInitScript(()=>{window.__TAURI_INTERNALS__={}})
  for(let launch=0;launch<2;launch++){
    await upgrade.goto(origin+'/'+entry,{waitUntil:'commit'})
    await upgrade.locator('nav [data-id=Maps]').click()
    await upgrade.locator('[data-map="expand"]').click()
    await upgrade.locator('.atlas-studio').waitFor()
    assert.equal(await upgrade.evaluate(()=>localStorage.getItem('test-setting')),'preserved')
    await upgrade.goto(origin+'/classic.html')
    assert.equal(await upgrade.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0)
  }
  await upgrade.close()
  console.log('Legacy offline interface bypassed on upgrade and relaunch')
  const page=await browser.newPage({
    viewport:{width:1366,height:920},
    userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    serviceWorkers:'block'
  })
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.setDefaultTimeout(7500)
  await page.addInitScript(()=>{
    window.installs=[]
    window.__TAURI_INTERNALS__={
      async invoke(command,args){
        if(command==='check_update')return '0.3.0'
        if(command==='install_update'){
          window.installs.push(args)
          if(window.installs.length===1)throw Error('Verification failed')
          return
        }
        throw Error('Unexpected native call: '+command)
      }
    }
  })
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const installs=()=>page.evaluate(()=>window.installs)
  await page.goto('http://127.0.0.1:'+port+'/')
  await page.locator('[data-action="go"][data-id="Vault"]').first().click()
  await click('Check for updates')
  await click('Update to 0.3.0')
  await page.locator('dialog[open]').waitFor()
  assert.deepEqual(await installs(),[], 'Installation requires explicit confirmation')
  await click('Install update')
  await page.locator('dialog').getByText(/Verification failed/).waitFor()
  assert.deepEqual(await installs(),[{version:'0.3.0'}])
  await click('Install update')
  await page.waitForFunction(()=>window.installs.length===2)
  assert.deepEqual(await installs(),[{version:'0.3.0'},{version:'0.3.0'}])
  assert.deepEqual(errors,[])
  console.log('Windows update confirmation, failed verification and retry passed')
} finally {
  await browser.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}
