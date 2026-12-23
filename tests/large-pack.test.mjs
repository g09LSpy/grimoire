// A backup must always be possible, also for maps with large pictures and many versions.
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {exportPack,importPack,packSize} from '../src/packs/pack.ts'
import {share,unshare} from '../src/packs/share.ts'
import {withChanges} from '../src/core/settle.ts'
import {NewerFormatError} from '../src/sync/format.ts'
import {importPack as importOld} from './fixtures/app-0.7.0/src/packs/pack.ts'

const MiB=1024*1024
const picture=(mark,size)=>'data:image/png;base64,iVBORw0KGgo'+mark.repeat(size)
const chart=(image,n)=>({level:'World',cols:40,rows:24,shapes:[{id:'u',kind:'custom',image},{id:'n',kind:'pin',label:'Edit '+n}]})
/** A map as the editor saves it: twelve kept versions, each with the picture. */
function edited(image,edits=13){
  let row=entry('Atlas','Isle','',{chart:chart(image,0)})
  for(let i=1;i<=edits;i++)row=revise(row,{fields:{...row.fields,chart:chart(image,i)}})
  return row
}
const manifestOf=async pack=>{
  const size=new DataView(await pack.slice(0,30).arrayBuffer()).getUint32(18,true)
  return JSON.parse(await pack.slice(43,43+size).text())
}
// The checksum of a changed entry, so that only the contents are wrong.
async function rebuilt(pack,change){
  const {crc32}=await import('node:zlib')
  const bytes=Buffer.from(await pack.arrayBuffer()),files=[]
  let at=0
  while(bytes.readUInt32LE(at)===0x04034b50){
    const size=bytes.readUInt32LE(at+18),name=bytes.readUInt16LE(at+26),from=at+30+name
    files.push({name:bytes.subarray(at+30,from),data:bytes.subarray(from,from+size)})
    at=from+size
  }
  change(files)
  const parts=[],directory=[]
  let offset=0
  for(const {name,data} of files)for(const central of [false,true]){
    const base=central?2:0,head=Buffer.alloc(central?46:30)
    head.writeUInt32LE(central?0x02014b50:0x04034b50,0)
    if(central){head.writeUInt16LE(20,4);head.writeUInt32LE(offset,42)}
    head.writeUInt16LE(20,base+4);head.writeUInt16LE(33,base+12);head.writeUInt32LE(crc32(data),base+14)
    head.writeUInt32LE(data.length,base+18);head.writeUInt32LE(data.length,base+22);head.writeUInt16LE(name.length,base+26)
    if(central){directory.push(head,name);offset+=30+name.length+data.length}
    else parts.push(head,name,data)
  }
  const end=Buffer.alloc(22),size=directory.reduce((n,b)=>n+b.length,0)
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10)
  end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16)
  return new Blob([...parts,...directory,end])
}

test('a map whose versions repeat a large picture exports, and comes back exactly',async()=>{
  const image=picture('A',8*MiB),row=edited(image)
  assert.equal(row.history.length,12)
  const asset={id:'token',blob:new Blob(['token'],{type:'image/png'})}
  const records=[{...row,imageId:'token'},entry('Notes','Hidden','ünïcode')]
  const pack=await exportPack({records,assets:[asset]},true)
  assert.ok(pack.size<10*MiB,'the picture is stored once, not '+pack.size)
  assert.ok(Math.abs(packSize({records,assets:[asset]})-pack.size)<10000)
  const copy=await importPack(pack)
  assert.equal(JSON.stringify(copy.records),JSON.stringify(records))
  assert.equal(await copy.assets[0].blob.text(),'token')
  // Versions stay independent, as they are after a normal read.
  assert.notEqual(copy.records[0].history[0].fields.chart,copy.records[0].history[1].fields.chart)
  // The next backup of the restored vault is the same.
  assert.equal((await exportPack(copy,true)).size,pack.size)
})

test('a pack that fits keeps the old form, which 0.7.0 opens',async()=>{
  const records=[edited(picture('A',10000))]
  const pack=await exportPack({records,assets:[]})
  assert.equal((await manifestOf(pack)).version,1)
  assert.deepEqual((await importOld(pack)).records,records)
})

test('older apps refuse a large pack instead of misreading it',async()=>{
  const pack=await exportPack({records:[edited(picture('A',8*MiB))],assets:[]})
  const {version,format}=await manifestOf(pack)
  assert.deepEqual({version,format},{version:2,format:3})
  await assert.rejects(importOld(pack),/Unsupported pack manifest/)
  await assert.rejects(rebuilt(pack,files=>{
    files[0].data=Buffer.from(files[0].data.toString().replace('"format":3','"format":4'))
  }).then(importPack),NewerFormatError)
})

test('more than 20,000 entries can be backed up',async()=>{
  const row=entry('Notes','Many'),records=Array.from({length:20001},(_,i)=>({...row,id:'n'+i}))
  assert.equal((await importPack(await exportPack({records,assets:[]}))).records.length,20001)
})

test('a vault over the limit says how large it is',async()=>{
  const records=[edited(picture('A',3*MiB))]
  await assert.rejects(exportPack({records,assets:[]},true,2*MiB),/needs 4 MiB and there is room for 2 MiB/)
})

test('sharing does not change the records and keeps odd keys and values apart',()=>{
  const image=picture('B',5000),odd=JSON.parse('{"__proto__":{"image":"x"},"chart":null,"0":[null,{"chart":7}]}')
  const row={fields:{chart:chart(image,1),odd,list:[null,image],plain:{chart:[image]}}}
  const before=JSON.stringify(row),{shared,parts}=share([row,row])
  assert.equal(JSON.stringify(row),before)
  assert.equal(shared.filter(v=>v===image).length,1)
  const back=unshare(JSON.parse(JSON.stringify(shared)),JSON.parse(JSON.stringify(parts)))
  assert.equal(JSON.stringify(back),JSON.stringify([row,row]))
  assert.equal(Object.getPrototypeOf(back[0].fields.odd),Object.prototype)
})

test('charts beyond the limit for reading stay in place, so every pack can be read again',()=>{
  const rows=Array.from({length:6},(_,i)=>({fields:{chart:{...chart(picture('C',5000),i%2),text:'x'.repeat(9000)}}}))
  const limit=30000,{shared,parts}=share(rows,limit),copy=JSON.parse(JSON.stringify({shared,parts}))
  assert.equal(parts.filter(p=>p.value.fields.chart===null).length,3)
  assert.deepEqual(unshare(copy.shared,copy.parts,limit),rows)
})

test('a renamed map settles with a scene that was added meanwhile',()=>{
  const scene=n=>({name:'S'+n,at:n,chart:chart('',n)})
  const row=entry('Atlas','Isle','',{chart:chart('',1),checkpoints:[scene(1)]})
  const now=revise(row,{fields:{...row.fields,checkpoints:[...row.fields.checkpoints,scene(2)]}})
  const [settled]=withChanges([now],[revise(row,{title:'Renamed'})])
  assert.deepEqual([settled.title,settled.fields.checkpoints.length],['Renamed',2])
  // Two different new scenes: neither is dropped.
  assert.throws(()=>withChanges([now],[revise(row,{fields:{...row.fields,checkpoints:[...row.fields.checkpoints,scene(3)]}})]),/while you had it open/)
})

test('damaged references are refused',()=>{
  const value=()=>({a:null,b:1,list:[null]})
  const ok=ref=>unshare(['text'],[{value:value(),refs:[ref]}])
  assert.equal(ok([0,'a'])[0].a,'text')
  for(const ref of [[1,'a'],[-1,'a'],[0.5,'a'],['0','a'],[0],[0,'b'],[0,'c'],[0,'__proto__'],[0,'__proto__','x'],[0,'constructor'],[0,'list',1],[0,'a','x'],null])
    assert.throws(()=>ok(ref),/corrupt/,JSON.stringify(ref))
  assert.throws(()=>unshare([],[{value:{}}]),/corrupt/)
  assert.throws(()=>unshare([],[null]),/corrupt/)
  // A chart inside a chart could repeat itself without end.
  const loop={value:{x:null},refs:[[0,'x']]}
  assert.throws(()=>unshare([loop],[{value:{chart:null},refs:[[0,'chart']]}]),/corrupt/)
})

test('a small hostile pack cannot fill the memory',()=>{
  const big={value:{text:'x'.repeat(4*MiB)},refs:[]}
  const refs=Array.from({length:300},(_,i)=>[0,i])
  assert.throws(()=>unshare([big],[{value:Array(300).fill(null),refs}]),/too large to open/)
})

test('a large pack with wrong counts, lists or records is refused',async()=>{
  const pack=await exportPack({records:[edited(picture('A',8*MiB))],assets:[]})
  await importPack(await rebuilt(pack,()=>{}))
  const edit=(i,from,to)=>rebuilt(pack,files=>{
    const text=files[i].data.toString()
    assert.ok(text.includes(from),from)
    files[i].data=Buffer.from(text.replace(from,to))
  })
  for(const [i,from,to] of [[0,'"records":1','"records":2'],[0,'"shared":','"shared":1'],[0,'"parts":1','"parts":-1'],
    [2,'"role":"dm"','"role":"player"'],[2,'"revision":14','"revision":0']])
    await assert.rejects(edit(i,from,to).then(importPack),undefined,from)
  for(const at of [60,Math.floor(pack.size/2),pack.size-30]){
    const bytes=new Uint8Array(await pack.arrayBuffer())
    bytes[at]^=1
    await assert.rejects(importPack(new Blob([bytes])))
  }
})

test('versions do not repeat named scenes, and nothing else is left out',()=>{
  const scenes=[{name:'Dry',at:1,chart:chart('',1)}]
  const row=entry('Atlas','Isle','',{chart:chart('',1),checkpoints:scenes})
  const next=revise(row,{fields:{...row.fields,chart:chart('',2),checkpoints:[...scenes,{name:'Flood',at:2,chart:chart('',2)}]}})
  assert.equal(next.fields.checkpoints.length,2)
  assert.deepEqual(next.history[0].fields,{chart:chart('',1)})
  assert.equal(row.fields.checkpoints,scenes)
  // A new version that drops a scene leaves it in the version before.
  const cut=revise(next,{fields:{chart:chart('',3)}})
  assert.equal(cut.history[0].fields.checkpoints.length,2)
  assert.equal(revise(next,{title:'Renamed'}).history[0].fields.checkpoints,undefined)
})
