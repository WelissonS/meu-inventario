// Development-only strict reader for the ZIP dialect emitted by zip06.
// No filesystem extraction, storage mutation, external requests or credential handling.
// Limits are experimental admission limits, not a claim that larger backups are corrupt.
export const ZIP_LIMITS=Object.freeze({archive:64*1024*1024,expanded:128*1024*1024,entry:16*1024*1024,count:2048,name:512});
const bad=code=>{throw Error(code)};
const crcTable=Uint32Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function safeName(n){return n.length>0&&!/[\\\u0000-\u001f\u007f:]/.test(n)&&n.split('/').every(p=>p&&p!=='.'&&p!=='..')&&n.normalize('NFC')===n}
async function inflateBounded(body,size){
 if(typeof DecompressionStream!=='function')bad('zip_deflate_unavailable');
 let reader;
 try{
  reader=new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const output=new Uint8Array(size);let offset=0;
  for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>size){await reader.cancel();bad('zip_expansion_mismatch')}output.set(value,offset);offset+=value.length}
  if(offset!==size)bad('zip_expansion_mismatch');return output;
 }finally{reader?.releaseLock()}
}
export async function inspectNativeBackupZip(input){
 if(!(input instanceof Uint8Array))bad('zip_input_required');
 const L=ZIP_LIMITS;if(input.length<22||input.length>L.archive)bad('zip_archive_limit');
 // Snapshot bytes so callers cannot change the archive during asynchronous decompression.
 const u=input.slice(),v=new DataView(u.buffer),e=u.length-22;
 const u16=p=>v.getUint16(p,true),u32=p=>v.getUint32(p,true);
 if(u32(e)!==0x06054b50||u16(e+20)!==0)bad('zip_end_invalid');
 const n=u16(e+10),size=u32(e+12),cd=u32(e+16);
 if(u16(e+4)||u16(e+6)||u16(e+8)!==n||!n||n>L.count||cd+size!==e)bad('zip_directory_invalid');
 let p=cd,total=0;const descriptors=[],names=new Set(),dec=new TextDecoder('utf-8',{fatal:true});
 for(let i=0;i<n;i++){
  if(p+46>e||u32(p)!==0x02014b50)bad('zip_central_header');
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),cs=u32(p+20),us=u32(p+24),nl=u16(p+28),xl=u16(p+30),cl=u16(p+32),lo=u32(p+42);
  if(flags!==0x0800||![0,8].includes(method)||xl||cl||u16(p+34)!==0||!nl||nl>L.name||p+46+nl>e)bad('zip_unsupported_dialect');
  if(us>L.entry||cs>L.entry||(total+=us)>L.expanded)bad('zip_expansion_limit');
  const name=dec.decode(u.subarray(p+46,p+46+nl));
  if(!safeName(name)||names.has(name.toLowerCase()))bad('zip_name_invalid_or_duplicate');names.add(name.toLowerCase());
  if(lo+30>cd||u32(lo)!==0x04034b50)bad('zip_local_header');
  const localNl=u16(lo+26),localXl=u16(lo+28),bodyStart=lo+30+localNl+localXl;
  if(localXl||localNl!==nl||bodyStart+cs>cd||u16(lo+6)!==flags||u16(lo+8)!==method||u32(lo+14)!==crc||u32(lo+18)!==cs||u32(lo+22)!==us||dec.decode(u.subarray(lo+30,lo+30+localNl))!==name)bad('zip_header_mismatch');
  if(method===0&&cs!==us)bad('zip_stored_size_mismatch');
  descriptors.push({name,method,crc,cs,us,lo,bodyStart});p+=46+nl;
 }
 if(p!==e)bad('zip_directory_size_mismatch');
 let cursor=0;for(const d of [...descriptors].sort((a,b)=>a.lo-b.lo)){if(d.lo!==cursor)bad('zip_overlap_or_gap');cursor=d.bodyStart+d.cs}if(cursor!==cd)bad('zip_overlap_or_gap');
 const entries=new Map();
 for(const d of descriptors){
  const body=u.subarray(d.bodyStart,d.bodyStart+d.cs);
  const bytes=d.method===0?body.slice():await inflateBounded(body,d.us);
  if(bytes.length!==d.us||crc32(bytes)!==d.crc)bad('zip_crc_or_size_mismatch');
  entries.set(d.name,bytes);
 }
 return {status:'structure_verified',entries,entryCount:n,expandedBytes:total,archiveBytes:u.length,restorationAuthorized:false};
}
