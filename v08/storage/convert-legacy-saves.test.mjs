import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {convertLegacySaves} from './convert-legacy-saves.mjs';
test('convert actual classic HTML, leave archive and navigation untouched',async()=>{
 const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
 const result=convertLegacySaves(source);
 assert.ok(result.sites>=40);
 assert.match(result.output,/async function save\(\)\{if\(localSessionHeld07\)/);
 assert.match(result.output,/const result=await localGate07\.commit\(db\)/);
 assert.match(result.output,/async function change\(\)\{await save\(\);render\(\)\}/);
 assert.match(result.output,/save=async function\(\)\{let ok=await save06b\(\)/);
 assert.match(result.output,/function go\(v,f='',fam=''\)/);
 assert.match(result.output,/save\.onclick=\(\)=>/);
 assert.match(result.output,/const go=async \(ks=\[\]\)=>/);
 assert.match(result.output,/await submitAdd0613b\(e,id\)/);
});
test('reject top-level mutation instead of producing a partial conversion',()=>{
 assert.throws(()=>convertLegacySaves('save();'),/top_level_save/);
});
