// Staging only. Reuse the SAME metered OpenRouter core, not a new counter or provider.
import {createBoundAssistantAdmission} from './assistant-service-binding.mjs';
const root='/v08/native-assistant/';
const webCheck="req.headers.get('Origin')!==dep.selfOrigin";
export function adaptMeteredAssistantCore07(source){
 const anchor="if(req.method!=='POST'||"+webCheck+"||req.headers.get('X-Inventory-Intent')!=='assistant-chat-v1'||new URL(req.url).search)";
 const next="if(req.method!=='POST'||(dep.nativeSessionVerified===true?(new URL(req.url).pathname!=='/v08/native-assistant/chat'||req.headers.has('origin')||req.headers.has('cookie')||req.headers.has('authorization')):("+webCheck+"))||req.headers.get('X-Inventory-Intent')!=='assistant-chat-v1'||new URL(req.url).search)";
 if(typeof source!=='string'||source.split(anchor).length!==2||
    !source.includes("dep.admission(env)")||!source.includes("dep.reserveSql")||
    !source.includes("quota?.verified!==true")||!source.includes("allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}"))
  throw Error('metered_core_anchor_missing');
 return source.replace(anchor,next);
}
// Trusted composition only: never expose the adapted core as an unguarded native route.
// Pass the existing gateway dependencies and its exact env/SQL/quota implementation.
export function createNativeAssistantGateway({enabled=false,ownerSubject,binding,admit,env,meteredCore,coreDependencies,now=()=>Date.now()}={}){
 const guard=createBoundAssistantAdmission({enabled,ownerSubject,binding,admit,now});
 const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 const blocked=(status,error)=>reply({ok:false,error,providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},status);
 return async request=>{
  const path=new URL(request.url).pathname;
  if(!path.startsWith(root))return null; // Leave web routes unchanged.
  const auth=await guard(request);
  if(auth.ok!==true)return blocked(auth.status,auth.error);
  if(typeof meteredCore!=='function'||!env||!coreDependencies||
     typeof coreDependencies.admission!=='function'||typeof coreDependencies.quota!=='function'||
     typeof coreDependencies.reserveSql!=='string'||!coreDependencies.reserveSql||
     typeof coreDependencies.tokenCount!=='function'||typeof coreDependencies.transport!=='function')
   return blocked(503,'assistant_unavailable');
  if(auth.expiresAt<=now())return blocked(401,'session_rejected');
  // Strip credentials, cookies and all unrelated headers before the shared core.
  const headers=new Headers();
  for(const h of ['Content-Type','X-Inventory-Intent'])if(request.headers.has(h))headers.set(h,request.headers.get(h));
  const clean=new Request(request.url,{method:request.method,headers,redirect:'error',...(auth.action==='chat'?{body:request.body,duplex:'half'}:{})});
  try{return await meteredCore(clean,env,null,{...coreDependencies,nativeSessionVerified:true,reply})}
  catch{return reply({ok:false,error:'assistant_delivery_unconfirmed',requiresReview:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},503)}
 };
}
