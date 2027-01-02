// Build-time integration of the native SQLite gate, isolated to the APK.
import {convertLegacySaves} from './convert-legacy-saves.mjs';
import {Script} from 'node:vm';

export function integratePrimaryScript(source){
 let output=convertLegacySaves(source).output;
 const once=(from,to)=>{
  if(output.split(from).length!==2)throw Error('primary integration anchor: '+from.slice(0,80));
  output=output.replace(from,to);
 };
 once("const localStorageAdapter07={getItem:k=>globalThis.localStorage.getItem(k),setItem:(k,v)=>globalThis.localStorage.setItem(k,v)};",
 "const localStorageAdapter07={getItem:k=>{if(k!==key)throw Error('sqlite_key_invalid');return localGate07.getConfirmedRaw()},setItem:()=>{throw Error('sqlite_legacy_write_blocked')}};");
 once("const localGate07=localProtection07.openLegacySaveGate(localStorageAdapter07);",
 "const localGate07=window.__inventoryNativeBoot.gate;");
 once("db=localGate07.startup.data;",
 "db=localGate07.startup.data;if(localProtection07.openLegacySaveGate(localStorageAdapter07).startup.status!=='loaded')throw Error('sqlite_data_invalid');");
 once("addEventListener('storage',e=>{if(e.key===key||e.key===null){if(localGate07.checkCurrent().status!=='current_matches'&&!localSessionHeld07){try{holdLocalSave07()}catch{}}}});",
 "/* SQLite is authoritative; frozen legacy storage is not a live source. */");
 once("async function save(){if(localSessionHeld07)throw Error('local_save_held');const result=await localGate07.commit(db);if(!result.saved)holdLocalSave07();return true}",
 `async function save(){
   if(localSessionHeld07)throw Error('local_save_held');
   if(localGate07.checkCurrent().status!=='current_matches')holdLocalSave07();
   let raw;try{raw=JSON.stringify(db)}catch{holdLocalSave07()}
   let result;
   document.body.setAttribute('aria-busy','true');
   try{result=await localGate07.commit(JSON.parse(raw));}
   finally{document.body.removeAttribute('aria-busy')}
   if(!result?.saved||JSON.stringify(db)!==raw||localSessionHeld07)holdLocalSave07();
   try{window.dispatchEvent(new Event('inventory-local-saved'))}catch{}
   return true
 }`);
 // Never let legacy automatic directory backups race native pending writes.
 once("function schedAuto06(){if(","function schedAuto06(){if(true)return; if(");
 // At startup existing hydration can synthesize fields; save such changes only
 // as part of a later explicit confirmed edit, never an automatic migration.
 once("hydrate04();\nrender();","hydrate04();\nrender();");
 output+="\nwindow.__inventoryMainLoaded=true;\n";
 new Script(output);
 return output;
}

// Global classic scripts are loaded in order so existing inline handlers and
// top-level bindings still work. A native mode failure never loads legacy data.
export function bootSource(){
 return `(async()=>{
 // Start the network lookup alongside SQLite opening, not after rendering.
 // Extend the existing launch branding only up to the network wait budget.
 const launchAt=Date.now();
 // Use the flat, non-dialog MI08 launch screen. Keep underlying navigation inert.
 const splash=document.getElementById('mi08-splash');
 const covered=[...document.querySelectorAll('header,#main,#nav')].map(node=>[node,node.inert]);
 let shown=false;
 if(splash){shown=true;splash.hidden=false;for(const [node] of covered)node.inert=true;}
 const closeSplash=()=>{if(shown){shown=false;splash.hidden=true;for(const [node,inert] of covered)node.inert=inert}};
 const updater=window.Capacitor?.Plugins?.InventoryUpdate;
 if(navigator.onLine!==false&&typeof updater?.check==='function'){
   const result=Promise.resolve().then(()=>updater.check()).then(value=>({ok:true,value}),()=>({ok:false}));
   window.__inventoryStartupUpdate={result,startedAt:launchAt,deadline:launchAt+5000,close:closeSplash};
 }
 const fail=()=>{
   closeSplash();
   const main=document.createElement('main'),h=document.createElement('h2'),p=document.createElement('p'),b=document.createElement('button');
   h.textContent='Proteção do armazenamento local';p.textContent='Não foi possível confirmar o armazenamento. Nenhum inventário alternativo será aberto. Reabra o aplicativo para conferir.';
   b.textContent='Reabrir aplicativo';b.onclick=()=>location.reload();main.append(h,p,b);document.body.replaceChildren(main);
 };
 const load=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('script_load_failed'));document.body.append(s)});
 try{
   const plugin=window.Capacitor?.Plugins?.InventoryLocal;
   const result=await openNativeStorage({plugin,
     digest:async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''),
     validate:d=>d?.schemaVersion===1&&Array.isArray(d.items)});
   Object.defineProperty(window,'__inventoryNativeBoot',{value:result,writable:false,configurable:false});
   if(result.primaryStorage==='sqlite'){
     for(const event of ['click','submit','change','input','keydown','touchstart','pointerdown'])document.addEventListener(event,e=>{
       if(result.gate.checkCurrent().status==='pending'){e.preventDefault();e.stopImmediatePropagation()}
     },true);
     await load('inventory-primary.js');
   }else await load('inventory-legacy.js');
   if(window.__inventoryMainLoaded!==true){
     // Legacy startup may deliberately show a recovery screen instead of loading.
     if(result.primaryStorage==='webview'&&document.querySelector('#main h2')?.textContent==='Proteção do inventário'){closeSplash();return;}
     throw Error('inventory_startup_unconfirmed');
   }
   await load('inventory-google-ui.js');
   await load('inventory-ai-ui.js');
   await load('inventory-local-ui.js');
   if(result.primaryStorage==='sqlite')await load('inventory-auto-ui.js');
   if(result.primaryStorage==='sqlite')await load('inventory-expiry-ui.js');
   await load('inventory-navigation-ui.js');
   await load('inventory-update-ui.js');
   if(!window.__inventoryStartupUpdate?.claimed)closeSplash();
 }catch{fail()}
 })();`;
}
