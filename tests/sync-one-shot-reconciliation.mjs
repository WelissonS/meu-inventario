// Synthetic one-shot reconciliation. No production binding or HTTP route.
import {OP,HASH,RESULT} from "./sync-one-shot-worker.mjs";
const RECONCILIATION_RELEASED=false;
const BASE=184320,RESERVE=65536,LIMIT=1000000,END=Date.parse("2026-12-12T06:00:00Z");
const CANON=JSON.stringify(OP),RESULT_JSON=JSON.stringify(RESULT);
const make=(sql,...params)=>({sql,params});
const assert=(expr,params=[])=>make("SELECT CASE WHEN "+expr+" THEN 1 ELSE json('reconciliation_assertion_failed') END AS ok",...params);
const evidenceCondition="(SELECT COUNT(*) FROM inventory_control)=1 AND EXISTS(SELECT 1 FROM inventory_control WHERE id=1 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1 AND writes_enabled=0) AND (SELECT COUNT(*) FROM products)=1 AND (SELECT COUNT(*) FROM units)=1 AND (SELECT COUNT(*) FROM devices)=2 AND EXISTS(SELECT 1 FROM devices WHERE id=? AND deleted_at IS NULL) AND (SELECT COUNT(*) FROM assets)=0 AND (SELECT COUNT(*) FROM mutation_receipts)=3 AND EXISTS(SELECT 1 FROM mutation_receipts WHERE operation_id=? AND device_id=? AND request_hash=? AND result_json=?) AND (SELECT COUNT(*) FROM unit_events)=3 AND EXISTS(SELECT 1 FROM unit_events WHERE id=? AND unit_id=? AND event_type='transfer' AND previous_json='{\"state\":\"stock\",\"version\":3}' AND new_json='{\"state\":\"in_use\",\"version\":4}') AND (SELECT COUNT(*) FROM sync_changes)=6 AND (SELECT COUNT(*) FROM sync_changes WHERE entity_type='units' AND entity_id=? AND entity_version=4 AND action='upsert')=1 AND (SELECT COUNT(*) FROM sync_changes WHERE entity_type='unit_events' AND entity_id=? AND entity_version=1 AND action='upsert')=1 AND EXISTS(SELECT 1 FROM units WHERE id=? AND version=4 AND state='in_use' AND deleted_at IS NULL)";
const ep=[OP.device,OP.id,OP.device,HASH,RESULT_JSON,"e_"+OP.id,OP.unit,OP.unit,"e_"+OP.id,OP.unit];
const slotCondition="(SELECT COUNT(*) FROM storage_write_slot)=1 AND (SELECT COUNT(*) FROM inventory_write_intent)=1 AND EXISTS(SELECT 1 FROM storage_write_slot s JOIN inventory_write_intent i ON i.operation_id=s.operation_id JOIN mutation_receipts r ON r.operation_id=s.operation_id WHERE s.slot=1 AND s.operation_id=? AND s.request_hash=? AND s.phase=? AND s.created_at=? AND s.d1_base=184320 AND s.d1_reserve=65536 AND s.r2_base=0 AND s.r2_reserve=0 AND i.request_hash=s.request_hash AND i.device_id=? AND i.kind='transfer' AND i.canonical_json=? AND i.created_at=s.created_at AND r.created_at=s.created_at)";
const reads=()=>[make("SELECT CASE WHEN "+evidenceCondition+" THEN 1 ELSE 0 END evidence_ok,(SELECT COUNT(*) FROM storage_write_slot) slots,(SELECT COUNT(*) FROM inventory_write_intent) intents",...ep),make("SELECT s.slot,s.operation_id,s.request_hash,s.phase,s.d1_base,s.d1_reserve,s.r2_base,s.r2_reserve,s.created_at,i.canonical_json,i.device_id,i.kind,i.request_hash intent_hash,i.created_at intent_stamp,r.created_at receipt_stamp FROM storage_write_slot s LEFT JOIN inventory_write_intent i ON i.operation_id=s.operation_id LEFT JOIN mutation_receipts r ON r.operation_id=s.operation_id")];
const out=(status,extra={})=>({status,testOnly:true,productionConnected:false,r2Connected:false,automaticRetry:false,...extra});
const safeSize=n=>Number.isSafeInteger(n)&&n>=BASE&&n<=BASE+RESERVE&&n<=LIMIT;
export async function validateReconciliationEvidence(rows){
 if(!Array.isArray(rows)||rows.length!==2||rows.some(r=>r?.success!==true||!Array.isArray(r.results)||!safeSize(r.meta?.size_after))||rows[0].meta.size_after!==rows[1].meta.size_after||rows[0].results.length!==1)return out("measurement_unavailable");
 const size=rows[0].meta.size_after,c=rows[0].results[0],s=rows[1].results;
 if(c.evidence_ok!==1)return out("evidence_mismatch");
 if(c.slots===0&&c.intents===0&&s.length===0)return out("already_reconciled",{size});
 if(c.slots!==1||c.intents!==1||s.length!==1)return out("reservation_mismatch");
 const x=s[0];
 if(x.slot!==1||x.operation_id!==OP.id||x.request_hash!==HASH||!["reserved","uncertain"].includes(x.phase)||x.d1_base!==BASE||x.d1_reserve!==RESERVE||x.r2_base!==0||x.r2_reserve!==0||typeof x.created_at!=="string"||!Number.isFinite(Date.parse(x.created_at))||x.intent_stamp!==x.created_at||x.receipt_stamp!==x.created_at||x.intent_hash!==HASH||x.device_id!==OP.device||x.kind!==OP.kind||x.canonical_json!==CANON)return out("reservation_mismatch");
 let digest;try{digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x.canonical_json)))).map(b=>b.toString(16).padStart(2,"0")).join("")}catch{return out("evidence_mismatch")}
 if(digest!==HASH)return out("evidence_mismatch");
 return out("ready",{size,phase:x.phase,stamp:x.created_at});
}
export function buildReconciliationBatch(v){
 if(v?.status!=="ready"||!safeSize(v.size)||!["reserved","uncertain"].includes(v.phase)||typeof v.stamp!=="string"||!Number.isFinite(Date.parse(v.stamp)))throw Error("invalid_reconciliation_evidence");
 return [assert(evidenceCondition+" AND "+slotCondition,[...ep,OP.id,HASH,v.phase,v.stamp,OP.device,CANON]),make("UPDATE inventory_control SET writes_enabled=1 WHERE id=1 AND writes_enabled=0"),make("UPDATE storage_write_slot SET phase='reconciled' WHERE slot=1 AND operation_id=? AND request_hash=? AND phase=? AND created_at=?",OP.id,HASH,v.phase,v.stamp),make("DELETE FROM storage_write_slot WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='reconciled' AND created_at=?",OP.id,HASH,v.stamp),make("UPDATE inventory_control SET writes_enabled=0 WHERE id=1"),assert(evidenceCondition+" AND (SELECT COUNT(*) FROM storage_write_slot)=0 AND (SELECT COUNT(*) FROM inventory_write_intent)=0",ep)];
}
const bound=(s,qs)=>qs.map(q=>s.prepare(q.sql).bind(...q.params));
export async function inspectReconciliation(db){
 try{const s=db.withSession("first-primary");return await validateReconciliationEvidence(await s.batch(bound(s,reads())))}catch{return out("measurement_unavailable")}
}
export async function reconcileFixedMovement(db,{release=RECONCILIATION_RELEASED,now=Date.now()}={}){
 if(release!==true)return out("reconciliation_not_released");
 if(!Number.isSafeInteger(now)||now>=END)return out("test_expired");
 let s,v;
 try{s=db.withSession("first-primary");v=await validateReconciliationEvidence(await s.batch(bound(s,reads())))}catch{return out("measurement_unavailable")}
 if(v.status!=="ready")return v;
 try{
  const r=await s.batch(bound(s,buildReconciliationBatch(v)));
  if(r.length!==6||r.some(x=>x.success!==true||!safeSize(x.meta?.size_after)))return out("reconciliation_uncertain",{writeAttempted:true});
  const final=await validateReconciliationEvidence(await s.batch(bound(s,reads())));
  if(final.status!=="already_reconciled")return out("reconciliation_uncertain",{writeAttempted:true});
  return out("reconciled",{size:final.size,writeAttempted:true});
 }catch{return out("reconciliation_uncertain",{writeAttempted:true})}
}
