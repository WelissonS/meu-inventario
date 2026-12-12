// Synthetic-only integration. No production access, credential import or automatic replay.
import {openSyntheticRestoreReview,RESTORE_FIXTURE_BASE,RESTORE_FIXTURE_NEXT} from './backup-restore-review-flow.mjs';
const ticketOf=t=>({id:t.id,currentSha256:t.currentSha256,candidateSha256:t.candidateSha256});
const same=(a,b)=>!!a&&!!b&&a.id===b.id&&a.currentSha256===b.currentSha256&&a.candidateSha256===b.candidateSha256;
export function openJournaledRestoreReview(journal,{decode=globalThis.createImageBitmap}={}){
 let flow=null,active=null,busy=false,held=false,verified=false;
 const out=(status,extra={})=>({status,automaticReplay:false,productionRestoreAuthorized:false,credentialsImported:false,...extra});
 async function run(fn){
  if(busy)return out('review_busy');
  busy=true;try{return await fn()}catch{held=true;verified=false;return out('review_unconfirmed')}finally{busy=false}
 }
 const adapter={
  async readRaw(){
   const s=await journal.inspect();
   if(s.status==='ready'&&s.quantity===1)return RESTORE_FIXTURE_BASE;
   if(s.status==='prepared'&&s.quantity===1&&(!active||same(s.journal,active)))return RESTORE_FIXTURE_BASE;
   if(s.status==='confirmed'&&s.quantity===2&&same(s.journal,active))return RESTORE_FIXTURE_NEXT;
   throw Error('journal_state_held');
  },
  async compareAndSwapRaw(expected,replacement){
   if(!active||!verified||expected!==RESTORE_FIXTURE_BASE||replacement!==RESTORE_FIXTURE_NEXT)return false;
   const state=await journal.inspect();
   if(state.status!=='prepared'||state.quantity!==1||!same(state.journal,active))return false;
   const result=await journal.commit(ticketOf(active),true);
   return result.status==='confirmed'&&result.quantity===2&&same(result.journal,active);
  }
 };
 return Object.freeze({
  inspect:()=>journal.inspect(),
  prepare:(zip,id)=>run(async()=>{
   if(held||flow)return out('review_held');
   const state=await journal.inspect();
   if(!['ready','prepared'].includes(state.status)||state.quantity!==1)return out('journal_state_held');
   if(state.status==='prepared'&&id!==state.journal?.id)return out('review_id_mismatch');
   const f=openSyntheticRestoreReview(adapter,{decode});
   const p=await f.prepare(zip,id);
   if(p.status!=='protective_copy_required')return out(p.status);
   const t=ticketOf(p.ticket);
   if(state.status==='ready'){
    const saved=await journal.prepare(t);
    if(saved.status!=='prepared'){held=true;return out('journal_prepare_held')}
   }else if(!same(state.journal,t))return out('review_ticket_mismatch');
   const persisted=await journal.inspect();
   if(persisted.status!=='prepared'||persisted.quantity!==1||!same(persisted.journal,t)){held=true;return out('journal_prepare_unconfirmed')}
   active=t;flow=f;verified=false;
   return out('protective_copy_required',{ticket:p.ticket,copy:p.copy,fileName:p.fileName,summary:p.summary,browserDecoderUsed:p.browserDecoderUsed,recovered:state.status==='prepared',revision:1});
  }),
  verifyFile:(ticket,file)=>run(async()=>{
   if(held||!flow||!same(ticket,active))return out('review_held');
   verified=false;
   const s=await journal.inspect();
   if(s.status!=='prepared'||!same(s.journal,active))return out('journal_state_held');
   // Only read the expected synthetic file name; wrong selection never read.
   if(!(file instanceof File)||file.name!=='Meu_Inventario_antes_'+active.id+'.json')return out('protective_file_review');
   const v=await flow.verifyFile(ticket,file);
   if(v.status!=='manual_confirmation_required')return out(v.status);
   verified=true;
   return out('manual_confirmation_required',{backupBytesVerified:true,revision:1});
  }),
  confirm:(ticket,explicitConfirmation)=>run(async()=>{
   if(held||!flow||!verified||!same(ticket,active)||explicitConfirmation!==true)return out('review_held');
   const s=await journal.inspect();
   if(s.status!=='prepared'||!same(s.journal,active)){held=true;verified=false;return out('journal_state_held')}
   const r=await flow.confirm(ticket,true); // re-verifies selected file before journal.commit
   verified=false;held=true;
   if(r.status!=='fixture_restored_verified')return out(r.status);
   const persisted=await journal.inspect();
   if(persisted.status!=='confirmed'||persisted.quantity!==2||!same(persisted.journal,active))return out('receipt_unconfirmed');
   return out('fixture_restored_verified',{quantity:2,revision:3,journal:persisted.journal,backupBytesVerified:true,physicalPersistenceVerified:false});
  })
 });
}
