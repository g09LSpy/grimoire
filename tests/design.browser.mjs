import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4838

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{port:port,host:'127.0.0.1',strictPort:true}})
const p=await browser.newPage({viewport:{width:1366,height:768}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(7500)
async function open(){
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id="Maps"]').click()
  await p.locator('[data-map="expand"]').click()
  await p.locator('[data-studio-tool="paint"]').click()
}
try{
  await open()
  const shelf=p.locator('.studio-textures')
  const filter=shelf.getByLabel('Texture list')
  const preset=shelf.getByLabel('Brush preset')
  const texture=p.locator('#texture')
  const size=p.locator('#diameter')
  await shelf.getByLabel('Search textures').fill('Mead')
  await shelf.locator('[data-texture="Meadow"]').click()
  assert.equal(await texture.inputValue(),'Meadow')
  await shelf.getByRole('button',{name:'Favourite',exact:true}).click()
  await shelf.locator('summary').click()
  await size.fill('4')
  await shelf.getByLabel('Brush name',{exact:true}).fill('Wet moss')
  await shelf.getByText('Save current brush').click()
  await open()
  for(const list of ['Favourites','Recent']){
    await filter.selectOption(list)
    assert.equal(await shelf.locator('[data-texture]').count(),1)
    assert.equal(await shelf.locator('[data-texture]').getAttribute('data-texture'),'Meadow')
  }
  await shelf.locator('summary').click()
  assert.equal(await preset.inputValue(),'Wet moss')
  await shelf.getByRole('button',{name:'Apply',exact:true}).click()
  assert.equal(await size.inputValue(),'4')
  assert.equal(await texture.inputValue(),'Meadow')
  await shelf.getByText('Remove',{exact:true}).click()
  assert.ok(await preset.isDisabled())
  const stage=p.locator('.atlas-stage')
  await stage.focus()
  await p.keyboard.press('Tab')
  await p.locator('.studio-restore').waitFor()
  await p.keyboard.press('Tab')
  await p.keyboard.press('?')
  await p.locator('dialog.studio-help[open]').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('[data-map="expand"]').click()
  await p.locator('.atlas:not(.atlas-wide)').waitFor()
  // In a narrow window the controls return to their own place.
  await p.setViewportSize({width:820,height:900})
  await p.locator('.atlas-hand').waitFor()
  assert.equal(await p.locator('#workshop #diameter').inputValue(),'4')
  assert.deepEqual(errors,[])
  console.log('Studio texture favourites, recent textures, persistent brush settings and workspace restoration passed.')
}finally{
  await browser.close()
  server.httpServer.close()
}
