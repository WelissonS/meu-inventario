// Synthetic journal orchestration only. Never connect this to the installed inventory.
// fixtureStorage must provide readRaw() and atomic compareAndSwapRaw(expected,replacement).
// No automatic application, retries, deletion, or new journal after completion.
export function openFixtureRecoveryFlow(journal,fixtureStorage){
 let busy=false;
 const out=(status,extra={})=>({status,automaticReplay:false,allowAutomaticBackup:false,...extra});
 async function run(fn){
  if(busy)return out('flow_busy');
  busy=true;try{return await fn()}catch{return out('flow_unconfirmed')}finally{busy=false}
 }
 const matches=(r,review)=>r&&review&&r.id===review.id&&r.revision===review.revision&&r.candidateHash===review.candidateHash&&r.baseHash===review.baseHash;
 const inspect=async()=>journal.inspect(await fixtureStorage.readRaw());
 return Object.freeze({
  inspect:()=>run(inspect),
  stage:(candidateRaw,id,kind)=>run(async()=>{
   const current=await fixtureStorage.readRaw();
   return journal.prepare(current,candidateRaw,id,kind);
  }),
  confirm:review=>run(async()=>{
   const current=await fixtureStorage.readRaw(),state=await journal.inspect(current),r=state.record;
   if(state.status!=='draft_recovered_review'||!matches(r,review))return out('review_held');
   const u=await journal.transition(r,'mark_uncertain',current);
   if(u.status!=='journal_persisted'||u.persisted!==true||u.record?.phase!=='uncertain')return out('journal_not_confirmed');
   // No fixture write before the uncertain record commits. Adapter must compare atomically.
   let committed;
   try{committed=await fixtureStorage.compareAndSwapRaw(current,r.candidate)}
   catch{return out('fixture_write_unconfirmed',{fixtureWriteAttempted:true})}
   if(committed!==true)return out('fixture_write_unconfirmed',{fixtureWriteAttempted:true});
   let actual;
   try{actual=await fixtureStorage.readRaw()}catch{return out('fixture_readback_unconfirmed',{fixtureWriteAttempted:true})}
   if(actual!==r.candidate)return out('fixture_readback_unconfirmed',{fixtureWriteAttempted:true});
   try{
    const done=await journal.transition(u.record,'mark_confirmed',actual);
    if(done.status==='journal_persisted'&&done.persisted===true&&done.record?.phase==='confirmed')return out('confirmed',{fixtureWriteAttempted:true,record:done.record});
   }catch{}
   return out('journal_confirmation_pending',{fixtureWriteAttempted:true});
  }),
  acknowledgePresent:review=>run(async()=>{
   const current=await fixtureStorage.readRaw(),state=await journal.inspect(current),r=state.record;
   if(state.status!=='candidate_present_review'||r?.phase!=='uncertain'||!matches(r,review))return out('review_held');
   const done=await journal.transition(r,'mark_confirmed',current);
   return done.status==='journal_persisted'&&done.persisted===true&&done.record?.phase==='confirmed'?out('confirmed_existing',{fixtureWriteAttempted:false,record:done.record}):out('journal_confirmation_pending',{fixtureWriteAttempted:false});
  })
 });
}
