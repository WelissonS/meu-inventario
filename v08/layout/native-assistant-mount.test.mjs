import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {assembleGatewayCandidate,reviewedGateway} from '../auth/integrate-reviewed-gateway.mjs';
const core=await readFile(new URL('./fixtures/assistant-chat-worker-07.mjs',import.meta.url),'utf8');
const base=`const VERSION='fixture';
const SELF_ORIGIN='https://example.invalid';
export default {async fetch(req,env,ctx){
 const origin=req.headers.get("Origin"),path=new URL(req.url).pathname;
 if(new URL(req.url).origin!==SELF_ORIGIN)return reply({error:"host_not_allowed"},403,null);
 if(!ctx?.access||ctx.access.aud!==env.ACCESS_AUD)return reply({error:"cloudflare_access_required"},403,null);
 if(!ctx.access.identity)return reply({error:"identity_not_allowed"},403,null);
 return assistantChatRoute07(req,env,origin,{reply,selfOrigin:SELF_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:fetch});
}};
`+core;
const fixture=s=>({version:'fixture',sha256:createHash('sha256').update(s).digest('hex')});
test('candidate requires exact reviewed hash and unique mount; existing Access and web routes preserved',()=>{
 assert.throws(()=>assembleGatewayCandidate(base),/gateway_source_not_reviewed/);
 assert.equal(reviewedGateway.version,'0.7-infra.155');
 const result=assembleGatewayCandidate(base,fixture(base));
 assert.ok(result.candidate.startsWith("import {WorkerEntrypoint} from 'cloudflare:workers';"));
 assert.ok(result.candidate.includes('export class NativeAssistantGeneration extends WorkerEntrypoint'));
 assert.ok(result.candidate.includes('privateAssistantDispatch({env:this.env'));
 assert.ok(!result.candidate.includes("if(path==='/v08/native-assistant/status'||path==='/v08/native-assistant/chat')"));
 assert.ok(result.candidate.includes('if(!ctx?.access||ctx.access.aud!==env.ACCESS_AUD)'));
 assert.ok(result.candidate.includes('if(!ctx.access.identity)return reply({error:"identity_not_allowed"},403,null);'));
 assert.ok(result.candidate.includes('model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount'));
 assert.throws(()=>assembleGatewayCandidate(result.candidate,fixture(result.candidate)),/gateway_mount_anchor_missing/);
 assert.notEqual(result.sourceSha256,result.candidateSha256);
});
test('candidate rejects missing Access check or shared free model guard',()=>{
 const missing=base.replace('ctx.access.aud!==env.ACCESS_AUD','false');
 assert.throws(()=>assembleGatewayCandidate(missing,fixture(missing)),/gateway_mount_anchor_missing/);
 const paid=base.replace('allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0,image:0}','allow_fallbacks:true');
 assert.throws(()=>assembleGatewayCandidate(paid,fixture(paid)),/metered_core_anchor_missing/);
});
