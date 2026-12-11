// Read-only synthetic synchronization snapshot. No real inventory, no network transport.
const PULL_RELEASED=false;
const END=Date.parse("2026-12-12T06:00:00Z");
const UNIT='["legacy-v1","unit","fixture-a",1]';
const IDS=["12345678-1234-4234-8234-123456789abc","32345678-1234-4234-8234-123456789abc","42345678-1234-4234-8234-123456789abc","52345678-1234-4234-8234-123456789abc"];
const DEVICES=["fixture-phone","fixture-tablet"];
const stateAt=v=>v%2===1?"stock":"in_use";
const exact=(x,keys)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const eq=(x,y)=>exact(x,Object.keys(y))&&Object.keys(y).every(k=>x[k]===y[k]);
const eventAt=i=>({id:"e_"+IDS[i],kind:i%2===0?"transfer":"return",from:stateAt(i+1),to:stateAt(i+2),version:i+2});
const changeAt=i=>i%2===0?{seq:i+1,entity:"units",id:UNIT,version:i/2+2,action:"upsert"}:{seq:i+1,entity:"unit_events",id:"e_"+IDS[(i-1)/2],version:1,action:"upsert"};
const out=(status,extra={})=>({status,testOnly:true,readOnly:true,automaticRetry:false,productionConnected:false,...extra});
export function validateSnapshot(s){
 if(!exact(s,["schema","cursor","unit","events","changes"])||s.schema!==5||!Number.isSafeInteger(s.cursor)||s.cursor<0||s.cursor>8||s.cursor%2!==0||!Array.isArray(s.events)||!Array.isArray(s.changes)||s.events.length!==s.cursor/2||s.changes.length!==s.cursor)return false;
 const v=s.cursor/2+1;
 return eq(s.unit,{id:UNIT,state:stateAt(v),version:v})&&s.events.every((x,i)=>eq(x,eventAt(i)))&&s.changes.every((x,i)=>eq(x,changeAt(i)));
}
export function acceptSnapshot(previous,next){
 if(!validateSnapshot(next))return out("invalid_snapshot");
 if(previous!==null&&!validateSnapshot(previous))return out("invalid_local_snapshot");
 if(previous&&next.cursor<previous.cursor)return out("stale_snapshot");
 if(previous&&(!previous.events.every((e,i)=>eq(e,next.events[i]))||!previous.changes.every((e,i)=>eq(e,next.changes[i]))))return out("history_conflict");
 if(previous&&previous.cursor===next.cursor)return out("unchanged",{snapshot:previous});
 return out("advanced",{snapshot:next});
}
const SQL=[
 "SELECT writes_enabled,schema_version,d1_budget_bytes,r2_budget_bytes,(SELECT COUNT(*) FROM inventory_control) controls,(SELECT COUNT(*) FROM products) products,(SELECT COUNT(*) FROM units) units,(SELECT COUNT(*) FROM devices) devices,(SELECT COUNT(*) FROM assets) assets,(SELECT COUNT(*) FROM storage_write_slot) slots,(SELECT COUNT(*) FROM inventory_write_intent) intents,(SELECT COUNT(*) FROM mutation_receipts) receipts,(SELECT COUNT(*) FROM unit_events) events,(SELECT COUNT(*) FROM sync_changes) changes FROM inventory_control WHERE id=1",
 "SELECT id,state,version,deleted_at FROM units LIMIT 2",
 "SELECT id,unit_id,event_type,previous_json,new_json,version,deleted_at FROM unit_events ORDER BY id LIMIT 5",
 "SELECT seq,entity_type,entity_id,entity_version,action FROM sync_changes ORDER BY seq LIMIT 9",
 "SELECT id,deleted_at FROM devices ORDER BY id LIMIT 3"
];
export function snapshotFromRows(rows){
 if(!Array.isArray(rows)||rows.length!==5||rows.some(r=>r?.success!==true||!Array.isArray(r.results)))return out("read_unavailable");
 const [cs,us,es,ss,ds]=rows.map(r=>r.results),c=cs[0],u=us[0];
 if(cs.length!==1||!c||c.writes_enabled!==0||c.schema_version!==5||c.d1_budget_bytes!==1000000||c.r2_budget_bytes!==1||c.controls!==1||c.products!==1||c.units!==1||c.devices!==2||c.assets!==0||c.slots!==0||c.intents!==0||!Number.isSafeInteger(c.events)||c.events<0||c.events>4||c.receipts!==c.events||c.changes!==2*c.events)return out("snapshot_held");
 if(us.length!==1||!u||u.id!==UNIT||u.deleted_at!==null||ds.length!==2||!ds.every((d,i)=>d.id===DEVICES[i]&&d.deleted_at===null)||es.length!==c.events||ss.length!==c.changes)return out("snapshot_held");
 const events=[];
 for(let i=0;i<es.length;i++){
  const e=es[i],expected=eventAt(i);
  if(e.id!==expected.id||e.unit_id!==UNIT||e.event_type!==expected.kind||e.version!==1||e.deleted_at!==null)return out("history_mismatch");
  try{if(!eq(JSON.parse(e.previous_json),{state:expected.from,version:i+1})||!eq(JSON.parse(e.new_json),{state:expected.to,version:i+2}))return out("history_mismatch")}catch{return out("history_mismatch")}
  events.push(expected);
 }
 const changes=ss.map(x=>({seq:x.seq,entity:x.entity_type,id:x.entity_id,version:x.entity_version,action:x.action}));
 const snapshot={schema:5,cursor:changes.length,unit:{id:u.id,state:u.state,version:u.version},events,changes};
 return validateSnapshot(snapshot)?out("snapshot_verified",{snapshot}):out("history_mismatch");
}
export async function inspectSnapshot(db){
 try{
  const s=db.withSession("first-primary");
  return snapshotFromRows(await s.batch(SQL.map(sql=>s.prepare(sql).bind())));
 }catch{return out("read_unavailable")}
}
export async function pullSnapshot(db,{release=PULL_RELEASED,now=Date.now()}={}){
 if(release!==true)return out("pull_not_released");
 if(!Number.isSafeInteger(now)||now>=END)return out("test_expired");
 return inspectSnapshot(db);
}
export {PULL_RELEASED};
