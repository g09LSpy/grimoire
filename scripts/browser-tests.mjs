// Run every browser test, several at a time, each on its own port.
// Usage: node scripts/browser-tests.mjs [name filter ...]
// CHROMIUM picks a browser, GRIMOIRE_TEST_BASE the first port, GRIMOIRE_TEST_JOBS the number at once.
import {spawn} from 'node:child_process'
import {readdirSync} from 'node:fs'
import {availableParallelism} from 'node:os'

const wanted=process.argv.slice(2)
const files=readdirSync('tests').filter(f=>f==='browser.mjs'||f.endsWith('.browser.mjs')).filter(f=>!wanted.length||wanted.some(w=>f.includes(w))).sort()
if(!files.length)throw Error('No matching browser test')
const base=Number(process.env.GRIMOIRE_TEST_BASE)||4300
const jobs=Number(process.env.GRIMOIRE_TEST_JOBS)||Math.min(4,Math.max(1,availableParallelism()-1))
const failed=[]
let next=0
async function worker(){
  while(next<files.length){
    const index=next++,file=files[index],started=Date.now()
    const {code,output}=await new Promise(done=>{
      let output=''
      const child=spawn(process.execPath,['tests/'+file],{env:{...process.env,GRIMOIRE_TEST_PORT:String(base+index)}})
      const timer=setTimeout(()=>{output+='\nStopped after 5 minutes';child.kill('SIGKILL')},300000)
      child.stdout.on('data',d=>output+=d)
      child.stderr.on('data',d=>output+=d)
      // A test that was stopped has no exit code. It has not passed.
      child.on('close',code=>{clearTimeout(timer);done({code:code??1,output})})
    })
    if(code)failed.push(file)
    console.log((code?'FAIL ':'ok   ')+file+' '+((Date.now()-started)/1000).toFixed(1)+'s'+(code||process.env.GRIMOIRE_REVIEW?'\n'+output:''))
  }
}
await Promise.all(Array.from({length:Math.min(jobs,files.length)},worker))
console.log(failed.length?failed.length+' of '+files.length+' browser tests failed: '+failed.join(', '):'All '+files.length+' browser tests passed')
process.exit(failed.length?1:0)
