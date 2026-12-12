export function integrateDirectAssistant07(base){
 const anchor=" if(path===CHAT_STATUS07&&req.method==='GET'||path===CHAT_PATH07&&req.method==='POST')return assistantChatRoute07(req,env,origin,{reply,selfOrigin:SELF_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:(url,options)=>fetch(url,options)});";
 if(base.split(anchor).length!==2||!base.includes('identity_not_allowed'))throw Error('direct_assistant_anchor');
 return base.replace(anchor,anchor+`
 if(path==='/v1/assistant/app-status'||path==='/v1/assistant/app-chat'){
  if(origin!==APP_ORIGIN||new URL(req.url).search)return reply({ok:false,error:'app_origin_required'},403,null);
  const appReply=(body,status)=>reply(body,status,APP_ORIGIN,{'Access-Control-Allow-Credentials':'true'});
  if(path==='/v1/assistant/app-status'&&req.method!=='GET'||path==='/v1/assistant/app-chat'&&req.method!=='POST')return appReply({ok:false,error:'method_not_allowed'},405);
  return assistantChatRoute07(req,env,origin,{reply:appReply,selfOrigin:APP_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:(url,options)=>fetch(url,options)});
 }
`);
}