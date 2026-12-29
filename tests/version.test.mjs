import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {version} from '../src/core/version.ts'

const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
test('the app, the packages and the native shell carry one version',()=>{
  const lock=json('package-lock.json')
  assert.equal(json('package.json').version,version)
  assert.deepEqual([lock.version,lock.packages[''].version],[version,version])
  assert.equal(/^version = "(.+)"$/m.exec(fs.readFileSync('src-tauri/Cargo.toml','utf8'))[1],version)
  assert.equal(/^name = "grimoire"\r?\nversion = "(.+)"$/m.exec(fs.readFileSync('src-tauri/Cargo.lock','utf8'))[1],version)
  assert.equal(json('src-tauri/tauri.conf.json').version??version,version)
  // Nobody writes the number into a page by hand.
  assert.doesNotMatch(fs.readFileSync('src/sync/storage.ts','utf8'),/Grimoire \d/)
})
