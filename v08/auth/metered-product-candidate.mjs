// Staging only. Private gateway composition; not an HTTP route or RPC export.
// Uses existing metered functions, never a raw provider fetch. No personal-key override.
import {buildProductTextRequest} from './product-text-candidate.mjs';
import {createProductPolicy} from '../layout/product-policy.mjs';
const policy=createProductPolicy();
const models=Object.freeze({gemini:'gemini-3.5-flash-lite',groq:'openai/gpt-oss-20b'});
const result=(status,body)=>({status,body:{...body,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false}});
const deny=(status,error)=>result(status,{ok:false,error,providerCallBlocked:true});
const uncertain=()=>result(502,{ok:false,error:'product_delivery_unconfirmed',requiresReview:true});
const statusFrom=n=>n===429?429:502;
function evidenceValid(e,provider,model,at){
 // Must come from a trusted server verifier of the *same* credential/account.
 // No verifier exists in this commit. Manual historic RPM limits are NOT proof.
 return e?.provider===provider&&e.model===model&&e.sameCredentialVerified===true&&e.freePlanVerified===true&&e.noPaidOverageVerified===true&&e.quotaVerified===true&&e.allowed===true&&Number.isSafeInteger(e.checkedAt)&&e.checkedAt<=at&&e.checkedAt>=at-30000;
}
export async function dispatchMeteredProductCandidate({env,storageAdmission,verifyFreeAccount,meteredGemini,meteredGroqText07,now=Date.now}={},input){
 const provider=input?.provider;
 if(!Object.hasOwn(models,provider)||env?.V08_PRODUCT_SPECIALISTS_ENABLED!=='1'||typeof storageAdmission!=='function'||typeof verifyFreeAccount!=='function')return deny(503,'specialist_unavailable');
 const model=models[provider],key=provider==='gemini'?env.GEMINI_API_KEY:env.GROQ_API_KEY;
 const metered=provider==='gemini'?meteredGemini:meteredGroqText07;
 if(typeof key!=='string'||!key||typeof metered!=='function')return deny(503,'specialist_unavailable');
 const t=now();
 if(Object.keys(input).sort().join(',')!=='body,expiresAt,provider,verifiedAt'||!Number.isSafeInteger(input.verifiedAt)||input.verifiedAt>t||input.verifiedAt<t-15000||!Number.isSafeInteger(input.expiresAt)||input.expiresAt<=t||input.expiresAt>t+3600000)return deny(401,'session_rejected');
 let plan;try{plan=buildProductTextRequest(input.body);}catch{return deny(400,'product_input_invalid')}
 let admitted;try{admitted=await storageAdmission(env)}catch{}
 if(admitted?.allowed!==true)return deny(503,'storage_admission_denied');
 let evidence;try{evidence=await verifyFreeAccount({env,provider,model})}catch{}
 if(!evidenceValid(evidence,provider,model,now()))return deny(503,'free_account_unverified');
 if(input.expiresAt<=now())return deny(401,'session_rejected');
 const text=JSON.parse(plan.body).messages[0].text;
 let answer;
 try{
  if(provider==='gemini'){
   // Existing core reserves, counts tokens, gates RPM/TPM/RPD and records usage.
   const response=await metered(env,model,{contents:[{role:'user',parts:[{text}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:2048}},false);
   if(!(response instanceof Response))return uncertain();
   if(!response.ok){if(response.body)await response.body.cancel().catch(()=>{});return result(statusFrom(response.status),{ok:false,error:'specialist_unavailable',requiresReview:true});}
   const j=await response.json();const parts=j?.candidates?.[0]?.content?.parts;
   if(!Array.isArray(parts)||parts.length!==1||parts[0].thought===true||typeof parts[0].text!=='string')return uncertain();
   answer=parts[0].text;
  }else{
   // Shared Groq core retains exact existing reservation/receipt/rate limit logic.
   const r=await metered(env,[{role:'user',content:text}],null,false);
   if(r instanceof Response){if(r.body)await r.body.cancel().catch(()=>{});return result(statusFrom(r.status),{ok:false,error:'specialist_unavailable',requiresReview:true});}
   answer=r?.j?.choices?.[0]?.message?.content;
  }
  const review=policy.review(answer,plan.sources);
  return result(200,{ok:true,provider,model,products:review.products,requiresReview:true});
 }catch(e){
  if(provider==='gemini'&&['ai_internal_quota','gemini_confirmed_quota','gemini_count_quota'].includes(e?.message))return deny(429,'specialist_quota_hold');
  return uncertain();
 }
}
