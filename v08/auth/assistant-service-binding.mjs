// Private service-binding contract only. No HTTP route, cookies, CORS or provider call.
import {createNativeAssistantAdmission} from './assistant-admission.mjs';
const ownerValid=s=>typeof s==='string'&&/^[0-9]{1,255}$/.test(s);
const tokenValid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const expiryValid=(expiry,t)=>Number.isSafeInteger(t)&&Number.isSafeInteger(expiry)&&expiry>t&&expiry<=t+3600000;
const denied=error=>({ok:false,error});

// Run ONLY inside a named, private service entrypoint on the auth Worker.
export function createAssistantSessionVerifier({enabled=false,ownerSubject,sessions,now=()=>Date.now()}={}){
 return async (token,expectedOwner)=>{
  if(enabled!==true||!ownerValid(ownerSubject)||typeof sessions?.authenticate!=='function')return denied('auth_unavailable');
  if(!tokenValid(token)||expectedOwner!==ownerSubject)return denied('session_rejected');
  try{
   const session=await sessions.authenticate(token);
   if(session?.subject!==ownerSubject||!expiryValid(session.expiresAt,now()))return denied('session_rejected');
   return {ok:true,expiresAt:session.expiresAt};
  }catch(e){return denied(e?.message==='session_rejected'?'session_rejected':'auth_unavailable')}
 };
}

// Gateway-side adapter. Only configuration supplies the expected owner and binding.
// Never accept a client-provided binding, owner or verification result.
export function createBoundAssistantAdmission({enabled=false,ownerSubject,binding,admit,now=()=>Date.now()}={}){
 const sessions={async authenticate(token){
  if(!ownerValid(ownerSubject)||!tokenValid(token)||typeof binding?.verifyNativeAssistantSession!=='function')throw Error('auth_unavailable');
  let r;
  try{r=await binding.verifyNativeAssistantSession(token,ownerSubject)}catch{throw Error('auth_unavailable')}
  if(r?.ok===false&&Object.keys(r).sort().join(',')==='error,ok'&&r.error==='session_rejected')throw Error('session_rejected');
  if(r?.ok===false&&Object.keys(r).sort().join(',')==='error,ok'&&r.error==='try_later')throw Error('try_later');
  if(r?.ok!==true||Object.keys(r).sort().join(',')!=='expiresAt,ok'||!expiryValid(r.expiresAt,now()))throw Error('auth_unavailable');
  return {subject:ownerSubject,expiresAt:r.expiresAt};
 }};
 return createNativeAssistantAdmission({enabled,ownerSubject,sessions,admit,now});
}
