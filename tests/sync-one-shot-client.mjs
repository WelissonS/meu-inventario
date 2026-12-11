// Synthetic-only browser transport. Release must be edited in a reviewed test build.
import {openMovementStore} from "../offline-movement-store.mjs";
const TRANSPORT_RELEASED=false;
const OP=Object.freeze({id:"42345678-1234-4234-8234-123456789abc",device:"fixture-phone",kind:"transfer",unit:'["legacy-v1","unit","fixture-a",1]',expectedVersion:3});
const HASH="0f3d038176eeb8ba15546c80fbfbc499788a5178b4f2b40795f20066b4c2862f";
const RESULT=Object.freeze({operationId:OP.id,kind:OP.kind,unitId:OP.unit,version:4,state:"in_use"});
const END=Date.parse("2026-12-12T06:00:00Z");
const TARGET=Object.freeze({id:OP.unit,state:"stock",version:3,deleted_at:null});
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const same=(x,y)=>exact(x,Object.keys(y))&&Object.keys(y).every(k=>x[k]===y[k]);
const fixedEntry=e=>e&&same(e.operation,OP)&&e.hash===HASH;
const status=(state,extra={})=>({state,automaticRetry:false,...extra});
export function classifySend(b,http){
 const keys=["status","testOnly","productionConnected","r2Connected","automaticRetry","version","state","reservationPending","writeAttempted"];
 if(http!==200||!exact(b,keys)||b.testOnly!==true||b.productionConnected!==false||b.r2Connected!==false||b.automaticRetry!==false||b.version!==4||b.state!=="in_use")return status("uncertain");
 if(b.status==="committed_pending_reconciliation"&&b.reservationPending===true&&b.writeAttempted===true)return status("awaiting_reconciliation");
 if(b.status==="already_confirmed"&&typeof b.reservationPending==="boolean"&&b.writeAttempted===false)return status("awaiting_reconciliation");
 return status("uncertain");
}
export function classifyStatus(b,http){
 const keys=["ok","testOnly","productionConnected","r2Connected","automaticRetry","status","evidence","target"];
 if(http!==200||!exact(b,keys)||b.ok!==true||b.testOnly!==true||b.productionConnected!==false||b.r2Connected!==false||b.automaticRetry!==false||b.status!=="receipt_reconciled")return status(http===401||http===403?"confirmation_auth_required":http===503?"confirmation_server_held":"confirmation_response_invalid");
 const e=b.evidence,t=b.target;
 if(!exact(e,["operationId","device","requestHash","result"])||e.operationId!==OP.id||e.device!==OP.device||e.requestHash!==HASH||!same(e.result,RESULT)||!same(t,{id:OP.unit,state:"in_use",version:4,deleted_at:null}))return status("confirmation_evidence_invalid");
 return status("verified",{evidence:e,target:t});
}
export async function prepareFixedSend(store){
 const q=await store.load(),e=q.entries[0];
 if(q.entries.length!==1||!fixedEntry(e)||e.status!=="queued"||e.attempts!==0)throw Error("operation_not_sendable");
 const r=await store.prepareManualSend(OP.id);
 if(r.persisted!==true||r.transportEnabled!==false||!same(r.request,OP)||r.hash!==HASH||r.queue.entries[0].status!=="uncertain")throw Error("durable_send_not_confirmed");
 return r;
}
export async function applyVerifiedStatus(store,snapshot,body,http){
 const v=classifyStatus(body,http);
 if(v.state!=="verified")return v;
 if(!snapshot||snapshot.id!==OP.id||snapshot.hash!==HASH||!same(snapshot.operation,OP))return status("held");
 try{
  await store.reconcileSnapshot(snapshot,v.evidence);
  // A distinct manual read is required before completing the local entry.
  return status("accepted_waiting_pull");
 }catch(e){return localFailure(e)}
}
function localFailure(e){
 return status(["queue_revision_conflict","receipt_snapshot_changed","not_accepted","not_uncertain"].includes(e?.message)?"confirmation_local_changed":"confirmation_local_failed");
}
export function classifyTransportFailure(e){
 if(e?.name==="AbortError")return status("confirmation_timeout");
 if(["invalid_response","response_too_large","invalid_json"].includes(e?.message))return status("confirmation_response_invalid");
 return status("confirmation_connection_failed");
}
async function request(path,body){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
 try{
  const r=await fetch(path,{method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,credentials:"same-origin",mode:"same-origin",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",headers:body?{"Content-Type":"application/json","Accept":"application/json"}:{"Accept":"application/json"},signal:ctl.signal});
  if(r.redirected||r.url!==new URL(path,location.origin).href||!(r.headers.get("content-type")||"").toLowerCase().startsWith("application/json")||!(r.headers.get("cache-control")||"").toLowerCase().split(",").some(x=>x.trim()==="no-store")||!r.body)throw Error("invalid_response");
  const rd=r.body.getReader(),dec=new TextDecoder("utf-8",{fatal:true});let s="",n=0;
  try{for(;;){const {value,done}=await rd.read();if(done)break;n+=value.byteLength;if(n>8192)throw Error("response_too_large");s+=dec.decode(value,{stream:true})}s+=dec.decode()}finally{try{await rd.cancel()}catch{}rd.releaseLock()}
  let parsed;try{parsed=JSON.parse(s)}catch{throw Error("invalid_json")}
  return {body:parsed,http:r.status};
 }finally{clearTimeout(timer)}
}
const permitted=()=>TRANSPORT_RELEASED&&Date.now()<END&&globalThis.isSecureContext&&location.protocol==="https:"&&document.visibilityState==="visible";
export async function sendFixed(store){
 if(!permitted())return status("transport_not_released");
 let r;try{r=await prepareFixedSend(store)}catch{return status("local_commit_unconfirmed")}
 try{
  if(!permitted())return status("uncertain");
  const v=await request("/v1/test/movement",r.request);return classifySend(v.body,v.http);
 }catch{return status("uncertain")}
}
// One manual read, no retry or write. Guard both receipt and final pull against stale local state.
export async function checkFixedEvidence(store,read){
 let q,e,snapshot;
 try{
  q=await store.load();e=q.entries[0];
  if(q.entries.length!==1||!fixedEntry(e)||!["uncertain","accepted"].includes(e.status))return status("confirmation_local_changed");
  snapshot=e.status==="uncertain"?await store.receiptSnapshot(OP.id):await store.pullSnapshot(OP.id);
  if(snapshot.revision!==q.revision||snapshot.id!==OP.id||snapshot.hash!==HASH||!same(snapshot.operation,OP))return status("confirmation_local_changed");
 }catch(err){return localFailure(err)}
 let v;try{v=await read()}catch(err){return classifyTransportFailure(err)}
 if(e.status==="uncertain")return applyVerifiedStatus(store,snapshot,v.body,v.http);
 const d=classifyStatus(v.body,v.http);
 if(d.state!=="verified")return d;
 try{await store.confirmPullSnapshot(snapshot,d.target);return status("completed")}catch(err){return localFailure(err)}
}
export async function checkFixed(store){
 if(!permitted())return status("transport_not_released");
 return checkFixedEvidence(store,()=>request("/v1/test/movement-status"));
}
export {OP,HASH,TARGET,TRANSPORT_RELEASED};
if(typeof document!=="undefined"){
 const $=id=>document.getElementById(id);let busy=false,q=null,missing=false;
 const labels={confirmation_auth_required:"Sessão de acesso recusada. Preserve a fila e autentique-se novamente.",confirmation_server_held:"A nuvem ainda não confirmou o estado. Não reenvie.",confirmation_response_invalid:"Resposta incompatível. A fila foi preservada.",confirmation_evidence_invalid:"Comprovante ou estado incompatível. Não reenvie.",confirmation_local_changed:"A fila mudou durante a consulta. Recarregue a fila local.",confirmation_local_failed:"Falha de armazenamento local. Preserve os dados.",confirmation_timeout:"Tempo de consulta excedido. Nenhum reenvio realizado.",confirmation_connection_failed:"Não foi possível concluir a conexão. Nenhum reenvio realizado.",transport_not_released:"Envio bloqueado nesta versão.",uncertain:"Resultado incerto. Não reenvie; consulte o comprovante.",awaiting_reconciliation:"Resposta recebida. Aguarde a conferência da reserva e consulte o comprovante.",accepted_waiting_pull:"Comprovante validado. Consulte novamente para confirmar o estado atual.",completed:"Operação concluída.",held:"Operação preservada; confirmação indisponível.",local_commit_unconfirmed:"Não foi possível confirmar o armazenamento local."};
 function render(){
  const e=q?.entries[0],valid=q?.entries.length===1&&fixedEntry(e);
  $("state").textContent=missing?"Fila não inicializada":!q?"Armazenamento indisponível":q.entries.length===0?"Fila vazia":valid?({queued:"Na fila",uncertain:"Resultado incerto",accepted:"Comprovante aceito",done:"Concluída",conflict:"Conflito"}[e.status]??"Indisponível"):"Fila incompatível";
  $("revision").textContent=q?.revision??"—";
  $("init").disabled=busy||!missing;$("queue").disabled=busy||!q||q.entries.length!==0;
  $("send").disabled=busy||!permitted()||!valid||e.status!=="queued"||e.attempts!==0;
  $("check").disabled=busy||!permitted()||!valid||!["uncertain","accepted"].includes(e.status);
  $("refresh").disabled=busy;
  $("release").textContent=permitted()?"Teste manual habilitado":"Transporte bloqueado";
 }
 async function run(fn,init=false){
  if(busy)return;busy=true;render();let store;
  try{store=await openMovementStore(OP.device,{initialize:init});missing=false;if(fn){const r=await fn(store);$("message").textContent=labels[r?.state]??"Fila local atualizada."}q=await store.load()}
  catch(e){q=null;missing=e?.message==="queue_missing_requires_explicit_initialization";$("message").textContent=missing?"Inicialize a fila fictícia.":"Não foi possível confirmar a fila local."}
  finally{store?.close();busy=false;render()}
 }
 $("init").onclick=()=>run(null,true);
 $("queue").onclick=()=>run(s=>s.enqueue({kind:OP.kind,target:TARGET,id:OP.id}));
 $("send").onclick=()=>run(sendFixed);
 $("check").onclick=()=>run(checkFixed);
 $("refresh").onclick=()=>run();
 document.addEventListener("visibilitychange",render);run();
}
