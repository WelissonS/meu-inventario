import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProductLookupCandidate,dispatchProductLookupCandidate,lookupInput} from '../auth/product-lookup-candidate.mjs';
const origin='https://auth.fixture.invalid',token='a'.repeat(64),owner='123';
const input={field:'identity',freeConfirmed:true,productName:'Perfume Exemplo 100 ml'};
function fixture(){
 const t=Date.now(),expiresAt=t+300000;let calls=0,dispatches=0,quota=true,storage=true,session=true,admission=true,credits=1;
 const env={V08_PRODUCT_LOOKUP_ENABLED:'1',V08_AUTH_ENABLED:'1',V08_AUTH_MODE:'owner',V08_AUTH_ORIGIN:origin,V08_GOOGLE_OWNER_SUBJECT:owner,V08_AUTH_DB:{},V08_AUTH_EDGE_LIMITER:{limit:async()=>({success:true})},TAVILY_API_KEY:'fixture-only'};
 const existingTavily=async(req,serverEnv,originArg)=>{
  calls++;assert.equal(serverEnv,env);assert.equal(originArg,null);assert.equal(req.headers.has('authorization'),false);
  assert.deepEqual(await req.json(),{...input,mode:'product_lookup'});
  if(!quota)return new Response(JSON.stringify({ok:false,providerCallBlocked:true}),{status:429});
  return new Response(JSON.stringify({ok:true,provider:'tavily',mode:'product_lookup',searchDepth:'basic',providerQuotaVerified:true,reportedCredits:credits,requiresQuotaReview:false,inventoryWritesEnabled:false,automaticSearch:false,sources:[{url:'https://fixture-shop.com/product',title:'Perfume Exemplo',excerpt:'100 ml',verifiedProductMatch:false}]}));
 };
 env.V08_PRODUCT_LOOKUP_GATEWAY={dispatchProductLookup:async args=>{dispatches++;return dispatchProductLookupCandidate({env,existingTavily,storageAdmission:async()=>({allowed:storage}),now:()=>t},args)}};
 const handler=createProductLookupCandidate({env,now:()=>t,sessions:{authenticate:async x=>{if(x!==token||!session)throw Error('session_rejected');return {subject:owner,expiresAt};}},globalAdmission:async()=>admission});
 const req=(b=input,headers={})=>new Request(origin+'/v08/native-product-ai/lookup',{method:'POST',headers:{Authorization:'Bearer '+token,'X-Inventory-Intent':'product-lookup-v1','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1',...headers},body:JSON.stringify(b)});
 return {handler,req,env,counts:()=>[calls,dispatches],quota:()=>quota=false,storage:()=>storage=false,session:()=>session=false,admission:()=>admission=false,credits:()=>credits=2};
}
test('one call to existing metered Tavily handler, bounded candidate evidence only',async()=>{
 const f=fixture(),r=await f.handler(f.req());assert.equal(r.status,200,await r.clone().text());const b=await r.json();
 assert.deepEqual(f.counts(),[1,1]);assert.equal(b.reportedCredits,1);assert.equal(b.sources[0].identityVerified,false);assert.equal(b.inventoryWritesEnabled,false);assert.equal(b.automaticRetry,false);
});
test('auth, consent, storage, quota and usage uncertainty fail closed',async()=>{
 for(const [name,status,count] of [['session',401,0],['admission',429,0],['storage',503,0],['quota',429,1],['credits',502,1]]){
  const f=fixture();f[name]();const r=await f.handler(f.req());assert.equal(r.status,status,name);assert.equal(f.counts()[0],count,name);
 }
 const f=fixture();assert.equal((await f.handler(f.req({...input,freeConfirmed:false}))).status,400);assert.equal((await f.handler(f.req({...input,field:'composition'}))).status,400);assert.equal((await f.handler(f.req(input,{Origin:origin}))).status,400);f.env.V08_PRODUCT_LOOKUP_ENABLED='0';assert.equal((await f.handler(f.req())).status,503);assert.deepEqual(f.counts(),[0,0]);
 assert.throws(()=>lookupInput({...input,productName:'https://store.com'}));assert.throws(()=>lookupInput({...input,provider:'exa'}));
});
