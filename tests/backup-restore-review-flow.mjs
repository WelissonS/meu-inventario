// Synthetic-only ZIP restore acceptance flow. No installed-app integration.
// The supplied fixture adapter must atomically compare and swap exact raw values.
// No credential import, automatic replay, deletion, network, or real inventory access.
import {reconstructNativeBackupCandidate} from './backup-zip-content-preview.mjs';
import {checkCandidatePhotos} from './backup-photo-decode-preflight.mjs';
import {prepareProtectiveCopy,verifySelectedProtectiveFile} from './backup-protective-copy.mjs';
const photo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=';
const unit={id:'fixture-restore-a',productId:'fixture-restore-p',name:'Fixture A',quantity:1,status:'Estoque',expiry:'2028-02',image:photo};
const base={schemaVersion:1,items:[unit],generalNotes:[],shopping:[],settings:{theme:'dark'}};
export const RESTORE_FIXTURE_BASE=JSON.stringify(base);
export const RESTORE_FIXTURE_NEXT=JSON.stringify({...base,items:[{...unit,quantity:2}]});
export function openSyntheticRestoreReview(fixtureStorage,{decode=globalThis.createImageBitmap}={}){
 let busy=false,review=null,attempted=false;
 const out=(status,extra={})=>({status,automaticRetry:false,productionRestoreAuthorized:false,credentialsImported:false,allowAutomaticBackup:false,...extra});
 async function run(fn){
  if(busy)return out('review_busy');
  busy=true;try{return await fn()}catch{return out('review_unconfirmed')}finally{busy=false}
 }
 function matches(ticket){
  return !!review&&!!ticket&&ticket.id===review.ticket.id&&ticket.currentSha256===review.ticket.currentSha256&&ticket.candidateSha256===review.ticket.candidateSha256;
 }
 return Object.freeze({
  prepare:(zip,id)=>run(async()=>{
   if(attempted||review)return out('review_already_exists');
   const current=await fixtureStorage.readRaw();
   if(current!==RESTORE_FIXTURE_BASE)return out('fixture_scope_held');
   const candidate=await reconstructNativeBackupCandidate(zip);
   if(candidate.candidateJson!==RESTORE_FIXTURE_NEXT)return out('fixture_scope_held');
   const photos=await checkCandidatePhotos(candidate.candidateJson,{decode});
   if(photos.status!=='photo_checks_passed'||photos.uniquePhotos!==1)return out('photo_review_held');
   const p=await prepareProtectiveCopy(current,candidate.candidateJson,id);
   if(p.status!=='protective_copy_prepared'||p.ticket.candidateSha256!==candidate.candidateSha256)return out('protective_copy_held');
   review={ticket:p.ticket,current,candidate:candidate.candidateJson,photos,verifiedFile:null};
   return out('protective_copy_required',{ticket:p.ticket,copy:p.copy,fileName:p.fileName,summary:candidate.summary,browserDecoderUsed:photos.browserDecoderUsed});
  }),
  verifyFile:(ticket,file)=>run(async()=>{
   if(attempted||!matches(ticket))return out('review_held');
   review.verifiedFile=null;
   const current=await fixtureStorage.readRaw();
   const v=await verifySelectedProtectiveFile(review.ticket,file,current,review.candidate);
   if(v.status!=='protective_copy_bytes_verified')return out(v.status);
   review.verifiedFile=file;
   return out('manual_confirmation_required',{ticket:review.ticket,backupBytesVerified:true,physicalPersistenceVerified:false});
  }),
  confirm:(ticket,explicitConfirmation)=>run(async()=>{
   if(attempted||!matches(ticket)||!review.verifiedFile||explicitConfirmation!==true)return out('review_held');
   const current=await fixtureStorage.readRaw();
   if(current!==review.current)return out('current_inventory_changed');
   const v=await verifySelectedProtectiveFile(review.ticket,review.verifiedFile,current,review.candidate);
   if(v.status!=='protective_copy_bytes_verified'){review.verifiedFile=null;return out(v.status)}
   // The exact current value is compared atomically by the adapter at commit.
   attempted=true;
   let saved;
   try{saved=await fixtureStorage.compareAndSwapRaw(current,review.candidate)}catch{return out('fixture_write_unconfirmed',{fixtureWriteAttempted:true})}
   if(saved!==true)return out('fixture_write_unconfirmed',{fixtureWriteAttempted:true});
   try{
    if(await fixtureStorage.readRaw()!==review.candidate)return out('fixture_readback_unconfirmed',{fixtureWriteAttempted:true});
   }catch{return out('fixture_readback_unconfirmed',{fixtureWriteAttempted:true})}
   return out('fixture_restored_verified',{fixtureWriteAttempted:true,fixtureRestored:true,backupBytesVerified:true,physicalPersistenceVerified:false,candidateSha256:review.ticket.candidateSha256});
  }),
  cancel:()=>run(async()=>{
   if(attempted)return out('attempted_review_preserved');
   review=null;return out('review_cancelled');
  })
 });
}
