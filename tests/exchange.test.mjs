// The sync between laptop and phone, over a pipe in memory that can break at any message.
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {clashes,resolve} from '../src/sync/merge.ts'
import {ChangedMeanwhile,changedSince,compare,exchange,mark,nothing} from '../src/sync/exchange.ts'

function pipe(breakAt=Infinity){
  const queues=[[],[]],waiting=[[],[]]
  let count=0,broken=false
  const stop=()=>{broken=true;for(const list of waiting)for(const w of list.splice(0))w.no(Error('Connection lost'))}
  const end=me=>({
    async send(data){
      if(broken||++count>breakAt){stop();throw Error('Connection lost')}
      const copy=data.slice(),next=waiting[1-me].shift()
      if(next)next.yes(copy);else queues[1-me].push(copy)
    },
    receive(){
      if(queues[me].length)return Promise.resolve(queues[me].shift())
      if(broken)return Promise.reject(Error('Connection lost'))
      return new Promise((yes,no)=>waiting[me].push({yes,no}))
    }
  })
  return {ends:[end(0),end(1)],stop,count:()=>count}
}
function device(side,records=[],assets=[]){
  const d={side,version:'1.0.0',vault:{records,assets,version:records.length?1:0},memory:nothing(),backups:[],held:false,saves:0,
    read:()=>({vault:d.vault,memory:d.memory}),
    hold(vault){if(vault!==d.vault)return false;d.held=true;return true},
    release(){d.held=false},
    async save(vault,memory){
      if(d.failSave){d.failSave=false;throw Error('Disk full')}
      if(vault){d.backups.push(d.vault.records);d.vault={...vault,version:vault.version+1};d.saves++}
      d.memory=structuredClone(memory)
    },
    get(title){return d.vault.records.find(r=>r.title===title)},
    set(title,patch){d.vault={...d.vault,records:d.vault.records.map(r=>r.title===title?revise(r,patch):r)}},
    add(...rows){d.vault={...d.vault,records:[...d.vault.records,...rows]}},
    drop(...titles){d.vault={...d.vault,records:d.vault.records.filter(r=>!titles.includes(r.title))}}
  }
  return d
}
async function sync(laptop,phone,breakAt){
  for(const d of [laptop,phone])d.memory.answers=d.memory.answers.map(a=>({own:mark(d.vault.records.find(r=>r.id===a.id)),...a}))
  const p=pipe(breakAt)
  const results=await Promise.allSettled([exchange(p.ends[0],laptop),exchange(p.ends[1],phone)].map(x=>x.catch(err=>{p.stop();throw err})))
  assert.equal(laptop.held||phone.held,false,'nobody is left waiting')
  return {results,ok:results.every(r=>r.status==='fulfilled'),count:p.count()}
}
const must=async(laptop,phone)=>{
  const {results}=await sync(laptop,phone)
  for(const r of results)if(r.status==='rejected')throw r.reason
  return results[0].value
}
const same=(a,b)=>assert.equal(JSON.stringify(a.vault.records),JSON.stringify(b.vault.records))
const pair=async(...rows)=>{const l=device('laptop',rows),p=device('phone');await must(l,p);return [l,p]}

test('an empty phone gets everything, pictures too, and then changes go both ways',async()=>{
  const blob=new Blob([new Uint8Array(2500000).fill(7)],{type:'image/png'})
  const l=device('laptop',[entry('Campaign','C'),{...entry('NPCs','Elena'),imageId:'pic'}],[{id:'pic',blob}]),p=device('phone')
  assert.deepEqual(await must(l,p),{received:0,sent:2,questions:0})
  same(l,p)
  assert.equal(p.vault.assets[0].blob.type,'image/png')
  assert.deepEqual(new Uint8Array(await p.vault.assets[0].blob.arrayBuffer()),new Uint8Array(await blob.arrayBuffer()))
  p.set('Elena',{body:'Met at the docks'});p.add(entry('Notes','From the phone'));l.add(entry('Quests','From the laptop'))
  p.vault.assets=[...p.vault.assets,{id:'two',blob:new Blob(['x'])}]
  await must(l,p)
  same(l,p)
  assert.equal(l.get('Elena').body,'Met at the docks')
  assert.ok(l.get('From the phone')&&p.get('From the laptop')&&l.vault.assets.length===2)
  const saves=[l.saves,p.saves],known=[l.memory,p.memory]
  assert.deepEqual(await must(l,p),{received:0,sent:0,questions:0})
  assert.deepEqual([l.saves,p.saves],saves,'a sync without changes writes nothing')
  assert.ok(l.memory.points===known[0].points&&p.memory.points===known[1].points)
})

test('different parts of one entry come together, notes of both stay, and the old versions are kept',async()=>{
  const [l,p]=await pair(entry('Characters','Mira','',{hero:{hp:20,story:'',spells:['Light']},Town:'Oak'}))
  l.set('Mira',{fields:{...l.get('Mira').fields,hero:{hp:20,story:'Born at sea',spells:['Light']}},notes:[{text:'laptop',at:'2026-01-02',pinned:false}],tags:['a']})
  p.set('Mira',{fields:{...p.get('Mira').fields,hero:{hp:7,story:'',spells:['Light']}},notes:[{text:'phone',at:'2026-01-03',pinned:false}],tags:['b']})
  assert.equal((await must(l,p)).questions,0)
  same(l,p)
  const mira=l.get('Mira')
  assert.deepEqual(mira.fields.hero,{hp:7,story:'Born at sea',spells:['Light']})
  assert.deepEqual(mira.notes.map(n=>n.text),['phone','laptop'])
  assert.deepEqual(mira.tags,['a','b'])
  assert.ok(mira.history.some(h=>h.fields.hero.hp===7&&h.fields.hero.story==='')&&mira.history.some(h=>h.fields.hero.hp===20&&h.fields.hero.story))
})

test('the same thing changed on both waits for the DM, and the answer of either device counts',async()=>{
  for(const [who,choice] of [['laptop','local'],['laptop','incoming'],['phone','local'],['phone','incoming']]){
    const [l,p]=await pair(entry('NPCs','Elena','old'),entry('Notes','Other'))
    l.set('Elena',{body:'laptop',tags:['l']});p.set('Elena',{body:'phone',tags:['p']});p.set('Other',{body:'goes on'})
    assert.equal((await must(l,p)).questions,1)
    assert.equal(l.get('Elena').body,'laptop');assert.equal(p.get('Elena').body,'phone')
    assert.equal(l.get('Other').body,'goes on','the rest is not held up')
    // Asking again changes nothing, and does not ask twice.
    assert.equal((await must(l,p)).questions,1)
    const [q]=p.memory.questions
    assert.equal(l.memory.questions[0].id,q.id)
    const conflict={base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]}
    assert.deepEqual(clashes(conflict),['body'])
    const row=resolve(conflict,()=>choice),d=who==='laptop'?l:p
    d.vault={...d.vault,records:d.vault.records.map(r=>r.id===row.id?row:r)}
    d.memory.answers=[{id:row.id,seen:mark((who==='laptop'?q.phone:q.laptop)[0])}]
    assert.equal((await must(l,p)).questions,0)
    same(l,p)
    assert.equal(l.get('Elena').body,choice==='local'?'laptop':'phone')
    assert.deepEqual([...l.get('Elena').tags].sort(),['l','p'])
    assert.ok(l.get('Elena').history.some(h=>h.body===(choice==='local'?'phone':'laptop')),'the other text is in the history')
  }
})

test('an answer does not count for a version that the DM never saw',async()=>{
  const [l,p]=await pair(entry('NPCs','Elena'))
  l.set('Elena',{body:'laptop'});p.set('Elena',{body:'phone'})
  await must(l,p)
  l.memory.answers=[{id:l.get('Elena').id,seen:mark(p.get('Elena'))}]
  p.set('Elena',{body:'phone, later'})
  assert.equal((await must(l,p)).questions,1)
  assert.equal(p.get('Elena').body,'phone, later')
})

test('deletions go both ways, and one that meets a change is a question',async()=>{
  const [l,p]=await pair(entry('Notes','A'),entry('Notes','B'),entry('Notes','C'),entry('Notes','D'),entry('Notes','E'))
  l.drop('A','C');p.drop('B');p.set('C',{body:'still needed'})
  assert.equal((await must(l,p)).questions,1)
  assert.deepEqual(l.vault.records.map(r=>r.title),['D','E'])
  assert.deepEqual(p.vault.records.map(r=>r.title).sort(),['C','D','E'])
  const [q]=l.memory.questions,[row]=q.phone
  assert.equal(q.laptop.length,0)
  // Kept, on the laptop.
  l.add(row);l.memory.answers=[{id:q.id,seen:mark(row)}]
  assert.equal((await must(l,p)).questions,0)
  same(l,p);assert.equal(l.get('C').body,'still needed')
  // Deleted, on the device that no longer has it.
  l.drop('D');p.set('D',{body:'x'});await must(l,p)
  l.memory.answers=[{id:l.memory.questions[0].id,seen:mark(p.get('D'))}]
  assert.equal((await must(l,p)).questions,0)
  assert.equal(p.get('D'),undefined);same(l,p)
  // Kept, on the device that still has it.
  p.drop('C');l.set('C',{body:'y'});await must(l,p)
  l.memory.answers=[{id:l.memory.questions[0].id,seen:'none'}]
  assert.equal((await must(l,p)).questions,0)
  assert.equal(p.get('C').body,'y');same(l,p)
})

test('an answer does not count after a restore, or in an app that lost everything',async()=>{
  for(const how of ['restore','empty']){
    const [l,p]=await pair(entry('NPCs','Elena','old'),entry('Notes','B')),first=l.get('Elena')
    l.set('Elena',{body:'laptop'});p.set('Elena',{body:'phone'});await must(l,p)
    const [q]=l.memory.questions,row=resolve({base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]},()=>'incoming')
    l.memory.answers=[{id:row.id,seen:mark(q.phone[0]),own:mark(row)}]
    if(how==='restore')l.vault={...l.vault,records:[{...first,body:'older still'},l.get('B')]}
    else l.vault={records:[],assets:[],version:0}
    assert.equal((await must(l,p)).questions,how==='restore'?1:0)
    assert.equal(p.get('Elena').body,'phone')
  }
})

test('the version that was not chosen stays, however old it is',async()=>{
  const [l,p]=await pair(entry('NPCs','Elena','old'))
  p.vault={...p.vault,records:p.vault.records.map(r=>({...revise(r,{body:'phone'}),updatedAt:'2026-01-01T00:00:00.000Z'}))}
  for(let i=0;i<14;i++)l.set('Elena',{body:'laptop '+i})
  await must(l,p)
  const [q]=l.memory.questions,row=resolve({base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]},()=>'local')
  assert.equal(row.history.length,12)
  assert.ok(row.history.some(h=>h.body==='phone'))
})

test('what the laptop deleted after a sync that the phone never finished stays deleted',async()=>{
  const [l,p]=await pair(entry('Notes','A'))
  p.add(entry('Notes','New'));p.failSave=true
  await sync(l,p)
  assert.ok(l.get('New'))
  l.drop('New')
  assert.equal((await must(l,p)).questions,0)
  assert.equal(p.get('New'),undefined);same(l,p)
})

test('different campaigns are only put together when the DM pairs them',async()=>{
  const l=device('laptop',[entry('Notes','A')]),p=device('phone',[entry('Notes','B')])
  assert.match(String((await sync(l,p)).results[1].reason),/different campaigns/)
  l.join=true
  await must(l,p);same(l,p);assert.equal(l.vault.records.length,2)
})

test('entries that differ only in their number are no question',async()=>{
  const row=entry('Notes','A','same'),l=device('laptop',[row]),p=device('phone',[{...row,revision:3,updatedAt:'2026-02-02T00:00:00.000Z',tags:['x']}])
  assert.equal((await must(l,p)).questions,0)
  same(l,p);assert.deepEqual(l.get('A').tags,['x'])
})

test('a laptop that falls silent does not keep the phone waiting',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const [l,p]=await pair(entry('Notes','A')),q=pipe()
  l.set('A',{body:'x'});l.save=()=>new Promise(()=>{})
  const beat=globalThis.setInterval;globalThis.setInterval=()=>0
  exchange(q.ends[0],l).catch(()=>{})
  const there=exchange(q.ends[1],p)
  there.catch(()=>{})
  while(!p.held)await new Promise(done=>setImmediate(done))
  for(let i=0;i<20;i++)await new Promise(done=>setImmediate(done))
  t.mock.timers.tick(16000)
  await assert.rejects(there,/stopped answering/)
  globalThis.setInterval=beat
  assert.equal(p.held,false)
})

const map=(title,parent)=>({...entry('Atlas',title,'',{chart:{shapes:[],...(parent?{parent}:{})}})})
test('a deleted set of maps with a change in it waits as one',async()=>{
  const world=map('World'),land=map('Land',world.id),town=map('Town',land.id),other=map('Other')
  const [l,p]=await pair(world,land,town,other)
  l.drop('World','Land','Town');p.set('Town',{body:'the well is poisoned'})
  assert.equal((await must(l,p)).questions,1)
  assert.deepEqual(l.vault.records.map(r=>r.title),['Other'])
  assert.deepEqual(p.vault.records.map(r=>r.title).sort(),['Land','Other','Town','World'])
  const [q]=p.memory.questions
  assert.deepEqual([...q.ids].sort(),[land.id,town.id,world.id].sort())
  p.memory.answers=q.ids.map(id=>({id,seen:'none'}))
  assert.equal((await must(l,p)).questions,0)
  same(l,p);assert.equal(l.vault.records.length,4)
})

test('a new map under a deleted one waits, and maps never end up inside each other',async()=>{
  const world=map('World'),[l,p]=await pair(world,map('Other'))
  p.drop('World');l.add(map('Town',world.id))
  assert.equal((await must(l,p)).questions,1)
  assert.deepEqual(p.vault.records.map(r=>r.title),['Other'])
  const [q]=l.memory.questions
  l.memory.answers=q.ids.map(id=>({id,seen:'none'}))
  await must(l,p);same(l,p);assert.equal(p.vault.records.length,3)

  const under=(d,title,parent)=>d.set(title,{fields:{chart:{shapes:[],parent}}})
  under(l,'Other',world.id);under(p,'World',p.get('Other').id)
  await must(l,p);same(l,p)
  assert.equal(l.get('Other').fields.chart.parent,world.id)
  assert.equal(l.get('World').fields.chart.parent,undefined)
})

test('many entries that vanish at once are never deleted without asking',async()=>{
  const rows=Array.from({length:30},(_,i)=>entry('Notes','N'+i)),[l,p]=await pair(...rows)
  p.vault={...p.vault,records:rows.slice(0,2)}
  assert.equal((await must(l,p)).questions,1)
  assert.equal(l.vault.records.length,30)
  const [q]=l.memory.questions
  assert.ok(q.many&&q.laptop.length===28)
  // Bring them back.
  l.memory.answers=q.ids.map(id=>({id,seen:'none'}))
  await must(l,p);same(l,p);assert.equal(p.vault.records.length,30)
  // An app that lost everything is filled again, without a question.
  p.vault={records:[],assets:[],version:0}
  assert.equal((await must(l,p)).questions,0)
  same(l,p);assert.equal(l.vault.records.length,30)
  // Or they really should go.
  l.vault={...l.vault,records:rows.slice(0,2)};await must(l,p)
  l.memory.answers=l.memory.questions[0].ids.map(id=>({id,seen:mark(p.vault.records.find(r=>r.id===id))}))
  await must(l,p);same(l,p);assert.equal(p.vault.records.length,2)
})

test('after a pack on both devices the newer version wins, and only real differences are questions',async()=>{
  const old=[entry('Notes','A'),entry('Notes','B','x',{a:1,b:1}),entry('Notes','C')],l=device('laptop',old),p=device('phone',structuredClone(old))
  l.set('A',{body:'newer'});l.set('B',{fields:{a:2,b:1}});p.set('B',{fields:{a:1,b:2}});l.set('C',{body:'l'});p.set('C',{body:'p'})
  assert.equal((await must(l,p)).questions,1)
  assert.equal(p.get('A').body,'newer')
  assert.deepEqual(l.get('B').fields,{a:2,b:2})
  assert.equal(l.get('C').body,'l');assert.equal(p.get('C').body,'p')
})

test('a restored entry with an old number still counts as a change',async()=>{
  const [l,p]=await pair(entry('Notes','A','one'))
  const first=p.get('A')
  p.set('A',{body:'two'});await must(l,p)
  p.vault={...p.vault,records:[first]}
  await must(l,p)
  assert.equal(l.get('A').body,'one');same(l,p)
  assert.equal(changedSince([first],[{...first,revision:4,body:'z'}]).edits[0].revision,5)
})

test('other versions of the app do not sync, and say why',async()=>{
  const l=device('laptop',[entry('Notes','A')]),p=device('phone'),q=pipe()
  const send=q.ends[1].send
  q.ends[1].send=async d=>send(new TextEncoder().encode('\u0001'+new TextDecoder().decode(d.subarray(1)).replace('"protocol":1','"protocol":2')))
  const [a,b]=await Promise.allSettled([exchange(q.ends[0],l),exchange(q.ends[1],p)])
  assert.match(a.reason.message,/different versions/)
  assert.match(b.reason.message,/different versions/)
  assert.equal(p.saves,0)
})

test('a save during the sync stops it, and nothing is written',async()=>{
  for(const who of ['laptop','phone']){
    const [l,p]=await pair(entry('Notes','A')),d=who==='laptop'?l:p,read=d.read
    l.set('A',{body:'l'})
    d.read=()=>{const now=read();d.vault={...d.vault};return now}
    const {results}=await sync(l,p)
    assert.ok(results.every(r=>r.reason instanceof ChangedMeanwhile),String(results.map(r=>r.reason)))
    d.read=read
    await must(l,p);same(l,p)
  }
})

// A dice roll that can be repeated.
const dice=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
test('whatever breaks at whatever moment, both end up the same and no text is lost',async()=>{
  let questions=0,breaks=0
  for(let seed=1;seed<=60;seed++){
    const roll=dice(seed),pick=list=>list[Math.floor(roll()*list.length)]
    const [l,p]=await pair(...Array.from({length:14},(_,i)=>entry('Notes','N'+i,'',{a:0,b:0})))
    // The newest text of each entry on each device, until it is deleted on purpose.
    let n=0
    const written=new Set()
    for(let round=0;round<6;round++){
      for(const d of [l,p])for(let i=0;i<3;i++){
        const r=pick(d.vault.records),what=roll()
        if(!r)continue
        if(what<.12){
          const gone=JSON.stringify(r)
          for(const t of written)if(gone.includes(t+'"'))written.delete(t)
          d.drop(r.title)
        }
        else if(what<.3){const t='new'+seed+'.'+n++;d.add(entry('Notes',t));written.add(t)}
        else{const t='text'+seed+'.'+n++;d.set(r.title,what<.6?{body:t}:{notes:[{text:t,at:'2026',pinned:false},...r.notes]});if(what>=.6)written.add(t)}
      }
      const before=[l,p].map(d=>[JSON.stringify(d.vault.records),d.saves])
      if(roll()<.2)pick([l,p]).failSave=true
      const {ok}=await sync(l,p,roll()<.6?Math.floor(roll()*14):Infinity)
      l.failSave=p.failSave=false
      if(!ok){
        breaks++
        // Either a device has its old vault, or the whole new one.
        for(const [i,d] of [l,p].entries())assert.ok(d.saves===before[i][1]?JSON.stringify(d.vault.records)===before[i][0]:d.saves===before[i][1]+1)
      }
      if(roll()<.5)for(const d of [pick([l,p])])for(const q of d.memory.questions){
        questions++
        const mine=d.side==='laptop'?q.laptop:q.phone,theirs=d.side==='laptop'?q.phone:q.laptop
        if(mine.some(r=>JSON.stringify(d.vault.records.find(x=>x.id===r.id))!==JSON.stringify(r)))continue
        if(mine.length&&theirs.length){
          const row=resolve({base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]},()=>roll()<.5?'local':'incoming')
          d.vault={...d.vault,records:d.vault.records.map(r=>r.id===row.id?row:r)}
        }else if(!mine.length)d.add(...theirs.filter(r=>!d.vault.records.some(x=>x.id===r.id)))
        d.memory={...d.memory,answers:[...d.memory.answers,...q.ids.map(id=>({id,seen:mark(theirs.find(r=>r.id===id))}))]}
      }
    }
    // Answer what is left on the laptop by keeping everything, and sync until it is quiet.
    for(let i=0;i<4;i++){
      await must(l,p)
      for(const q of l.memory.questions){
        if(q.laptop.length&&q.phone.length)l.vault={...l.vault,records:l.vault.records.map(r=>r.id===q.id?resolve({base:q.base,local:q.laptop[0],incoming:q.phone[0],keys:[]},()=>'local'):r)}
        else l.add(...q.phone.filter(r=>!l.vault.records.some(x=>x.id===r.id)))
        l.memory.answers.push(...q.ids.map(id=>({id,seen:mark(q.phone.find(r=>r.id===id))})))
      }
    }
    assert.equal(l.memory.questions.length,0)
    assert.deepEqual(new Set(l.vault.records.map(r=>JSON.stringify(r))),new Set(p.vault.records.map(r=>JSON.stringify(r))),'seed '+seed)
    const all=JSON.stringify([l.vault,l.backups,p.backups])
    for(const t of written)assert.ok(all.includes(t+'"'),'seed '+seed+' lost '+t)
  }
  assert.ok(questions>20&&breaks>60,questions+' questions, '+breaks+' breaks')
})

test('10,000 entries are compared quickly',()=>{
  const rows=Array.from({length:10000},(_,i)=>entry('Notes','N'+i,'word '.repeat(60))),phone=rows.map((r,i)=>i%50?r:revise(r,{body:'x'}))
  const start=performance.now(),{questions,phone:next}=compare({laptop:rows,phone,base:rows,answers:{laptop:[],phone:[]}})
  assert.equal(questions.length,0);assert.equal(next.length,10000)
  assert.ok(performance.now()-start<2500,Math.round(performance.now()-start)+' ms')
})
