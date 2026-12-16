import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {adaptMeteredAssistantCore07,createNativeAssistantGateway} from '../auth/native-assistant-gateway.mjs';
const original=await readFile(new URL('./fixtures/assistant-chat-worker-07.mjs',import.meta.url),'utf8');
const meteredCore=runInNewContext(adaptMeteredAssistantCore07(original)+'\nassistantChatRoute07',{crypto:webcrypto,TextDecoder,TextEncoder,URL,AbortSignal});
const owner='123',token='a'.repeat(64),start=1700000000000,model='nvidia/nemotron-3.5-super-vl:free';
const request=(action='chat',body={freeConfirmed:true,messages:[{role:'user',text:'Teste fictício'}]},headers={})=>new Request('https://example.invalid/v08/native-assistant/'+action,{method:action==='chat'?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1',...headers},...(action==='chat'?{body:JSON.stringify(body)}:{})});
function fixture({session=true,authAdmission=true,storage=true,reserve=true,quota=true,verified=true,cost=0}={}){
 const calls=[];const db={prepare(sql){return {bind(...args){return {async run(){calls.push(sql==='same reservation SQL'?'reserve':'finish');return {success:true,meta:{changes:sql==='same reservation SQL'&&!reserve?0:1}}}}}}}};
 const env={ASSISTANT_OPENROUTER_ENABLED:'1',OPENROUTER_API_KEY:'fixture-only',INVENTORY_DB:db};
 const deps={model,reserveSql:'same reservation SQL',tokenCount:v=>v,admission:async e=>{assert.equal(e,env);calls.push('storage');return {allowed:storage}},quota:async(p,e)=>{assert.equal(p,'openrouter');assert.equal(e,env);calls.push('quota');return {allowed:quota,verified}},transport:async(url,options)=>{calls.push('provider');assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer fixture-only');assert.equal(options.redirect,'manual');const b=JSON.parse(options.body);assert.equal(b.model,model);assert.equal(b.provider.allow_fallbacks,false);assert.ok(Object.values(b.provider.max_price).every(n=>n===0));assert.equal(b.max_tokens,512);assert.ok(!JSON.stringify(b).includes(token));return new Response(JSON.stringify({usage:{cost},choices:[{message:{content:'Resposta fictícia'}}]}),{status:200})}};
 const gateway=createNativeAssistantGateway({enabled:true,ownerSubject:owner,now:()=>start,binding:{verifyNativeAssistantSession:async(t,o)=>{calls.push('auth');assert.equal(t,token);assert.equal(o,owner);return session?{ok:true,expiresAt:start+3600000}:{ok:false,error:'session_rejected'}}},admit:async()=>authAdmission,env,meteredCore,coreDependencies:deps});
 return {gateway,calls};
}
test('native route uses the original metered core, same reservation, verified quota and free price',async()=>{
 const f=fixture(),r=await f.gateway(request());assert.equal(r.status,200);const b=await r.json();assert.equal(b.answer,'Resposta fictícia');assert.equal(b.paidFallback,false);assert.equal(b.automaticRetry,false);assert.deepEqual(f.calls,['auth','storage','reserve','quota','provider','finish']);assert.equal(r.headers.get('access-control-allow-origin'),null);
});
test('blocked session, admission, consent, storage, reservation or unverified quota never generates',async()=>{
 for(const [options,status] of [[{session:false},401],[{authAdmission:false},429],[{storage:false},503],[{reserve:false},429],[{quota:false},429],[{verified:false},429]]){
  const f=fixture(options),r=await f.gateway(request());assert.equal(r.status,status);assert.ok(!f.calls.includes('provider'));
 }
 const f=fixture();assert.equal((await f.gateway(request('chat',{freeConfirmed:false,messages:[]}))).status,400);assert.deepEqual(f.calls,['auth']);
 const browser=fixture();assert.equal((await browser.gateway(request('chat',undefined,{Origin:'https://localhost'}))).status,400);assert.deepEqual(browser.calls,[]);
});
test('status does not generate, web routes untouched, unexpected price blocks response, no retry',async()=>{
 const f=fixture();assert.equal((await f.gateway(request('status'))).status,200);assert.deepEqual(f.calls,['auth']);assert.equal(await f.gateway(new Request('https://example.invalid/v1/assistant/app-status')),null);
 const priced=fixture({cost:1});assert.equal((await priced.gateway(request())).status,502);assert.equal(priced.calls.filter(x=>x==='provider').length,1);
 assert.throws(()=>adaptMeteredAssistantCore07('invalid source'),/anchor_missing/);
});
