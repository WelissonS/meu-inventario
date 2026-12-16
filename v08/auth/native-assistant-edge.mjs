// Gateway composition for the exact configured origin; no default fetch deployment.
// Invoke only on trusted Cloudflare edge requests (CF-Connecting-IP from platform).
import {composeNativeAssistant} from './native-assistant-composition.mjs';
import {createNativeAssistantEdgeAdmission} from './assistant-edge-admission.mjs';
export function createNativeAssistantEdge({env,sharedCore,sharedDependencies,now=()=>Date.now()}={}){
 const root='/v08/native-assistant/';
 const handler=composeNativeAssistant({env,sharedCore,sharedDependencies,now,
  authAdmission:createNativeAssistantEdgeAdmission({edgeLimiter:env?.V08_NATIVE_ASSISTANT_EDGE_LIMITER})});
 const blocked=()=>new Response(JSON.stringify({ok:false,error:'assistant_unavailable',providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
 return async request=>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith(root))return null;
  if(typeof env?.V08_NATIVE_ASSISTANT_ORIGIN!=='string'||url.protocol!=='https:'||
     url.origin!==env.V08_NATIVE_ASSISTANT_ORIGIN||typeof env.V08_NATIVE_ASSISTANT_EDGE_LIMITER?.limit!=='function')return blocked();
  return handler(request);
 };
}
