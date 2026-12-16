import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';
import {createSessionService} from '../auth/session.mjs';
import {createAssistantSessionVerifier} from '../auth/assistant-service-binding.mjs';
import {adaptMeteredAssistantCore07} from '../auth/native-assistant-gateway.mjs';
import {composeNativeAssistant} from '../auth/native-assistant-composition.mjs';
const source=await readFile(new URL('./fixtures/assistant-chat-worker-07.mjs',import.meta.url),'utf8');
const core=runInNewContext(adaptMeteredAssistantCore07(source)+'\nassistantChatRoute07',{crypto:webcrypto,TextDecoder,TextEncoder,URL,AbortSignal});
const token='a'.repeat(64),owner='123',start=1700000000000,model='nvidia/nemotron-3.5-super-vl:free';
const request=(action='chat')=>new Request('https://example.invalid/v08/native-assistant/'+action,{method:action==='chat'?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1'},...(action==='chat'?{body:JSON.stringify({freeConfirmed:true,messages:[{role:'user',text:'Pergunta fictícia'}]})}:{})});
async function fixture(){
 let row,quota=true;const calls=[];
 const sessions=createSessionService({ownerSubject:owner,now:()=>start,random:()=>token,digest:async t=>createHash('sha256').update(t).digest('hex'),store:{async issue(r){row=r;return true},async find(q){return row&&row.tokenHash===q.tokenHash&&row.subject===q.subject&&row.expiresAt>q.time?row:null},async revoke(){row=null}}});
 await sessions.issue({subject:owner,identityVerified:true,enrollmentRequired:false});
 const verify=createAssistantSessionVerifier({enabled:true,ownerSubject:owner,sessions,now:()=>start});
 const db={prepare(sql){return {bind(){return {async run(){calls.push(sql==='fixture shared reservation'?'reserve':'finish');return {success:true,meta:{changes:1}}}}}}}};
 const env={V08_NATIVE_ASSISTANT_ENABLED:'1',ASSISTANT_OPENROUTER_ENABLED:'1',V08_GOOGLE_OWNER_SUBJECT:owner,OPENROUTER_API_KEY:'fixture-only',INVENTORY_DB:db,V08_NATIVE_ASSISTANT_AUTH:{async verifyNativeAssistantSession(...args){calls.push('verify');return verify(...args)}}};
 const deps={model,reserveSql:'fixture shared reservation',tokenCount:v=>v,admission:async()=>{calls.push('storage');return {allowed:true}},quota:async()=>{calls.push('quota');return {allowed:quota,verified:true}},transport:async(url,options)=>{calls.push('generate');assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');assert.equal(options.headers.Authorization,'Bearer fixture-only');assert.ok(!options.body.includes(token));assert.equal(JSON.parse(options.body).provider.allow_fallbacks,false);return new Response(JSON.stringify({usage:{cost:0},choices:[{message:{content:'Resposta fictícia'}}]}),{status:200})}};
 const config={env,sharedCore:core,sharedDependencies:deps,authAdmission:async()=>{calls.push('admit');return true},now:()=>start};
 return {config,env,calls,sessions,denyQuota:()=>{quota=false}};
}
test('composed native gateway checks actual session service and same metered core end to end',async()=>{
 const f=await fixture(),gateway=composeNativeAssistant(f.config);
 const status=await gateway(request('status'));assert.equal(status.status,200);assert.equal((await status.json()).enabled,true);assert.deepEqual(f.calls,['admit','verify']);
 f.calls.length=0;const result=await gateway(request());assert.equal(result.status,200);assert.equal((await result.json()).answer,'Resposta fictícia');assert.deepEqual(f.calls,['admit','verify','storage','reserve','quota','generate','finish']);
 f.calls.length=0;f.denyQuota();assert.equal((await gateway(request())).status,429);assert.ok(!f.calls.includes('generate'));
 f.calls.length=0;await f.sessions.logout(token);assert.equal((await gateway(request())).status,401);assert.deepEqual(f.calls,['admit','verify']);
});
test('configuration fails closed without private binding, enable flags, shared core or admission; web unchanged',async()=>{
 const f=await fixture();
 for(const env of [{...f.env,V08_NATIVE_ASSISTANT_ENABLED:'0'},{...f.env,V08_NATIVE_ASSISTANT_AUTH:null},{...f.env,OPENROUTER_API_KEY:''}]){
  assert.equal((await composeNativeAssistant({...f.config,env})(request())).status,503);
 }
 assert.equal((await composeNativeAssistant({...f.config,authAdmission:null})(request())).status,503);
 assert.equal((await composeNativeAssistant({...f.config,sharedCore:null})(request())).status,503);
 assert.equal(await composeNativeAssistant(f.config)(new Request('https://example.invalid/v1/assistant/app-status')),null);
 assert.deepEqual(f.calls,[]);
});
