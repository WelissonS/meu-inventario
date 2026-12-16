import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {webcrypto,createHash} from 'node:crypto';
import {createSessionService} from '../auth/session.mjs';
import {createAssistantAuthIngress} from '../auth/assistant-auth-ingress.mjs';
import {privateAssistantDispatch} from '../auth/assistant-private-generation.mjs';
import {adaptMeteredAssistantCore07} from '../auth/native-assistant-gateway.mjs';
const core=runInNewContext(adaptMeteredAssistantCore07(await readFile(new URL('./fixtures/assistant-chat-worker-07.mjs',import.meta.url),'utf8'))+'\nassistantChatRoute07',{crypto:webcrypto,TextEncoder,TextDecoder,URL,AbortSignal});
const t=1700000000000,owner='123',token='a'.repeat(64),model='nvidia/nemotron-3.5-super-vl:free';
const req=(action='chat',body={freeConfirmed:true,messages:[{role:'user',text:'Teste fictício'}]},headers={})=>new Request('https://auth.example.invalid/v08/native-assistant/'+action,{method:action==='chat'?'POST':'GET',headers:{Authorization:'Bearer '+token,'CF-Connecting-IP':'192.0.2.1','Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1',...headers},...(action==='chat'?{body:JSON.stringify(body)}:{})});
async function setup(){
 let row,quota=true,allowed=true;const calls=[];
 const sessions=createSessionService({ownerSubject:owner,now:()=>t,random:()=>token,digest:async s=>createHash('sha256').update(s).digest('hex'),store:{async issue(r){row=r;return true},async find(q){calls.push('session');return row&&row.tokenHash===q.tokenHash?row:null},async revoke(){row=null}}});
 await sessions.issue({identityVerified:true,enrollmentRequired:false,subject:owner});
 const db={prepare(sql){return {bind(){return {async run(){calls.push(sql==='shared'?'reserve':'finish');return {success:true,meta:{changes:1}}}}}}}};
 const gateway={env:{V08_NATIVE_ASSISTANT_ENABLED:'1',ASSISTANT_OPENROUTER_ENABLED:'1',OPENROUTER_API_KEY:'fixture',INVENTORY_DB:db},now:()=>t,sharedCore:core,sharedDependencies:{model,reserveSql:'shared',tokenCount:v=>v,admission:async()=>{calls.push('storage');return {allowed:true}},quota:async()=>{calls.push('quota');return {allowed:quota,verified:true}},transport:async(url,options)=>{calls.push('generate');assert.ok(!options.body.includes(token));assert.equal(JSON.parse(options.body).provider.allow_fallbacks,false);return new Response(JSON.stringify({usage:{cost:0},choices:[{message:{content:'Resposta fictícia'}}]}))}}};
 const env={V08_AUTH_ENABLED:'1',V08_AUTH_MODE:'owner',V08_NATIVE_ASSISTANT_ENABLED:'1',V08_AUTH_ORIGIN:'https://auth.example.invalid',V08_GOOGLE_OWNER_SUBJECT:owner,V08_AUTH_DB:{},V08_AUTH_EDGE_LIMITER:{limit:async()=>({success:true})},V08_NATIVE_ASSISTANT_GATEWAY:{async dispatchNativeAssistant(input){calls.push('rpc');assert.deepEqual(Object.keys(input).sort(),['action','body','expiresAt','verifiedAt']);assert.ok(!JSON.stringify(input).includes(token));return privateAssistantDispatch(gateway,input)}}};
 const handler=createAssistantAuthIngress({env,sessions,now:()=>t,globalAdmission:async()=>allowed});
 return {handler,env,gateway,calls,sessions,deny:()=>{allowed=false},quota:()=>{quota=false}};
}
test('native ingress authenticates locally then private RPC shares existing free generation core',async()=>{
 const f=await setup();const s=await f.handler(req('status'));assert.equal(s.status,200);assert.equal((await s.json()).enabled,true);assert.deepEqual(f.calls,['session','session','rpc']);
 f.calls.length=0;const r=await f.handler(req());assert.equal(r.status,200);assert.equal((await r.json()).answer,'Resposta fictícia');assert.deepEqual(f.calls,['session','session','rpc','storage','reserve','quota','generate','finish']);
 f.calls.length=0;f.quota();assert.equal((await f.handler(req())).status,429);assert.ok(!f.calls.includes('generate'));
});
test('native ingress blocks revoked session, browser, missing consent, rate limit and disabled config',async()=>{
 const f=await setup();assert.equal((await f.handler(req('chat',undefined,{Origin:'https://localhost'}))).status,400);
 assert.equal((await f.handler(req('chat',{freeConfirmed:false,messages:[]}))).status,400);assert.ok(!f.calls.includes('generate'));
 f.calls.length=0;f.deny();assert.equal((await f.handler(req())).status,429);assert.deepEqual(f.calls,[]);
 const g=await setup();await g.sessions.logout(token);assert.equal((await g.handler(req())).status,401);assert.ok(!g.calls.includes('rpc'));
 assert.equal((await createAssistantAuthIngress({env:{...g.env,V08_NATIVE_ASSISTANT_ENABLED:'0'}})(req())).status,503);
 assert.equal(await g.handler(new Request('https://auth.example.invalid/v08/native-auth/status')),null);
});
test('private dispatch rejects stale or malformed verification and disabled generation',async()=>{
 const f=await setup(),input={action:'status',body:null,expiresAt:t+10000,verifiedAt:t};
 for(const bad of [{...input,verifiedAt:t-16000},{...input,expiresAt:t},{...input,token}]){
  assert.equal((await privateAssistantDispatch(f.gateway,bad)).status,401);
 }
 assert.equal((await privateAssistantDispatch({...f.gateway,env:{...f.gateway.env,V08_NATIVE_ASSISTANT_ENABLED:'0'}},input)).status,503);
 assert.deepEqual(f.calls,[]);
});
