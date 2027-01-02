// Candidate only. Never replace the currently deployed auth entrypoint automatically.
// Mounts exact product routes behind an additional release gate; legacy auth/chat unchanged.
import {createProductTextCandidate} from './product-text-candidate.mjs';
import {createProductLookupCandidate} from './product-lookup-candidate.mjs';
import {createVaultRecoveryCandidate} from './ai-vault-recovery.mjs';
const fail=(status=503)=>new Response(JSON.stringify({ok:false,error:'product_service_unavailable',providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false}),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export function composeProductAuthCandidate({env,legacy,now=Date.now,sessions,globalAdmission}={}){
 const text=createProductTextCandidate({env,now,sessions,globalAdmission}),lookup=createProductLookupCandidate({env,now,sessions,globalAdmission});
 return async request=>{
  const u=new URL(request.url),p=u.pathname;
  const product=p.startsWith('/v08/native-product-ai/'),vault=p.startsWith('/v08/native-ai-vault/');
  if(!product&&!vault)return legacy(request);
  if(env?.V08_PRODUCT_RELEASE_APPROVED!=='1'||u.protocol!=='https:'||u.origin!==env.V08_AUTH_ORIGIN||env.V08_AUTH_ENABLED!=='1'||env.V08_AUTH_MODE!=='owner')return fail();
  try{
   if(p==='/v08/native-product-ai/interpret')return await text(request);
   if(p==='/v08/native-product-ai/lookup')return await lookup(request);
   if(vault){const recovery=await createVaultRecoveryCandidate(env);return await recovery(request)??fail(404);}
   return fail(404);
  }catch{return fail();}
 };
}
