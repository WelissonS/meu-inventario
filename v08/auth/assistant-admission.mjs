// Isolated native assistant authorization boundary; NOT mounted on any Worker.
// Only a trusted server adapter may supply sessions/admit/ownerSubject.
// Do not forward tokens, identities or request bodies to a generation provider.
const routes=Object.freeze({
 '/v08/native-assistant/status':'GET',
 '/v08/native-assistant/chat':'POST'
});
const reject=(status,error)=>Object.freeze({ok:false,status,error,providerCallBlocked:true});
export function createNativeAssistantAdmission({enabled=false,ownerSubject,sessions,admit,now=()=>Date.now()}={}){
 return async request=>{
  let url;
  try{url=new URL(request.url)}catch{return reject(400,'invalid_request')}
  if(!Object.hasOwn(routes,url.pathname))return reject(404,'not_found');
  if(enabled!==true||typeof ownerSubject!=='string'||!/^[0-9]{1,255}$/.test(ownerSubject)
    ||typeof sessions?.authenticate!=='function'||typeof admit!=='function')return reject(503,'assistant_unavailable');
  if(url.protocol!=='https:'||url.search||url.hash||request.headers.has('origin')||request.headers.has('cookie'))
    return reject(400,'native_request_required');
  if(request.method!==routes[url.pathname])return reject(405,'method_not_allowed');
  const action=url.pathname.endsWith('/status')?'status':'chat';
  if(action==='status'&&request.body!==null)return reject(400,'invalid_request');
  if(action==='chat'&&request.headers.get('X-Inventory-Intent')!=='assistant-chat-v1')
    return reject(403,'chat_intent_required');
  const match=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')||'');
  if(!match)return reject(401,'session_rejected');
  try{
   // Admission must be server-side and bounded; do not reuse the web Origin as authentication.
   if(await admit({request,action})!==true)return reject(429,'try_later');
   const session=await sessions.authenticate(match[1]),t=now();
   if(!Number.isSafeInteger(t)||!Number.isSafeInteger(session?.expiresAt)||
       session.expiresAt<=t||session.expiresAt>t+3600000||session.subject!==ownerSubject)
     return reject(401,'session_rejected');
   // Authentication only, NOT authorization to generate. Gateway must still enforce
   // explicit consent, request validation, quota, storage admission and zero-price routing.
   return Object.freeze({ok:true,action,expiresAt:session.expiresAt,generationAuthorized:false});
  }catch(e){return e?.message==='session_rejected'?reject(401,'session_rejected'):e?.message==='try_later'?reject(429,'try_later'):reject(503,'assistant_unavailable')}
 };
}
