// What happens to typed words when saving is slow, refused or interrupted. The app around it is a stand-in.
import test from 'node:test'
import assert from 'node:assert/strict'
const shelf=new Map()
globalThis.localStorage={getItem:k=>shelf.get(k)??null,setItem:(k,v)=>shelf.set(k,v),removeItem:k=>shelf.delete(k)}
globalThis.document=Object.assign(new EventTarget(),{hidden:false})
globalThis.window=new EventTarget()
const {bridge}=await import('../src/features/characters/tracker-bridge.ts')
const {openDesk,lostWords}=await import('../src/features/session/desk.ts')
const wait=ms=>new Promise(done=>setTimeout(done,ms))

function desk(name,refuse=()=>''){
  let rows=[{id:'s',fields:{}}]
  const states=[],said=[],save=async(changes,added=[])=>{
    await wait(5)
    const why=refuse()
    if(why)throw Error(why)
    rows=[...rows.map(r=>changes.filter(c=>c.id===r.id).reduce((x,c)=>c.change(x),r)),...added]
    return rows
  }
  bridge.vault=()=>name
  bridge.saveRows=save
  bridge.notify=text=>said.push(text)
  const d=openDesk('s',rows,(r,field,text)=>({...r,fields:{...r.fields,[field]:text}}),state=>states.push(state),field=>field.includes('|')?['- '+field]:undefined)
  return {d,states,said,fields:()=>rows[0].fields}
}

test('typed words go along with the next change, and what is typed during a save follows',async()=>{
  const {d,fields}=desk('a')
  d.type('Start','one')
  const saving=d.save([{id:'s',change:r=>({...r,fields:{...r.fields,ticked:true}})}])
  await wait(1)
  assert.equal(d.typed('Start'),'one','still shown while it is being saved')
  d.type('Start','one two')
  await saving
  assert.deepEqual(fields(),{Start:'one',ticked:true})
  await d.close()
  assert.equal(fields().Start,'one two')
})
test('a short save of another page is waited for',async()=>{
  let busy=2
  const {d,fields}=desk('b',()=>busy-->0?'Another change is being saved.':'')
  d.type('Start','words')
  await d.flush()
  assert.equal(fields().Start,'words')
  await d.close()
})
test('refused words stay on the device until they are saved or dropped',async()=>{
  let why='The disk is full.'
  const {d,states,said}=desk('c',()=>why)
  d.type('Start','precious')
  d.type('secret|n0','a secret')
  await assert.rejects(d.flush(),/disk/)
  assert.equal(states.at(-1),'failed')
  assert.equal(await bridge.settle(),false,'the first try to leave stays')
  assert.equal(await bridge.settle(),true)
  assert.equal(said.length,2)
  await d.close()
  assert.deepEqual(lostWords('s').map(x=>[x.name,x.text,x.raws]),[['Start','precious',undefined],['secret|n0','a secret',['- secret|n0']]])

  // The next visit keeps them beside what is typed then, and forgets only what was decided.
  why=''
  const again=desk('c',()=>why).d
  again.type('Rewards','gold')
  await again.flush()
  assert.equal(lostWords('s').length,2)
  again.lose([])
  assert.deepEqual(lostWords('s'),[])
  await again.close()
})
test('words that could be saved after all are not offered again',async()=>{
  let why='Not now.'
  const {d,fields}=desk('d',()=>why)
  d.type('Start','late')
  await d.flush().catch(()=>{})
  assert.equal(lostWords('s').length,1)
  why=''
  await d.flush()
  assert.equal(fields().Start,'late')
  assert.deepEqual(lostWords('s'),[])
  await d.close()
})
test('closing the window keeps what was not saved',async()=>{
  const {d}=desk('e')
  d.type('Start','just typed')
  window.dispatchEvent(new Event('beforeunload'))
  assert.deepEqual(lostWords('s').map(x=>x.text),['just typed'])
  await d.close()
  assert.deepEqual(lostWords('s'),[],'and the save that still came through clears it')
})
