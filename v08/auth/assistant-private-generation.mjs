// Only a named private Worker service binding may call this function.
// No public route, session token, identity or client-supplied headers reach the gateway.
const MODEL='nvidia/nemotron-3.5-super-vl:free';
const reply=(body,status)=>({status,body});
const blocked=(status,error)=>reply({ok:false,error,providerCallBlocked:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},status);
export async function privateAssistantDispatch({env,sharedCore,sharedDependencies,now=()=>Date.now()},input){
 const t=now();
 if(env?.V08_NATIVE_ASSISTANT_ENABLED!=='1'||env.ASSISTANT_OPENROUTER_ENABLED!=='1'||!env.OPENROUTER_API_KEY||!env.INVENTORY_DB||
    sharedDependencies?.model!==MODEL||typeof sharedCore!=='function'||
    !['admission','quota','tokenCount','transport'].every(k=>typeof sharedDependencies[k]==='function')||
    typeof sharedDependencies.reserveSql!=='string'||!sharedDependencies.reserveSql)return blocked(503,'assistant_unavailable');
 if(!input||Object.keys(input).sort().join(',')!=='action,body,expiresAt,verifiedAt'||
    !['status','chat'].includes(input.action)||!Number.isSafeInteger(t)||!Number.isSafeInteger(input.verifiedAt)||
    input.verifiedAt>t+2000||input.verifiedAt<t-15000||!Number.isSafeInteger(input.expiresAt)||
    input.expiresAt<=t||input.expiresAt>t+3600000)return blocked(401,'session_rejected');
 if(input.action==='status'?input.body!==null:typeof input.body!=='string'||new TextEncoder().encode(input.body).length>18000)
  return blocked(400,'chat_input_invalid');
 try{
  const chat=input.action==='chat';
  const request=new Request('https://native-assistant.invalid/v08/native-assistant/'+input.action,{
   method:chat?'POST':'GET',headers:chat?{'Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1'}:{},...(chat?{body:input.body}:{})
  });
  return await sharedCore(request,env,null,{...sharedDependencies,nativeSessionVerified:true,reply});
 }catch{return reply({ok:false,error:'assistant_delivery_unconfirmed',requiresReview:true,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false},503)}
}
