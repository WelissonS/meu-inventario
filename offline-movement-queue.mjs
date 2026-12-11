// Meu Inventário — experimental offline movement queue. No network, no production writes.
// Canonical operation format from Worker 0.7-infra.143. Only transfer/return exposed.
function inventoryTargetId(v,kind){
 if(typeof v!=="string"||v.length>160||/[\u0000-\u001f\u007f]/.test(v))return false;
 if(/^[A-Za-z0-9_-]{1,64}$/.test(v))return true;
 try{const a=JSON.parse(v);return Array.isArray(a)&&JSON.stringify(a)===v&&a[0]==="legacy-v1"&&a[1]===kind&&typeof a[2]==="string"&&a[2].length>0&&!/[\u0000-\u001f\u007f]/.test(a[2])&&(kind==="product"?a.length===3:kind==="unit"&&a.length===4&&Number.isSafeInteger(a[3])&&a[3]>0);}catch{return false}
}
function transactionNormalize(raw){
 const obj=x=>!!x&&typeof x==="object"&&!Array.isArray(x),exact=(x,ks)=>obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x),uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x),text=(x,n)=>typeof x==="string"&&x.length<=n&&!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(x);
 if(!obj(raw)||!uuid(raw.id)||!id(raw.device))return null;
 const base={id:raw.id,device:raw.device,kind:raw.kind};
 if(raw.kind==="purchase"){
  if(!exact(raw,["id","device","kind","product","groups"])||!inventoryTargetId(raw.product,"product")||!Array.isArray(raw.groups)||raw.groups.length<1||raw.groups.length>20)return null;
  const groups=[];let total=0;for(const g of raw.groups){if(!exact(g,["quantity","expiry","precision"])||!Number.isSafeInteger(g.quantity)||g.quantity<1||g.quantity>20||!["unknown","month","day"].includes(g.precision)||!(g.expiry===null||typeof g.expiry==="string"))return null;total+=g.quantity;groups.push({quantity:g.quantity,expiry:g.expiry,precision:g.precision});}if(total>20)return null;
  return {...base,product:raw.product,groups};
 }
 if(raw.kind==="transfer"||raw.kind==="return"){if(!exact(raw,["id","device","kind","unit","expectedVersion"])||!inventoryTargetId(raw.unit,"unit")||!Number.isSafeInteger(raw.expectedVersion)||raw.expectedVersion<1||raw.expectedVersion>=Number.MAX_SAFE_INTEGER)return null;return {...base,unit:raw.unit,expectedVersion:raw.expectedVersion};}
 if(raw.kind==="product_create"){
  if(!exact(raw,["id","device","kind","product"])||!exact(raw.product,["name","brand","variant","presentation","subcategory","purpose","composition"]))return null;
  const p=raw.product;if(!text(p.name,200)||!p.name.trim()||!["brand","variant","presentation","subcategory"].every(k=>text(p[k],200))||!text(p.purpose,2000)||!text(p.composition,2000))return null;
  return {...base,product:{name:p.name.trim(),brand:p.brand,variant:p.variant,presentation:p.presentation,subcategory:p.subcategory,purpose:p.purpose,composition:p.composition}};
 }
 return null;
}

const LIMIT=50,FORMAT='inventory-movement-queue-v1',STATES=['queued','uncertain','accepted','conflict','done'];
const validDevice=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fail=reason=>{throw Error(reason)};
const clone=x=>JSON.parse(JSON.stringify(x));
const sha=async op=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(op))))).map(b=>b.toString(16).padStart(2,'0')).join('');
const movement=op=>{const n=transactionNormalize(op);if(!n||!['transfer','return'].includes(n.kind))fail('invalid_movement');return n};
const beforeState=op=>op.kind==='transfer'?'stock':'in_use',afterState=op=>op.kind==='transfer'?'in_use':'stock';
const resultMatches=(r,op)=>exact(r,['operationId','kind','unitId','version','state'])&&r.operationId===op.id&&r.kind===op.kind&&r.unitId===op.unit&&r.version===op.expectedVersion+1&&r.state===afterState(op);
const targetMatches=(target,op)=>target&&target.id===op.unit&&target.version===op.expectedVersion&&target.state===beforeState(op)&&target.deleted_at===null;
export function emptyQueue(device){if(!validDevice(device))fail('invalid_device');return {format:FORMAT,device,revision:0,entries:[]}}
export async function validateQueue(q){
 if(!exact(q,['format','device','revision','entries'])||q.format!==FORMAT||!validDevice(q.device)||!Number.isSafeInteger(q.revision)||q.revision<0||!Array.isArray(q.entries)||q.entries.length>LIMIT)fail('invalid_queue');
 const ids=new Set(),pending=new Set();
 for(const e of q.entries){if(!exact(e,['operation','hash','status','attempts','result'])||!STATES.includes(e.status)||!Number.isSafeInteger(e.attempts)||e.attempts<0||e.attempts>3||!validHash(e.hash))fail('invalid_entry');
 const op=movement(e.operation);if(JSON.stringify(op)!==JSON.stringify(e.operation)||op.device!==q.device||ids.has(op.id)||await sha(op)!==e.hash)fail('operation_integrity');
 if(e.status!=='done'){if(pending.has(op.unit))fail('unit_pending');pending.add(op.unit)}ids.add(op.id);
 if(['accepted','done'].includes(e.status)?!resultMatches(e.result,op):e.result!==null)fail('invalid_result');
 if(e.status!=='queued'&&e.attempts<1)fail('invalid_attempts');
 }
 return clone(q);
}
function next(q){if(q.revision>=Number.MAX_SAFE_INTEGER)fail('revision_exhausted');q.revision++;return q}
function entry(q,id){const e=q.entries.find(x=>x.operation.id===id);if(!e)fail('unknown_operation');return e}
export async function enqueueMovement(q,{kind,target,id=crypto.randomUUID()}){
 q=await validateQueue(q);if(q.entries.length>=LIMIT)fail('queue_full');
 const op=movement({id,device:q.device,kind,unit:target?.id,expectedVersion:target?.version});
 if(!targetMatches(target,op))fail('stale_or_invalid_target');
 if(q.entries.some(e=>e.operation.id===op.id||e.operation.unit===op.unit&&e.status!=='done'))fail('operation_or_unit_pending');
 q.entries.push({operation:op,hash:await sha(op),status:'queued',attempts:0,result:null});return next(q);
}
// Persist this transition atomically BEFORE any future HTTP call. No HTTP is made here.
// A crash/lost reply must leave the entry uncertain, not silently queued for resend.
export async function prepareManualSend(q,id){
 q=await validateQueue(q);const e=entry(q,id);
 if(e.status!=='queued'||e.attempts>=3)fail('manual_send_not_allowed');
 e.status='uncertain';e.attempts++;
 return {queue:next(q),request:clone(e.operation),hash:e.hash,automaticSend:false,requiresDurableCommit:true};
}
// Only a future authenticated server receipt endpoint may supply this evidence.
// Network errors, missing replies, or an unverified 404 do not establish absence.
export async function reconcileReceipt(q,id,evidence){
 q=await validateQueue(q);const e=entry(q,id);if(e.status!=='uncertain')fail('not_uncertain');
 if(!exact(evidence,['operationId','device','requestHash','result'])||evidence.operationId!==id||evidence.device!==q.device||evidence.requestHash!==e.hash||!resultMatches(evidence.result,e.operation))fail('receipt_mismatch');
 e.status='accepted';e.result=clone(evidence.result);return next(q);
}
export async function resolveAuthoritativeAbsence(q,id,evidence,manualRetry=false){
 q=await validateQueue(q);const e=entry(q,id);if(e.status!=='uncertain'||!exact(evidence,['operationId','requestHash','receiptAbsent','noPendingReservation','target'])||evidence.operationId!==id||evidence.requestHash!==e.hash||evidence.receiptAbsent!==true||evidence.noPendingReservation!==true)fail('absence_not_confirmed');
 if(!targetMatches(evidence.target,e.operation)){e.status='conflict';return next(q)}
 if(manualRetry!==true||e.attempts>=3)fail('retry_not_authorized');
 e.status='queued';return next(q);
}
// A matching receipt confirms the write, but completion also requires a new authoritative read.
export async function confirmPulledUnit(q,id,target){
 q=await validateQueue(q);const e=entry(q,id);if(e.status!=='accepted'||!target||target.id!==e.operation.unit||target.deleted_at!==null||!Number.isSafeInteger(target.version)||target.version<e.result.version||target.version===e.result.version&&target.state!==e.result.state)fail('pull_not_confirmed');
 e.status='done';return next(q);
}
export async function discardUnsent(q,id){
 q=await validateQueue(q);const e=entry(q,id);if(e.status!=='queued'||e.attempts!==0)fail('cannot_discard_attempted_operation');
 q.entries=q.entries.filter(x=>x.operation.id!==id);return next(q);
}
export async function pruneCompleted(q,id){
 q=await validateQueue(q);if(entry(q,id).status!=='done')fail('not_completed');
 q.entries=q.entries.filter(x=>x.operation.id!==id);return next(q);
}
