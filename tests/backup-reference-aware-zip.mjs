// Separate review-only derivative of backup-zip-content-preview.mjs 5c2ca86ce865b5dcd6b197f46c0a0c1c1621b53d.
// Development-only semantic preview of the native split ZIP format.
// Never imports credentials, writes storage, decodes images, or fetches URLs.
// Preview returns aggregate counts; explicit reconstruction returns a private in-memory candidate.
// Unsupported content requires review.
import {inspectNativeBackupZip} from './backup-zip-preflight.mjs';
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
import {classifyBackupPhotoReference} from './backup-photo-reference-policy.mjs';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const owns=(o,k)=>Object.hasOwn(o,k);
const badContent=code=>{throw Error(code)};
const dangerous=new Set(['__proto__','prototype','constructor']);
// Check decoded property names before JSON.parse can silently discard duplicates.
function rejectDuplicateKeys(raw){
 let p=0;
 const ws=()=>{while(p<raw.length&&/[ \t\r\n]/.test(raw[p]))p++};
 function string(){
  const start=p;if(raw[p++]!=='"')badContent('backup_json_invalid');
  while(p<raw.length){
   const c=raw[p++];
   if(c==='"')return JSON.parse(raw.slice(start,p));
   if(c==='\\'){if(p>=raw.length)badContent('backup_json_invalid');p++}
  }
  badContent('backup_json_invalid');
 }
 function value(depth){
  if(depth>64)badContent('backup_json_depth_review');ws();
  if(raw[p]==='{'){
   p++;ws();const keys=new Set();if(raw[p]==='}'){p++;return}
   while(true){
    ws();const k=string();
    if(keys.has(k))badContent('backup_duplicate_json_key');
    if(dangerous.has(k))badContent('backup_unsafe_key');
    keys.add(k);ws();if(raw[p++]!==':')badContent('backup_json_invalid');
    value(depth+1);ws();const c=raw[p++];if(c==='}')return;if(c!==',')badContent('backup_json_invalid');
   }
  }
  if(raw[p]==='['){
   p++;ws();if(raw[p]===']'){p++;return}
   while(true){value(depth+1);ws();const c=raw[p++];if(c===']')return;if(c!==',')badContent('backup_json_invalid')}
  }
  if(raw[p]==='"'){string();return}
  const start=p;while(p<raw.length&&!/[ \t\r\n,\]}]/.test(raw[p]))p++;
  if(p===start)badContent('backup_json_invalid');
  const primitive=JSON.parse(raw.slice(start,p));
  if(typeof primitive==='number'&&(!Number.isFinite(primitive)||(Number.isInteger(primitive)&&!Number.isSafeInteger(primitive))))badContent('backup_number_review');
 }
 value(0);ws();if(p!==raw.length)badContent('backup_json_invalid');
}
function parseEntry(bytes){
 try{
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  rejectDuplicateKeys(raw);
  return JSON.parse(raw);
 }catch(e){if(typeof e.message==='string'&&e.message.startsWith('backup_'))throw e;badContent('backup_json_invalid')}
}
function photoSignature(bytes,path){
 const ext=path.split('.').pop().toLowerCase();
 const prefix=(...p)=>p.every((x,i)=>bytes[i]===x);
 const ascii=(start,end)=>String.fromCharCode(...bytes.subarray(start,end));
 if(ext==='png')return bytes.length>=24&&prefix(137,80,78,71,13,10,26,10)&&ascii(12,16)==='IHDR';
 if(ext==='jpg'||ext==='jpeg')return bytes.length>=4&&prefix(255,216,255)&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
 if(ext==='gif')return bytes.length>=13&&['GIF87a','GIF89a'].includes(ascii(0,6));
 if(ext==='webp')return bytes.length>=16&&ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP'&&new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true)+8===bytes.length;
 return false;
}
async function inspectNativeContent(input){
 const zip=await inspectNativeBackupZip(input),m=zip.entries,names=[...m.keys()];
 const roots=names.filter(n=>n==='produtos.json'||n.endsWith('/produtos.json'));
 if(roots.length!==1)badContent('backup_product_root_review');
 const root=roots[0].slice(0,-'produtos.json'.length);
 if(root&&root.slice(0,-1).includes('/'))badContent('backup_root_review');
 const required=['LEIA-ME.txt','produtos.json','historico.json','configuracoes.json'];
 if(required.some(n=>!m.has(root+n)))badContent('backup_required_file_missing');
 const photoPath=/^fotos\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jpg|jpeg|png|gif|webp)$/i;
 const relative=names.map(n=>{if(!n.startsWith(root))badContent('backup_multiple_roots');return n.slice(root.length)});
 if(relative.some(n=>!required.includes(n)&&n!=='tokens.json'&&!photoPath.test(n)))badContent('backup_unrecognized_entry');
 const read=n=>parseEntry(m.get(root+n));
 const pr=read('produtos.json'),hi=read('historico.json'),cf=read('configuracoes.json');
 if(!obj(pr)||pr.app!=='Meu Inventário'||pr.formato!=='backup-zip'||pr.schemaVersion!==1||typeof pr.versao!=='string'||!Array.isArray(pr.items))badContent('backup_products_review');
 if(!obj(hi)||hi.schemaVersion!==1||!obj(hi.items))badContent('backup_history_review');
 if(!obj(cf)||cf.schemaVersion!==1||!obj(cf.settings)||!Array.isArray(cf.generalNotes)||!Array.isArray(cf.shopping)||!obj(cf.extra))badContent('backup_settings_review');
 const reserved=['schemaVersion','items','settings','generalNotes','shopping'];
 if(reserved.some(k=>owns(cf.extra,k)))badContent('backup_extra_conflict');
 const validated=inspectLegacyStartup({getItem(){return JSON.stringify({schemaVersion:1,items:pr.items,settings:cf.settings,generalNotes:cf.generalNotes,shopping:cf.shopping,...cf.extra})}});
 if(validated.status!=='loaded')badContent('backup_item_validation');
 const ids=new Set(pr.items.map(i=>i.id)),products=new Set(),photos=new Set(),counts={active:0,archived:0,history:0,consumption:0};
 if(Object.keys(hi.items).length!==ids.size||[...ids].some(id=>!owns(hi.items,id)))badContent('backup_history_membership');
 for(const item of pr.items){
  products.add(item.productId);
  const field=['Finalizado','Doado','Descartado'].includes(item.status)?'archived':'active';
  counts[field]+=item.quantity;
  if(!Number.isSafeInteger(counts[field]))badContent('backup_quantity_overflow');
  const h=hi.items[item.id];
  if(!obj(h)||Object.keys(h).some(k=>!['history','consumption'].includes(k))||owns(item,'history')||owns(item,'consumption'))badContent('backup_history_conflict');
  for(const k of ['history','consumption'])if(owns(h,k)){
   if(!Array.isArray(h[k])||h[k].some(e=>!obj(e)))badContent('backup_history_entry_review');
   counts[k]+=h[k].length;
  }
  if(item.image!==undefined&&item.image!==null&&item.image!==''){
   if(typeof item.image!=='string')badContent('backup_image_reference_review');
   if(!photoPath.test(item.image)){
    if(classifyBackupPhotoReference(item.image)==='external_https_inert')continue;
    badContent('backup_image_reference_review');
   }
   if(!m.has(root+item.image))badContent('backup_photo_missing');
   photos.add(item.image);
  }
 }
 const actualPhotos=relative.filter(n=>photoPath.test(n));
 if(actualPhotos.length!==photos.size||actualPhotos.some(n=>!photos.has(n)))badContent('backup_unreferenced_photo');
 for(const n of actualPhotos)if(!photoSignature(m.get(root+n),n))badContent('backup_photo_signature_review');
 const hasTokens=m.has(root+'tokens.json');
 // Deliberately do not parse or return tokens; CRC was checked by the ZIP reader.
 const preview={status:'content_preview_verified',summary:{groups:pr.items.length,products:products.size,activeUnits:counts.active,archivedUnits:counts.archived,historyEntries:counts.history,consumptionEntries:counts.consumption,photos:photos.size,customRootFields:Object.keys(cf.extra).length,credentialFilePresent:hasTokens},credentialContentsValidated:false,photoDecodeVerified:false,restorationAuthorized:false,storageChanged:false};
 return {preview,pr,hi,cf,photoBytes:new Map(actualPhotos.map(n=>[n,m.get(root+n)]))};
}

const CANDIDATE_LIMIT=8*1024*1024;
function dataUrl(path,bytes){
 const ext=path.split('.').pop().toLowerCase(),mime=ext==='jpg'||ext==='jpeg'?'image/jpeg':'image/'+ext;
 // Chunk size divisible by three so concatenated base64 has padding only at the end.
 let encoded='';for(let i=0;i<bytes.length;i+=12288)encoded+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)));
 return 'data:'+mime+';base64,'+encoded;
}
// Produces an in-memory candidate only. No actual restore, credential import or photo decode.
export async function reconstructReferenceAwareZipForReview(input){
 const {preview,pr,hi,cf,photoBytes}=await inspectNativeContent(input);
 let estimated=0;
 for(const i of pr.items)if(photoBytes.has(i.image)){
  estimated+=4*Math.ceil(photoBytes.get(i.image).length/3)+64;
  if(estimated>CANDIDATE_LIMIT)badContent('backup_candidate_size_review');
 }
 const photoUrls=new Map([...photoBytes].map(([n,b])=>[n,dataUrl(n,b)]));
 const items=pr.items.map(i=>{
  const item={...i},h=hi.items[i.id];
  if(owns(h,'history'))item.history=h.history;
  if(owns(h,'consumption'))item.consumption=h.consumption;
  if(photoUrls.has(i.image))item.image=photoUrls.get(i.image);
  return item;
 });
 const data={schemaVersion:1,items,generalNotes:cf.generalNotes,shopping:cf.shopping,settings:cf.settings,...cf.extra};
 const candidateJson=JSON.stringify(data),bytes=new TextEncoder().encode(candidateJson);
 if(bytes.length>CANDIDATE_LIMIT)badContent('backup_candidate_size_review');
 if(inspectLegacyStartup({getItem(){return candidateJson}}).status!=='loaded')badContent('backup_reconstructed_candidate_review');
 const candidateSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return {...preview,status:'reference_aware_zip_review_only',reviewJson:candidateJson,reviewSha256:candidateSha256,reviewBytes:bytes.length,credentialsIncluded:false,photoDecodeVerified:false,restorationAuthorized:false,storageChanged:false};
}
