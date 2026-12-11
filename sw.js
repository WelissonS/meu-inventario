// Meu Inventário v0.6 — guarda o app para abrir sem internet; com internet, sempre busca a versão nova
const CACHE='meu-inventario-v07-cloud-dev';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./icon-maskable-192.png','./icon-maskable-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('meu-inventario-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request;
  const url=new URL(r.url);
  // Nunca armazenar ou fornecer fallback offline para dados protegidos da nuvem.
  if(r.method!=='GET'||url.origin!==self.location.origin||r.cache==='no-store'||/^\/(?:v1(?:\/|$)|consulta(?:\/|$)|sincronizacao(?:\/|$)|migracao(?:\/|$)|cdn-cgi(?:\/|$))/.test(url.pathname))return;
  e.respondWith(fetch(r).then(res=>{if(res.ok&&!url.search&&!/\b(?:no-store|private)\b/i.test(res.headers.get('Cache-Control')||'')){const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy))}return res}).catch(()=>caches.match(r,{ignoreSearch:r.mode==='navigate'}).then(m=>m||(r.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
