import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {createProductTextCandidate,buildProductTextRequest} from '../auth/product-text-candidate.mjs';
import {privateAssistantDispatch} from '../auth/assistant-private-generation.mjs';
import {adaptMeteredAssistantCore07} from '../auth/native-assistant-gateway.mjs';
const source=await readFile(new URL('./fixtures/assistant-chat-worker-07.mjs',import.meta.url),'utf8');
const ctx={Request,Response,URL,TextDecoder,TextEncoder,crypto,AbortSignal,Date};
const core=runInNewContext(adaptMeteredAssistantCore07(source)+'\nassistantChatRoute07;',ctx);
const owner='123',origin='https://auth.example.invalid',token='a'.repeat(64);
const input={task:'purchase',freeConfirmed:true,sources:[{id:'s1',text:'Comprei perfume Exemplo 100 ml.'}]};
function request(obj=input,extra={}){
 return new Request(origin+'/v08/native-product-ai/interpret',{method:'POST',headers:{'Content-Type':'application/json','X-Inventory-Intent':'product-text-v1',Authorization:'Bearer '+token,'CF-Connecting-IP':'192.0.2.1',...extra},body:JSON.stringify(obj)});
}
function fixture(){
 let reservations=0,finished=0,transports=0,dispatches=0,allowQuota=true,allowReserve=true,allowStorage=true,validSession=true,allowAuth=true;
 const env={V08_PRODUCT_AI_ENABLED:'1',V08_NATIVE_ASSISTANT_ENABLED:'1',V08_AUTH_ENABLED:'1',V08_AUTH_MODE:'owner',V08_AUTH_ORIGIN:origin,V08_GOOGLE_OWNER_SUBJECT:owner,V08_AUTH_DB:{},V08_AUTH_EDGE_LIMITER:{limit:async()=>({success:true})},ASSISTANT_OPENROUTER_ENABLED:'1',OPENROUTER_API_KEY:'fixture-only',INVENTORY_DB:{prepare(sql){return {bind(){return {run:async()=>{if(sql==='fixture-reserve'){reservations++;return {success:true,meta:{changes:allowReserve?1:0}};}finished++;return {success:true,meta:{changes:1}};}}}}}}};
 const dependencies={model:'nvidia/nemotron-3.5-super-vl:free',reserveSql:'fixture-reserve',admission:async()=>({allowed:allowStorage}),quota:async()=>({allowed:allowQuota,verified:allowQuota}),tokenCount:v=>v??null,transport:async(url,options)=>{
  transports++;assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer fixture-only');
  const b=JSON.parse(options.body);assert.equal(b.provider.allow_fallbacks,false);assert.ok(Object.values(b.provider.max_price).every(x=>x===0));assert.equal(b.model,dependencies.model);assert.match(b.messages[1].content,/produtos físicos brasileiros/);
  const answer=JSON.stringify({products:[{fields:{name:'perfume Exemplo',size:'100 ml',brand:'Inventada'},evidence:{name:{sourceId:'s1',quote:'perfume Exemplo'},size:{sourceId:'s1',quote:'100 ml'},brand:{sourceId:'s1',quote:'Inventada'}}}]});
  return new Response(JSON.stringify({usage:{cost:0,prompt_tokens:5,completion_tokens:6,total_tokens:11},choices:[{message:{content:answer}}]}));
 }};
 env.V08_NATIVE_ASSISTANT_GATEWAY={dispatchNativeAssistant:async args=>{dispatches++;return privateAssistantDispatch({env,sharedCore:core,sharedDependencies:dependencies},args)}};
 const expiry=Date.now()+300000;
 const h=createProductTextCandidate({env,sessions:{authenticate:async t=>{if(t!==token||!validSession)throw Error('session_rejected');return {subject:owner,expiresAt:expiry};}},globalAdmission:async()=>allowAuth});
 return {h,env,counts:()=>({reservations,finished,transports,dispatches}),denyQuota:()=>allowQuota=false,denyReserve:()=>allowReserve=false,denyStorage:()=>allowStorage=false,denySession:()=>validSession=false,denyAuth:()=>allowAuth=false};
}
test('specialized text request uses the actual staged metered core once and returns evidence only',async()=>{
 const f=fixture(),r=await f.h(request());assert.equal(r.status,200,await r.clone().text());const j=await r.json();
 assert.deepEqual(j.products[0].fields,{name:'perfume Exemplo',size:'100 ml'});assert.equal(j.requiresReview,true);assert.equal(j.inventoryWritesEnabled,false);
 assert.deepEqual(f.counts(),{reservations:1,finished:1,transports:1,dispatches:1});
});
test('existing quota, reservation, storage, consent and session denials block calls',async()=>{
 for(const [action,status] of [['denyQuota',429],['denyReserve',429],['denyStorage',503],['denySession',401],['denyAuth',429]]){
  const f=fixture();f[action]();const r=await f.h(request());assert.equal(r.status,status,action);assert.equal(f.counts().transports,0);
 }
 const f=fixture();assert.equal((await f.h(request({...input,freeConfirmed:false}))).status,400);
 assert.equal((await f.h(request({...input,provider:'paid'}))).status,400);
 assert.equal((await f.h(request(input,{Origin:origin}))).status,400);
 f.env.V08_PRODUCT_AI_ENABLED='0';assert.equal((await f.h(request())).status,503);
 assert.equal(f.counts().dispatches,0);
 assert.throws(()=>buildProductTextRequest({...input,sources:[{id:'s1',text:'x'.repeat(1200)}]}));
 assert.throws(()=>buildProductTextRequest({...input,task:'image'}));
});
