import {classifyBackupPhotoReference} from './backup-photo-reference-policy.mjs';
import {inspectBackupPhotoReferences} from './backup-photo-reference-review.mjs';
import {sampleUrl} from './backup-photo-format-samples.mjs';
import {variantUrl} from './backup-photo-variant-samples.mjs';
const CRC06=(()=>{let t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc06(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC06[(c^u[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function deflate06(u){if(!('CompressionStream' in globalThis))return null;try{let s=new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}catch(e){return null}}
async function inflate06(u){let s=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function zip06(files){
  const enc=new TextEncoder(),parts=[],cd=[];let off=0;
  for(const f of files){
    let nm=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc06(data),method=0,body=data,d=f.date||new Date();
    if(f.deflate!==false&&data.length>64){let z=await deflate06(data);if(z&&z.length<data.length){method=8;body=z}}
    let tm=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xffff,dt=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xffff;
    let lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,method,true);lh.setUint16(10,tm,true);lh.setUint16(12,dt,true);lh.setUint32(14,crc,true);lh.setUint32(18,body.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,nm.length,true);lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,body);
    let ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,method,true);ch.setUint16(12,tm,true);ch.setUint16(14,dt,true);ch.setUint32(16,crc,true);ch.setUint32(20,body.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,nm.length,true);ch.setUint32(42,off,true);
    cd.push(new Uint8Array(ch.buffer),nm);
    off+=30+nm.length+body.length
  }
  let size=cd.reduce((n,u)=>n+u.length,0),end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,off,true);
  return new Blob([...parts,...cd,new Uint8Array(end.buffer)],{type:'application/zip'})
}




export async function runPhotoReferenceReviewTests(){
const checks={},check=(k,v)=>checks[k]=v===true,enc=new TextEncoder();
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const db=images=>({schemaVersion:1,items:images.map((image,i)=>({id:'fixture-'+i,productId:'product-'+i,name:'Produto fictício',quantity:1,status:'Estoque',expiry:'',image,history:[{type:'synthetic'}]})),settings:{theme:'dark'},generalNotes:[],shopping:[],customRoot:{keep:true}});
const wrap=async files=>new Uint8Array(await(await zip06(files)).arrayBuffer());
async function input(format,data,{tokens=false}={}){
 const raw=JSON.stringify(data,null,2);
 if(format==='json')return enc.encode(raw);
 if(format==='single-json-zip')return wrap([{name:'inventario-backup-2026-12-11.json',data:raw}]);
 const root='Meu_Inventario_backup_fixture/',photos=new Map(),items=[],hist={};
 for(const item of data.items){
  const x={...item};delete x.history;hist[x.id]={history:item.history};
  if(typeof x.image==='string'&&x.image.startsWith('data:image/')){const m=/^data:image\/([^;]+);base64,(.+)$/.exec(x.image);const ext=m[1]==='jpeg'?'jpg':m[1];if(!photos.has(x.image))photos.set(x.image,{name:'fotos/'+photos.size+'.'+ext,data:bytes(m[2])});x.image=photos.get(x.image).name}
  items.push(x)
 }
 const files=[{name:root+'LEIA-ME.txt',data:'Fictício'},{name:root+'produtos.json',data:JSON.stringify({app:'Meu Inventário',formato:'backup-zip',versao:'0.6.14',schemaVersion:1,items})},{name:root+'historico.json',data:JSON.stringify({schemaVersion:1,items:hist})},{name:root+'configuracoes.json',data:JSON.stringify({schemaVersion:1,settings:data.settings,generalNotes:[],shopping:[],extra:{customRoot:data.customRoot}})},...Array.from(photos.values(),f=>({name:root+f.name,data:f.data,deflate:false}))];
 if(tokens)files.push({name:root+'tokens.json',data:'opaque synthetic placeholder'});
 return wrap(files)
}

const link='https://example.invalid/foto%20produto.jpg?ref=fixture#original',link2='https://example.invalid/other.png';
let calls=0,closed=0;
const decode=async blob=>{calls++;if(blob.type!=='image/png')throw Error('unexpected_blob');return {width:3,height:2,close(){closed++}}};
for(const format of ['json','single-json-zip','split-zip']){
 const data=db([link,sampleUrl('png'),link,link2,'',null]),b=await input(format,data),h=await hash(b),n=calls;
 const r=await inspectBackupPhotoReferences(b,{format,decode}),parsed=JSON.parse(r.reviewJson);
 check(format+'_exact_reference',parsed.items.every((x,i)=>x.image===data.items[i].image)&&parsed.items.every(x=>x.history[0].type==='synthetic')&&parsed.customRoot.keep);
 check(format+'_counts',r.summary.externalUniqueReferences===2&&r.summary.externalReferenceGroups===3&&r.summary.embeddedUniquePhotos===1&&calls-n===1);
 check(format+'_review_only',r.status==='photo_reference_review_only'&&r.requiresExternalReview&&!r.externalContentVerified&&!r.externalRenderingAuthorized&&!r.externalFetchAuthorized&&!r.restorationAuthorized&&!r.storageChanged&&!Object.hasOwn(r,'candidateJson')&&await hash(enc.encode(r.reviewJson))===r.reviewSha256&&await hash(b)===h);
 const only=await inspectBackupPhotoReferences(await input(format,db([link,link])),{format,decode:undefined});
 check(format+'_external_only',only.summary.embeddedUniquePhotos===0&&only.summary.externalUniqueReferences===1&&only.photoDecodeVerified===false);
 const invalid=await input(format,db([sampleUrl('png'),'https://user:pass@example.invalid/photo.jpg'])),c=calls;
 try{await inspectBackupPhotoReferences(invalid,{format,decode});check(format+'_userinfo_held',false)}catch(e){check(format+'_userinfo_held',e.message==='backup_image_reference_review'&&calls===c)}
 const animation=await input(format,db([link,variantUrl('animated_gif')])),c2=calls;
 try{await inspectBackupPhotoReferences(animation,{format,decode});check(format+'_animation_held',false)}catch(e){check(format+'_animation_held',e.message==='photo_animation_review'&&calls===c2)}
}
for(const [key,value] of Object.entries({http:'http://example.invalid/a',javascript:'javascript:alert(1)',relative:'//example.invalid/a',backslash:'https://example.invalid\\a',whitespace:'https://example.invalid/a b',userinfo:'https://@example.invalid/a',emptyHost:'https:///a',tooLong:'https://example.invalid/'+ 'a'.repeat(4096),object:{url:link}})){
 try{classifyBackupPhotoReference(value);check(key+'_held',false)}catch(e){check(key+'_held',e.message==='backup_image_reference_review')}
}
check('all_decoders_closed',calls===closed&&calls===3);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,decoderCalls:calls,closed,realBrowserUsed:false};
}
