// Unmounted candidate. Never invoke a new Tavily transport or create a new usage counter.
// The private gateway must supply its reviewed, existing tavilyTest and storage admission.
// Not an RPC export, not an HTTP deployment. Uses existing auth status and search quotas.
import {createSessionService,createD1SessionStore} from './session.mjs';
import {createNativeAssistantAdmission} from './assistant-admission.mjs';
import {createNativeAssistantEdgeAdmission,admitAssistantVerification} from './assistant-edge-admission.mjs';
const path='/v08/native-product-ai/lookup';
const safeHeaders={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const result=(status,body)=>({status,body:{...body,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false}});
const deny=(status,error)=>result(status,{ok:false,error,providerCallBlocked:true});
const response=r=>new Response(JSON.stringify(r.body),{status:r.status,headers:safeHeaders});
const validName=n=>typeof n==='string'&&n===n.trim().normalize('NFC')&&n.length>=3&&n.length<=100&&/^[\p{L}\p{N}][\p{L}\p{N} .,+%°()&'’/-]*$/u.test(n)&&/\p{L}/u.test(n)&&!/https?|www\.|[0-9]{11,}/i.test(n);
export function lookupInput(b){
 if(!b||Object.keys(b).sort().join(',')!=='field,freeConfirmed,productName'||b.freeConfirmed!==true||!['identity','barcode'].includes(b.field)||!validName(b.productName))throw Error('lookup_input_invalid');
 return {field:b.field,freeConfirmed:true,mode:'product_lookup',productName:b.productName};
}
async function parse(req){
 if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')||'')||!req.body)throw Error('input');
 const reader=req.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let raw='',size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>512){await reader.cancel();throw Error('input')}raw+=decoder.decode(value,{stream:true});}return JSON.parse(raw+decoder.decode());}
 finally{reader.releaseLock();}
}
function safeSources(rows){
 if(!Array.isArray(rows)||rows.length>5)throw Error('source_invalid');
 return rows.map((s,i)=>{
  if(typeof s?.url!=='string'||s.url.length>2048||typeof s.title!=='string'||typeof s.excerpt!=='string'||s.verifiedProductMatch!==false)throw Error('source_invalid');
  const u=new URL(s.url);
  if(u.protocol!=='https:'||u.username||u.password||u.port||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(u.hostname)||!/[a-z]{2,}$/.test(u.hostname)||/\.(?:local|internal|localhost|test|invalid|example|onion|home|lan)$/.test(u.hostname))throw Error('source_invalid');
  u.hash='';
  return {id:'source'+(i+1),url:u.href,title:s.title.slice(0,250),text:s.excerpt.slice(0,2000),identityVerified:false};
 });
}
// Only a future private service entrypoint may expose this function to the auth Worker.
export async function dispatchProductLookupCandidate({env,existingTavily,storageAdmission,now=Date.now},input){
 if(env?.V08_PRODUCT_LOOKUP_ENABLED!=='1'||!env.TAVILY_API_KEY||typeof existingTavily!=='function'||typeof storageAdmission!=='function')return deny(503,'lookup_unavailable');
 const t=now();
 if(!input||Object.keys(input).sort().join(',')!=='body,expiresAt,verifiedAt'||!Number.isSafeInteger(input.verifiedAt)||input.verifiedAt>t+2000||input.verifiedAt<t-15000||!Number.isSafeInteger(input.expiresAt)||input.expiresAt<=t||input.expiresAt>t+3600000)return deny(401,'session_rejected');
 let body;try{body=lookupInput(input.body)}catch{return deny(400,'lookup_input_invalid')}
 let allowed;try{allowed=await storageAdmission(env)}catch{}if(allowed?.allowed!==true)return deny(503,'storage_admission_denied');
 if(input.expiresAt<=now())return deny(401,'session_rejected');
 try{
  // No client-provided URL, credential, model, depth, headers or transport.
  const r=await existingTavily(new Request('https://lookup.invalid/v1/tavily/test',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),env,null);
  const j=await r.json();
  if(r.status!==200)return result([400,429,502,503].includes(r.status)?r.status:503,{ok:false,error:'lookup_unavailable',providerCallBlocked:j?.providerCallBlocked===true,requiresReview:true});
  if(j?.ok!==true||j.provider!=='tavily'||j.mode!=='product_lookup'||j.searchDepth!=='basic'||j.providerQuotaVerified!==true||j.reportedCredits!==1||j.requiresQuotaReview!==false||j.inventoryWritesEnabled!==false||j.automaticSearch!==false)throw Error('lookup_unconfirmed');
  return result(200,{ok:true,provider:'tavily',sources:safeSources(j.sources),reportedCredits:1,requiresReview:true});
 }catch{return result(502,{ok:false,error:'lookup_delivery_unconfirmed',requiresReview:true});}
}
export function createProductLookupCandidate({env,now=Date.now,sessions,globalAdmission}={}){
 return async req=>{
  const url=new URL(req.url);
  if(url.pathname!==path)return null;
  if(env?.V08_PRODUCT_LOOKUP_ENABLED!=='1'||env.V08_AUTH_ENABLED!=='1'||env.V08_AUTH_MODE!=='owner'||url.origin!==env.V08_AUTH_ORIGIN||!env.V08_AUTH_DB||typeof env.V08_PRODUCT_LOOKUP_GATEWAY?.dispatchProductLookup!=='function')return response(deny(503,'lookup_unavailable'));
  if(req.method!=='POST'||url.protocol!=='https:'||url.search||url.hash||req.headers.has('origin')||req.headers.has('cookie')||req.headers.get('X-Inventory-Intent')!=='product-lookup-v1')return response(deny(400,'native_request_required'));
  let body;try{const cfg=lookupInput(await parse(req));body={field:cfg.field,freeConfirmed:true,productName:cfg.productName};}catch{return response(deny(400,'lookup_input_invalid'));}
  try{
   const ownerSubject=env.V08_GOOGLE_OWNER_SUBJECT,service=sessions??createSessionService({store:createD1SessionStore(env.V08_AUTH_DB),ownerSubject,now});
   const edge=createNativeAssistantEdgeAdmission({edgeLimiter:env.V08_AUTH_EDGE_LIMITER});
   const guard=createNativeAssistantAdmission({enabled:true,ownerSubject,sessions:service,now,admit:async args=>await edge(args)&&await (globalAdmission??(()=>admitAssistantVerification(env.V08_AUTH_DB,now)))()});
   const headers=new Headers(req.headers);headers.set('X-Inventory-Intent','assistant-chat-v1');
   const auth=await guard(new Request(url.origin+'/v08/native-assistant/chat',{method:'POST',headers}));
   if(!auth.ok)return response(deny(auth.status,auth.error));
   const fresh=await service.authenticate(req.headers.get('authorization').slice(7)),verifiedAt=now();
   if(fresh?.subject!==ownerSubject||fresh.expiresAt!==auth.expiresAt||fresh.expiresAt<=verifiedAt)return response(deny(401,'session_rejected'));
   const r=await env.V08_PRODUCT_LOOKUP_GATEWAY.dispatchProductLookup({body,expiresAt:fresh.expiresAt,verifiedAt});
   if(r?.body?.paidFallback!==false||r.body.automaticRetry!==false||r.body.inventoryWritesEnabled!==false)throw Error('unconfirmed');
   if(r.status===200&&r.body.ok===true&&r.body.provider==='tavily'&&r.body.reportedCredits===1&&r.body.requiresReview===true){
    // Only pass a bounded allowlisted response; never expose gateway internals or credentials.
    const rows=r.body.sources;if(!Array.isArray(rows)||rows.length>5||rows.some(s=>s.identityVerified!==false))throw Error('unconfirmed');
    return response(result(200,{ok:true,provider:'tavily',reportedCredits:1,requiresReview:true,sources:safeSources(rows.map(s=>({url:s.url,title:s.title,excerpt:s.text,verifiedProductMatch:false})))}));
   }
   return response(result([400,401,429,502,503].includes(r.status)?r.status:503,{ok:false,error:'lookup_unavailable',providerCallBlocked:r.body.providerCallBlocked===true,requiresReview:true}));
  }catch(e){return response(result(e?.message==='session_rejected'?401:503,{ok:false,error:'lookup_delivery_unconfirmed',requiresReview:true}));}
 };
}
