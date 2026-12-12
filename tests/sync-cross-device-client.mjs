import {openMovementStore} from './offline-movement-store.mjs';
function validatePage(p,after,head){
 const safe=x=>Number.isSafeInteger(x)&&x>=0;
 if(!p||p.ok!==true||p.protocol!==1||p.testOnly!==true||p.readOnly!==true||p.productionConnected!==false||p.r2Connected!==false||p.inventoryWritesEnabled!==false||p.fullSyncEnabled!==false||p.cursor!==after||!safe(p.head)||p.head>64||p.head<after||(head!==null&&p.head!==head)||!safe(p.receipts)||p.receipts!==p.events||p.changes!==p.head||p.events*2!==p.changes||!p.unit||!['stock','in_use'].includes(p.unit.state)||p.unit.version!==p.events+1||!Array.isArray(p.page)||p.page.length>4||typeof p.hasMore!=='boolean')throw Error('invalid_envelope');
 let seq=after;
 for(const c of p.page){
  if(!c||c.seq!==++seq||c.action!=='upsert'||!safe(c.entity_version)||c.entity_version<1||typeof c.changed_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(c.changed_at)||!Number.isFinite(Date.parse(c.changed_at)))throw Error('invalid_change');
  if(c.seq%2===1){if(c.entity_type!=='units'||c.entity_version!==(c.seq+3)/2||c.event_type!==null)throw Error('invalid_unit_change')}
  else if(c.entity_type!=='unit_events'||c.entity_version!==1||!['transfer','return'].includes(c.event_type))throw Error('invalid_event_change');
 }
 if(p.nextCursor!==seq||seq>p.head||p.hasMore!==(seq<p.head)||(p.hasMore&&seq===after))throw Error('invalid_cursor');
 return p;
}

const UNIT=JSON.stringify(['legacy-v1','unit','fixture-a',1]),DEVICE='fixture-phone';
const el=id=>document.getElementById(id),device=el('device');
let busy=false,saved=null,queue=null,missing=false,verifiedAt=null,visibilityEpoch=0,freshnessTimer=null;
// A verified snapshot is retained for incremental pull, but not for admission after a failure.
const MAX_SNAPSHOT_AGE_MS=60000;
const fresh=()=>Number.isFinite(verifiedAt)&&Date.now()>=verifiedAt&&Date.now()-verifiedAt<MAX_SNAPSHOT_AGE_MS;
function invalidateFreshness(){verifiedAt=null;if(freshnessTimer!==null){clearTimeout(freshnessTimer);freshnessTimer=null}}
function markFresh(){invalidateFreshness();verifiedAt=Date.now();freshnessTimer=setTimeout(()=>{invalidateFreshness();render()},MAX_SNAPSHOT_AGE_MS)}
const scoped=e=>e.operation.device===DEVICE&&e.operation.kind==='transfer'&&e.operation.unit===UNIT&&e.operation.expectedVersion===5;
const pending=()=>queue?.entries.filter(e=>e.status!=='done')??[];
const active=()=>queue?.entries.find(scoped);
// Source branch remains fail-closed until the owner authorizes a reviewed test release.
const TRANSPORT_RELEASED=false;
const END=Date.parse('2026-12-12T06:00:00Z');
const permitted=()=>globalThis.isSecureContext&&document.visibilityState==='visible'&&device.value==='phone';
const sendPermitted=()=>TRANSPORT_RELEASED&&Date.now()<END&&permitted()&&fresh();
function render(){
 const phone=device.value==='phone',e=active(),p=pending();
 el('actions').hidden=!phone;
 device.disabled=busy;el('pull').disabled=busy||!device.value;
 el('reload').disabled=busy||!phone;
 el('send').disabled=busy||!sendPermitted()||!saved||saved.summary.unit.version!==5||saved.summary.unit.state!=='stock'||(!queue&&!missing)||p.some(x=>!scoped(x))||!!e&&(e.status!=='queued'||e.attempts!==0);
 el('check').disabled=busy||!permitted()||!e||!['uncertain','accepted'].includes(e.status);
 el('queueState').textContent=missing?'Não inicializada':!queue?'Indisponível':e?({queued:'Na fila',uncertain:'Incerta — não reenvie',accepted:'Comprovante aceito',done:'Concluída',conflict:'Conflito'}[e.status]+' · revisão '+queue.revision):'Sem nova operação · revisão '+queue.revision;
}
async function request(path,body){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),15000);
 try{
  const r=await fetch(path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:body?{'Content-Type':'application/json','Accept':'application/json'}:{'Accept':'application/json'},signal:c.signal});
  if(r.redirected||r.url!==new URL(path,location.origin).href||!r.headers.get('content-type')?.toLowerCase().startsWith('application/json')||!r.headers.get('cache-control')?.toLowerCase().split(',').some(x=>x.trim()==='no-store')||!r.body)throw Error('invalid_response');
  const reader=r.body.getReader(),dec=new TextDecoder('utf-8',{fatal:true});let bytes=0,text='';
  try{for(;;){const q=await reader.read();if(q.done)break;bytes+=q.value.byteLength;if(bytes>16384)throw Error('response_limit');text+=dec.decode(q.value,{stream:true})}text+=dec.decode()}finally{try{await reader.cancel()}catch{}reader.releaseLock()}
  return {http:r.status,body:JSON.parse(text)};
 }finally{clearTimeout(timer)}
}
async function getPage(after,head){
 const r=await request('/v1/test/sync-pull?after='+after+(head===null?'':'&head='+head));
 if(r.http!==200)throw Error('pull_held');return validatePage(r.body,after,head);
}
async function pull(){
 invalidateFreshness();
 const epoch=visibilityEpoch;
 if(document.visibilityState!=='visible')throw Error('page_not_visible');
 el('result').hidden=true;
 el('message').textContent='Verificando o estado atual na nuvem…';
 const previous=saved?.summary.head??0;
 let cursor=previous,head=null,first=null,entries=saved?[...saved.entries]:[],complete=false;
 for(let i=0;i<17;i++){
  const p=await getPage(cursor,head);
  const summary={unit:p.unit,receipts:p.receipts,events:p.events,changes:p.changes,head:p.head};
  if(!first){first=summary;head=p.head}else if(JSON.stringify(first)!==JSON.stringify(summary))throw Error('snapshot_changed');
  entries.push(...p.page);cursor=p.nextCursor;if(!p.hasMore){complete=true;break}
 }
 if(!complete||cursor!==head||entries.length!==head)throw Error('incomplete_snapshot');
 let state='stock';
 for(let i=0;i<entries.length;i+=2){const a=entries[i],b=entries[i+1];if(!b||a.changed_at!==b.changed_at||b.event_type!==(state==='stock'?'transfer':'return'))throw Error('history_inconsistent');state=state==='stock'?'in_use':'stock'}
 if(state!==first.unit.state||saved&&first.unit.version<saved.summary.unit.version)throw Error('state_mismatch');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({summary:first,entries})));
 const code=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('').slice(0,16).toUpperCase();
 if(epoch!==visibilityEpoch||document.visibilityState!=='visible')throw Error('pull_interrupted');
 saved={summary:first,entries};markFresh();
 el('state').textContent=state==='stock'?'Em estoque':'Em uso';el('version').textContent=first.unit.version;el('cursor').textContent=cursor;el('previous').textContent=previous;el('delta').textContent=cursor-previous;el('receipts').textContent=first.receipts;el('changes').textContent=first.changes;el('code').textContent=code;
 el('events').replaceChildren(...entries.filter(e=>e.entity_type==='unit_events').map(e=>{const li=document.createElement('li');li.textContent=(e.event_type==='transfer'?'Transferência para Em uso':'Devolução ao Estoque')+' · '+e.changed_at;return li}));
 el('result').hidden=false;el('message').textContent='Consulta concluída. Nenhuma gravação na nuvem.';
 return {id:UNIT,state,version:first.unit.version,deleted_at:null};
}
async function loadQueue(){
 if(device.value!=='phone')return;
 let store;try{store=await openMovementStore(DEVICE);queue=await store.load();missing=false}catch(e){queue=null;missing=e?.message==='queue_missing_requires_explicit_initialization'}finally{store?.close()}
}
async function run(fn){if(busy)return;busy=true;render();try{await fn()}catch{invalidateFreshness();el('result').hidden=true;el('actionMessage').textContent='Operação não confirmada. Preserve a fila e não reenvie uma intenção incerta.';el('message').textContent='Verificação não concluída. Consulte novamente.'}finally{await loadQueue();busy=false;render()}}
device.onchange=()=>{saved=null;invalidateFreshness();queue=null;missing=false;el('result').hidden=true;el('message').textContent='Consulte a nuvem para obter o estado atual.';el('actionMessage').textContent=device.value==='phone'&&!sendPermitted()?'Envio bloqueado nesta versão. Consulta somente leitura.':'';run(loadQueue)};
el('pull').onclick=()=>run(pull);el('reload').onclick=()=>run(loadQueue);
el('send').onclick=()=>run(async()=>{
 if(!sendPermitted()||!saved||saved.summary.unit.version!==5||saved.summary.unit.state!=='stock')throw Error('scope_held');
 let s;try{
  s=await openMovementStore(DEVICE,{initialize:missing===true});
  let q=await s.load(),e=q.entries.find(scoped);
  if(q.entries.some(x=>x.status!=='done'&&!scoped(x))||q.entries.filter(scoped).length>1)throw Error('previous_pending');
  if(!e){q=await s.enqueue({kind:'transfer',target:{id:UNIT,version:5,state:'stock',deleted_at:null}});e=q.entries.find(scoped)}
  if(!e||e.status!=='queued'||e.attempts!==0||!sendPermitted())throw Error('not_sendable');
  const r=await s.prepareManualSend(e.operation.id);
  if(r.persisted!==true||r.transportEnabled!==false||r.hash!==e.hash||JSON.stringify(r.request)!==JSON.stringify(e.operation)||!sendPermitted())throw Error('send_not_confirmed');
  el('actionMessage').textContent='Intenção preservada. Enviando uma única vez…';
  const out=await request('/v1/test/movement-send',r.request);
  el('actionMessage').textContent=out.http===200&&out.body?.status==='movement_reconciled'?'Nuvem reconciliada. Consulte o comprovante.':'Resultado não confirmado. Não reenvie; consulte o comprovante.';
 }finally{s?.close()}
});
el('check').onclick=()=>run(async()=>{
 if(!permitted())throw Error('scope_held');
 let s;try{
  s=await openMovementStore(DEVICE);const q=await s.load(),e=q.entries.find(scoped);
  if(!e||!['uncertain','accepted'].includes(e.status))throw Error('not_pending');
  if(e.status==='uncertain'){
   const guard=await s.receiptSnapshot(e.operation.id);
   const r=await request('/v1/test/movement-status?id='+encodeURIComponent(e.operation.id)),b=r.body;
   if(r.http!==200||b?.ok!==true||b.status!=='receipt_reconciled'||b.testOnly!==true||b.productionConnected!==false||b.r2Connected!==false||b.automaticRetry!==false||b.evidence?.requestHash!==guard.hash)throw Error('receipt_held');
   await s.reconcileSnapshot(guard,b.evidence);
  }
  const guard=await s.pullSnapshot(e.operation.id),target=await pull();
  await s.confirmPullSnapshot(guard,target);
  el('actionMessage').textContent='Operação concluída. Comprovante e estado da nuvem confirmados.';
 }finally{s?.close()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){visibilityEpoch++;invalidateFreshness();el('result').hidden=true;el('message').textContent='Consulte novamente ao retornar; a última leitura foi preservada para atualização incremental.'}render()});render();
