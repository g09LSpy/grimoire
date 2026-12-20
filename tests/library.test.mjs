import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {hydrate,stock,craft} from '../src/features/library/data.ts'
const load=k=>JSON.parse(readFileSync(new URL('../src/data/rules/'+k+'.json',import.meta.url)))
test('SRD creature data usable in encounters',()=>{
 const rows=load('monsters').map(hydrate)
 assert.equal(rows.length,330)
 for(const r of rows){
   assert.ok(Number.isInteger(r.xp)&&r.xp>=0&&r.type&&r.size,r.title)
   for(const k of ['scores','saves'])assert.ok(r[k].length===6&&r[k].every(Number.isInteger),r.title)
 }
 assert.equal(rows[0].xp,5900)
 assert.equal(rows.find(x=>x.title==='White Dragon Wyrmling').xp,450)
})
test('nonmagical crafting and inventory reject overspending or negative stock',()=>{
 const club=hydrate(load('equipment')[0])
 assert.equal(club.price,10)
 assert.deepEqual(craft(5000),{days:5,cost:2500})
 const hero=entry('Characters','Mira','',{purse:20})
 const next=stock(hero,club,2,-20)
 assert.equal(next.fields.purse,0)
 assert.equal(next.fields.pack[0].qty,2)
 assert.throws(()=>stock(next,club,-3,0))
 assert.throws(()=>stock(next,club,1,-1))
 assert.deepEqual(stock(next,club,-2,10).fields.pack,[])
 assert.equal(hero.fields.purse,20)
})
