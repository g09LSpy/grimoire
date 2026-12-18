import fs from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {createHash} from 'node:crypto'
import {join,dirname,resolve,sep} from 'node:path'
import {fileURLToPath} from 'node:url'

const out='dist'
function write(p,s){ fs.mkdirSync(dirname(join(out,p)),{recursive:true}); fs.writeFileSync(join(out,p),s) }
const offline=process.argv.includes('--offline')
if(offline){
  if(resolve(out)!==fileURLToPath(new URL('../dist',import.meta.url)))throw Error('Run from the project root')
  if(fs.existsSync(out)){
    if(fs.lstatSync(out).isSymbolicLink()||!fs.existsSync(join(out,'sw.js')))throw Error('Unexpected dist folder')
    fs.rmSync(out,{force:true,recursive:true})
  }
  fs.mkdirSync(out,{recursive:true})
  const visit=(dir)=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const p=join(dir,entry.name)
    if(entry.isDirectory())visit(p)
    else if(p.endsWith('.ts')) write(p.slice(0,-3)+'.js',stripTypeScriptTypes(fs.readFileSync(p,'utf8')).replaceAll(".ts'",".js'"))
  }}
  visit('src')
}else{
  const {build}=await import('vite')
  await build({publicDir:false,build:{target:'es2022',rollupOptions:{input:'src/app.ts',output:{entryFileNames:'src/app.js'}}}})
}
fs.cpSync('public',out,{recursive:true})
for(const p of ['seal192.png','seal512.png','keep.png','manifest.webmanifest','src/assets','src/ui/theme','LICENSES.md','ASSETS.md'])fs.cpSync(p,join(out,p),{recursive:true})
fs.cpSync('src/data/rules',join(out,'rules'),{recursive:true})
// Keep the original host and its storage separate. Externalize scripts for native CSP.
let i=0
write('classic.html',fs.readFileSync('index.html','utf8').replace(/<script>([\s\S]*?)<\/script>/g,(_,s)=>{
  const name='classic'+i+++'.js'
  write(name,s)
  return '<script src="'+name+'"></script>'
}))
const files=['/']
const hash=createHash('sha256')
for(const p of fs.readdirSync(out,{recursive:true}).sort()){
  if(p==='sw.js'||!fs.statSync(join(out,p)).isFile())continue
  files.push('/'+p.split(sep).join('/'))
  hash.update(p).update(fs.readFileSync(join(out,p)))
}
const worker=fs.readFileSync('scripts/offline.js','utf8')
write('sw.js','const files='+JSON.stringify(files)+', version="grimoire-'+hash.update(worker).digest('hex').slice(0,16)+'";\n'+worker)
console.log('Offline manifest:',files.length,'resources')
