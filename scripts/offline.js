self.addEventListener('install', e => e.waitUntil(caches.open(version).then(c=>c.addAll(files))))
self.addEventListener('activate', e => e.waitUntil((async()=>{
  for(const name of await caches.keys()) if(name.startsWith('grimoire-')&&name!==version) await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch', e=>{
  const u=new URL(e.request.url)
  if(e.request.method==='GET' && u.origin===location.origin && files.includes(u.pathname))
    e.respondWith(caches.open(version).then(async c=>(await c.match(u.pathname))||fetch(e.request)))
})
