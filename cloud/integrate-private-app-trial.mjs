// Candidate only. Do not publish until the owner approves a separate local-origin trial.
export function buildPrivateAppTrial07(html){
 const once=(a,b)=>{if(html.split(a).length!==2)throw Error('private_app_anchor');html=html.replace(a,b)};
 once('<title>Meu Inventário</title>','<title>Meu Inventário — ambiente privado</title>');
 once('<link rel="manifest" href="manifest.webmanifest">','');
 once('<link rel="icon" href="icon-192.png">','');
 once('<link rel="apple-touch-icon" href="icon-192.png">','');
 once("if('serviceWorker' in navigator&&location.protocol==='https:'&&!/\\.test$/.test(location.hostname))navigator.serviceWorker.register('sw.js').catch(()=>{});",'/* Private trial: no service worker. */');
 once("render();if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});",'render(); /* Private trial: no service worker. */');
 once('Nenhum inventário foi encontrado neste navegador. A criação de novos dados exige sua confirmação.','Este endereço privado tem armazenamento separado do aplicativo original. Seus produtos não foram apagados nem transferidos. Para este teste, inicie apenas um inventário vazio. Não importe seu backup real.');
 // Isolate all storage keys based on the legacy key, including auxiliary archives and local locks.
 html=html.replaceAll('meu-inventario-v01','meu-inventario-private-trial-v01');
 once("let chatMessages07=[],chatDraft07='',chatMode07='local'","let chatMessages07=[],chatDraft07='',chatMode07='openrouter'");
 // This trial uses a temporary empty inventory, not a second persistent inventory.
 once('const localStorageAdapter07={getItem:k=>globalThis.localStorage.getItem(k),setItem:(k,v)=>globalThis.localStorage.setItem(k,v)};', 'let privateTrialRaw07=JSON.stringify({schemaVersion:1,items:[],generalNotes:[],shopping:[],settings:{theme:"dark",lowThreshold:20}});const localStorageAdapter07={getItem:k=>k===key?privateTrialRaw07:null,setItem:(k,v)=>{if(k!==key)throw Error("trial_key");privateTrialRaw07=v}};');
 once("view='Início',filter=''","view='Assistente',filter=''");
 once('<body><header>','<body><aside role="note" style="padding:12px;background:#503811;color:#fff;font-size:14px">Ambiente privado de teste · inventário temporário vazio. Nenhum produto real foi importado. <a href="https://welissons.github.io/meu-inventario/" style="color:#fff">Voltar ao aplicativo oficial</a></aside><header>');
 once('</style>','\n#nav{display:none!important} #header button{display:none!important}\n</style>');
 once('async function restoreFile06(f){','async function restoreFile06(f){alert("Importação desativada neste ambiente de teste.");return;\n');
 once("if(e.key===key||e.key===null)","if(false&&(e.key===key||e.key===null))");
 return html;
}
export function integratePrivateAppTrial07(base,html){
 const anchor=" if((path==='/assistente'||path==='/assistente/')&&req.method==='GET')return assistantPrivatePage07(VERSION);";
 if(base.split(anchor).length!==2||!base.includes('identity_not_allowed')||base.indexOf('identity_not_allowed')>base.indexOf(anchor))throw Error('private_trial_auth_anchor');
 const route="\n if(path==='/app-trial/'&&req.method==='GET'&&!new URL(req.url).search){return new Response(PRIVATE_APP_TRIAL_HTML07,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data: blob:; font-src data:; worker-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'none'\"}});}";
 return base.replace(anchor,anchor+route)+'\nconst PRIVATE_APP_TRIAL_HTML07='+JSON.stringify(buildPrivateAppTrial07(html))+';\n';
}
