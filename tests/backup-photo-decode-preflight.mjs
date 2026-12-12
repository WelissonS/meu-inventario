// Development-only photo admission and browser decode check. No network or storage.
// Bounds are experimental; unsupported images require review, not deletion.
const fail=code=>{throw Error(code)};
const MAX_BYTES=8*1024*1024,MAX_SIDE=4096,MAX_PIXELS=8*1024*1024,MAX_TOTAL=32*1024*1024;
function dimensions(bytes,mime){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
 const ascii=(p,k)=>String.fromCharCode(...bytes.subarray(p,p+k));
 const u24=p=>bytes[p]+bytes[p+1]*256+bytes[p+2]*65536;
 let w,h;
 if(mime==='image/png'){
  if(n<33||![137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x)||v.getUint32(8)!==13||ascii(12,4)!=='IHDR')fail('photo_header_review');
  w=v.getUint32(16);h=v.getUint32(20);
 }else if(mime==='image/gif'){
  if(n<13||!['GIF87a','GIF89a'].includes(ascii(0,6)))fail('photo_header_review');
  w=v.getUint16(6,true);h=v.getUint16(8,true);
 }else if(mime==='image/webp'){
  if(n<30||ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP'||v.getUint32(4,true)+8!==n)fail('photo_header_review');
  const type=ascii(12,4),len=v.getUint32(16,true);
  if(20+len+(len&1)>n)fail('photo_header_review');
  if(type==='VP8X'&&len===10){w=1+u24(24);h=1+u24(27)}
  else if(type==='VP8L'&&len>=5&&bytes[20]===47){const d=v.getUint32(21,true);w=(d&16383)+1;h=((d>>>14)&16383)+1}
  else if(type==='VP8 '&&len>=10&&(bytes[20]&1)===0&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42){w=v.getUint16(26,true)&16383;h=v.getUint16(28,true)&16383}
  else fail('photo_header_review');
 }else if(mime==='image/jpeg'){
  if(n<4||bytes[0]!==255||bytes[1]!==216||bytes[n-2]!==255||bytes[n-1]!==217)fail('photo_header_review');
  let p=2;
  const sof=new Set([192,193,194,195,197,198,199,201,202,203,205,206,207]);
  while(p<n-1){
   if(bytes[p++]!==255)fail('photo_header_review');
   while(p<n&&bytes[p]===255)p++;
   const m=bytes[p++];
   if(m===218||m===217)break;
   if(m===0||m===216||m===1||m>=208&&m<=215||p+2>n)fail('photo_header_review');
   const len=v.getUint16(p);
   if(len<2||p+len>n)fail('photo_header_review');
   if(sof.has(m)){if(len<8)fail('photo_header_review');h=v.getUint16(p+3);w=v.getUint16(p+5);break}
   p+=len;
  }
 }else fail('photo_mime_review');
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||w>MAX_SIDE||h>MAX_SIDE||w*h>MAX_PIXELS)fail('photo_dimensions_review');
 return {width:w,height:h};
}
function parsePhoto(url){
 if(typeof url!=='string'||url.length>Math.ceil(MAX_BYTES/3)*4+64)fail('photo_size_review');
 const m=/^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
 if(!m||m[2].length%4!==0)fail('photo_data_url_review');
 let raw;try{raw=atob(m[2]);if(btoa(raw)!==m[2])fail('photo_data_url_review')}catch{fail('photo_data_url_review')}
 if(!raw.length||raw.length>MAX_BYTES)fail('photo_size_review');
 const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
 return {mime:m[1],bytes,...dimensions(bytes,m[1])};
}
// Inject a decoder for tests only. Its success is not independent browser evidence.
export async function checkCandidatePhotos(candidateJson,{decode=globalThis.createImageBitmap}={}){
 if(typeof candidateJson!=='string'||candidateJson.length>8*1024*1024)fail('photo_candidate_review');
 let data;try{data=JSON.parse(candidateJson)}catch{fail('photo_candidate_review')}
 if(!data||!Array.isArray(data.items))fail('photo_candidate_review');
 const urls=new Set();
 for(const i of data.items){if(!i||typeof i!=='object')fail('photo_candidate_review');if(i.image!==undefined&&i.image!==null&&i.image!=='')urls.add(i.image)}
 let pixels=0;const images=[];
 // Inspect every header and total before requesting any decode.
 for(const url of urls){const p=parsePhoto(url);pixels+=p.width*p.height;if(pixels>MAX_TOTAL)fail('photo_total_pixels_review');images.push(p)}
 if(images.length&&typeof decode!=='function')fail('photo_decoder_unavailable');
 for(const p of images){
  let bitmap;
  try{
   bitmap=await decode(new Blob([p.bytes],{type:p.mime}),{imageOrientation:'none'});
   if(!bitmap||bitmap.width!==p.width||bitmap.height!==p.height||typeof bitmap.close!=='function')fail('photo_decode_dimensions_review');
  }catch(e){if(e?.message==='photo_decode_dimensions_review')throw e;fail('photo_decode_failed')}
  finally{if(typeof bitmap?.close==='function')bitmap.close()}
 }
 return {status:'photo_checks_passed',uniquePhotos:images.length,totalPixels:pixels,decoderInvoked:images.length>0,browserDecoderUsed:images.length>0&&decode===globalThis.createImageBitmap,restorationAuthorized:false,storageChanged:false};
}
