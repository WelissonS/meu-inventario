import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {Script} from 'node:vm';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
test('native-only key entry and isolated metadata; no provider network',async()=>{
 const ui=await read('../auth/android/ai-vault-ui.js'),java=await read('../auth/android/InventoryGooglePlugin.java'),vault=await read('../auth/android/InventoryAiVault.java');
 new Script(ui);assert.match(ui,/aiKeyEdit\(\{id\}\)/);assert.doesNotMatch(ui,/localStorage|sessionStorage|fetch\(|type=['"]password/);
 const methods=java.slice(java.indexOf('private String aiOwner()'),java.indexOf('// Automatic recovery is read-only'));
 assert.match(methods,/auth.status\(\)/);assert.match(methods,/owner.equals\(aiOwner\(\)\)/);assert.match(methods,/FLAG_SECURE/);assert.match(methods,/TYPE_TEXT_VARIATION_PASSWORD/);
 assert.doesNotMatch(methods,/call.getString\("key"|out.put\("key"|assistantSend\(/);
 assert.match(vault,/getNoBackupFilesDir\(\)/);assert.match(vault,/AES\/GCM\/NoPadding/);assert.match(vault,/updateAAD\(aad\)/);assert.doesNotMatch(vault,/https?:\/\/|SharedPreferences/);
 for(const id of ['gemini','groq','openrouter','tavily','exa','firecrawl']){assert.ok(ui.includes('"'+id+'"'));assert.ok(vault.includes('"'+id+'"'));}
});

test('local removal requires explicit native confirmation and verified same owner; remote sync blocks removal',async()=>{
 const ui=await read('../auth/android/ai-vault-ui.js'),java=await read('../auth/android/InventoryGooglePlugin.java'),vault=await read('../auth/android/InventoryAiVault.java');
 const method=java.slice(java.indexOf('public void aiKeyRemove('),java.indexOf('public void aiKeyEdit('));
 assert.match(method,/AI_RECOVERY_RELEASED\|\|!InventoryAiVault.supported/);
 assert.match(method,/setPositiveButton\("Remover"/);assert.match(method,/setNegativeButton\("Cancelar"/);
 assert.match(method,/!owner.equals\(aiOwner\(\)\)/);assert.match(method,/vault.removeLocal\(owner,id\)/);
 assert.match(vault,/f.delete\(\)/);assert.match(vault,/ai_removal_unconfirmed/);
 assert.match(ui,/aiKeyRemove\(\{id\}\)/);assert.match(ui,/test.disabled=true/);
 assert.doesNotMatch(method,/auth.aiRecovery\(|assistantSend\(|InventoryLocalStore/);
});
