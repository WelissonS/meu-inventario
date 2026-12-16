import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Script} from 'node:vm';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('path display uses verified native metadata without granting broader access',async()=>{
 const root=await read('../drive/android/InventoryDriveRoot.java');
 const path=await read('../drive/android/InventoryDrivePath.java');
 const bridge=await read('../auth/android/InventoryGooglePlugin.java');
 const ui=await read('../auth/android/google-auth-ui.js');
 const build=await read('../android/prepare-native.mjs');
 assert.match(root,/InventoryDrivePath\.resolve\(selected/);
 assert.match(root,/transport\.getFolder\(subject,id\)/);
 assert.match(root,/put\("pathNames",new JSONArray\(path.names\)\)\.put\("pathComplete",path.complete\)/);
 assert.match(path,/reader\.get\("root"\)/);
 assert.match(path,/depth<6/);assert.match(path,/!visited\.add\(parent\)/);
 assert.match(path,/if\(complete\) names\.addFirst\("Meu Drive"\)/);
 assert.match(build,/InventoryDrivePath\.java/);
 assert.match(bridge,/rootPath=null; rootPathComplete=false/);
 assert.match(bridge,/if\(s\.verified && rootName!=null\).*r\.put\("rootPath",rootPath\)/);
 assert.match(ui,/known\.join\(' › '\)/);assert.match(ui,/Caminho parcial/);
 assert.match(ui,/const visible=r\?\.identityVerified===true&&r\?\.driveConnectionVerified===true&&r\?\.rootBound===true/);
 assert.match(ui,/folderPath\.hidden=!visible/);
 assert.doesNotMatch(ui,/Meus Projetos/);
 new Script(ui);
});
test('confirmed saves schedule earlier eligibility checks without relaxing sync admission',async()=>{
 const integration=await read('../storage/integrate-primary.mjs');
 const ui=await read('../storage/android/automatic-sync-ui.js');
 const native=await read('../auth/android/InventoryGooglePlugin.java');
 assert.match(integration,/if\(!result\?\.saved\|\|JSON\.stringify\(db\)!==raw\|\|localSessionHeld07\)holdLocalSave07\(\);\s*try\{window\.dispatchEvent\(new Event\('inventory-local-saved'\)\)/);
 assert.match(ui,/addEventListener\('inventory-local-saved',scheduleAfterSave\)/);
 assert.match(ui,/lastEditAt\+AUTO_POLICY\.editQuietMs/);
 assert.match(ui,/Math\.min\(AUTO_POLICY\.maxBackoffMs,interval\*2\*\*failures\)/);
 assert.match(ui,/browsing\.has\(view\)&&idle\(\)&&!blocked\)tick\(\)/);
 assert.match(ui,/automaticSyncAdmission\(/);
 assert.match(native,/now-last<60000L\|\|count>=120/);
 assert.match(ui,/expectedLocalHash:hash/);
 new Script(ui);
});

test('native Drive path traversal: real Java fixture, partial access and owner revocation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'mi08-drive-path-'));
 try{
  const path=fileURLToPath(new URL('../drive/android/InventoryDrivePath.java',import.meta.url));
  const fixture=fileURLToPath(new URL('./fixtures/InventoryDrivePathFixture.java',import.meta.url));
  execFileSync('javac',['-encoding','UTF-8','-d',dir,path,fixture],{stdio:'pipe'});
  execFileSync('java',['-cp',dir,'br.com.meuinventario.dev.InventoryDrivePathFixture'],{stdio:'pipe'});
 }finally{await rm(dir,{recursive:true,force:true})}
});
