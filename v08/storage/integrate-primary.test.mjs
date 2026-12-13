import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script} from 'node:vm';
import {integratePrimaryScript,bootSource} from './integrate-primary.mjs';
import {openNativeStorage} from './native-storage-bootstrap.mjs';

test('APK primary script uses native gate and disables old key writes',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 const script=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
 const converted=integratePrimaryScript(script);
 assert.match(converted,/const localGate07=window\.__inventoryNativeBoot\.gate/);
 assert.match(converted,/sqlite_legacy_write_blocked/);
 assert.match(converted,/await localGate07\.commit\(JSON\.parse\(raw\)\)/);
 assert.match(converted,/JSON\.stringify\(db\)!==raw/);
 assert.match(converted,/window\.__inventoryMainLoaded=true/);
 assert.doesNotMatch(converted,/const localGate07=localProtection07\.openLegacySaveGate/);
 new Script(bootSource());
});
test('native mode errors never fall back to the old inventory',async()=>{
 const options={digest:async()=>'',validate:()=>true};
 await assert.rejects(openNativeStorage({...options,plugin:{storageMode:async()=>{throw Error('mode error')}}}));
 await assert.rejects(openNativeStorage({...options,plugin:{storageMode:async()=>({ok:true,primaryStorage:'sqlite'}),readPrimary:async()=>{throw Error('missing')},commitPrimary:async()=>{}}}));
 assert.equal((await openNativeStorage({...options,plugin:{storageMode:async()=>({ok:true,primaryStorage:'webview'})}})).primaryStorage,'webview');
});
