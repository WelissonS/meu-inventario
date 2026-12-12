// Synthetic v5 -> v6 release controller. No route can write unless explicitly released by server.
import {makePlan,ADMISSION_SQL,classifyAdmission,LIMIT_BYTES,RESERVE_BYTES} from './sync-movement-admission.mjs';
import {buildMovementBatch,reconciliationReads,validateReconciliation,buildReconciliationBatch} from './sync-movement-batches.mjs';
export const RELEASED=false;
export const END=Date.parse('2026-12-12T06:00:00Z');
const envelope=(status,extra={})=>({status,testOnly:true,productionConnected:false,r2Connected:false,automaticRetry:false,...extra});
const permit=()=>RELEASED&&Date.now()<END;
const scope=o=>o.device==='fixture-phone'&&o.kind==='transfer'&&o.expectedVersion===5;
const bound=(s,qs)=>qs.map(q=>q.params.length?s.prepare(q.sql).bind(...q.params):s.prepare(q.sql));
const safeBatch=(r,n,base)=>Array.isArray(r)&&r.length===n&&r.every(x=>x?.success===true&&Number.isSafeInteger(x.meta?.size_after)&&x.meta.size_after>=base&&x.meta.size_after<=base+RESERVE_BYTES&&x.meta.size_after<=LIMIT_BYTES);
async function readEvidence(s,op){return validateReconciliation(op,await s.batch(bound(s,await reconciliationReads(op))))}
async function admit(s,p){return classifyAdmission(p,await s.prepare(ADMISSION_SQL).bind(...p.params).all())}
async function reconcile(s,op){
 let v=await readEvidence(s,op);
 if(v.status==='already_reconciled')return envelope('movement_reconciled',{writeAttempted:false});
 if(v.status!=='ready'||!permit())return envelope('reconciliation_held');
 const qs=await buildReconciliationBatch(op,v);
 if(!permit())return envelope('reconciliation_held');
 try{
  const r=await s.batch(bound(s,qs));
  if(!safeBatch(r,qs.length,v.base))return envelope('reconciliation_uncertain',{writeAttempted:true});
  v=await readEvidence(s,op);
  return envelope(v.status==='already_reconciled'?'movement_reconciled':'reconciliation_uncertain',{writeAttempted:true});
 }catch{return envelope('reconciliation_uncertain',{writeAttempted:true})}
}
export async function movementStatus(db,raw){
 try{const p=await makePlan(raw);if(!scope(p.op))return envelope('out_of_scope');
  const s=db.withSession('first-primary'),a=await admit(s,p);
  if(a.status==='already_reconciled')return envelope('receipt_reconciled',{ok:true,evidence:a.evidence,target:a.target});
  if(a.status==='reconciliation_required'){
   const v=await readEvidence(s,p.op);
   return envelope(v.status==='ready'?'receipt_pending_reconciliation':'evidence_held');
  }
  return envelope(a.status);
 }catch{return envelope('status_unavailable')}
}
// recovery is explicit and cannot insert a new operation.
export async function runMovement(db,raw,{recoverOnly=false}={}){
 if(!permit())return envelope('write_not_released');
 let s,p,a;
 try{p=await makePlan(raw);if(!scope(p.op))return envelope('out_of_scope');s=db.withSession('first-primary');a=await admit(s,p)}
 catch{return envelope('admission_unavailable')}
 if(a.status==='already_reconciled')return envelope('movement_reconciled',{writeAttempted:false});
 if(recoverOnly===true){
  if(a.status!=='reconciliation_required')return envelope('recovery_not_eligible',{writeAttempted:false});
  try{return await reconcile(s,p.op)}catch{return envelope('reconciliation_held')}
 }
 // Repeated sends never perform recovery or a new write when a receipt or slot exists.
 if(a.status!=='eligible_for_review')return envelope(a.status,{writeAttempted:false});
 let qs;try{qs=await buildMovementBatch(p.op,a,new Date().toISOString())}catch{return envelope('invalid_admission')}
 if(!permit())return envelope('write_not_released');
 try{
  const r=await s.batch(bound(s,qs));
  if(!safeBatch(r,qs.length,a.baseBytes))return envelope('execution_uncertain',{writeAttempted:true});
  const c=await reconcile(s,p.op);
  return envelope(c.status,{writeAttempted:true});
 }catch{return envelope('execution_uncertain',{writeAttempted:true})}
}
