// Development only. Receipt lookup is read-only; transport remains disabled.
const RECEIPT_TRANSPORT_RELEASED=false;
const ROUTE='/v1/sync/movement-receipt', VERSION='0.7-infra.144';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const states=['stock','in_use','for_donation','for_disposal','finished','donated','discarded'];
const blockedStatuses=['reservation_pending','device_not_registered','operation_id_conflict','receipt_integrity_failed','receipt_read_unavailable'];
const statusOut=(status,extra={})=>({status,automaticRetry:false,inventoryWriteAttempted:false,...extra});
export function classifyReceipt(snapshot,body,httpStatus){
 const op=snapshot?.operation;
 if(!op||!['transfer','return'].includes(op.kind)||snapshot.id!==op.id||!/^[0-9a-f]{64}$/.test(snapshot.hash))return statusOut('invalid_snapshot');
 const base=['version','ok','status','readOnly','inventoryWritesEnabled','automaticRetry','writeAuthorized'];
 if(!body||body.version!==VERSION||body.readOnly!==true||body.inventoryWritesEnabled!==false||body.automaticRetry!==false||body.writeAuthorized!==false)return statusOut('invalid_response');
 if(body.ok===false&&blockedStatuses.includes(body.status)&&exact(body,base)){
  const expected=body.status==='operation_id_conflict'?409:body.status==='device_not_registered'?403:503;
  return statusOut(httpStatus===expected?body.status:'invalid_response');
 }
 if(httpStatus!==200||body.ok!==true||!exact(body,[...base,'evidence']))return statusOut('invalid_response');
 const e=body.evidence,from=op.kind==='transfer'?'stock':'in_use',to=op.kind==='transfer'?'in_use':'stock';
 if(body.status==='receipt_confirmed'){
  const r=e?.result;
  if(!exact(e,['operationId','device','requestHash','result'])||e.operationId!==op.id||e.device!==op.device||e.requestHash!==snapshot.hash||!exact(r,['operationId','kind','unitId','version','state'])||r.operationId!==op.id||r.kind!==op.kind||r.unitId!==op.unit||r.version!==op.expectedVersion+1||r.state!==to)return statusOut('invalid_response');
  return statusOut('confirmed',{evidence:e});
 }
 if(body.status==='receipt_absent'){
  if(!exact(e,['operationId','requestHash','receiptAbsent','noPendingReservation','target'])||e.operationId!==op.id||e.requestHash!==snapshot.hash||e.receiptAbsent!==true||e.noPendingReservation!==true)return statusOut('invalid_response');
  const t=e.target;
  if(t!==null&&(!exact(t,['id','state','version','deleted_at'])||t.id!==op.unit||!states.includes(t.state)||!Number.isSafeInteger(t.version)||t.version<1||!(t.deleted_at===null||typeof t.deleted_at==='string')))return statusOut('invalid_response');
  if(t&&t.state===from&&t.version===op.expectedVersion&&t.deleted_at===null)return statusOut('absent_held');
  return statusOut('target_conflict',{evidence:e});
 }
 return statusOut('invalid_response');
}
// This function is for authenticated transport evidence or explicitly isolated tests.
// Never use a simulated receipt against a real inventory queue.
export async function applyReceiptEvidence(store,snapshot,body,httpStatus){
 const d=classifyReceipt(snapshot,body,httpStatus);
 try{
  if(d.status==='confirmed'){await store.reconcileSnapshot(snapshot,d.evidence);return statusOut('accepted_waiting_pull',{localQueueChanged:true})}
  if(d.status==='target_conflict'){await store.conflictSnapshot(snapshot,d.evidence);return statusOut('conflict_held',{localQueueChanged:true})}
 }catch(e){return statusOut(['queue_revision_conflict','receipt_snapshot_changed'].includes(e?.message)?'local_snapshot_changed':'local_commit_unconfirmed',{localQueueChanged:null})}
 return statusOut(d.status,{localQueueChanged:false});
}
async function limitedJson(res){
 if(!res.body||!(res.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))throw Error('invalid_response_type');
 const reader=res.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,s='';
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192)throw Error('response_too_large');s+=decoder.decode(value,{stream:true})}s+=decoder.decode();return JSON.parse(s)}
 finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
let active=false;
export async function lookupMovementReceipt(store,id){
 if(!RECEIPT_TRANSPORT_RELEASED)return statusOut('transport_not_released',{localQueueChanged:false});
 if(!globalThis.isSecureContext||!globalThis.location||globalThis.location.protocol!=='https:'||globalThis.document?.visibilityState!=='visible')return statusOut('secure_visible_context_required');
 if(active)return statusOut('lookup_busy');
 active=true;let timer,controller;
 try{
  const snapshot=await store.receiptSnapshot(id);
  controller=new AbortController();timer=setTimeout(()=>controller.abort(),15000);
  const response=await fetch(ROUTE,{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(snapshot.operation),signal:controller.signal});
  if(response.redirected||response.url!==new URL(ROUTE,location.origin).href||!(response.headers.get('cache-control')||'').toLowerCase().split(',').some(x=>x.trim()==='no-store'))return statusOut('invalid_response');
  const body=await limitedJson(response);
  return await applyReceiptEvidence(store,snapshot,body,response.status);
 }catch{return statusOut('lookup_unconfirmed',{localQueueChanged:false})}
 finally{clearTimeout(timer);active=false}
}
