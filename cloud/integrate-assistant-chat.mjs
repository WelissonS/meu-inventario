// Assemble reviewed Worker .133 source with the assistant route. No upload/deployment.
export function integrateAssistantChat(workerSource,assistantSource){
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('assistant_router_anchor_changed');return s.replace(a,b)};
 if(typeof workerSource!=='string'||typeof assistantSource!=='string'||workerSource.includes('/v1/assistant/chat'))throw Error('assistant_base_review');
 const anchor='const methods={"/v1/storage/analytics-trial":"POST"';
 let s=once(workerSource,anchor,'const methods={"/v1/assistant/chat":"POST","/v1/storage/analytics-trial":"POST"');
 const route='if(path==="/v1/ai/routed-extraction")return routedExecute(req,env,origin,ctx);';
 s=once(s,route,'if(path==="/v1/assistant/chat")return createAssistantChatRoute({readLimited,readStorageAdmission,meteredGemini,reply,model:AI_POLICY.primary,selfOrigin:SELF_ORIGIN})(req,env,origin);\n '+route);
 return s+'\n'+assistantSource.replace(/^export function createAssistantChatRoute/m,'function createAssistantChatRoute');
}
