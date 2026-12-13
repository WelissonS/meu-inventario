// Async SQLite save gate for the trial APK. No WebView or cloud writes.
// The transport must return only AFTER its SQLite transaction has committed.
export async function openSqliteGate({read,commit,digest,validate}) {
 if([read,commit,digest,validate].some(f=>typeof f!=='function'))throw Error('sqlite_adapter_missing');
 const max=32*1024*1024;
 let held=null,busy=false,current;
 const verify=async (r,expectedRaw=null)=>{
  if(r?.ok!==true||typeof r.raw!=='string'||!Number.isSafeInteger(r.revision)||r.revision<1||
     !/^[a-f0-9]{64}$/.test(r.sha256))throw Error('sqlite_snapshot_invalid');
  const bytes=new TextEncoder().encode(r.raw);
  if(!bytes.length||bytes.length>max||r.bytes!==bytes.length||await digest(bytes)!==r.sha256)
   throw Error('sqlite_integrity_failed');
  const data=JSON.parse(r.raw);
  if(!validate(data)||!Array.isArray(data.items)||r.itemCount!==data.items.length)
   throw Error('sqlite_snapshot_invalid');
  if(expectedRaw!==null&&r.raw!==expectedRaw)throw Error('sqlite_readback_mismatch');
  return {raw:r.raw,revision:r.revision,sha256:r.sha256,data};
 };
 current=await verify(await read());
 const status=()=>held?'held':busy?'pending':'current_matches';
 const fail=(reason)=>{held=reason;return {saved:false,status:'held',reason}};
 return Object.freeze({
  startup:Object.freeze({status:'loaded',data:JSON.parse(current.raw)}),
  checkCurrent:()=>({status:status(),reason:held}),
  getConfirmedRaw:()=>current.raw,
  async commit(candidate){
   if(held)return {saved:false,status:'held',reason:held};
   if(busy)return {saved:false,status:'busy'};
   busy=true;
   try{
    const raw=JSON.stringify(candidate);
    if(typeof raw!=='string'||!validate(JSON.parse(raw)))return {saved:false,status:'invalid_candidate'};
    const bytes=new TextEncoder().encode(raw);
    if(!bytes.length||bytes.length>max)return {saved:false,status:'invalid_candidate'};
    if(raw===current.raw)return {saved:true,status:'unchanged',revision:current.revision};
    const before=current;
    const response=await commit({raw,expectedRevision:before.revision,expectedHash:before.sha256});
    const saved=await verify(response,raw);
    if(saved.revision!==before.revision+1)throw Error('sqlite_revision_mismatch');
    // Second read verifies durable data, not merely an echoed request.
    const after=await verify(await read(),raw);
    if(after.revision!==saved.revision||after.sha256!==saved.sha256)throw Error('sqlite_readback_mismatch');
    current=after;
    return {saved:true,status:'saved',revision:current.revision,allowAutomaticBackup:true};
   }catch(e){return fail('sqlite_save_unconfirmed')}
   finally{busy=false;}
  }
 });
}
