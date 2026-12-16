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
 let now=100000,calls=0,resolve,reject;
 const ctx={window:{MI08NativeAssistant:()=>true},Date:{now:()=>now},chatDirectReady07:false,chatAppStatus07:()=>{calls++;return new Promise((yes,no)=>{resolve=yes;reject=no})}};
 const start=source.indexOf('let chatNativePending07='),end=source.indexOf('function chatPage07(){',start);
 assert.ok(start>=0&&end>start);
 runInNewContext(source.slice(start,end)+'\nthis.state=()=>chatNativeState07;',ctx);
 return {ctx,advance:n=>now+=n,calls:()=>calls,finish:v=>resolve(v),fail:v=>reject(v)};
}
test('status checks deduplicate, throttle, fail closed, distinguish expired session and quota',async()=>{
 const h=harness(),c=h.ctx;
 const first=c.chatNativeCheck07(),second=c.chatNativeCheck07();
 assert.equal(first,second);assert.equal(c.state(),'checking');await Promise.resolve();assert.equal(h.calls(),1);
 h.finish(true);assert.equal(await first,true);assert.equal(c.chatDirectReady07,true);assert.equal(c.state(),'ready');
 assert.equal(await c.chatNativeCheck07(),true);assert.equal(h.calls(),1);
 h.advance(30001);const expired=c.chatNativeCheck07();await Promise.resolve();assert.equal(c.chatDirectReady07,false);h.fail({code:'assistant_session_required'});assert.equal(await expired,false);assert.equal(c.state(),'session');
 assert.equal(await c.chatNativeCheck07(true),false);assert.equal(h.calls(),2);
 h.advance(5001);const reconnect=c.chatNativeCheck07(true);await Promise.resolve();h.finish(true);assert.equal(await reconnect,true);assert.equal(h.calls(),3);
 c.chatNativeInvalidate07('limited');assert.equal(c.chatDirectReady07,false);assert.equal(await c.chatNativeCheck07(),false);assert.equal(c.state(),'limited');
 h.advance(30001);const disabled=c.chatNativeCheck07();await Promise.resolve();h.finish(false);assert.equal(await disabled,false);assert.equal(c.state(),'unavailable');
 c.window.MI08NativeAssistant=()=>false;h.advance(30001);assert.equal(await c.chatNativeCheck07(),false);assert.equal(h.calls(),4);
});
test('generated chat checks status at entry and mode change, preserves draft, blocks implicit browser handoff, retains consent',()=>{
 const start=source.indexOf('function chatPage07(){'),end=source.indexOf('(function polishRuntime(){',start),page=source.slice(start,end);
 assert.ok(page.includes('draw();modeUI();void refreshNative()'));
 assert.ok(page.includes('mode.onchange=()=>{chatMode07=mode.value;modeUI();void refreshNative()}'));
 assert.ok(page.includes("if(!ready||view!=='Assistente'||!input.isConnected||localSessionHeld07||chatRemoteBusy07||chatMode07!==selected||input.value.trim().slice(0,600)!==q)return"));
 assert.ok(page.includes('if(!chatOnPrivateOrigin07()&&!chatDirectReady07){if(window.MI08NativeAssistant())return'));
 assert.ok(page.includes("chatNativeInvalidate07('session');cancelled=true;chatDraft07=q;return"));
 assert.ok(source.includes('p.nativeAssistantSend({messages,freeConfirmed:true})'));
 assert.ok(page.includes('Sessão expirada'));
 assert.ok(page.includes("if(forceLocal||chatMode07==='local'"));
});
