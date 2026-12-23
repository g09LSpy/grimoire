// A blank Chromium page on a local server that can import this project's modules directly, without a build.
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'vite'
import {chromium} from 'playwright'

export async function modulePage(root=fileURLToPath(new URL('..',import.meta.url))){
  const port=Number(process.env.GRIMOIRE_TEST_PORT)||4400
  const server=await createServer({root,configFile:false,logLevel:'error',appType:'custom',
    cacheDir:join(tmpdir(),'grimoire-vite-'+port),optimizeDeps:{noDiscovery:true},
    server:{port,strictPort:true,host:'127.0.0.1',hmr:false,watch:null}})
  server.middlewares.use((req,res)=>{
    res.setHeader('Content-Type','text/html')
    res.end('<!doctype html><title>Modules</title>')
  })
  await server.listen()
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
  const base='http://127.0.0.1:'+port+'/'
  const context=await browser.newContext()
  const open=async()=>{const page=await context.newPage();await page.goto(base);return page}
  return {base,open,page:await open(),close:async()=>{await browser.close();await server.close()}}
}
