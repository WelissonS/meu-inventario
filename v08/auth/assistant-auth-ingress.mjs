// The existing auth Worker is the only public native ingress. Gateway is a private named RPC.
import {createNativeAssistantAdmission} from './assistant-admission.mjs';
import {createNativeAssistantEdgeAdmission,admitAssistantVerification} from './assistant-edge-admission.mjs';
import {createSessionService,createD1SessionStore} from './session.mjs';
const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(body,status)=>new Response(JSON.stringify(body),{status,headers});
const blocked=(status,error)=>json({ok:false,error,providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},status);
const uncertain=()=>json({ok:false,error:'assistant_delivery_unconfirmed',requiresReview:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},503);
async function readBody(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))throw Error('input');
 const reader=request.body?.getReader();if(!reader)throw Error('input');
 const decoder=new TextDecoder('utf-8',{fatal:true});let raw='',size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>18000){await reader.cancel();throw Error('input')}raw+=decoder.decode(value,{stream:true})}return raw+decoder.decode()}
 finally{reader.releaseLock()}
}
// dependencies injectable for tests only, never supplied by the HTTP client.
export function createAssistantAuthIngress({env,now=()=>Date.now(),sessions,globalAdmission}={}){
 return async request=>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith('/v08/native-assistant/'))return null;
  if(env?.V08_AUTH_ENABLED!=='1'||env.V08_AUTH_MODE!=='owner'||env.V08_NATIVE_ASSISTANT_ENABLED!=='1'||
    url.origin!==env.V08_AUTH_ORIGIN||!env.V08_AUTH_DB||
    typeof env.V08_NATIVE_ASSISTANT_GATEWAY?.dispatchNativeAssistant!=='function')return blocked(503,'assistant_unavailable');
  try{
   const ownerSubject=env.V08_GOOGLE_OWNER_SUBJECT;
   const service=sessions??createSessionService({store:createD1SessionStore(env.V08_AUTH_DB),ownerSubject,now});
   const edge=createNativeAssistantEdgeAdmission({edgeLimiter:env.V08_AUTH_EDGE_LIMITER});
   const guard=createNativeAssistantAdmission({enabled:true,ownerSubject,sessions:service,now,admit:async args=>await edge(args)&&await (globalAdmission??(()=>admitAssistantVerification(env.V08_AUTH_DB,now)))()});
   const auth=await guard(request);if(!auth.ok)return blocked(auth.status,auth.error);
   let body=null;if(auth.action==='chat'){try{body=await readBody(request)}catch{return blocked(400,'chat_input_invalid')}}
   // Recheck session after reading body; revocation/expiration must hold before forwarding.
   const token=request.headers.get('authorization').slice(7);
   let fresh;try{fresh=await service.authenticate(token)}catch(e){return blocked(e?.message==='session_rejected'?401:503,e?.message==='session_rejected'?'session_rejected':'assistant_unavailable')}
   const verifiedAt=now();if(fresh?.subject!==ownerSubject||fresh.expiresAt!==auth.expiresAt||fresh.expiresAt<=verifiedAt)return blocked(401,'session_rejected');
   let result;try{result=await env.V08_NATIVE_ASSISTANT_GATEWAY.dispatchNativeAssistant({action:auth.action,body,expiresAt:fresh.expiresAt,verifiedAt})}catch{return uncertain()}
   const b=result?.body;
   if(![200,400,401,429,502,503].includes(result?.status)||!b||typeof b!=='object'||
      b.paidFallback!==false||b.automaticRetry!==false||b.inventoryWritesEnabled!==false)return uncertain();
   if(result.status===200){
    if(b.ok!==true||b.provider!=='openrouter'||b.model!=='nvidia/nemotron-3.5-super-vl:free')return uncertain();
    if(auth.action==='status'){if(typeof b.enabled!=='boolean')return uncertain();return json({ok:true,enabled:b.enabled,provider:b.provider,model:b.model,paidFallback:false,automaticRetry:false,inventoryWritesEnabled:false},200)}
    if(typeof b.answer!=='string'||!b.answer.trim()||b.answer.length>12000||!(b.reportedCost===0||b.reportedCost===null))return uncertain();
    return json({ok:true,provider:b.provider,model:b.model,answer:b.answer,reportedCost:b.reportedCost,paidFallback:false,automaticRetry:false,inventoryWritesEnabled:false},200);
   }
   return json({ok:false,error:typeof b.error==='string'&&/^[a-z_]{1,64}$/.test(b.error)?b.error:'assistant_unavailable',providerCallBlocked:b.providerCallBlocked===true,requiresReview:b.requiresReview===true,paidFallback:false,automaticRetry:false,inventoryWritesEnabled:false},result.status);
  }catch{return blocked(503,'assistant_unavailable')}
 };
}
