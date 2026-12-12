// Pure read-only incremental synchronization contract. No HTTP, D1 writes, or release.
// Protocol 2 requires a SHA-256 commitment to the already accepted prefix.
const HEX=/^[0-9a-f]{64}$/;
const exact=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const cursor=n=>Number.isSafeInteger(n)&&n>=0&&n<=64&&n%2===0;
const hashOk=x=>typeof x==='string'&&HEX.test(x);
const fail=code=>{throw Error(code)};
const clone=x=>JSON.parse(JSON.stringify(x));
const canonicalEntry=c=>({seq:c.seq,entity_type:c.entity_type,entity_version:c.entity_version,action:c.action,changed_at:c.changed_at,event_type:c.event_type});
function canonicalEntries(entries){
 if(!Array.isArray(entries)||!cursor(entries.length))fail('invalid_history');
 return entries.map((c,i)=>{
  if(!exact(c,['seq','entity_type','entity_version','action','changed_at','event_type'])||c.seq!==i+1||c.action!=='upsert'||typeof c.changed_at!=='string'||!Number.isFinite(Date.parse(c.changed_at))||new Date(c.changed_at).toISOString()!==c.changed_at)fail('invalid_change');
  if(i%2===0){if(c.entity_type!=='units'||c.entity_version!==i/2+2||c.event_type!==null)fail('invalid_unit_change')}
  else if(c.entity_type!=='unit_events'||c.entity_version!==1||c.event_type!==((i-1)/2%2===0?'transfer':'return')||c.changed_at!==entries[i-1].changed_at)fail('invalid_event_change');
  return canonicalEntry(c);
 });
}
function canonicalSummary(s){
 if(!exact(s,['unit','receipts','events','changes','head'])||!exact(s.unit,['state','version'])||!cursor(s.head)||s.changes!==s.head||s.receipts!==s.head/2||s.events!==s.receipts||s.unit.version!==s.events+1||s.unit.state!==(s.events%2===0?'stock':'in_use'))fail('invalid_summary');
 return {unit:{state:s.unit.state,version:s.unit.version},receipts:s.receipts,events:s.events,changes:s.changes,head:s.head};
}
export async function sha256(value){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function buildReadOnlyPage(snapshot,request){
 if(!exact(snapshot,['summary','entries']))fail('invalid_snapshot');
 const summary=canonicalSummary(snapshot.summary),entries=canonicalEntries(snapshot.entries);
 if(entries.length!==summary.head)fail('invalid_snapshot');
 if(!exact(request,['after','head','prefixSha256'])||!cursor(request.after)||!(request.head===null||cursor(request.head))||!hashOk(request.prefixSha256))fail('invalid_request');
 if(request.after>summary.head)fail('stale_server');
 if(request.head!==null&&request.head!==summary.head)fail('snapshot_changed');
 const prefixSha256=await sha256(entries.slice(0,request.after));
 if(prefixSha256!==request.prefixSha256)fail('history_conflict');
 const nextCursor=Math.min(request.after+4,summary.head),page=entries.slice(request.after,nextCursor);
 return {ok:true,protocol:2,testOnly:true,readOnly:true,productionConnected:false,r2Connected:false,inventoryWritesEnabled:false,fullSyncEnabled:false,summary,cursor:request.after,nextCursor,hasMore:nextCursor<summary.head,prefixSha256,nextPrefixSha256:await sha256(entries.slice(0,nextCursor)),snapshotSha256:await sha256({summary,entries}),page};
}
// Existing entries are immutable inputs; caller commits only the completed result.
export async function acceptReadOnlyPage(existing,request,response,expectedSnapshotSha256=null){
 const prefix=canonicalEntries(existing);
 if(!exact(request,['after','head','prefixSha256'])||request.after!==prefix.length||!cursor(request.after)||!(request.head===null||cursor(request.head))||await sha256(prefix)!==request.prefixSha256)fail('invalid_local_prefix');
 if(!exact(response,['ok','protocol','testOnly','readOnly','productionConnected','r2Connected','inventoryWritesEnabled','fullSyncEnabled','summary','cursor','nextCursor','hasMore','prefixSha256','nextPrefixSha256','snapshotSha256','page'])||response.ok!==true||response.protocol!==2||response.testOnly!==true||response.readOnly!==true||response.productionConnected!==false||response.r2Connected!==false||response.inventoryWritesEnabled!==false||response.fullSyncEnabled!==false)fail('invalid_envelope');
 const summary=canonicalSummary(response.summary);
 if((request.head!==null&&summary.head!==request.head)||response.cursor!==request.after||response.prefixSha256!==request.prefixSha256||!hashOk(response.nextPrefixSha256)||!hashOk(response.snapshotSha256)||(expectedSnapshotSha256!==null&&response.snapshotSha256!==expectedSnapshotSha256))fail('snapshot_changed');
 if(!Array.isArray(response.page)||response.page.length>4||!cursor(response.nextCursor)||response.nextCursor!==request.after+response.page.length||response.nextCursor>summary.head||response.hasMore!==(response.nextCursor<summary.head)||(response.hasMore&&response.nextCursor===request.after))fail('invalid_page');
 const entries=canonicalEntries([...prefix,...response.page]);
 if(await sha256(entries)!==response.nextPrefixSha256)fail('history_conflict');
 if(!response.hasMore&&await sha256({summary,entries})!==response.snapshotSha256)fail('snapshot_digest_mismatch');
 return {complete:!response.hasMore,snapshotSha256:response.snapshotSha256,summary:clone(summary),entries:clone(entries),nextRequest:{after:response.nextCursor,head:summary.head,prefixSha256:response.nextPrefixSha256}};
}
