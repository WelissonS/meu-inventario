// Isolated laboratory HTTP adapter. No production bindings. All routes owner-only.
import {OP,HASH,RESULT} from "./sync-return-worker.mjs";
import {runReturnFlow} from "./sync-return-flow.mjs";
import {inspectReconciliation} from "./sync-return-reconciliation.mjs";
const HTTP_WRITE_RELEASED=false;
const TEST_END=Date.parse("2026-12-12T06:00:00Z");
const HOST="https://meu-inventario-migration-test.welissonsantos-wsgj.workers.dev";
const headers={"Cache-Control":"no-store, private","Cloudflare-CDN-Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; worker-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"};
const response=(body,status=200,type="application/json; charset=utf-8")=>new Response(type.startsWith("application/json")?JSON.stringify(body):body,{status,headers:{...headers,"Content-Type":type}});
const fail=(error,status)=>response({ok:false,error,testOnly:true},status);
async function limited(req){
 if(!req.body)throw Error("body_required");
 const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});let bytes=0,s="";
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1024)throw Error("too_large");s+=decoder.decode(value,{stream:true})}s+=decoder.decode();return JSON.parse(s)}
 finally{try{await reader.cancel()}catch{}reader.releaseLock()}
}
const STATUS_SQL="SELECT (SELECT COUNT(*) FROM inventory_control WHERE id=1 AND writes_enabled=0 AND schema_version=5 AND d1_budget_bytes=1000000 AND r2_budget_bytes=1) locked,(SELECT COUNT(*) FROM storage_write_slot) slots,(SELECT COUNT(*) FROM inventory_write_intent) intents,(SELECT COUNT(*) FROM mutation_receipts) receipts,(SELECT COUNT(*) FROM unit_events) events,(SELECT COUNT(*) FROM sync_changes) changes,(SELECT COUNT(*) FROM assets) assets,(SELECT COUNT(*) FROM devices WHERE id=? AND deleted_at IS NULL) device,(SELECT COUNT(*) FROM mutation_receipts WHERE operation_id=? AND device_id=? AND request_hash=? AND result_json=?) matched,(SELECT COUNT(*) FROM units WHERE id=? AND state='stock' AND version=5 AND deleted_at IS NULL) target";
export async function readStatus(db){
 const base={testOnly:true,productionConnected:false,r2Connected:false,automaticRetry:false};
 try{
  const verified=await inspectReconciliation(db);
  if(verified.status!=="already_reconciled")return {...base,ok:false,status:"held"};
  const s=db.withSession("first-primary"),q=s.prepare(STATUS_SQL).bind(OP.device,OP.id,OP.device,HASH,JSON.stringify(RESULT),OP.unit),r=await s.batch([q]),x=r[0]?.results?.[0];
  if(r.length!==1||r[0].success!==true||r[0].results?.length!==1||!x||x.locked!==1||x.assets!==0||x.device!==1||x.slots!==0||x.intents!==0||x.receipts!==4||x.events!==4||x.changes!==8||x.matched!==1||x.target!==1)return {...base,ok:false,status:"held"};
  return {...base,ok:true,status:"receipt_reconciled",evidence:{operationId:OP.id,device:OP.device,requestHash:HASH,result:RESULT},target:{id:OP.unit,state:"stock",version:5,deleted_at:null}};
 }catch{return {...base,ok:false,status:"held"}}
}
export async function handle(req,env,ctx,assets,{now=Date.now()}={}){
 const u=new URL(req.url),origin=req.headers.get("Origin");
 if(u.origin!==HOST||origin&&origin!==HOST)return fail("forbidden",403);
 if(now>=TEST_END)return fail("test_expired",410);
 if(!ctx?.access||ctx.access.aud!==env.ACCESS_AUD||typeof env.ACCESS_OWNER_EMAIL!=="string"||!env.ACCESS_OWNER_EMAIL)return fail("access_required",403);
 let id;try{id=await ctx.access.getIdentity()}catch{return fail("identity_required",403)}
 if(typeof id?.email!=="string"||id.email.toLowerCase()!==env.ACCESS_OWNER_EMAIL.toLowerCase())return fail("forbidden",403);
 if(u.search)return fail("query_not_allowed",400);
 if(u.pathname==="/v1/test/return"){
  if(req.method!=="POST")return fail("method_not_allowed",405);
  if(origin!==HOST)return fail("origin_required",403);
  if(!HTTP_WRITE_RELEASED)return fail("test_not_released",403);
  if((req.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase()!=="application/json")return fail("invalid_content_type",415);
  let op;try{op=await limited(req)}catch{return fail("invalid_operation",400)}
  // Exact fixture only; no client-supplied release or reconciliation parameters.
  if(!op||typeof op!=="object"||Array.isArray(op)||Object.keys(op).length!==5||Object.keys(OP).some(k=>!Object.hasOwn(op,k)||op[k]!==OP[k]))return fail("invalid_operation",400);
  const r=await runReturnFlow(env.INVENTORY_DB,op,{now,release:HTTP_WRITE_RELEASED});
  const base={status:r.status,testOnly:true,productionConnected:false,r2Connected:false,automaticRetry:false};
  if(r.status==="return_reconciled")return response({...base,version:5,state:"stock",reservationPending:false,writeAttempted:r.write?.writeAttempted===true});
  return response(base,503);
 }
 if(req.method!=="GET")return fail("method_not_allowed",405);
 if(u.pathname==="/v1/test/return-status"){const r=await readStatus(env.INVENTORY_DB);return response(r,r.ok?200:503)}
 if(!Object.hasOwn(assets,u.pathname))return fail("not_found",404);
 const a=assets[u.pathname];return response(a.body,200,a.type);
}
