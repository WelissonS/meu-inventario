import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('./android/update-ui.js',import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 let finish,timer,closed=0,checks=0;
 const pending=new Promise(resolve=>{finish=resolve});
 const startup={result:pending,startedAt:1000,deadline:6000,close:()=>{closed++}};
 const ctx={window:{__inventoryStartupUpdate:startup,Capacitor:{Plugins:{InventoryUpdate:{check:async()=>{checks++;return {ok:true,action:'current'}}}}}},
 document:{hidden:false,querySelector:()=>null,addEventListener(){}},
 navigator:{onLine:true},Date:class extends Date{static now(){return 2000}},
 setTimeout:(fn,ms)=>{timer={fn,ms};return 1},clearTimeout(){},setInterval(){}};
 runInNewContext(source,ctx);
 return {startup,finish,timer:()=>timer,closed:()=>closed,checks:()=>checks};
}
test('startup consumes existing lookup without a duplicate network request',async()=>{
 const f=fixture();assert.equal(f.startup.claimed,true);assert.equal(f.timer().ms,4000);
 f.finish({ok:true,value:{ok:true,action:'current'}});await flush();
 assert.ok(f.closed()>0);assert.equal(f.checks(),0);
});
test('startup releases screen at deadline even if lookup is still pending',async()=>{
 const f=fixture();assert.equal(f.closed(),0);f.timer().fn();await flush();
 assert.ok(f.closed()>0);assert.equal(f.checks(),0);
 f.finish({ok:true,value:{ok:true,action:'current'}});await flush();assert.equal(f.checks(),0);
});
test('failed startup lookup also releases the screen',async()=>{
 const f=fixture();f.finish({ok:false});await flush();assert.ok(f.closed()>0);assert.equal(f.checks(),0);
});
