// Staged composition only. No deploy, secrets, public RPC endpoint or alternative AI counter.
import {createNativeAssistantGateway} from './native-assistant-gateway.mjs';
const ROOT='/v08/native-assistant/';
const MODEL='nvidia/nemotron-3.5-super-vl:free';
const failure=()=>new Response(JSON.stringify({ok:false,error:'assistant_unavailable',providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
// Call from the gateway's trusted edge entrypoint, not from browser code.
// Dependencies are the SAME functions and reservation SQL used by web chat.
// The dedicated auth throttle must be bounded server-side; it is distinct from AI quota.
export function composeNativeAssistant({env,sharedCore,sharedDependencies,authAdmission,now=()=>Date.now()}={}){
 return async request=>{
  const url=new URL(request.url);
  if(!url.pathname.startsWith(ROOT))return null;
  if(env?.V08_NATIVE_ASSISTANT_ENABLED!=='1'||env.ASSISTANT_OPENROUTER_ENABLED!=='1'||
     !env.INVENTORY_DB||!env.OPENROUTER_API_KEY||
     typeof env.V08_NATIVE_ASSISTANT_AUTH?.verifyNativeAssistantSession!=='function'||
     typeof env.V08_GOOGLE_OWNER_SUBJECT!=='string'||!/^[0-9]{1,255}$/.test(env.V08_GOOGLE_OWNER_SUBJECT)||
     sharedDependencies?.model!==MODEL||typeof sharedCore!=='function'||
     typeof authAdmission!=='function')return failure();
  const gateway=createNativeAssistantGateway({
   enabled:true,ownerSubject:env.V08_GOOGLE_OWNER_SUBJECT,
   binding:env.V08_NATIVE_ASSISTANT_AUTH,admit:authAdmission,
   env,meteredCore:sharedCore,coreDependencies:sharedDependencies,now
  });
  return gateway(request);
 };
}
