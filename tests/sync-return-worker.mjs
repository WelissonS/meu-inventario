// Synthetic-only one-shot Worker mutation adapter. Not production code.
const TEST_WRITE_RELEASED=false;
const OP=Object.freeze({id:"52345678-1234-4234-8234-123456789abc",device:"fixture-tablet",kind:"return",unit:'["legacy-v1","unit","fixture-a",1]',expectedVersion:4});
const HASH="3375f123dacd1974aad5256e90c2e0a00ad087f3add4aae0bc555444d73969e6";
const RESULT=Object.freeze({operationId:OP.id,kind:OP.kind,unitId:OP.unit,version:5,state:"stock"});
const BASE=184320,RESERVE=65536,END=Date.parse("2026-12-12T06:00:00Z");
const PRE="(SELECT COUNT(*) FROM inventory_control)=1 AND EXISTS(SELECT 1 FROM inventory_control WHERE id=1 AND writes_enabled=0 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1) AND (SELECT COUNT(*) FROM products)=1 AND (SELECT COUNT(*) FROM units)=1 AND (SELECT COUNT(*) FROM devices)=2 AND EXISTS(SELECT 1 FROM devices WHERE id='fixture-tablet' AND deleted_at IS NULL) AND (SELECT COUNT(*) FROM assets)=0 AND (SELECT COUNT(*) FROM storage_write_slot)=0 AND (SELECT COUNT(*) FROM inventory_write_intent)=0 AND (SELECT COUNT(*) FROM mutation_receipts)=3 AND EXISTS(SELECT 1 FROM mutation_receipts WHERE operation_id='12345678-1234-4234-8234-123456789abc' AND request_hash='4c86bb6f4e79ce9d12a0ba3edd161707f31ba1008e29f46f1ae61cef17d3a96e') AND EXISTS(SELECT 1 FROM mutation_receipts WHERE operation_id='32345678-1234-4234-8234-123456789abc' AND request_hash='a851a1a20a6bc5e045ba95b77d165acb4fa87572f846e7cc67c848eabb849c5b') AND EXISTS(SELECT 1 FROM mutation_receipts WHERE operation_id='42345678-1234-4234-8234-123456789abc' AND request_hash='0f3d038176eeb8ba15546c80fbfbc499788a5178b4f2b40795f20066b4c2862f') AND (SELECT COUNT(*) FROM unit_events)=3 AND (SELECT COUNT(*) FROM sync_changes)=6 AND EXISTS(SELECT 1 FROM units WHERE id=? AND state='in_use' AND version=4 AND deleted_at IS NULL)";
const assert=(expr,params=[])=>({sql:"SELECT CASE WHEN "+expr+" THEN 1 ELSE json('assertion_failed') END AS ok",params});
const make=(sql,...params)=>({sql,params});
export function fixedBatch(now){
 if(typeof now!=="string"||!Number.isFinite(Date.parse(now)))throw Error("invalid_stamp");
 const op=OP,h=HASH,r=JSON.stringify(RESULT);
 return [
 assert(PRE,[op.unit]),
 make("UPDATE inventory_control SET writes_enabled=1 WHERE id=1 AND writes_enabled=0"),
 make("INSERT INTO storage_write_slot(slot,operation_id,request_hash,phase,created_at) VALUES(1,?,?,'measuring',?)",op.id,h,now),
 make("INSERT INTO inventory_write_intent(operation_id,request_hash,device_id,kind,canonical_json,created_at) VALUES(?,?,?,?,?,?)",op.id,h,op.device,op.kind,JSON.stringify(op),now),
 make("UPDATE storage_write_slot SET phase='reserved',d1_base=?,r2_base=0,d1_reserve=?,r2_reserve=0 WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='measuring'",BASE,RESERVE,op.id,h),
 make("INSERT INTO mutation_receipts(operation_id,device_id,request_hash,result_json,created_at) VALUES(?,(SELECT id FROM devices WHERE id=? AND deleted_at IS NULL AND EXISTS(SELECT 1 FROM storage_write_slot WHERE slot=1 AND operation_id=? AND request_hash=? AND phase='reserved' AND r2_reserve=0 AND d1_reserve>0) AND EXISTS(SELECT 1 FROM units WHERE id=? AND version=? AND state=? AND deleted_at IS NULL)),?,?,?)",op.id,op.device,op.id,h,op.unit,4,"in_use",h,r,now),
 make("UPDATE units SET state=CASE WHEN version=? AND state=? AND deleted_at IS NULL THEN ? ELSE NULL END,version=version+1,updated_at=? WHERE id=?",4,"in_use","stock",now,op.unit),
 make("INSERT INTO unit_events(id,unit_id,event_type,occurred_at,previous_json,new_json,created_at) VALUES(?,?,?,?,?,?,?)","e_"+op.id,op.unit,"return",now,'{"state":"in_use","version":4}','{"state":"stock","version":5}',now),
 make("INSERT INTO sync_changes(entity_type,entity_id,entity_version,action,changed_at) VALUES(?,?,?,'upsert',?)","units",op.unit,5,now),
 make("INSERT INTO sync_changes(entity_type,entity_id,entity_version,action,changed_at) VALUES(?,?,?,'upsert',?)","unit_events","e_"+op.id,1,now),
 assert("(SELECT COUNT(*) FROM mutation_receipts WHERE operation_id=? AND request_hash=? AND result_json=?)=1 AND (SELECT state FROM units WHERE id=?)='stock' AND (SELECT version FROM units WHERE id=?)=5 AND (SELECT COUNT(*) FROM mutation_receipts)=4 AND (SELECT COUNT(*) FROM unit_events)=4 AND (SELECT COUNT(*) FROM sync_changes)=8",[op.id,h,r,op.unit,op.unit]),
 make("UPDATE inventory_control SET writes_enabled=0 WHERE id=1"),
 assert("(SELECT writes_enabled FROM inventory_control)=0 AND (SELECT COUNT(*) FROM storage_write_slot WHERE operation_id=? AND request_hash=? AND phase='reserved')=1",[op.id,h])
 ];
}
const SNAP="SELECT CASE WHEN "+PRE+" THEN 1 ELSE 0 END eligible,(SELECT writes_enabled FROM inventory_control WHERE id=1) locked_value,(SELECT version FROM units WHERE id=?) version,(SELECT state FROM units WHERE id=?) state,(SELECT COUNT(*) FROM storage_write_slot) slots,(SELECT COUNT(*) FROM inventory_write_intent) intents,(SELECT COUNT(*) FROM mutation_receipts) receipts,(SELECT COUNT(*) FROM unit_events) events,(SELECT COUNT(*) FROM sync_changes) changes,(SELECT COUNT(*) FROM mutation_receipts WHERE operation_id=? AND device_id=? AND request_hash=? AND result_json=?) matching_receipt,(SELECT COUNT(*) FROM storage_write_slot WHERE operation_id=? AND request_hash=? AND phase='reserved' AND d1_base=184320 AND d1_reserve=65536 AND r2_reserve=0) matching_slot,(SELECT COUNT(*) FROM inventory_write_intent WHERE operation_id=? AND request_hash=? AND canonical_json=?) matching_intent";
const out=(status,extra={})=>({status,testOnly:true,productionConnected:false,r2Connected:false,automaticRetry:false,...extra});
const committed=x=>x?.locked_value===0&&x.version===5&&x.state==="stock"&&x.receipts===4&&x.events===4&&x.changes===8&&x.matching_receipt===1&&((x.slots===1&&x.intents===1&&x.matching_slot===1&&x.matching_intent===1)||(x.slots===0&&x.intents===0&&x.matching_slot===0&&x.matching_intent===0));
const bind=(session,st)=>session.prepare(st.sql).bind(...st.params);
async function snapshot(session){
 const q=bind(session,make(SNAP,OP.unit,OP.unit,OP.unit,OP.id,OP.device,HASH,JSON.stringify(RESULT),OP.id,HASH,OP.id,HASH,JSON.stringify(OP)));
 const a=await session.batch([q]);
 if(a.length!==1||a[0].success!==true||a[0].results?.length!==1)throw Error("snapshot_unavailable");
 return a[0].results[0];
}
// release must be a server-side constant, never a client parameter.
export async function executeFixedTest(db,raw,{now=Date.now(),release=TEST_WRITE_RELEASED}={}){
 if(release!==true)return out("test_not_released");
 if(!Number.isSafeInteger(now)||now>=END)return out("test_expired");
 if(!raw||typeof raw!=="object"||Object.keys(raw).length!==5||Object.keys(OP).some(k=>!Object.hasOwn(raw,k)||raw[k]!==OP[k]))return out("invalid_operation");
 let session,previous;
 try{session=db.withSession("first-primary");previous=await snapshot(session)}catch{return out("snapshot_unavailable")}
 if(committed(previous))return out("already_confirmed",{version:5,state:"stock",reservationPending:previous.slots===1,writeAttempted:false});
 if(previous.eligible!==1||previous.locked_value!==0)return out("precondition_failed",{writeAttempted:false});
 try{
  const rows=await session.batch(fixedBatch(new Date(now).toISOString()).map(st=>bind(session,st)));
  if(rows.length!==13||!rows.every(x=>x.success===true))return out("execution_uncertain",{writeAttempted:true});
  const after=await snapshot(session);
  if(!committed(after)||after.slots!==1)return out("execution_uncertain",{writeAttempted:true});
  return out("committed_pending_reconciliation",{version:5,state:"stock",reservationPending:true,writeAttempted:true});
 }catch{return out("execution_uncertain",{writeAttempted:true})}
}
export {OP,HASH,RESULT};
