import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const server=await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true}})
const browser=await chromium.launch()
try {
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
  await page.goto('http://127.0.0.1:4173/')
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
