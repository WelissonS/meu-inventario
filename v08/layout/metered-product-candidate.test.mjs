import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {adaptGroqTextCore07} from '../auth/adapt-groq-text-core.mjs';
import {dispatchMeteredProductCandidate} from '../auth/metered-product-candidate.mjs';
const answer=JSON.stringify({products:[{fields:{name:'Perfume Exemplo',size:'100 ml',brand:'Inventada'},evidence:{name:{sourceId:'s1',quote:'Perfume Exemplo'},size:{sourceId:'s1',quote:'100 ml'},brand:{sourceId:'s1',quote:'Inventada'}}}]});
const now=()=>1000000;
const body={task:'purchase',freeConfirmed:true,sources:[{id:'s1',text:'Perfume Exemplo 100 ml'}]};
function fixture(){
 let calls=[],storage=true,free=true,quota=true,expired=false;
 const env={V08_PRODUCT_SPECIALISTS_ENABLED:'1',GEMINI_API_KEY:'fixture-only',GROQ_API_KEY:'fixture-only'};
 const d={env,now:()=>now()+(expired?2000:0),storageAdmission:async()=>({allowed:storage}),verifyFreeAccount:async({provider,model})=>({provider,model,sameCredentialVerified:free,freePlanVerified:free,noPaidOverageVerified:free,quotaVerified:free,allowed:free,checkedAt:now()}),
 meteredGemini:async(e,m,b,benchmark)=>{calls.push(['gemini',m]);assert.equal(e,env);assert.equal(benchmark,false);assert.equal(b.generationConfig.maxOutputTokens,2048);assert.match(b.contents[0].parts[0].text,/produtos físicos brasileiros/);if(!quota)throw Error('gemini_confirmed_quota');return new Response(JSON.stringify({candidates:[{content:{parts:[{text:answer}]}}]}));},
 meteredGroqText07:async(e,m,o,benchmark)=>{calls.push(['groq']);assert.equal(e,env);assert.equal(benchmark,false);assert.equal(o,null);assert.match(m[0].content,/produtos físicos brasileiros/);return quota?{j:{choices:[{message:{content:answer}}]}}:new Response(null,{status:429});}};
 return {d,calls,free:()=>free=false,storage:()=>storage=false,quota:()=>quota=false,expired:()=>expired=true,run:provider=>dispatchMeteredProductCandidate(d,{provider,body,verifiedAt:now(),expiresAt:now()+1000})};
}
test('Gemini and Groq call their shared metered core once and require evidence review',async()=>{
 for(const id of ['gemini','groq']){const f=fixture(),r=await f.run(id);assert.equal(r.status,200);assert.deepEqual(r.body.products[0].fields,{name:'Perfume Exemplo',size:'100 ml'});assert.equal(r.body.inventoryWritesEnabled,false);assert.equal(f.calls.length,1);}
});
test('no verified free plan, storage, consent, expired session or enabled flag means no generation',async()=>{
 for(const id of ['gemini','groq'])for(const action of ['free','storage','expired']){const f=fixture();f[action]();assert.ok((await f.run(id)).status>=400);assert.equal(f.calls.length,0);}
 const f=fixture();delete f.d.verifyFreeAccount;assert.equal((await f.run('gemini')).status,503);assert.equal(f.calls.length,0);
 for(const id of ['gemini','groq']){const q=fixture();q.quota();assert.equal((await q.run(id)).status,429);assert.equal(q.calls.length,1);}
 const bad=fixture();assert.equal((await dispatchMeteredProductCandidate(bad.d,{provider:'groq',body:{...body,freeConfirmed:false},verifiedAt:now(),expiresAt:now()+1000})).status,400);
});
test('Groq extraction preserves reservation and receipts and benchmark inputs',async()=>{
 // Synthetic anchor fixture, not production source or a provider request.
 const base='const VERSION="0.7-infra.155";\n'+
 'async function groqTest(req,env,origin){\n'+
 ' const db=env.INVENTORY_DB,id=crypto.randomUUID(),now=Date.now();let r;\n'+
 ' r=await db.batch([db.prepare(GROQ_RESERVE_SQL).bind(id,"live",now,GROQ_MODEL)]);r=[null,r[0]];\n'+
 ' if(r[1].meta.changes===0)return new Response(null,{status:429});\n'+
 ' let res;try{res=await fetch("https://api.groq.com/openai/v1/chat/completions",{redirect:"manual",body:JSON.stringify({model:GROQ_MODEL,messages:[{role:"system",content:TEXT_COMPARISON_INSTRUCTION+JSON.stringify(schema)},{role:"user",content:TEXT_COMPARISON_INPUT}],max_completion_tokens:2048,service_tier:"on_demand"})});}catch{await groqFinish(db,id,"transport_error",null,null);await saveTextFailure(db,"groq",GROQ_MODEL,null);return new Response(null,{status:502});}\n'+
 ' let j=await res.json();const rate=groqRateSnapshot(res.headers,res.status,Date.now());await groqFinish(db,id,"response",res.status,j?.usage,rate);\n'+
 ' if(!res.ok){await saveTextFailure(db,"groq",GROQ_MODEL,res.status);return new Response(null,{status:502});}\n'+
 ' let data;try{data=JSON.parse(j?.choices?.[0]?.message?.content);}catch{return null;}\n return data;\n}\nconst AI_USAGE_LIMITS={};';
 let calls=0,receipts=0,allow=true;const messages=[];
 const db={prepare:s=>({bind:()=>s}),batch:async()=>[{meta:{changes:allow?1:0}}]};
 const ctx={Response,crypto,Date,GROQ_RESERVE_SQL:'existing-reservation',GROQ_MODEL:'fixture',TEXT_COMPARISON_INSTRUCTION:'benchmark',TEXT_COMPARISON_INPUT:'fixture input',schema:{},groqRateSnapshot:()=>({}),groqFinish:async()=>receipts++,saveTextFailure:async()=>{},fetch:async(u,o)=>{calls++;messages.push(JSON.parse(o.body).messages);return new Response(JSON.stringify({choices:[{message:{content:answer}}]}))}};
 runInNewContext(adaptGroqTextCore07(base),ctx);
 await ctx.groqTest(null,{INVENTORY_DB:db},null);
 await ctx.meteredGroqText07({INVENTORY_DB:db},[{role:'user',content:'product'}],null,false);
 assert.equal(calls,2);assert.equal(receipts,2);assert.equal(messages[0][1].content,'fixture input');assert.equal(messages[1][0].content,'product');
 allow=false;assert.equal((await ctx.meteredGroqText07({INVENTORY_DB:db},[],null,false)).status,429);assert.equal(calls,2);
 assert.throws(()=>adaptGroqTextCore07(base.replace('GROQ_RESERVE_SQL','other')));
});
