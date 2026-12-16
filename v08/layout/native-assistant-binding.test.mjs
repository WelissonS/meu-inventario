import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createSessionService} from '../auth/session.mjs';
import {createAssistantSessionVerifier,createBoundAssistantAdmission} from '../auth/assistant-service-binding.mjs';
const owner='123',token='a'.repeat(64),start=1700000000000;
const req=(action='status',headers={})=>new Request('https://example.invalid/v08/native-assistant/'+action,{
 method:action==='chat'?'POST':'GET',headers:{Authorization:'Bearer '+token,...(action==='chat'?{'X-Inventory-Intent':'assistant-chat-v1'}:{}),...headers},
 ...(action==='chat'?{body:'{"fixture":"not forwarded"}'}:{})
});
async function fixture(){
 let row,time=start,calls=0,allowed=true;
 const now=()=>time;
 const store={async issue(x){row=x;return true},async find(q){return row&&row.tokenHash===q.tokenHash&&row.subject===q.subject&&row.expiresAt>q.time?row:null},async revoke(){row=null}};
 const sessions=createSessionService({store,ownerSubject:owner,now,random:()=>token,digest:async t=>createHash('sha256').update(t).digest('hex')});
 await sessions.issue({subject:owner,identityVerified:true,enrollmentRequired:false});
 const verify=createAssistantSessionVerifier({enabled:true,ownerSubject:owner,sessions,now});
 const binding={async verifyNativeAssistantSession(...args){calls++;assert.equal(args.length,2);return verify(...args)}};
 const config={enabled:true,ownerSubject:owner,binding,admit:async()=>allowed,now};
 return {guard:createBoundAssistantAdmission(config),config,verify,sessions,calls:()=>calls,expire:()=>{time+=3600000},deny:()=>{allowed=false}};
}
test('private binding verifies actual session and does not authorize generation',async()=>{
 const f=await fixture();
 for(const action of ['status','chat']){
  const result=await f.guard(req(action));assert.deepEqual(result,{ok:true,action,expiresAt:start+3600000,generationAuthorized:false});
 }
 assert.equal(f.calls(),2);assert.deepEqual(await f.verify(token,owner),{ok:true,expiresAt:start+3600000});
 await f.sessions.logout(token);assert.equal((await f.guard(req())).status,401);
});
test('private binding denies wrong owner, expiry, missing binding and invalid responses',async()=>{
 const f=await fixture();
 assert.equal((await createBoundAssistantAdmission({...f.config,ownerSubject:'456'})(req())).status,401);
 assert.equal((await createBoundAssistantAdmission({...f.config,binding:null})(req())).status,503);
 for(const answer of [{ok:true,expiresAt:start+3600000,token},{ok:true,expiresAt:start+3600001},{ok:true,expiresAt:start},null]){
  const guard=createBoundAssistantAdmission({...f.config,binding:{verifyNativeAssistantSession:async()=>answer}});
  assert.equal((await guard(req())).status,503);
 }
 const fail=createBoundAssistantAdmission({...f.config,binding:{verifyNativeAssistantSession:async()=>{throw Error('rpc failed')}}});
 assert.equal((await fail(req())).status,503);
 f.expire();assert.equal((await f.guard(req())).status,401);
});
test('private binding is not contacted for browser requests or denied admission',async()=>{
 const f=await fixture();
 assert.equal((await f.guard(req('status',{Origin:'https://localhost'}))).status,400);
 assert.equal((await f.guard(req('chat',{'X-Inventory-Intent':'bad'}))).status,403);
 f.deny();assert.equal((await f.guard(req())).status,429);assert.equal(f.calls(),0);
 assert.deepEqual(await createAssistantSessionVerifier() (token,owner),{ok:false,error:'auth_unavailable'});
});
