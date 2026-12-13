import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateUpdateManifest,planUpdate,admitDownloadedApk,UPDATE_PACKAGE,MAX_APK_BYTES} from './update-manifest.mjs';
const A='a'.repeat(64),B='b'.repeat(64);
const m={format:1,channel:'personal-trial',packageName:UPDATE_PACKAGE,versionCode:12,versionName:'0.8.12',apkBytes:5000000,sha256:A,assetName:'meu-inventario-12.apk',notes:['Sincronização melhorada.']};
const installed={packageName:UPDATE_PACKAGE,versionCode:11,signerSha256:B};
const verified={packageName:UPDATE_PACKAGE,versionCode:12,apkBytes:m.apkBytes,sha256:A,signerSha256:B,singleSigner:true};
test('offer only a newer compatible personal version',()=>{
 assert.equal(planUpdate(m,installed).action,'offer');
 for(const versionCode of [12,13])assert.equal(planUpdate(m,{...installed,versionCode}).action,'current');
 for(const bad of [{channel:'public'},{packageName:'br.com.other'},{assetName:'../x.apk'},{apkBytes:MAX_APK_BYTES+1},{versionCode:0},{notes:['']},{sha256:'abc'},{url:'https://example.com'}])
  assert.throws(()=>validateUpdateManifest({...m,...bad}));
});
test('verify downloaded bytes and Android package signer before installer',()=>{
 assert.equal(admitDownloadedApk(m,installed,verified).action,'request_android_install');
 for(const bad of [{sha256:B},{apkBytes:1},{packageName:'br.com.other'},{versionCode:11},{signerSha256:A},{singleSigner:false}])
  assert.throws(()=>admitDownloadedApk(m,installed,{...verified,...bad}));
 assert.throws(()=>admitDownloadedApk(m,{...installed,versionCode:12},verified));
});
