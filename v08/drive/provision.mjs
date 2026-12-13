import {createDriveDiscovery,DRIVE_FILE_SCOPE} from './discovery.mjs';
const MIME='application/vnd.google-apps.folder',MARK='meu-inventario-v08';
const roles={root:'Meu Inventário',info:'Informações',sync:'Sincronização',images:'Imagens',backups:'Backups',assistant:'Assistente'};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
const fields='id,name,mimeType,trashed,ownedByMe,parents,appProperties';
const safeScopes=new Set(['openid','email','profile','https://www.googleapis.com/auth/userinfo.email','https://www.googleapis.com/auth/userinfo.profile',DRIVE_FILE_SCOPE]);
const valid=(x,role,fileId,parent)=>x?.id===fileId&&x.mimeType===MIME&&x.trashed===false&&x.ownedByMe===true&&x.appProperties?.inventoryApp===MARK&&x.appProperties?.inventoryRole===role&&(!parent||x.parents?.includes(parent));
// Native prerequisites: requestJson must bind the correct account on EVERY request,
// whitelist the exact Drive routes and validate payloads; journal must be durable,
// account-scoped and protected by a local exclusive lock. No credentials in JS.
export function createDriveProvisioner({nativeSession,requestJson,journal,withAccountLock}){
 const discover=createDriveDiscovery({nativeSession,requestJson}).discover;
 if(typeof journal?.read!=='function'||typeof journal?.write!=='function'||typeof journal?.clear!=='function'||typeof withAccountLock!=='function')throw Error('durable_native_journal_required');
 async function guard(subject){
  const s=await nativeSession();
  if(!id(subject)||s?.configured!==true||s.subject!==subject||s.accountMatched!==true||!Array.isArray(s.scopes)||!s.scopes.includes(DRIVE_FILE_SCOPE)||s.scopes.some(x=>!safeScopes.has(x)))throw Error('drive_authorization_required');
 }
 async function call(subject,req){await guard(subject);const r=await requestJson({expectedSubject:subject,...req});await guard(subject);return r}
 async function get(subject,fileId){try{return await call(subject,{method:'GET',path:'/drive/v3/files/'+fileId,query:{fields}})}catch(e){if(e?.status===404)return null;throw e}}
 async function save(subject,p){await guard(subject);await journal.write(subject,p);const r=await journal.read(subject);if(JSON.stringify(r)!==JSON.stringify(p))throw Error('journal_not_confirmed')}
 async function provision(subject,{confirmed=false,firstDevice=false}={}){
  if(confirmed!==true)throw Error('explicit_confirmation_required');
  await guard(subject);
  return withAccountLock(subject,async()=>{
   await guard(subject);
   let pending=await journal.read(subject);
   let found=await discover(subject);
   if(['root_conflict','child_conflict'].includes(found.status))return {status:found.status,ready:false};
   if(!pending&&found.status==='not_found'&&firstDevice!==true)return {status:'first_device_confirmation_required',ready:false};
   if(!pending&&found.status==='found')return {...found,ready:true};
   if(!pending){
    const missing=found.status==='not_found'?Object.keys(roles):Object.keys(found.folders).filter(k=>!found.folders[k].id);
    const generated=await call(subject,{method:'GET',path:'/drive/v3/files/generateIds',query:{count:missing.length,space:'drive',type:'files'}});
    if(!Array.isArray(generated?.ids)||generated.ids.length!==missing.length||new Set(generated.ids).size!==missing.length||generated.ids.some(x=>!id(x)))throw Error('drive_ids_unconfirmed');
    pending={version:1,subject,rootId:found.rootId??generated.ids[missing.indexOf('root')],entries:missing.map((role,i)=>({role,id:generated.ids[i]}))};
    await save(subject,pending);
   }
   if(pending.version!==1||pending.subject!==subject||!id(pending.rootId)||!Array.isArray(pending.entries)||pending.entries.length<1||pending.entries.length>6||pending.entries.some(x=>!Object.hasOwn(roles,x.role)||!id(x.id)||(x.role==='root'&&x.id!==pending.rootId))||new Set(pending.entries.map(x=>x.id)).size!==pending.entries.length||new Set(pending.entries.map(x=>x.role)).size!==pending.entries.length)throw Error('journal_invalid');
   if(found.rootId&&found.rootId!==pending.rootId)return {status:'root_conflict',ready:false};
   const plannedRoot=pending.entries.find(x=>x.role==='root');
   if(!found.rootId&&!plannedRoot)return {status:'root_missing_review',ready:false};
   // Root first; don't create another ID following timeout. Resume the same journal.
   for(const entry of [...pending.entries].sort((a,b)=>a.role==='root'?-1:b.role==='root'?1:0)){
    const parent=entry.role==='root'?null:pending.rootId;
    found=await discover(subject);
    if(['root_conflict','child_conflict'].includes(found.status)||found.rootId&&found.rootId!==pending.rootId)return {status:'folder_conflict',ready:false};
    const existing=entry.role==='root'?found.rootId:found.folders?.[entry.role]?.id;
    if(existing&&existing!==entry.id)return {status:'folder_conflict',ready:false};
    if(parent&&!valid(await get(subject,parent),'root',parent,null))return {status:'root_unconfirmed',ready:false};
    let current=await get(subject,entry.id);
    if(!current){
     try{await call(subject,{method:'POST',path:'/drive/v3/files',query:{fields},body:{id:entry.id,name:roles[entry.role],mimeType:MIME,appProperties:{inventoryApp:MARK,inventoryRole:entry.role},...(parent?{parents:[parent]}:{})}})}
     catch(e){if(e?.status!==409)throw e}
     current=await get(subject,entry.id);
    }
    if(!valid(current,entry.role,entry.id,parent))return {status:'folder_unconfirmed',ready:false};
   }
   found=await discover(subject);
   if(found.status!=='found'||found.rootId!==pending.rootId||pending.entries.some(e=>(e.role==='root'?found.rootId:found.folders[e.role]?.id)!==e.id))return {status:'verification_pending',ready:false};
   await guard(subject);await journal.clear(subject);
   return {...found,ready:true,created:true};
  });
 }
 return Object.freeze({provision});
}
