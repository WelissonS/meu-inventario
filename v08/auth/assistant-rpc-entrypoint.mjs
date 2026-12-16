// Staged named RPC entrypoint; not exported by the deployed Worker yet.
// Future binding must target this entrypoint explicitly, never default fetch.
import {WorkerEntrypoint} from 'cloudflare:workers';
import {createSessionService,createD1SessionStore} from './session.mjs';
import {createAssistantSessionVerifier} from './assistant-service-binding.mjs';
import {admitAssistantVerification} from './assistant-edge-admission.mjs';
export class NativeAssistantSession extends WorkerEntrypoint {
 async verifyNativeAssistantSession(token,expectedOwner){
  const env=this.env;
  if(env?.V08_AUTH_ENABLED!=='1'||env.V08_AUTH_MODE!=='owner'||
     env.V08_NATIVE_ASSISTANT_ENABLED!=='1'||!env.V08_AUTH_DB)return {ok:false,error:'auth_unavailable'};
  try{
   const ownerSubject=env.V08_GOOGLE_OWNER_SUBJECT;
   if(typeof ownerSubject!=='string'||!/^[0-9]{1,255}$/.test(ownerSubject))return {ok:false,error:'auth_unavailable'};
   if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||expectedOwner!==ownerSubject)return {ok:false,error:'session_rejected'};
   if(!await admitAssistantVerification(env.V08_AUTH_DB))return {ok:false,error:'try_later'};
   const sessions=createSessionService({store:createD1SessionStore(env.V08_AUTH_DB),ownerSubject});
   return await createAssistantSessionVerifier({enabled:true,ownerSubject,sessions})(token,expectedOwner);
  }catch{return {ok:false,error:'auth_unavailable'}}
 }
}
