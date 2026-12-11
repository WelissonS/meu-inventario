// A4, synthetic admission only. No route, no writes, no production integration.
// Canonical format is identical to offline-movement-queue.mjs.
export const UNIT=JSON.stringify(['legacy-v1','unit','fixture-a',1]);
export const RESERVE_BYTES=65536, LIMIT_BYTES=1000000, MAX_VERSION=33;
export const ADMISSION_SQL="SELECT\n (SELECT count(*) FROM inventory_control WHERE id=1 AND writes_enabled=0 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1) locked,\n (SELECT count(*) FROM products) products,(SELECT count(*) FROM units) units,\n (SELECT count(*) FROM devices WHERE deleted_at IS NULL AND id IN ('fixture-phone','fixture-tablet')) fixture_devices,\n (SELECT count(*) FROM devices) devices,(SELECT count(*) FROM assets) assets,\n (SELECT count(*) FROM storage_write_slot) slots,(SELECT count(*) FROM inventory_write_intent) intents,\n (SELECT count(*) FROM mutation_receipts) receipts,(SELECT count(*) FROM unit_events) events,\n (SELECT count(*) FROM sync_changes) changes,(SELECT coalesce(max(seq),0) FROM sync_changes) head,\n (SELECT state FROM units WHERE id=?1 AND deleted_at IS NULL) state,\n (SELECT version FROM units WHERE id=?1 AND deleted_at IS NULL) version,\n (SELECT count(*) FROM devices WHERE id=?2 AND deleted_at IS NULL) device_ok,\n (SELECT count(*) FROM mutation_receipts WHERE operation_id=?3) receipt_exists,\n (SELECT count(*) FROM mutation_receipts r JOIN unit_events e ON e.id='e_'||r.operation_id AND e.unit_id=?1 AND e.event_type=?4 AND e.previous_json=?5 AND e.new_json=?6 AND e.occurred_at=r.created_at AND e.deleted_at IS NULL WHERE r.operation_id=?3 AND r.device_id=?2 AND r.request_hash=?7 AND r.result_json=?8 AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='units' AND entity_id=?1 AND entity_version=?9 AND action='upsert' AND changed_at=r.created_at) AND EXISTS(SELECT 1 FROM sync_changes WHERE entity_type='unit_events' AND entity_id=e.id AND entity_version=1 AND action='upsert' AND changed_at=r.created_at)) receipt_verified,\n (SELECT count(*) FROM sync_changes c WHERE c.action<>'upsert' OR NOT ((c.entity_type='units' AND c.entity_id=?1) OR (c.entity_type='unit_events' AND EXISTS(SELECT 1 FROM unit_events e WHERE e.id=c.entity_id AND e.unit_id=?1 AND e.deleted_at IS NULL)))) outside_scope";
export async function makePlan(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==5||!['id','device','kind','unit','expectedVersion'].every(k=>Object.hasOwn(raw,k))||typeof raw.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw.id)||!['fixture-phone','fixture-tablet'].includes(raw.device)||!['transfer','return'].includes(raw.kind)||raw.unit!==UNIT||!Number.isSafeInteger(raw.expectedVersion)||raw.expectedVersion<1||raw.expectedVersion>=MAX_VERSION)throw Error('invalid_fixture_operation');
 const op={id:raw.id,device:raw.device,kind:raw.kind,unit:raw.unit,expectedVersion:raw.expectedVersion};
 const from=op.kind==='transfer'?'stock':'in_use',to=op.kind==='transfer'?'in_use':'stock',version=op.expectedVersion+1;
 const canonical=JSON.stringify(op),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical))),b=>b.toString(16).padStart(2,'0')).join('');
 const result={operationId:op.id,kind:op.kind,unitId:op.unit,version,state:to};
 const previous=JSON.stringify({state:from,version:op.expectedVersion}),next=JSON.stringify({state:to,version});
 return {op,canonical,hash,from,to,version,result,previous,next,params:[op.unit,op.device,op.id,op.kind,previous,next,hash,JSON.stringify(result),version]};
}
export function classifyAdmission(plan,r){
 const held=reason=>({status:reason,readOnly:true,writeReleased:false});
 const x=r?.results?.[0],size=r?.meta?.size_after;
 if(r?.success!==true||r.meta?.rows_written!==0||r.results?.length!==1||!x||!Number.isSafeInteger(size)||size<=0||size>LIMIT_BYTES)return held('measurement_unavailable');
 if(x.locked!==1||x.products!==1||x.units!==1||x.devices!==2||x.fixture_devices!==2||x.assets!==0||x.device_ok!==1||x.outside_scope!==0||!Number.isSafeInteger(x.version)||x.version<1||x.version>MAX_VERSION||!['stock','in_use'].includes(x.state)||x.receipts!==x.events||x.changes!==x.events*2||x.head!==x.changes||x.version!==x.events+1)return held('fixture_scope_held');
 if(x.receipt_exists!==0){
  if(x.receipt_exists!==1||x.receipt_verified!==1)return held('operation_id_conflict');
  if(x.slots!==0||x.intents!==0)return held('reconciliation_required');
  if(x.version<plan.version||x.version===plan.version&&x.state!==plan.to)return held('receipt_state_mismatch');
  return {...held('already_reconciled'),evidence:{operationId:plan.op.id,device:plan.op.device,requestHash:plan.hash,result:plan.result},target:{id:UNIT,state:x.state,version:x.version,deleted_at:null}};
 }
 if(x.slots!==0||x.intents!==0)return held('reservation_pending');
 if(x.version!==plan.op.expectedVersion||x.state!==plan.from)return held('version_conflict');
 if(size+RESERVE_BYTES>LIMIT_BYTES)return held('experimental_budget_held');
 return {...held('eligible_for_review'),baseBytes:size,reserveBytes:RESERVE_BYTES,r2Bytes:0,expectedVersion:x.version,expectedCursor:x.head,expectedReceipts:x.receipts};
}
export async function readAdmission(db,raw){
 try{const plan=await makePlan(raw),s=db.withSession('first-primary'),r=await s.prepare(ADMISSION_SQL).bind(...plan.params).all();return classifyAdmission(plan,r)}
 catch{return {status:'invalid_or_unavailable',readOnly:true,writeReleased:false}}
}
