import {checkConservativeCandidatePhotos} from './backup-photo-variant-policy.mjs';
import {VARIANT_SAMPLES,variantUrl} from './backup-photo-variant-samples.mjs';
import {PHOTO_SAMPLES,sampleUrl} from './backup-photo-format-samples.mjs';
export async function runPhotoVariantTests(){
const checks={},check=(k,v)=>checks[k]=v===true;
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const candidate=(...urls)=>JSON.stringify({items:urls.map(image=>({image}))});
let calls=0,closed=0;
const decode=(w,h)=>async()=>{calls++;return {width:w,height:h,close(){closed++}}};
for(const [key,s] of Object.entries(VARIANT_SAMPLES)){const b=bytes(s.base64);check(key+'_hash',b.length===s.bytes&&await hash(b)===s.sha256)}
for(const key of Object.keys(PHOTO_SAMPLES)){const r=await checkConservativeCandidatePhotos(candidate(sampleUrl(key)),{decode:decode(3,2)});check(key+'_static',r.uniquePhotos===1&&r.totalPixels===6&&!r.sourceImagesRewritten)}
const large=await checkConservativeCandidatePhotos(candidate(variantUrl('large_png'),variantUrl('large_png')),{decode:decode(1600,1200)});
check('large_dimensions_and_dedupe',large.uniquePhotos===1&&large.totalPixels===1920000&&calls===5&&closed===5);
async function held(k,raw,code){const before=calls;try{await checkConservativeCandidatePhotos(raw,{decode:decode(3,2)});check(k,false)}catch(e){check(k,e.message===code&&calls===before)}}
await held('exif_before_decode',candidate(variantUrl('rotated_jpeg')),'photo_orientation_review');
for(const key of ['animated_gif','animated_webp','animated_png'])await held(key+'_held',candidate(variantUrl(key)),'photo_animation_review');
await held('all_variants_checked_before_decode',candidate(sampleUrl('jpeg'),variantUrl('animated_gif')),'photo_animation_review');
const gif=bytes(PHOTO_SAMPLES.gif.base64).slice(0,-1);
await held('truncated_gif',candidate('data:image/gif;base64,'+btoa(String.fromCharCode(...gif))),'photo_container_review');
const png=bytes(VARIANT_SAMPLES.large_png.base64);new DataView(png.buffer).setUint32(16,4097);
await held('oversize_dimensions',candidate('data:image/png;base64,'+btoa(String.fromCharCode(...png))),'photo_dimensions_review');
const jpeg=bytes(PHOTO_SAMPLES.jpeg.base64);const trailing=Uint8Array.from([...jpeg,0,255,217]);
await held('trailing_jpeg',candidate('data:image/jpeg;base64,'+btoa(String.fromCharCode(...trailing))),'photo_container_review');
check('read_only',large.storageChanged===false&&large.restorationAuthorized===false&&large.browserDecoderUsed===false);
return {checks,passed:Object.values(checks).filter(Boolean).length,total:Object.keys(checks).length,realBrowserUsed:false};

}
