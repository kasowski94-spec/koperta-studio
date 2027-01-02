// Koperta Studio 2.1.0-8a0036cd
const C='koperta-2.1.0-8a0036cd',F=['./','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('message',e=>{if(e.data==='skip')self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('koperta-')&&n!==C).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return;
  if(e.request.method==='POST'&&u.pathname.endsWith('/udostepnij')){
    e.respondWith((async()=>{
      const c=await caches.open('ks-udostepnione'),f=(await e.request.formData()).getAll('pliki');
      await Promise.all(f.map((x,i)=>c.put('./plik-'+Date.now()+'-'+i,new Response(x,{headers:{'content-type':x.type||'image/png','x-nazwa':encodeURIComponent(x.name||'Wzór')}}))));
      return Response.redirect('./?udostepnione=1',303);
    })());
    return;
  }
  if(e.request.method!=='GET')return;
  if(e.request.mode==='navigate'){e.respondWith(caches.match('./',{cacheName:C}).then(r=>r||fetch(e.request)));return}
  e.respondWith(caches.match(e.request,{cacheName:C}).then(r=>r||fetch(e.request)));
});
