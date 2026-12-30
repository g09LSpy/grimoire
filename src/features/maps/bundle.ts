import {withPictures} from './pictures.ts'
import {mapTold} from './city/plan.ts'
import {readPack} from './packs.ts'
import {migrateChart,type Chart} from './model.ts'

// Private interchange of one map, or of a set of linked maps. ZIP STORE keeps sizes bounded before decoding.
// No filesystem extraction, platform dependencies, network requests or executable assets.
const limit=64*1024*1024, maxEntries=2049
const encode=new TextEncoder(), decode=new TextDecoder('utf-8',{fatal:true})
const prefix='data:image/png;base64,'
function check(value:unknown):asserts value{
  if(!value)throw Error('Invalid, oversized or damaged Grimoire map archive.')
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  for(let bit=0;bit<8;bit++)i=(i>>>1)^((i&1)?0xedb88320:0)
  return i
})
function crc32(data:Uint8Array){
  let n=0xffffffff
  // By index: a large map holds millions of bytes, and an iterator takes four times as long.
  for(let i=0;i<data.length;i++)n=(n>>>8)^crcTable[(n^data[i])&255]
  return (n^0xffffffff)>>>0
}
async function address(data:Uint8Array){
  check([137,80,78,71,13,10,26,10].every((v,i)=>v===data[i]))
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data.slice()))
  return 'assets/'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')+'.png'
}
function url(data:Uint8Array){
  let raw=''
  for(let i=0;i<data.length;i+=8192)raw+=String.fromCharCode(...data.subarray(i,i+8192))
  return prefix+btoa(raw)
}
function header(length:number){
  const bytes=new Uint8Array(length),view=new DataView(bytes.buffer)
  const word=(i:number,n:number)=>view.setUint16(i,n,true)
  const dword=(i:number,n:number)=>view.setUint32(i,n,true)
  return {bytes,word,dword}
}
function zip(files:Map<string,Uint8Array>){
  const contents:BlobPart[]=[],directory:BlobPart[]=[]
  let offset=0,size=0
  for(const [name,data] of files){
    const path=encode.encode(name),file=header(30),record=header(46)
    file.dword(0,0x04034b50);file.word(4,20);file.word(12,33) // 1980-01-01
    file.dword(14,crc32(data));file.dword(18,data.length);file.dword(22,data.length)
    file.word(26,path.length)
    record.dword(0,0x02014b50);record.word(4,20)
    record.bytes.set(file.bytes.subarray(4),6);record.dword(42,offset)
    contents.push(file.bytes,path,data.slice())
    directory.push(record.bytes,path)
    offset+=30+path.length+data.length
    size+=46+path.length
    check(offset+size+22<=limit)
  }
  const end=header(22)
  end.dword(0,0x06054b50);end.word(8,files.size);end.word(10,files.size)
  end.dword(12,size);end.dword(16,offset)
  return new Blob([...contents,...directory,end.bytes],{type:'application/zip'})
}
async function unzip(blob:Blob){
  check(blob.size>=22&&blob.size<=limit)
  const bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer)
  const word=(i:number)=>view.getUint16(i,true),dword=(i:number)=>view.getUint32(i,true)
  const end=bytes.length-22,count=word(end+10),start=dword(end+16)
  check(dword(end)===0x06054b50&&!dword(end+4)&&count>0&&count<=maxEntries&&
    word(end+8)===count&&start+dword(end+12)===end&&!word(end+20))
  const files=new Map<string,Uint8Array>()
  let offset=0,pos=start
  for(let i=0;i<count;i++){
    check(pos+46<=end&&offset+30<=start&&dword(pos)===0x02014b50&&
      dword(pos+42)===offset&&dword(offset)===0x04034b50)
    const length=word(offset+26),size=dword(offset+18)
    check(!dword(offset+6)&&size===dword(offset+22)&&!word(offset+28)&&
      !word(pos+30)&&!word(pos+32)&&!word(pos+34))
    check(pos+46+length<=end&&offset+30+length+size<=start)
    check(bytes.subarray(offset+4,offset+30).every((b,j)=>bytes[pos+6+j]===b))
    const name=decode.decode(bytes.subarray(offset+30,offset+30+length))
    check(!files.has(name)&&(name==='map.json'||/^assets\/[0-9a-f]{64}\.png$/.test(name))&&
      name===decode.decode(bytes.subarray(pos+46,pos+46+length)))
    const data=bytes.subarray(offset+30+length,offset+30+length+size)
    check(crc32(data)===dword(offset+14))
    files.set(name,data)
    offset+=30+length+size
    pos+=46+length
  }
  check(offset===start&&pos===end)
  return files
}

// Embedded images go into the archive once each, however many marks and maps show them.
function packer(){
  const assets=new Map<string,Uint8Array>(),names=new Map<string,string>()
  let total=0,expanded=0
  async function add(chart:Chart){
    const scene=migrateChart(withPictures(chart))
    for(const shape of scene.shapes){
      if(!shape.image)continue
      let path=names.get(shape.image)
      if(!path){
        check(shape.image.length<=limit*4/3+prefix.length)
        const data=Uint8Array.from(atob(shape.image.slice(prefix.length)),c=>c.charCodeAt(0))
        path=await address(data)
        names.set(shape.image,path)
        if(!assets.has(path))total+=data.length
        assets.set(path,data)
        check(total<=limit&&assets.size<maxEntries)
      }
      expanded+=prefix.length+4*Math.ceil(assets.get(path)!.length/3)
      check(expanded<=limit*2)
      shape.image=path
    }
    return scene
  }
  function finish(manifest:object){
    const json=encode.encode(JSON.stringify(manifest))
    check(expanded+json.length<=limit*2)
    return zip(new Map([['map.json',json],...assets]))
  }
  // Every map gets a copy of the pictures it uses when it is opened, so each copy counts.
  function count(pictures:Record<string,string>={}){
    for(const data of Object.values(pictures))expanded+=data.length
    check(expanded<=limit*2)
  }
  return {add,count,finish}
}
const stampsOf=(custom?:string)=>custom===undefined?undefined:readPack(custom)

export async function pack(chart:Chart,custom?:string):Promise<Blob>{
  const box=packer(),scene=await box.add(chart)
  return box.finish({format:'grimoiremap',version:1,chart:scene,stamps:stampsOf(custom)})
}

/** One map of a set. Its id is only a name inside the file: `parent` and the links of marks use it. */
export type SetMap={id:string,title:string,chart:Chart}
const setFormat='grimoiremaps',mostMaps=500
/** A set of linked maps in one file. The first map is the top one. Pictures of the DM's own are kept once for all maps. */
export async function packSet(maps:SetMap[],custom?:string):Promise<Blob>{
  const box=packer(),pictures:Record<string,string>={},out:SetMap[]=[],ids=new Set(maps.map(m=>m.id))
  for(const {id,title,chart} of maps){
    const {pictures:own,campaignId,parent,...scene}=await box.add(chart)
    Object.assign(pictures,own);box.count(own)
    // What belongs to the vault that made the file stays there. So does a link to a map that is not in it.
    // So does the party. What stood inside its marker becomes private, as when a branch is copied.
    const party=new Set(scene.shapes.filter(s=>s.kind==='party').map(s=>s.id))
    const shapes=scene.shapes.filter(s=>!party.has(s.id)).map(s=>({...s,...(party.has(s.site??'')?{site:undefined,dm:true}:{}),
      link:ids.has(s.link??'')?s.link:undefined,pinId:undefined,entityId:undefined}))
    const town=scene.city&&{city:mapTold(scene.city,({link})=>({link:ids.has(link??'')?link:undefined}))}
    out.push({id,title:title.trim().slice(0,300)||scene.level,chart:{...scene,...town,parent:out.length?parent:undefined,shapes}})
  }
  tree(out)
  return box.finish({format:setFormat,version:1,maps:out,pictures,stamps:stampsOf(custom)})
}
const isLink=(link:unknown)=>link===undefined||typeof link==='string'&&link!==''
// Every map below the first, each with one parent. A link may name a map of another file: whoever opens the file decides about that.
function tree(maps:SetMap[]){
  check(Array.isArray(maps)&&maps.length>0&&maps.length<=mostMaps)
  const index=new Map(maps.map(m=>[m?.id,m]))
  check(index.size===maps.length)
  const safe=new Set<string>([maps[0].id])
  for(const [i,m] of maps.entries()){
    check(typeof m.id==='string'&&m.id&&typeof m.title==='string'&&m.title.trim()&&m.title.length<=300&&Array.isArray(m.chart?.shapes))
    check(i?typeof m.chart.parent==='string':m.chart.parent===undefined)
    const path=new Set<string>()
    for(let at:SetMap|undefined=m;at&&!safe.has(at.id);at=index.get(at.chart.parent!)){
      check(!path.has(at.id)&&index.has(at.chart.parent!))
      path.add(at.id)
    }
    for(const id of path)safe.add(id)
    check(m.chart.shapes.every(s=>s&&typeof s==='object'&&isLink(s.link)))
    check([m.chart.city?.houses,m.chart.city?.stamps].every(l=>l===undefined||Array.isArray(l)&&l.every(o=>o&&typeof o==='object'&&isLink(o.link))))
  }
}

async function open(blob:Blob){
  const files=await unzip(blob),json=files.get('map.json')
  check(json)
  const manifest=JSON.parse(decode.decode(json)),images=new Map<string,string>()
  let expanded=json.length
  async function chart(input:Chart){
    for(const shape of input.shapes){
      check(shape&&typeof shape==='object')
      if(shape.image===undefined||shape.image==='')continue
      const name=shape.image,data=files.get(name)
      check(data&&name!=='map.json')
      if(!images.has(name)){
        check(await address(data)===name)
        images.set(name,url(data))
      }
      shape.image=images.get(name)
      expanded+=shape.image!.length
      check(expanded<=limit*2)
    }
    return migrateChart(input)
  }
  async function finish(receive?:(raw:string)=>Promise<void>){
    check(images.size===files.size-1)
    if(manifest.stamps===undefined)return
    const raw=JSON.stringify(manifest.stamps)
    readPack(raw)
    if(receive)await receive(raw)
  }
  const count=(size:number)=>{expanded+=size;check(expanded<=limit*2)}
  return {manifest,chart,count,finish}
}
const isMap=(m:any)=>m?.format==='grimoiremap'&&m.version===1&&Array.isArray(m.chart?.shapes)

export async function unpack(blob:Blob,receive?:(raw:string)=>Promise<void>):Promise<Chart>{
  const {manifest,chart,finish}=await open(blob)
  check(isMap(manifest))
  const scene=await chart(manifest.chart)
  await finish(receive)
  return scene
}
/** The maps in a file of either kind. A single map has no title of its own. */
export async function unpackMaps(blob:Blob,receive?:(raw:string)=>Promise<void>):Promise<SetMap[]>{
  const {manifest,chart,count,finish}=await open(blob)
  let maps:SetMap[]
  if(isMap(manifest)){
    // Links point at records of the vault that made the archive.
    const {parent,...scene}=await chart(manifest.chart)
    maps=[{id:'map',title:'',chart:{...scene,...scene.city&&{city:mapTold(scene.city,()=>({}))},shapes:scene.shapes.map(s=>({...s,link:undefined}))}}]
  }else{
    check(manifest?.format===setFormat&&manifest.version===1)
    tree(manifest.maps)
    const {pictures}=manifest
    check(pictures===undefined||pictures&&typeof pictures==='object'&&!Array.isArray(pictures))
    maps=[]
    for(const {id,title,chart:scene} of manifest.maps as SetMap[]){
      const used:Record<string,string>={}
      for(const name of [...scene.shapes.flatMap(s=>[s.art,s.skin]),...scene.city?.stamps.map(s=>s.art)??[]])if(name&&Object.hasOwn(pictures??{},name)&&!Object.hasOwn(used,name)){
        used[name]=pictures[name];count(String(used[name]).length)
      }
      maps.push({id,title:title.trim(),chart:await chart(Object.keys(used).length?{...scene,pictures:used}:scene)})
    }
  }
  await finish(receive)
  return maps.map(m=>({...m,chart:{...m.chart,...m.chart.city&&{city:mapTold(m.chart.city,({link})=>({link}))},campaignId:undefined,shapes:m.chart.shapes.map(s=>({...s,pinId:undefined,entityId:undefined}))}}))
}
