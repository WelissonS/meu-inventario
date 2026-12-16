// Offline candidate assembly ONLY. No Cloudflare API, deployment, settings changes or secrets.
import {createHash} from 'node:crypto';
import {adaptMeteredAssistantCore07} from './native-assistant-gateway.mjs';
export const reviewedGateway=Object.freeze({version:'0.7-infra.155',sha256:'9980077c226e16eb42c111862de8f295d6db32ec997402fb377b14a729b61798'});
const host=' if(new URL(req.url).origin!==SELF_ORIGIN)return reply({error:"host_not_allowed"},403,null);';
const privateExport=`
 // Accessible only via the explicitly configured auth Worker service binding.
 export class NativeAssistantGeneration extends WorkerEntrypoint {
  async dispatchNativeAssistant(input){
   return privateAssistantDispatch({env:this.env,sharedCore:assistantChatRoute07,sharedDependencies:{selfOrigin:SELF_ORIGIN,model:OPENROUTER_MODEL,admission:readStorageAdmission,reserveSql:OPENROUTER_RESERVE_SQL,quota:externalQuota,tokenCount:validTokenCount,transport:(url,options)=>fetch(url,options)}},input);
  }
 }
`;
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
// Explicit fixture hash allowed in tests; CLI always pins the reviewed production hash.
export function assembleGatewayCandidate(source,expected=reviewedGateway){
 if(typeof source!=='string'||sha(source)!==expected.sha256)throw Error('gateway_source_not_reviewed');
 if(source.split(host).length!==2||(source.includes('/v08/native-assistant/')||source.includes('NativeAssistantGeneration'))||
  source.indexOf('ctx.access.aud!==env.ACCESS_AUD')<=source.indexOf(host)||
  !source.includes('identity_not_allowed')||!source.includes('OPENROUTER_RESERVE_SQL')||
  !source.includes('readStorageAdmission')||!source.includes('externalQuota')||
  !source.includes('validTokenCount'))throw Error('gateway_mount_anchor_missing');
 const adapted=adaptMeteredAssistantCore07(source);
 const candidate="import {WorkerEntrypoint} from 'cloudflare:workers';\nimport {privateAssistantDispatch} from './gateway-module.mjs';\n"+adapted+"\n"+privateExport;
 return {sourceSha256:sha(source),candidateSha256:sha(candidate),candidate};
}
