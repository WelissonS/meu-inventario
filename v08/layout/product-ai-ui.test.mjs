import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {Script} from 'node:vm';import {applyLayout} from './mi08-layout.mjs';import {applyPolish} from './mi08-polish.mjs';import {mountProductAi08} from './product-ai-ui.mjs';
test('APK registration panels are complementary and fail closed',async()=>{
 const original=await readFile(new URL('../../index.html',import.meta.url),'utf8'),html=applyPolish(applyLayout(original));
 const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));new Script(source);
 assert.match(source,/function productRegistrationAi08/);assert.match(source,/mountProductAi08\(p,'research'/);assert.match(source,/mountProductAi08\(document.getElementById\('dlg'\),'purchase'/);
 assert.doesNotMatch(original,/productRegistrationAi08/);assert.doesNotMatch(mountProductAi08.toString(),/fetch\(|localStorage|innerHTML|submitAdd\(/);
 const java=await readFile(new URL('../auth/android/InventoryGooglePlugin.java',import.meta.url),'utf8');assert.match(java,/PRODUCT_TEXT_RELEASED=false,PRODUCT_LOOKUP_RELEASED=false/);
});
