// Mock decoder tests; no private photos.
import {checkCandidatePhotos} from './backup-photo-decode-preflight.mjs';
export async function runPhotoDecodeTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
const url=(b,m='image/png')=>'data:'+m+';base64,'+btoa(String.fromCharCode(...b));
const json=(...images)=>JSON.stringify({items:images.map(image=>({image}))});
let called=0,closed=0;
const decode=async(blob,options)=>{called++;if(blob.type!=='image/png'||options.imageOrientation!=='none')throw Error('wrong input');return {width:1,height:1,close(){closed++}}};
let r=await checkCandidatePhotos(json(url(png),url(png)),{decode});
check('shared_photo_decoded_once',r.uniquePhotos===1&&called===1&&closed===1&&!r.restorationAuthorized&&!r.storageChanged&&!r.browserDecoderUsed);
r=await checkCandidatePhotos(json(''),{decode:null});check('no_photo_no_decoder',r.uniquePhotos===0&&!r.decoderInvoked);
async function reject(k,j,reason,decoder=decode){try{await checkCandidatePhotos(j,{decode:decoder});check(k,false)}catch(e){check(k,e.message===reason)}}
await reject('remote_url',json('https://example.invalid/photo.png'),'photo_data_url_review');
await reject('svg_held',json(url(png,'image/svg+xml')),'photo_data_url_review');
await reject('noncanonical_base64',json('data:image/png;base64,AB=='),'photo_data_url_review');
await reject('mime_mismatch',json(url(png,'image/jpeg')),'photo_header_review');
const large=png.slice();new DataView(large.buffer).setUint32(16,100000);
const before=called;await reject('large_dimensions',json(url(large)),'photo_dimensions_review');check('large_rejected_before_decode',called===before);
const zero=png.slice();new DataView(zero.buffer).setUint32(20,0);
await reject('zero_dimension',json(url(zero)),'photo_dimensions_review');
await reject('truncated_header',json(url(png.slice(0,24))),'photo_header_review');
await reject('decoder_unavailable',json(url(png)),'photo_decoder_unavailable',null);
await reject('decode_failure',json(url(png)),'photo_decode_failed',async()=>{throw Error('bad image')});
let mismatchClosed=false;await reject('decoded_dimensions_mismatch',json(url(png)),'photo_decode_dimensions_review',async()=>({width:2,height:1,close(){mismatchClosed=true}}));check('mismatch_bitmap_closed',mismatchClosed);
const gif=Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),c=>c.charCodeAt(0));
r=await checkCandidatePhotos(json(url(gif,'image/gif')),{decode:async()=>({width:1,height:1,close(){}})});check('gif_header',r.totalPixels===1);
const jpeg=new Uint8Array([255,216,255,192,0,11,8,0,1,0,2,1,1,17,0,255,217]);
r=await checkCandidatePhotos(json(url(jpeg,'image/jpeg')),{decode:async()=>({width:2,height:1,close(){}})});check('jpeg_sof_dimensions',r.totalPixels===2);
const webp=new Uint8Array(30);webp.set(new TextEncoder().encode('RIFF'));new DataView(webp.buffer).setUint32(4,22,true);webp.set(new TextEncoder().encode('WEBPVP8X'),8);new DataView(webp.buffer).setUint32(16,10,true);webp[24]=1;
r=await checkCandidatePhotos(json(url(webp,'image/webp')),{decode:async()=>({width:2,height:1,close(){}})});check('webp_canvas_dimensions',r.totalPixels===2);
await reject('invalid_candidate','{bad','photo_candidate_review');
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserDecoderUsed:false,privatePhotosAccessed:false};
}
