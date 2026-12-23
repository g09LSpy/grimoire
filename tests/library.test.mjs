import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {hydrate,craft} from '../src/features/library/data.ts'
import {holdingOf} from '../src/features/gear/holding.ts'
import {putIn,takeOut} from '../src/features/gear/trades.ts'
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
 const next=putIn(hero.id,{id:club.id,title:club.title,qty:2},-20).change(hero),at={key:club.id+'|',nth:0}
 assert.equal(next.fields.purse,0)
 assert.equal(next.fields.pack[0].qty,2)
 assert.throws(()=>takeOut(hero.id,at,3).change(next))
 assert.throws(()=>putIn(hero.id,{id:club.id,title:club.title,qty:1},-1).change(next))
 assert.deepEqual(holdingOf(takeOut(hero.id,at,2,10).change(next)),{pack:[],purse:10})
 assert.equal(hero.fields.purse,20)
})
