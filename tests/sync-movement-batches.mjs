// Parameterized synthetic batch builders. No HTTP, no execution, no release.
// Reuses v9 atomic batch and reconciliation pattern. Only the fixture database is allowed.
import {makePlan,RESERVE_BYTES,LIMIT_BYTES,ADMISSION_SQL} from './sync-movement-admission.mjs';
const SCOPE="locked=1 AND products=1 AND units=1 AND devices=2 AND fixture_devices=2 AND assets=0 AND device_ok=1 AND outside_scope=0 AND receipts=events AND changes=events*2 AND head=changes AND version=events+1";
const PRE="WITH a AS (SELECT\n (SELECT count(*) FROM inventory_control WHERE id=1 AND writes_enabled=0 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1) locked,\n (SELECT count(*) FROM products) products,(SELECT count(*) FROM units) units,\n (SELECT count(*) FROM devices WHERE deleted_at IS NULL AND id IN ('fixture-phone','fixture-tablet')) fixture_devices,\n (SELECT count(*) FROM devices) devices,(SELECT count(*) FROM assets) assets,\n (SELECT count(*) FROM storage_write_slot) slots,(SELECT count(*) FROM inventory_write_intent) intents,\n (SELECT count(*) FROM mutation_receipts) receipts,(SELECT count(*) FROM unit_events) events,\n (SELECT count(*) FROM sync_changes) changes,(SELECT coalesce(max(seq),0) FROM sync_changes) head,\n (SELECT state FROM units WHERE id=?1 AND deleted_at IS NULL) state,\n (SELECT version FROM units WHERE id=?1 AND deleted_at IS NULL) version,\n (SELECT count(*) FROM devices WHERE id=?2 AND deleted_at IS NULL) device_ok,\n (SELECT count(*) FROM mutation_receipts WHERE operation_id=?3) receipt_exists,\n (SELECT count(*) FROM mutation_receipts r JOIN unit_events e ON e.id='e_'||r.operation_id AND e.unit_id=?1 AND e.event_type=?4 AND e.previous_json=?5 AND e.new_json=?6 AND e.occurred_at=r.created_at AND e.deleted_at IS NULL WHERE r.operation_id=?3 AND r.device_id=?2 AND r.request_hash=?7 AND r.result_json=?8 AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='units' AND entity_id=?1 AND entity_version=?9 AND action='upsert' AND changed_at=r.created_at) AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='unit_events' AND entity_id=e.id AND entity_version=1 AND action='upsert' AND changed_at=r.created_at)) receipt_verified,\n (SELECT count(*) FROM sync_changes c WHERE c.action<>'upsert' OR NOT ((c.entity_type='units' AND c.entity_id=?1) OR (c.entity_type='unit_events' AND EXISTS(SELECT 1 FROM unit_events e WHERE e.id=c.entity_id AND e.unit_id=?1 AND e.deleted_at IS NULL)))) outside_scope) SELECT CASE WHEN EXISTS(SELECT 1 FROM a WHERE locked=1 AND products=1 AND units=1 AND devices=2 AND fixture_devices=2 AND assets=0 AND device_ok=1 AND outside_scope=0 AND receipts=events AND changes=events*2 AND head=changes AND version=events+1 AND slots=0 AND intents=0 AND receipt_exists=0 AND version=?10 AND state=?11 AND receipts=?12 AND head=?13) THEN 1 ELSE json('movement_precondition_failed') END AS ok";
const POST="WITH a AS (SELECT\n (SELECT count(*) FROM inventory_control WHERE id=1 AND writes_enabled=0 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1) locked,\n (SELECT count(*) FROM products) products,(SELECT count(*) FROM units) units,\n (SELECT count(*) FROM devices WHERE deleted_at IS NULL AND id IN ('fixture-phone','fixture-tablet')) fixture_devices,\n (SELECT count(*) FROM devices) devices,(SELECT count(*) FROM assets) assets,\n (SELECT count(*) FROM storage_write_slot) slots,(SELECT count(*) FROM inventory_write_intent) intents,\n (SELECT count(*) FROM mutation_receipts) receipts,(SELECT count(*) FROM unit_events) events,\n (SELECT count(*) FROM sync_changes) changes,(SELECT coalesce(max(seq),0) FROM sync_changes) head,\n (SELECT state FROM units WHERE id=?1 AND deleted_at IS NULL) state,\n (SELECT version FROM units WHERE id=?1 AND deleted_at IS NULL) version,\n (SELECT count(*) FROM devices WHERE id=?2 AND deleted_at IS NULL) device_ok,\n (SELECT count(*) FROM mutation_receipts WHERE operation_id=?3) receipt_exists,\n (SELECT count(*) FROM mutation_receipts r JOIN unit_events e ON e.id='e_'||r.operation_id AND e.unit_id=?1 AND e.event_type=?4 AND e.previous_json=?5 AND e.new_json=?6 AND e.occurred_at=r.created_at AND e.deleted_at IS NULL WHERE r.operation_id=?3 AND r.device_id=?2 AND r.request_hash=?7 AND r.result_json=?8 AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='units' AND entity_id=?1 AND entity_version=?9 AND action='upsert' AND changed_at=r.created_at) AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='unit_events' AND entity_id=e.id AND entity_version=1 AND action='upsert' AND changed_at=r.created_at)) receipt_verified,\n (SELECT count(*) FROM sync_changes c WHERE c.action<>'upsert' OR NOT ((c.entity_type='units' AND c.entity_id=?1) OR (c.entity_type='unit_events' AND EXISTS(SELECT 1 FROM unit_events e WHERE e.id=c.entity_id AND e.unit_id=?1 AND e.deleted_at IS NULL)))) outside_scope) SELECT CASE WHEN EXISTS(SELECT 1 FROM a WHERE locked=1 AND products=1 AND units=1 AND devices=2 AND fixture_devices=2 AND assets=0 AND device_ok=1 AND outside_scope=0 AND receipts=events AND changes=events*2 AND head=changes AND version=events+1 AND slots=?10 AND intents=?10 AND receipt_exists=1 AND receipt_verified=1 AND version=?9 AND state=?11 AND receipts=?12 AND head=?13) THEN 1 ELSE json('movement_evidence_failed') END AS ok";
export const SLOT_SQL="SELECT s.slot,s.operation_id,s.request_hash,s.phase,s.d1_base,s.d1_reserve,s.r2_base,s.r2_reserve,s.created_at,i.canonical_json,i.device_id,i.kind,i.request_hash intent_hash,i.created_at intent_stamp,r.created_at receipt_stamp FROM storage_write_slot s JOIN inventory_write_intent i ON i.operation_id=s.operation_id JOIN mutation_receipts r ON r.operation_id=s.operation_id WHERE s.slot=1";
const SLOT_GUARD="EXISTS(SELECT 1 FROM storage_write_slot s JOIN inventory_write_intent i ON i.operation_id=s.operation_id JOIN mutation_receipts r ON r.operation_id=s.operation_id WHERE s.slot=1 AND s.operation_id=? AND s.request_hash=? AND s.phase=? AND s.created_at=? AND s.d1_base=? AND s.d1_reserve=? AND s.r2_base=0 AND s.r2_reserve=0 AND i.request_hash=s.request_hash AND i.device_id=? AND i.kind=? AND i.canonical_json=? AND i.created_at=s.created_at AND r.created_at=s.created_at)";
const make=(sql,...params)=>({sql,params});
const assert=(expr,...params)=>make("SELECT CASE WHEN "+expr+" THEN 1 ELSE json('movement_assertion_failed') END AS ok",...params);
const stampOk=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;
const safeBase=x=>Number.isSafeInteger(x)&&x>0&&x+RESERVE_BYTES<=LIMIT_BYTES;
const safeSize=(x,base)=>Number.isSafeInteger(x)&&safeBase(base)&&x>=base&&x<=base+RESERVE_BYTES&&x<=LIMIT_BYTES;
const verifyPost=(p,pending)=>make(POST,...p.params,pending,p.to,p.op.expectedVersion,p.op.expectedVersion*2);
export async function buildMovementBatch(raw,admission,stamp){
 const p=await makePlan(raw),o=p.op;
 if(!stampOk(stamp)||admission?.status!=='eligible_for_review'||admission.writeReleased!==false||admission.expectedVersion!==o.expectedVersion||admission.expectedReceipts!==o.expectedVersion-1||admission.expectedCursor!==(o.expectedVersion-1)*2||!safeBase(admission.baseBytes)||admission.reserveBytes!==RESERVE_BYTES||admission.r2Bytes!==0)throw Error('invalid_admission');
 const base=admission.baseBytes;
 return [
 make(PRE,...p.params,o.expectedVersion,p.from,admission.expectedReceipts,admission.expectedCursor),
 make('UPDATE inventory_control SET writes_enabled=1 WHERE id=1 AND writes_enabled=0'),
 make("INSERT INTO storage_write_slot(slot,operation_id,request_hash,phase,created_at) VALUES(1,?,?,'measuring',?)",o.id,p.hash,stamp),
 make('INSERT INTO inventory_write_intent(operation_id,request_hash,device_id,kind,canonical_json,created_at) VALUES(?,?,?,?,?,?)',o.id,p.hash,o.device,o.kind,p.canonical,stamp),
 make("UPDATE storage_write_slot SET phase='reserved',d1_base=?,r2_base=0,d1_reserve=?,r2_reserve=0 WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='measuring'",base,RESERVE_BYTES,o.id,p.hash),
 make("INSERT INTO mutation_receipts(operation_id,device_id,request_hash,result_json,created_at) VALUES(?,(SELECT id FROM devices WHERE id=? AND deleted_at IS NULL AND EXISTS(SELECT 1 FROM storage_write_slot WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='reserved' AND d1_base=? AND d1_reserve=? AND r2_reserve=0) AND EXISTS(SELECT 1 FROM units WHERE id=? AND version=? AND state=? AND deleted_at IS NULL)),?,?,?)",o.id,o.device,o.id,p.hash,base,RESERVE_BYTES,o.unit,o.expectedVersion,p.from,p.hash,JSON.stringify(p.result),stamp),
 make('UPDATE units SET state=CASE WHEN version=? AND state=? AND deleted_at IS NULL THEN ? ELSE NULL END,version=version+1,updated_at=? WHERE id=?',o.expectedVersion,p.from,p.to,stamp,o.unit),
 make('INSERT INTO unit_events(id,unit_id,event_type,occurred_at,previous_json,new_json,created_at) VALUES(?,?,?,?,?,?,?)','e_'+o.id,o.unit,o.kind,stamp,p.previous,p.next,stamp),
 make("INSERT INTO sync_changes(entity_type,entity_id,entity_version,action,changed_at) VALUES(?,?,?,'upsert',?)",'units',o.unit,p.version,stamp),
 make("INSERT INTO sync_changes(entity_type,entity_id,entity_version,action,changed_at) VALUES(?,?,?,'upsert',?)",'unit_events','e_'+o.id,1,stamp),
 make('UPDATE inventory_control SET writes_enabled=0 WHERE id=1'),
 verifyPost(p,1),
 assert(SLOT_GUARD,o.id,p.hash,'reserved',stamp,base,RESERVE_BYTES,o.device,o.kind,p.canonical)
 ];
}
export async function validateReconciliation(raw,rows){
 const p=await makePlan(raw),o=p.op;
 if(!Array.isArray(rows)||rows.length!==2||rows.some(r=>r?.success!==true||!Array.isArray(r.results)||r.meta?.rows_written!==0)||rows[0].results.length!==1||rows[0].meta.size_after!==rows[1].meta.size_after)return {status:'measurement_unavailable'};
 const x=rows[0].results[0],s=rows[1].results,size=rows[0].meta.size_after;
 if(x.locked!==1||x.products!==1||x.units!==1||x.devices!==2||x.fixture_devices!==2||x.assets!==0||x.device_ok!==1||x.outside_scope!==0||x.receipt_exists!==1||x.receipt_verified!==1||x.version!==p.version||x.state!==p.to||x.receipts!==o.expectedVersion||x.events!==x.receipts||x.changes!==x.events*2||x.head!==x.changes)return {status:'evidence_mismatch'};
 if(x.slots===0&&x.intents===0&&s.length===0&&Number.isSafeInteger(size)&&size>0&&size<=LIMIT_BYTES)return {status:'already_reconciled'};
 if(x.slots!==1||x.intents!==1||s.length!==1)return {status:'reservation_mismatch'};
 const v=s[0];
 if(v.slot!==1||v.operation_id!==o.id||v.request_hash!==p.hash||!['reserved','uncertain'].includes(v.phase)||!safeSize(size,v.d1_base)||v.d1_reserve!==RESERVE_BYTES||v.r2_base!==0||v.r2_reserve!==0||!stampOk(v.created_at)||v.intent_stamp!==v.created_at||v.receipt_stamp!==v.created_at||v.intent_hash!==p.hash||v.device_id!==o.device||v.kind!==o.kind||v.canonical_json!==p.canonical)return {status:'reservation_mismatch'};
 return {status:'ready',operationId:o.id,hash:p.hash,base:v.d1_base,size,phase:v.phase,stamp:v.created_at};
}
export async function reconciliationReads(raw){
 const p=await makePlan(raw);
 return [make(ADMISSION_SQL,...p.params),make(SLOT_SQL)];
}
export async function buildReconciliationBatch(raw,evidence){
 const p=await makePlan(raw),o=p.op,v=evidence;
 if(v?.status!=='ready'||v.operationId!==o.id||v.hash!==p.hash||!safeSize(v.size,v.base)||!['reserved','uncertain'].includes(v.phase)||!stampOk(v.stamp))throw Error('invalid_reconciliation_evidence');
 return [
 verifyPost(p,1),
 assert(SLOT_GUARD,o.id,p.hash,v.phase,v.stamp,v.base,RESERVE_BYTES,o.device,o.kind,p.canonical),
 make('UPDATE inventory_control SET writes_enabled=1 WHERE id=1 AND writes_enabled=0'),
 make("UPDATE storage_write_slot SET phase='reconciled' WHERE slot=1 AND operation_id=? AND request_hash=? AND phase=? AND created_at=?",o.id,p.hash,v.phase,v.stamp),
 make("DELETE FROM storage_write_slot WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='reconciled' AND created_at=?",o.id,p.hash,v.stamp),
 make('UPDATE inventory_control SET writes_enabled=0 WHERE id=1'),
 verifyPost(p,0)
 ];
}
