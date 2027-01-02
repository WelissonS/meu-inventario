// Source transformation for a reviewed .155 gateway candidate. Never deploy automatically.
// Factor the EXISTING Groq text benchmark reservation/transport/receipt code, without
// replacing its SQL, endpoint, model, timeout, accounting, or diagnostic output.
export function adaptGroqTextCore07(base){
 if(typeof base!=='string'||!base.includes('const VERSION="0.7-infra.155";')||base.includes('async function meteredGroqText07('))throw Error('groq_core_version');
 const start=base.indexOf('async function groqTest(req,env,origin){'),end=base.indexOf('const AI_USAGE_LIMITS=',start);
 if(start<0||end<start)throw Error('groq_core_anchor');
 const original=base.slice(start,end);
 const anchor=' const db=env.INVENTORY_DB,id=crypto.randomUUID(),now=Date.now();let r;';
 const last=' let data;try{data=JSON.parse(j?.choices?.[0]?.message?.content);}';
 const a=original.indexOf(anchor),b=original.indexOf(last);
 if(a<0||b<a||original.split(anchor).length!==2||original.split(last).length!==2)throw Error('groq_core_anchor');
 let shared=original.slice(a,b);
 const once=(x,y)=>{if(shared.split(x).length!==2)throw Error('groq_core_drift');shared=shared.replace(x,()=>y)};
 const benchmark='[{role:"system",content:TEXT_COMPARISON_INSTRUCTION+JSON.stringify(schema)},{role:"user",content:TEXT_COMPARISON_INPUT}]';
 once('messages:'+benchmark,'messages');
 once('await saveTextFailure(db,"groq",GROQ_MODEL,null);','if(benchmark)await saveTextFailure(db,"groq",GROQ_MODEL,null);');
 once('await saveTextFailure(db,"groq",GROQ_MODEL,res.status);','if(benchmark)await saveTextFailure(db,"groq",GROQ_MODEL,res.status);');
 for(const required of ['GROQ_RESERVE_SQL','groqFinish(db,id,"response",res.status,j?.usage,rate)','groqRateSnapshot(res.headers,res.status,Date.now())','redirect:"manual"','max_completion_tokens:2048','service_tier:"on_demand"','r[1].meta.changes===0'])if(!shared.includes(required))throw Error('groq_core_guard_missing');
 const helper='async function meteredGroqText07(env,messages,origin,benchmark=false){\n'+shared+'\n return {j,rate};\n}\n';
 const preserved=original.slice(0,a)+' const metered=await meteredGroqText07(env,'+benchmark+',origin,true);\n if(metered instanceof Response)return metered;\n const {j,rate}=metered,db=env.INVENTORY_DB;\n'+original.slice(b);
 return base.slice(0,start)+helper+preserved+base.slice(end);
}
