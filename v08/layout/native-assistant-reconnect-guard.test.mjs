import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script,runInNewContext} from 'node:vm';
import {applyLayout} from './mi08-layout.mjs';
import {applyPolish} from './mi08-polish.mjs';
const html=applyPolish(applyLayout(await readFile(new URL('../../index.html',import.meta.url),'utf8')));
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Script(source);
function harness(){
 let now=100000,calls=0,resolve;
 const ctx={navigator:{onLine:true},window:{MI08NativeAssistant:()=>true},Date:{now:()=>now},chatDirectReady07:false,chatAppStatus07:()=>{calls++;return new Promise(r=>resolve=r)}};
 const a=source.indexOf('let chatNativePending07='),b=source.indexOf('function chatPage07(){',a);
 runInNewContext(source.slice(a,b)+'\nthis.state=()=>chatNativeState07;',ctx);
 return {ctx,calls:()=>calls,finish:v=>resolve(v),network:online=>{ctx.navigator.onLine=online;ctx.chatNativeNetworkChanged07()}};
}
test('network changes invalidate cached readiness and offline blocks status and remote send',async()=>{
 const h=harness(),c=h.ctx;
 let p=c.chatNativeCheck07();await Promise.resolve();h.finish(true);assert.equal(await p,true);assert.equal(c.chatNativeCanSend07(),true);
 h.network(false);assert.equal(c.state(),'offline');assert.equal(c.chatNativeCanSend07(),false);assert.equal(await c.chatNativeCheck07(),false);assert.equal(h.calls(),1);
 h.network(true);assert.equal(c.state(),'reconnecting');assert.equal(c.chatNativeCanSend07(),false);
 p=c.chatNativeCheck07();assert.equal(c.chatNativeCanSend07(),false);await Promise.resolve();assert.equal(h.calls(),2);h.finish(true);assert.equal(await p,true);assert.equal(c.chatNativeCanSend07(),true);
});
test('late response from old network cannot restore readiness or cache it',async()=>{
 const h=harness(),c=h.ctx;const first=c.chatNativeCheck07();await Promise.resolve();
 h.network(false);h.network(true);assert.equal(c.chatNativeCheck07(),first);h.finish(true);assert.equal(await first,false);
 assert.equal(c.chatNativeCanSend07(),false);assert.equal(c.state(),'reconnecting');
 const next=c.chatNativeCheck07();await Promise.resolve();assert.equal(h.calls(),2);h.finish(false);assert.equal(await next,false);assert.equal(c.chatNativeCanSend07(),false);
});
test('generated composer guards remote submit, preserves local routing and draft, and never queues generation on reconnect',()=>{
 const page=source.slice(source.indexOf('function chatPage07(){'),source.indexOf('(function polishRuntime(){'));
 assert.ok(page.includes('(!localInput&&!chatNativeCanSend07())'));
 assert.ok(page.includes('if(!chatNativeCanSend07()){modeUI();return}'));
 assert.ok(page.includes('epoch!==chatNativeNetworkEpoch07||!chatNativeCanSend07()'));
 assert.ok(page.includes("for(const event of ['online','offline'])"));
 assert.ok(page.includes('Reconectando à IA… Seu texto foi mantido.'));
 assert.ok(page.includes('input.oninput=()=>{chatDraft07=input.value;modeUI()}'));
 const local=page.indexOf("if(forceLocal||chatMode07==='local'"),guard=page.indexOf('if(!chatNativeCanSend07()){modeUI();return}');
 assert.ok(local>=0&&guard>local);
 const ui=page.slice(page.indexOf('chatNativeNetworkUI07=()=>'),page.indexOf('mode.onchange=',page.indexOf('chatNativeNetworkUI07=()=>')));
 assert.doesNotMatch(ui,/nativeAssistantSend|chatOrSend07|\bsend\(/);
 assert.ok(source.includes('p.nativeAssistantSend({messages,freeConfirmed:true})'));
});
