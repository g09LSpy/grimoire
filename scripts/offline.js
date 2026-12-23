// The shell and the rules are stored before the worker takes over. The paintings weigh several megabytes, so a slow or
// broken line must not fail the install: each is stored when first shown, and the rest follow quietly afterwards.
const isArt=p=>p.startsWith('/art/')
self.addEventListener('install', e => e.waitUntil(caches.open(version).then(c=>c.addAll(files.filter(p=>!isArt(p))))))
self.addEventListener('activate', e => e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('grimoire-')&&name!==version) await caches.delete(name)
  await self.clients.claim()
})()))

async function keep(cache,path){
  const response=await fetch(path)
  if(response.status===200)await cache.put(path,response.clone())
  return response
}
async function answer(request,path){
  const cache=await caches.open(version)
  return await cache.match(path)||(isArt(path)?keep(cache,path):fetch(request))
}
self.addEventListener('fetch', e=>{
  const u=new URL(e.request.url)
  if(e.request.method==='GET' && u.origin===location.origin && files.includes(u.pathname))e.respondWith(answer(e.request,u.pathname))
})

// The page asks for the paintings once it has settled. A few failures in a row mean the line is gone, so stop until next time.
let filling
async function fill(){
  const cache=await caches.open(version)
  const stored=new Set((await cache.keys()).map(r=>new URL(r.url).pathname))
  let failed=0
  for(const path of files.filter(p=>isArt(p)&&!stored.has(p))){
    try{await keep(cache,path);failed=0}catch{if(++failed===3)return}
  }
}
self.addEventListener('message', e=>{
  if(e.data==='art')e.waitUntil(filling??=fill().finally(()=>{filling=undefined}))
})
