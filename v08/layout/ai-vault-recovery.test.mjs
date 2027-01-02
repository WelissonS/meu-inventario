import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createVaultCipher,createVaultRecovery,createD1VaultStore,vaultSchema,createVaultRecoveryCandidate} from '../auth/ai-vault-recovery.mjs';
import {planSpecialists} from './specialist-plan.mjs';
const now=()=>10000000,owner='123456',origin='https://fixture.invalid',token='a'.repeat(64),secret='fixture-secret-1234';
function dbFixture(){
 const db=new DatabaseSync(':memory:');db.exec(vaultSchema);
 return {
  db,
  prepare(sql){
   return {
    bind(...args){
     return {
      first:async()=>db.prepare(sql).get(...args),
      run:async()=>({success:true,meta:{changes:Number(db.prepare(sql).run(...args).changes)}})
     };
    }
   };
  }
 };
}
function req(method,id='gemini',obj,headers={}){
 return new Request(origin+'/v08/native-ai-vault/'+id,{method,headers:{authorization:'Bearer '+token,'X-Inventory-Intent':'ai-vault-v1',...(obj?{'content-type':'application/json'}:{}),...headers},...(obj?{body:JSON.stringify(obj)}:{})});
}
async function fixture(){
 const database=dbFixture(),store=createD1VaultStore(database),cipher=await createVaultCipher('12'.repeat(32));let allowed=true,subject=owner,expiry=now()+1000;
 const h=createVaultRecovery({enabled:true,origin,ownerSubject:owner,store,cipher,now,admit:async ({action})=>allowed&&action==='status',sessions:{authenticate:async t=>{if(t!==token)throw Error('session_rejected');return {subject,expiresAt:expiry};}}});
 return {h,database,store,cipher,deny:()=>allowed=false,other:()=>subject='999',expire:()=>expiry=now()};
}
test('encrypted recovery, separate provider, conflict and persistent revision',async()=>{
 const f=await fixture();
 try{
  let r=await f.h(req('GET'));assert.equal((await r.json()).revision,0);
  r=await f.h(req('PUT','gemini',{expectedRevision:0,secret}));assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,provider:'gemini',revision:1});
  const row=await f.store.get(owner,'gemini');assert.ok(!row.sealed.includes(secret));assert.equal(await f.cipher.open(owner,'gemini',1,row.sealed),secret);
  await assert.rejects(()=>f.cipher.open('999','gemini',1,row.sealed));await assert.rejects(()=>f.cipher.open(owner,'groq',1,row.sealed));await assert.rejects(()=>f.cipher.open(owner,'gemini',2,row.sealed));
  r=await f.h(req('GET'));assert.equal(r.headers.get('cache-control'),'no-store, private');assert.equal((await r.json()).secret,secret);
  assert.equal((await (await f.h(req('GET','groq'))).json()).secret,null);
  const results=await Promise.all(['fixture-new-key-1','fixture-new-key-2'].map(s=>f.h(req('PUT','gemini',{expectedRevision:1,secret:s}))));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal((await f.store.get(owner,'gemini')).revision,2);
  assert.equal((await f.h(req('PUT','gemini',{expectedRevision:0,secret}))).status,409);
 }finally{f.database.db.close();}
});
test('fails closed with wrong account, revoked session, throttling, browser and missing config',async()=>{
 const f=await fixture();try{
 assert.equal((await f.h(req('GET','gemini',null,{origin}))).status,400);
 assert.equal((await f.h(req('GET','gemini',null,{authorization:'Bearer '+'b'.repeat(64)}))).status,401);
 assert.equal((await f.h(req('PUT','gemini',{expectedRevision:0,secret,subject:'999'}))).status,400);
 assert.equal((await f.h(req('PUT','gemini',{expectedRevision:0,secret:'x'.repeat(5000)}))).status,400);
 assert.equal((await f.h(req('GET','unknown'))).status,404);
 f.other();assert.equal((await f.h(req('GET'))).status,401);
 f.deny();assert.equal((await f.h(req('GET'))).status,429);
 assert.equal(await f.store.get(owner,'gemini'),null);
 const expired=await fixture();try{expired.expire();assert.equal((await expired.h(req('GET'))).status,401);}finally{expired.database.db.close();}
 const disabled=await createVaultRecoveryCandidate({});assert.equal((await disabled(req('GET'))).status,503);
 await assert.rejects(()=>createVaultCipher(''));
 }finally{f.database.db.close();}
});
test('task routing remains disabled even when every key is stored',()=>{
 const states=Object.fromEntries(['gemini','groq','openrouter','tavily','exa','firecrawl'].map(id=>[id,{stored:true}]));
 assert.deepEqual(planSpecialists('page',states).candidates,['firecrawl','exa','tavily']);
 assert.deepEqual(planSpecialists('purchase',states).candidates,['groq','gemini','openrouter']);
 assert.deepEqual(planSpecialists('label',{}).candidates,[]);
 for(const task of ['purchase','label','research','page','image']){
 const p=planSpecialists(task,states);assert.equal(p.providerCallsEnabled,false);assert.equal(p.requiresCentralQuota,true);assert.equal(p.paidFallback,false);
 }
 assert.throws(()=>planSpecialists('chat',states));
});

test('one authenticated batch recovery uses existing admission once and never writes',async()=>{
 const f=await fixture();try{
 assert.equal((await f.h(req('PUT','gemini',{expectedRevision:0,secret}))).status,200);
 const r=await f.h(req('GET','all'));assert.equal(r.status,200);const j=await r.json();assert.equal(j.records.length,6);assert.equal(j.records.find(x=>x.provider==='gemini').secret,secret);assert.equal(j.records.find(x=>x.provider==='groq').secret,null);
 assert.equal((await f.h(req('PUT','all',{expectedRevision:0,secret}))).status,405);assert.equal((await f.store.get(owner,'gemini')).revision,1);f.other();assert.equal((await f.h(req('GET','all'))).status,401);
 }finally{f.database.db.close();}
});
