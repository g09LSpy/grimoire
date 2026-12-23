import {withPictures} from './pictures.ts'
import {readPack} from './packs.ts'
import {migrateChart,type Chart} from './model.ts'

// Private single-map interchange. ZIP STORE keeps sizes bounded before decoding.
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
  for(const byte of data)n=(n>>>8)^crcTable[(n^byte)&255]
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

export async function pack(chart:Chart,custom?:string):Promise<Blob>{
  const scene=migrateChart(withPictures(chart))
  const assets=new Map<string,Uint8Array>(),names=new Map<string,string>()
  let total=0,expanded=0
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
  const manifest=encode.encode(JSON.stringify({format:'grimoiremap',version:1,chart:scene,stamps:custom===undefined?undefined:readPack(custom)}))
  check(expanded+manifest.length<=limit*2)
  return zip(new Map([['map.json',manifest],...assets]))
}

export async function unpack(blob:Blob,receive?:(raw:string)=>Promise<void>):Promise<Chart>{
  const files=await unzip(blob),json=files.get('map.json')
  check(json)
  const manifest=JSON.parse(decode.decode(json))
  check(manifest?.format==='grimoiremap'&&manifest.version===1&&Array.isArray(manifest.chart?.shapes))
  const images=new Map<string,string>()
  let expanded=json.length
  for(const shape of manifest.chart.shapes){
    check(shape&&typeof shape==='object')
    if(shape.image===undefined||shape.image==='')continue
    const name=shape.image,data=files.get(name)
    check(data&&name!=='map.json')
    if(!images.has(name)){
      check(await address(data)===name)
      images.set(name,url(data))
    }
    shape.image=images.get(name)
    expanded+=shape.image.length
    check(expanded<=limit*2)
  }
  check(images.size===files.size-1)
  const chart=migrateChart(manifest.chart)
  if(manifest.stamps!==undefined){
    const raw=JSON.stringify(manifest.stamps)
    readPack(raw)
    if(receive)await receive(raw)
  }
  return chart
}
