// APK update admission contract. Distribution and Android installation are
// separate native operations. No credentials, network access or APK writes here.
export const UPDATE_PACKAGE='br.com.meuinventario.dev';
export const UPDATE_CHANNEL='personal-trial';
export const MAX_APK_BYTES=32*1024*1024;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const version=v=>Number.isInteger(v)&&v>=1&&v<=2100000000;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
export function validateUpdateManifest(m){
 if(!exact(m,['format','channel','packageName','versionCode','versionName','apkBytes','sha256','assetName','notes'])||
   m.format!==1||m.channel!==UPDATE_CHANNEL||m.packageName!==UPDATE_PACKAGE||
   !version(m.versionCode)||typeof m.versionName!=='string'||!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9.-]{1,32})?$/.test(m.versionName)||
   !Number.isSafeInteger(m.apkBytes)||m.apkBytes<1||m.apkBytes>MAX_APK_BYTES||!sha(m.sha256)||
   m.assetName!=='meu-inventario-'+m.versionCode+'.apk'||
   !Array.isArray(m.notes)||m.notes.length>20||m.notes.some(n=>typeof n!=='string'||!n.trim()||n.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(n)))
   throw Error('update_manifest_invalid');
 return Object.freeze({...m,notes:Object.freeze([...m.notes])});
}
export function planUpdate(manifest,installed){
 const m=validateUpdateManifest(manifest);
 if(!installed||installed.packageName!==UPDATE_PACKAGE||!version(installed.versionCode)||!sha(installed.signerSha256))throw Error('installed_identity_unconfirmed');
 return Object.freeze({action:m.versionCode>installed.versionCode?'offer':'current',manifest:m});
}
// The digest and byte count must come from downloaded bytes. Package identity,
// version and signer must come from the Android APK parser, not the manifest.
// Android PackageInstaller still performs the final signature verification.
export function admitDownloadedApk(manifest,installed,verified){
 const plan=planUpdate(manifest,installed),m=plan.manifest;
 if(plan.action!=='offer'||!verified||verified.apkBytes!==m.apkBytes||verified.sha256!==m.sha256||
   verified.packageName!==m.packageName||verified.versionCode!==m.versionCode||
   verified.signerSha256!==installed.signerSha256||verified.singleSigner!==true)
   throw Error('apk_identity_unconfirmed');
 return Object.freeze({action:'request_android_install',versionCode:m.versionCode});
}
