// The connection of the laptop, for a test that has a real phone or emulator at the other end. Build it first:
// cargo build --manifest-path src-tauri/Cargo.toml -p grimoire-link --example peer
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'

export function peer(address,port=47621,binary=process.env.GRIMOIRE_PEER||'src-tauri/target/debug/examples/peer'){
  const child=spawn(binary,[address,String(port)],{stdio:['pipe','pipe','inherit']}),waiting=[]
  createInterface({input:child.stdout}).on('line',line=>waiting.shift()?.yes(line))
  child.on('close',()=>{for(const w of waiting.splice(0))w.no(Error('The connection ended'))})
  const ask=async text=>{
    const line=await new Promise((yes,no)=>{waiting.push({yes,no});child.stdin.write(text+'\n')})
    if(line.startsWith('error'))throw Error(line.slice(6))
    return line
  }
  return {
    async meet(code,milliseconds){return await ask('meet '+code+' '+milliseconds)==='ok'},
    async send(data){await ask('send '+Buffer.from(data).toString('base64'))},
    async receive(){return new Uint8Array(Buffer.from((await ask('receive')).slice(3),'base64'))},
    close:()=>ask('close'),end:()=>child.stdin.end()
  }
}
