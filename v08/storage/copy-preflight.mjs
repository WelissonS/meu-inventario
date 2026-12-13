// Preflight for explicit local trial migration. Does not modify WebView storage,
// enable SQLite as primary, contact Google, or import an official backup.
export async function prepareLocalCopy({readRaw, checkCurrent, prepare, inspect, digest}) {
 const held=()=>{if(checkCurrent()?.status!=='current_matches')throw Error('local_copy_source_changed')};
 held();
 const raw=readRaw();
 if(typeof raw!=='string'||raw.length===0)throw Error('local_copy_source_missing');
 const parsed=JSON.parse(raw);
 if(parsed?.schemaVersion!==1||!Array.isArray(parsed.items))throw Error('local_copy_invalid');
 const bytes=new TextEncoder().encode(raw);
 if(bytes.length>32*1024*1024)throw Error('local_copy_too_large');
 const sha256=await digest(bytes);
 if(!/^[a-f0-9]{64}$/.test(sha256))throw Error('local_copy_hash_invalid');
 const stillCurrent=()=>{held();if(readRaw()!==raw)throw Error('local_copy_source_changed')};
 const verified=r=>r?.ok===true&&r.copyExists===true&&r.primaryStorage==='webview'&&
  r.inventoryWritesEnabled===false&&Number.isSafeInteger(r.revision)&&r.revision===1&&
  r.sha256===sha256&&r.bytes===bytes.length&&r.itemCount===parsed.items.length;
 stillCurrent();
 const before=await inspect();
 stillCurrent();
 if(before?.ok!==true||before.primaryStorage!=='webview'||before.inventoryWritesEnabled!==false)
  throw Error('local_copy_inspection_failed');
 if(before.copyExists===true){
  if(!verified(before))throw Error('local_copy_conflict');
 }else if(before.copyExists===false){
  const result=await prepare({raw});
  if(result?.copyVerified!==true||!verified(result))throw Error('local_copy_unconfirmed');
 }else throw Error('local_copy_inspection_failed');
 stillCurrent();
 const after=await inspect();
 stillCurrent();
 if(!verified(after))throw Error('local_copy_unconfirmed');
 return Object.freeze({copyVerified:true,revision:after.revision,sha256,bytes:bytes.length,itemCount:parsed.items.length,primaryStorage:'webview'});
}
