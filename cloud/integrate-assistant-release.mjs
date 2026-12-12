// Assemble the actual active .133 Worker with both chat routes and a private chat page.
// No deployment, credential changes, or provider calls performed by this function.
export function integrateAssistantRelease07(base,gemini,openrouter,page){
 const anchor='if(origin&&!ORIGINS.has(origin))return reply({error:"origin_not_allowed"},403,null);';
 if(typeof base!=='string'||base.includes('/v1/assistant/chat')||base.includes('assistantPrivatePage07')||base.split(anchor).length!==2||!base.includes('identity_not_allowed'))throw Error('assistant_release_base_review');
 const routes=`
 if((path==='/assistente'||path==='/assistente/')&&req.method==='GET'&&!new URL(req.url).search)return assistantPrivatePage07(VERSION);
 if(path==='/v1/assistant/status'&&req.method==='GET')return reply({ok:true,enabled:env.ASSISTANT_CHAT_ENABLED==='1'&&!!env.GEMINI_API_KEY&&AI_POLICY.primary==='gemini-3.5-flash-lite',provider:'gemini',model:'gemini-3.5-flash-lite',budgetBRL:0,automaticRetry:false,paidFallback:false,inventoryWritesEnabled:false,accountBillingVerified:false},200,origin);
 if(path==='/v1/assistant/chat'&&req.method==='POST')return createAssistantChatRoute({readLimited,readStorageAdmission,meteredGemini,reply,model:AI_POLICY.primary,selfOrigin:SELF_ORIGIN})(req,env,origin);
 if(path===CHAT_STATUS07&&req.method==='GET'||path===CHAT_PATH07&&req.method==='POST')return assistantChatRoute07(req,env,origin,{reply,selfOrigin:SELF_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:(url,options)=>fetch(url,options)});
 `;
 const s=base.replace(anchor,anchor+'\n'+routes)+'\n'+gemini.replace(/^export function createAssistantChatRoute/m,'function createAssistantChatRoute')+'\n'+openrouter+'\n'+page.replace(/^export function assistantPrivatePage07/m,'function assistantPrivatePage07');
 return s;
}
