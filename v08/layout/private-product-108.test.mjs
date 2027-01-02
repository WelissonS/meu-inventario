import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('private 1108 builds only from approved branch, gates closed, tests before signing and private distribution',async()=>{
 const [wf,prepare,plugin]=await Promise.all(['../../.github/workflows/private-product-108.yml','../android/prepare-native.mjs','../auth/android/InventoryGooglePlugin.java'].map(read));
 assert.match(wf,/branches: \[dev\/v08-product-private-108\]/);
 assert.match(prepare,/refs\/heads\/dev\/v08-product-private-108/);
 assert.match(prepare,/privateProductCandidate\?108:/);
 for(const gate of ['PRODUCT_TEXT_RELEASED=false,PRODUCT_LOOKUP_RELEASED=false','AI_RECOVERY_RELEASED=false','NATIVE_ASSISTANT_RELEASED = false;']){assert.ok(plugin.includes(gate));assert.ok(wf.includes(gate));}
 assert.ok(wf.indexOf('Execute native assistant transport unit tests')<wf.indexOf('Required stable test signature'));
 assert.ok(wf.indexOf('Required stable test signature')<wf.indexOf('Verify package, version, and stable signing certificate against 0.8.107'));
 assert.ok(wf.includes('test -n "$NEW256" && test "$NEW256" = "$OLD256"'));
 assert.ok(wf.indexOf('test -n "$NEW256"')<wf.indexOf('Store only in private draft'));
 assert.match(wf,/versionCode='1108' versionName='0.8.108'/);
 assert.match(wf,/private-product-test-1108/);assert.match(wf,/--draft --title/);
 assert.match(wf,/personal-1103/);assert.match(wf,/isPrivate/);assert.match(wf,/isDraft/);
 assert.doesNotMatch(wf,/upload-artifact|release edit|--draft=false|--latest|inventory-update\.json|prepare-release\.mjs/);
});
