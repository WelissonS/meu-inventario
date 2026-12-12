// Experimental conservative admission before the existing photo decoder.
// Unsupported animation or orientation metadata is held for review, never rewritten.
import {checkCandidatePhotos} from './backup-photo-decode-preflight.mjs';
const fail=code=>{throw Error(code)};
const LIMIT=8*1024*1024;
function inspectVariant(bytes,mime){
 const n=bytes.length,v=new DataView(bytes.buffer,bytes.byteOffset,n);
 const ascii=(p,k)=>String.fromCharCode(...bytes.subarray(p,p+k));
 const need=(p,k)=>{if(p<0||k<0||p+k>n)fail('photo_container_review')};
 if(mime==='image/png'){
  if(n<33||![137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x))fail('photo_container_review');
  let p=8,end=false,first=true;
  while(p<n){need(p,12);const size=v.getUint32(p),type=ascii(p+4,4);need(p+8,size+4);
   if(first&&(type!=='IHDR'||size!==13))fail('photo_container_review');first=false;
   if(['acTL','fcTL','fdAT'].includes(type))fail('photo_animation_review');
   if(type==='eXIf')fail('photo_orientation_review');
   p+=12+size;
   if(type==='IEND'){if(size!==0||p!==n)fail('photo_container_review');end=true;break}
  }
  if(!end)fail('photo_container_review');
 }else if(mime==='image/gif'){
  if(n<13||!['GIF87a','GIF89a'].includes(ascii(0,6)))fail('photo_container_review');
  let p=13,frames=0,end=false;
  if(bytes[10]&128)p+=3*(1<<((bytes[10]&7)+1));
  need(p,0);
  const blocks=()=>{while(true){need(p,1);const k=bytes[p++];if(!k)return;need(p,k);p+=k}};
  while(p<n){const marker=bytes[p++];
   if(marker===0x3b){if(p!==n)fail('photo_container_review');end=true;break}
   if(marker===0x21){need(p,1);const label=bytes[p++];if(label===0xff){need(p,1);const k=bytes[p];need(p+1,k);if(k===11&&['NETSCAPE2.0','ANIMEXTS1.0'].includes(ascii(p+1,11)))fail('photo_animation_review')}blocks();continue}
   if(marker!==0x2c)fail('photo_container_review');
   need(p,9);const flags=bytes[p+8];p+=9;
   if(++frames>1)fail('photo_animation_review');
   if(flags&128)p+=3*(1<<((flags&7)+1));
   need(p,1);p++;blocks();
  }
  if(!end||frames!==1)fail('photo_container_review');
 }else if(mime==='image/webp'){
  if(n<20||ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||v.getUint32(4,true)+8!==n)fail('photo_container_review');
  let p=12,images=0;
  while(p<n){need(p,8);const type=ascii(p,4),size=v.getUint32(p+4,true);need(p+8,size+(size&1));
   if(type==='VP8X'){if(size!==10||p!==12)fail('photo_container_review');const f=bytes[p+8];if(f&2)fail('photo_animation_review');if(f&8)fail('photo_orientation_review')}
   if(type==='ANIM'||type==='ANMF')fail('photo_animation_review');
   if(type==='EXIF')fail('photo_orientation_review');
   if(type==='VP8 '||type==='VP8L')images++;
   p+=8+size+(size&1);
  }
  if(images!==1||p!==n)fail('photo_container_review');
 }else if(mime==='image/jpeg'){
  if(n<4||bytes[0]!==255||bytes[1]!==216||bytes[n-2]!==255||bytes[n-1]!==217)fail('photo_container_review');
  // Scan marker segments throughout the stream, including between progressive scans.
  let p=2,scan=false,seenScan=false,ended=false;
  while(p<n){
   if(scan){while(p<n&&bytes[p]!==255)p++;if(p===n)break}
   if(bytes[p++]!==255)fail('photo_container_review');
   while(p<n&&bytes[p]===255)p++;
   need(p,1);const m=bytes[p++];
   if(scan&&(m===0||m>=208&&m<=215))continue;
   scan=false;
   if(m===217){if(p!==n||!seenScan)fail('photo_container_review');ended=true;break}
   if(m===0||m===216||m===1||m>=208&&m<=215)fail('photo_container_review');
   need(p,2);const size=v.getUint16(p);if(size<2)fail('photo_container_review');need(p,size);
   // APP1 may contain EXIF or XMP orientation: hold all rather than guess.
   if(m===225)fail('photo_orientation_review');
   p+=size;if(m===218){scan=true;seenScan=true}
  }
  if(!ended)fail('photo_container_review');
 }else fail('photo_data_url_review');
}
export async function checkConservativeCandidatePhotos(candidateJson,options={}){
 if(typeof candidateJson!=='string'||candidateJson.length>LIMIT)fail('photo_candidate_review');
 let data;try{data=JSON.parse(candidateJson)}catch{fail('photo_candidate_review')}
 if(!data||!Array.isArray(data.items))fail('photo_candidate_review');
 const urls=new Set();
 for(const item of data.items){if(!item||typeof item!=='object')fail('photo_candidate_review');if(item.image!==undefined&&item.image!==null&&item.image!=='')urls.add(item.image)}
 for(const url of urls){
  if(typeof url!=='string'||url.length>Math.ceil(LIMIT/3)*4+64)fail('photo_size_review');
  const m=/^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if(!m||m[2].length%4!==0)fail('photo_data_url_review');
  let raw;try{raw=atob(m[2]);if(btoa(raw)!==m[2])fail('photo_data_url_review')}catch{fail('photo_data_url_review')}
  if(!raw.length||raw.length>LIMIT)fail('photo_size_review');
  inspectVariant(Uint8Array.from(raw,c=>c.charCodeAt(0)),m[1]);
 }
 const result=await checkCandidatePhotos(candidateJson,options);
 return {...result,variantPolicy:'static_without_recognized_orientation_metadata',animationFullyDecoded:false,sourceImagesRewritten:false};
}
