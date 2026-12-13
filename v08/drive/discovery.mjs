// Google Drive v3 folder discovery. No native credentials, write calls, or global name search.
export const DRIVE_FILE_SCOPE='https://www.googleapis.com/auth/drive.file';
const FOLDER='application/vnd.google-apps.folder';
const MARK='meu-inventario-v08';
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
const validSubject=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
const fields='nextPageToken,incompleteSearch,files(id,name,mimeType,trashed,parents,appProperties,ownedByMe)';
const names=Object.freeze({info:'Informações',sync:'Sincronização',images:'Imagens',backups:'Backups',assistant:'Assistente'});
function validFolder(x,kind,parent){
 return x&&safeId(x.id)&&x.mimeType===FOLDER&&x.trashed===false&&x.ownedByMe===true&&x.appProperties?.inventoryApp===MARK&&x.appProperties?.inventoryRole===kind&&(parent===undefined||Array.isArray(x.parents)&&x.parents.includes(parent));
}
export function createDriveDiscovery({nativeSession,requestJson}){
 if(typeof nativeSession!=='function'||typeof requestJson!=='function')throw Error('native_adapter_required');
 async function session(expectedSubject){
  const s=await nativeSession();
  if(!s||s.configured!==true||!validSubject(expectedSubject)||s.subject!==expectedSubject||s.accountMatched!==true||!Array.isArray(s.scopes)||!s.scopes.includes(DRIVE_FILE_SCOPE)||s.scopes.some(x=>!['openid','email','profile','https://www.googleapis.com/auth/userinfo.email','https://www.googleapis.com/auth/userinfo.profile',DRIVE_FILE_SCOPE].includes(x)))throw Error('drive_authorization_required');
 }
 async function list(expectedSubject,q){
  const rows=[],ids=new Set(),tokens=new Set();let pageToken;
  for(let page=0;page<20;page++){
   await session(expectedSubject);
   // Native transport MUST verify expectedSubject again immediately before performing this GET, enforce Drive host/endpoint, attach its own token, and never expose it to JS.
   const r=await requestJson({expectedSubject,method:'GET',path:'/drive/v3/files',query:{q,spaces:'drive',corpora:'user',pageSize:100,fields,...(pageToken?{pageToken}:{})}});
   await session(expectedSubject);
   if(!r||r.incompleteSearch===true||!Array.isArray(r.files)||r.files.length>100)throw Error('drive_listing_unconfirmed');
   for(const x of r.files){if(!safeId(x?.id)||ids.has(x.id))throw Error('drive_listing_conflict');ids.add(x.id);rows.push(x);}
   if(!r.nextPageToken)return rows;
   if(typeof r.nextPageToken!=='string'||r.nextPageToken.length>4096||tokens.has(r.nextPageToken))throw Error('drive_page_unconfirmed');
   pageToken=r.nextPageToken;tokens.add(pageToken);
  }
  throw Error('drive_listing_limit');
 }
 const filter=role=>"trashed = false and mimeType = '"+FOLDER+"' and appProperties has { key='inventoryApp' and value='"+MARK+"' } and appProperties has { key='inventoryRole' and value='"+role+"' }";
 async function discover(expectedSubject){
  const rows=await list(expectedSubject,filter('root'));
  if(rows.some(x=>!validFolder(x,'root')))throw Error('drive_root_invalid');
  if(rows.length===0)return {status:'not_found',creationRequired:true,created:false};
  if(rows.length!==1)return {status:'root_conflict',created:false};
  const root=rows[0],folders={};
  for(const kind of Object.keys(names)){
   const candidates=await list(expectedSubject,filter(kind)+" and '"+root.id+"' in parents");
   if(candidates.some(x=>!validFolder(x,kind,root.id)))throw Error('drive_child_invalid');
   if(candidates.length>1)return {status:'child_conflict',role:kind,created:false};
   folders[kind]={label:names[kind],id:candidates[0]?.id??null};
  }
  await session(expectedSubject);
  return {status:Object.values(folders).every(x=>x.id)?'found':'incomplete',rootId:root.id,folders,created:false};
 }
 return Object.freeze({discover});
}
