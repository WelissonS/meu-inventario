// Development-only unified conservative backup admission, derived from legacy preview cf06232c80b39159a9e6be0798400ab0e80ddec3.
// Explicit layout only. Existing validated modules remain unchanged.
// Exact original UTF-8 JSON retained. No default insertion, hydration, network or migration.
import {inspectNativeBackupZip} from './backup-zip-preflight.mjs';
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
import {checkConservativeCandidatePhotos} from './backup-photo-variant-policy.mjs';
import {reconstructNativeBackupCandidate} from './backup-zip-content-preview.mjs';
const LIMIT=8*1024*1024;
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

const credentialKeys=new Set(['tokens','credentials','apikey','api_key','si5','cosmos','googlecx','ocr','ocrspace','access_token','refresh_token','password','secret']);
function checkCredentialFields(value){
 if(!value||typeof value!=='object')return;
 for(const [key,child] of Object.entries(value)){
  if(credentialKeys.has(key.toLowerCase()))badContent('backup_credential_field_review');
  checkCredentialFields(child);
 }
}
export async function inspectConservativeBackup(input,{format,decode=globalThis.createImageBitmap}={}){
 if(!(input instanceof Uint8Array))badContent('backup_input_required');
 let bytes,layout,split=null;
 if(format==='json'){
  if(input.length===0||input.length>LIMIT)badContent('backup_candidate_size_review');
  bytes=input.slice();layout='legacy_json';
 }else if(format==='single-json-zip'){
  const zip=await inspectNativeBackupZip(input);
  const names=[...zip.entries.keys()];
  // Only native ZIP dialect containing exactly one unambiguous JSON export.
  // Generic ZIP, split ZIP and additional entries need their own review path.
  if(names.length!==1||! /^(?:[^/]+\/)?inventario-backup-\d{4}-\d{2}-\d{2}\.json$/i.test(names[0]))badContent('backup_legacy_zip_layout_review');
  bytes=zip.entries.get(names[0]);layout='legacy_single_json_zip';
 }else if(format==='split-zip'){
  split=await reconstructNativeBackupCandidate(input);
  if(split.status!=='candidate_prepared_in_memory'||split.storageChanged!==false||split.credentialsIncluded!==false)badContent('backup_reconstructed_candidate_review');
  bytes=new TextEncoder().encode(split.candidateJson);layout='native_split_zip';
 }else badContent('backup_format_review');
 if(!bytes.length||bytes.length>LIMIT)badContent('backup_candidate_size_review');
 let raw,data;
 try{
  raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
  rejectDuplicateKeys(raw);
  data=JSON.parse(raw);
 }catch(e){if(e?.message?.startsWith('backup_'))throw e;badContent('backup_json_invalid')}
 if(!data||typeof data!=='object'||Array.isArray(data))badContent('backup_legacy_structure_review');
 checkCredentialFields(data);
 const validated=inspectLegacyStartup({getItem(){return raw}});
 if(validated.status!=='loaded')badContent('backup_legacy_structure_review');
 let activeUnits=0,archivedUnits=0;const products=new Set();
 for(const item of data.items){
  products.add(item.productId);
  if(['Finalizado','Doado','Descartado'].includes(item.status))archivedUnits+=item.quantity;else activeUnits+=item.quantity;
  if(!Number.isSafeInteger(activeUnits)||!Number.isSafeInteger(archivedUnits))badContent('backup_quantity_overflow');
  for(const k of ['history','consumption'])if(Object.hasOwn(item,k)&&(!Array.isArray(item[k])||item[k].some(x=>!x||typeof x!=='object'||Array.isArray(x))))badContent('backup_history_entry_review');
 }
 const photos=await checkConservativeCandidatePhotos(raw,{decode});
 if(photos.status!=='photo_checks_passed')badContent('backup_photo_review');
 const candidateSha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(split&&split.candidateSha256!==candidateSha256)badContent('backup_candidate_hash_review');
 return {status:'conservative_candidate_prepared_in_memory',layout,candidateJson:raw,candidateSha256,candidateBytes:bytes.length,summary:{...(split?.summary??{}),groups:data.items.length,products:products.size,activeUnits,archivedUnits,photos:photos.uniquePhotos},credentialFilePresent:split?.summary.credentialFilePresent===true,credentialFieldScreened:true,credentialsImported:false,photoDecodeVerified:photos.browserDecoderUsed,variantPolicy:photos.variantPolicy,sourceImagesRewritten:false,restorationAuthorized:false,storageChanged:false};
}
