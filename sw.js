// Cache exclusivo do código estático. Nunca guarda registros da nuvem ou login.
const SCOPE=new URL(self.registration.scope);
const CACHE='meu-inventario-v070-static-'+SCOPE.pathname;
const FILES=['index.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-192.png','icon-maskable-512.png'];
const TYPES={'index.html':'text/html','manifest.webmanifest':'application/manifest+json','icon-192.png':'image/png','icon-512.png':'image/png','icon-maskable-192.png':'image/png','icon-maskable-512.png':'image/png'};
const urlFor=f=>new URL(f,SCOPE).href;
function staticFile(r){
 const u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==SCOPE.origin||r.cache==='no-store')return null;
 if(!u.pathname.startsWith(SCOPE.pathname))return null;
 const name=u.pathname.slice(SCOPE.pathname.length)||'index.html';
 return FILES.includes(name)?name:null;
}
function validStatic(r,name){
 return r.ok&&!r.redirected&&r.url===urlFor(name)&&String(r.headers.get('Content-Type')||'').toLowerCase().startsWith(TYPES[name])&&!/\b(?:no-store|private)\b/i.test(r.headers.get('Cache-Control')||'');
}
async function updateStatic(cache,name){
 const url=urlFor(name),res=await fetch(url,{cache:'reload',credentials:'same-origin',redirect:'error'});
 if(!validStatic(res,name))throw Error('static_asset_unavailable');
 await cache.put(url,res.clone());return res;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);for(const n of FILES)await updateStatic(c,n);/* Activate after previous app windows close. */})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{await Promise.all((await caches.keys()).filter(k=>k.startsWith('meu-inventario-v070-static-'+SCOPE.pathname)&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim()})()));
self.addEventListener('fetch',e=>{
 const name=staticFile(e.request);if(!name)return;
 // A navegação com parâmetros (ex.: compartilhar um link) usa a rede quando disponível,
 // sem gravar a URL ou o conteúdo dessa requisição no cache.
 if(new URL(e.request.url).search){if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(async()=>await caches.match(urlFor('index.html'))||Response.error()));return;}
 e.respondWith((async()=>{const c=await caches.open(CACHE);try{return await updateStatic(c,name)}catch{return await c.match(urlFor(name))||Response.error()}})());
});
