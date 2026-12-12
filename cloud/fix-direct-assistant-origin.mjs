// Restrict the existing cross-origin chat exception to two exact routes.
export function fixDirectAssistantOrigin07(base){
 const before=' if(origin&&origin!==SELF_ORIGIN)return reply({error:"origin_not_allowed"},403,null);\n if(!["GET","HEAD","OPTIONS"].includes(req.method)&&origin!==SELF_ORIGIN)return reply({error:"origin_required"},403,null);';
 const after=' const directAppRoute=origin===APP_ORIGIN&&!new URL(req.url).search&&((path==="/v1/assistant/app-status"&&req.method==="GET")||(path==="/v1/assistant/app-chat"&&req.method==="POST"));\n if(origin&&origin!==SELF_ORIGIN&&!directAppRoute)return reply({error:"origin_not_allowed"},403,null);\n if(!["GET","HEAD","OPTIONS"].includes(req.method)&&origin!==SELF_ORIGIN&&!directAppRoute)return reply({error:"origin_required"},403,null);';
 if(base.split(before).length!==2||!base.includes("if(path==='/v1/assistant/app-status'||path==='/v1/assistant/app-chat')")||!base.includes('identity_not_allowed'))throw Error('origin_fix_anchor');
 return base.replace(before,after);
}