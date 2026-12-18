// c6a0c8a3c8af3e75
self.addEventListener('fetch',e=>{
 if(e.request.mode==='navigate' && new URL(e.request.url).pathname==='/'){
 e.respondWith(fetch(e.request).catch(()=>new Response('<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#30161c;color:#f5deb3;font:20px Georgia;padding:12%"><h1>Grimoire</h1><p>Reconnect to open your private journal.</p><a style="color:inherit" href="/">Try again</a>',{headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store'}})))
 }
});
