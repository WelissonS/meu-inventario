import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSessionService} from '../auth/session.mjs';
import {createNativeAssistantAdmission} from '../auth/assistant-admission.mjs';

const owner='123',token='a'.repeat(64),other='b'.repeat(64),start=1700000000000;
const request=(action='status',opts={})=>new Request('https://example.invalid/v08/native-assistant/'+action+(opts.query||''),{
 method:opts.method||(action==='chat'?'POST':'GET'),
 headers:{Authorization:'Bearer '+(opts.token??token),...(action==='chat'?{'X-Inventory-Intent':'assistant-chat-v1'}:{}),...opts.headers},
 ...(action==='chat'&&opts.method!=='GET'?{body:'{}'}:{})
});
async function fixture(){
 let time=start,row=null,calls=0,allowed=true;
 const store={async issue(r){row=r;return true},async find(q){return row&&row.tokenHash===q.tokenHash&&row.subject===q.subject&&row.expiresAt>q.time?row:null},async revoke(){row=null}};
 const sessions=createSessionService({store,ownerSubject:owner,now:()=>time,random:()=>token,digest:async t=>createHash('sha256').update(t).digest('hex')});
 await sessions.issue({subject:owner,identityVerified:true,enrollmentRequired:false});
 const config={enabled:true,ownerSubject:owner,sessions,now:()=>time,admit:async()=>{calls++;return allowed}};
 return {guard:createNativeAssistantAdmission(config),config,sessions,expire:()=>{time+=3600000},deny:()=>{allowed=false},calls:()=>calls};
}
test('native assistant uses actual session service without granting generation',async()=>{
 const f=await fixture();
 for(const action of ['status','chat']){
  const r=await f.guard(request(action));assert.deepEqual(r,{ok:true,action,expiresAt:start+3600000,generationAuthorized:false});
  assert.ok(!JSON.stringify(r).includes(token));assert.ok(!Object.hasOwn(r,'subject'));
 }
 assert.equal(f.calls(),2);
 await f.sessions.logout(token);assert.equal((await f.guard(request())).status,401);
});
test('native assistant rejects expired, invalid, foreign and unavailable sessions',async()=>{
 const f=await fixture();assert.equal((await f.guard(request('status',{token:other}))).status,401);
 f.expire();assert.equal((await f.guard(request())).status,401);
 const foreign=createNativeAssistantAdmission({...f.config,sessions:{authenticate:async()=>({subject:'456',expiresAt:start+3600000})},now:()=>start});
 assert.equal((await foreign(request())).status,401);
 const unavailable=createNativeAssistantAdmission({...f.config,sessions:{authenticate:async()=>{throw Error('database')}}});
 assert.equal((await unavailable(request())).status,503);
});
test('native assistant blocks browser requests, missing intent, bad routes and disabled admission',async()=>{
 const f=await fixture();
 for(const req of [request('status',{headers:{Origin:'https://localhost'}}),request('status',{headers:{Cookie:'x=1'}}),request('status',{query:'?x=1'}),request('chat',{headers:{'X-Inventory-Intent':'wrong'}}),request('status',{method:'POST'}),request('status',{token:'bad'}),request('unknown')]){
  const result=await f.guard(req);assert.equal(result.ok,false);assert.equal(result.providerCallBlocked,true);
 }
 assert.equal(f.calls(),0);
 assert.equal((await createNativeAssistantAdmission({...f.config,enabled:false})(request())).status,503);
 f.deny();assert.equal((await f.guard(request())).status,429);
});
