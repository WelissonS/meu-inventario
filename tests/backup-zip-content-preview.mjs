// Development-only semantic preview of the native split ZIP format.
// Never imports credentials, writes storage, decodes images, or fetches URLs.
// Only aggregate counts are returned. Unsupported content requires review.
import {inspectNativeBackupZip} from './backup-zip-preflight.mjs';
import {inspectLegacyStartup} from './local-startup-preflight.mjs';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const owns=(o,k)=>Object.hasOwn(o,k);
const badContent=code=>{throw Error(code)};
const dangerous=new Set(['__proto__','prototype','constructor']);
function parseEntry(bytes){
 try{
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes),(key,value)=>{
   if(dangerous.has(key))badContent('backup_unsafe_key');
   return value;
  });
 }catch(e){if(e.message==='backup_unsafe_key')throw e;badContent('backup_json_invalid')}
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
export async function previewNativeBackupZip(input){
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
   if(typeof item.image!=='string'||!photoPath.test(item.image))badContent('backup_image_reference_review');
   if(!m.has(root+item.image))badContent('backup_photo_missing');
   photos.add(item.image);
  }
 }
 const actualPhotos=relative.filter(n=>photoPath.test(n));
 if(actualPhotos.length!==photos.size||actualPhotos.some(n=>!photos.has(n)))badContent('backup_unreferenced_photo');
 for(const n of actualPhotos)if(!photoSignature(m.get(root+n),n))badContent('backup_photo_signature_review');
 const hasTokens=m.has(root+'tokens.json');
 // Deliberately do not parse or return tokens; CRC was checked by the ZIP reader.
 return {status:'content_preview_verified',summary:{groups:pr.items.length,products:products.size,activeUnits:counts.active,archivedUnits:counts.archived,historyEntries:counts.history,consumptionEntries:counts.consumption,photos:photos.size,customRootFields:Object.keys(cf.extra).length,credentialFilePresent:hasTokens},credentialContentsValidated:false,photoDecodeVerified:false,restorationAuthorized:false,storageChanged:false};
}
