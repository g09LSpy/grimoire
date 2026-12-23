import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const dir='src/ui/theme/'
const css=fs.readFileSync(dir+'tokens.css','utf8')
const block=selector=>{
  const start=css.indexOf(selector+'{')
  assert.ok(start>=0,selector)
  return Object.fromEntries([...css.slice(start,css.indexOf('\n}',start)).matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m=>[m[1],m[2]]))
}
const themes={dark:block('[data-theme=dark]'),light:block(':root,[data-theme=light]')}
const rgb=hex=>{
  const h=hex.length<6?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1)
  return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)).concat(h.length>6?parseInt(h.slice(6,8),16)/255:1)
}
const over=(top,under,alpha=top[3])=>[0,1,2].map(i=>top[i]*alpha+under[i]*(1-alpha)).concat(1)
const light=c=>{
  const [r,g,b]=c.map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}
const ratio=(a,b)=>{
  const [hi,lo]=[light(a),light(b)].sort((x,y)=>y-x)
  return (hi+.05)/(lo+.05)
}
const atLeast=(least,a,b,what)=>assert.ok(ratio(a,b)>=least,`${what}: ${ratio(a,b).toFixed(2)} is under ${least}`)

for(const [name,t] of Object.entries(themes)){
  const colour=key=>rgb(t['--'+key])
  test(name+' text reads on every surface',()=>{
    for(const surface of ['paper','leaf','field']){
      const glow=over(colour('glow'),colour(surface))
      for(const text of ['ink','muted','accent','accent-hover','heading','title','run','gold','number']){
        atLeast(4.5,colour(text),colour(surface),text+' on '+surface)
        atLeast(4.5,colour(text),glow,text+' on a highlighted '+surface)
      }
      for(const edge of ['rule','focus'])atLeast(3,colour(edge),colour(surface),edge+' beside '+surface)
    }
    atLeast(4.5,colour('action-ink'),colour('action'),'button')
    atLeast(4.5,colour('action-ink'),colour('action-hover'),'button under the pointer')
    atLeast(4.5,colour('wax-ink'),colour('wax'),'wax seal')
  })
}
const allCss=()=>fs.readdirSync(dir).filter(f=>f.endsWith('.css')).map(f=>fs.readFileSync(dir+f,'utf8')).join('\n')
test('header words read on any painting',()=>{
  // The words stand on a veil of night. A white painting is the hardest case; the plate is behind the veil in both themes.
  const veil=block(':root'), night=[5,15,21,Number(veil['--veil'])]
  assert.ok(fs.readFileSync(dir+'plates.css','utf8').includes('rgb(5 15 21/var(--veil)) 0 34%'))
  for(const ink of ['ink','gold'])atLeast(4.5,rgb(veil['--veil-'+ink]),over(night,rgb('#ffffff')),ink+' on a veiled white painting')
})
test('every tab has its own accent, and it reads in both themes',()=>{
  const tabs=['campaign','combat','maps','characters','sessions','story','notes','world','npcs','gear','monsters','prep','rules','vault','legal']
  for(const [name,t] of Object.entries(themes)){
    const seen=new Set()
    for(const tab of tabs){
      const rule=css.match(new RegExp(`\\[data-theme=${name}\\]\\[data-tab=${tab}\\]\\{--accent:(#[0-9a-f]{6});--glow:(#[0-9a-f]{8})\\}`))
      assert.ok(rule,name+' '+tab)
      seen.add(rule[1])
      for(const surface of ['paper','leaf','field']){
        const under=rgb(t['--'+surface]),glow=over(rgb(rule[2]),under)
        for(const behind of [under,glow])atLeast(4.5,rgb(rule[1]),behind,`${name} ${tab} accent on ${surface}`)
        for(const text of ['ink','muted'])atLeast(4.5,rgb(t['--'+text]),glow,`${name} ${text} on ${tab} glow`)
      }
    }
    assert.equal(seen.size,tabs.length,name)
  }
})
test('motion can be switched off, by the app and by the system',()=>{
  const plates=fs.readFileSync(dir+'plates.css','utf8')
  assert.match(plates,/prefers-reduced-motion:reduce\)\{\.embers\{display:none\}\}/)
  assert.match(plates,/\[data-motion=off\] \.embers\{display:none\}/)
})
test('both themes define the same variables',()=>{
  assert.deepEqual(Object.keys(themes.dark).sort(),Object.keys(themes.light).sort())
})
test('stylesheets use only variables that exist and files that are bundled',()=>{
  const all=allCss()
  const defined=new Set([...all.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m=>m[1]))
  // Set from script or markup at run time.
  for(const name of ['--side','--bar-height','--focus-at','--studio-width','--thumb','--initial','--shape'])defined.add(name)
  for(const [,name] of all.matchAll(/var\((--[a-z0-9-]+)/g))assert.ok(defined.has(name),name)
  for(const [,path] of all.matchAll(/url\((\/[^)]+)\)/g))assert.ok(fs.existsSync('public'+path),path)
  assert.doesNotMatch(all,/https?:\/\/(?!www\.w3\.org)/)
})
test('the page links every stylesheet, with print last',()=>{
  const links=[...fs.readFileSync('public/index.html','utf8').matchAll(/theme\/([a-z]+)\.css/g)].map(m=>m[1])
  assert.deepEqual([...links].sort(),fs.readdirSync(dir).map(f=>f.replace('.css','')).sort())
  assert.equal(links[0],'tokens')
  assert.equal(links.at(-1),'print')
})
test('every bundled font has its licence beside it',()=>{
  const files=fs.readdirSync('public/fonts')
  for(const name of ['IM-Fell','Libre-Caslon','EB-Garamond','Grenze-Gotisch','Noto-Symbols']){
    assert.match(fs.readFileSync(`public/fonts/${name}-OFL.txt`,'utf8'),/SIL OPEN FONT LICENSE/i)
  }
  const used=new Set([...css.matchAll(/\/fonts\/([a-z-]+\.woff2)/g)].map(m=>m[1]))
  assert.deepEqual(files.filter(f=>f.endsWith('.woff2')).sort(),[...used].sort())
})
