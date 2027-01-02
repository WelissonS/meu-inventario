import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext,Script} from 'node:vm';
import {applyLayout} from './mi08-layout.mjs';
import {applyPolish} from './mi08-polish.mjs';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const html=applyPolish(applyLayout(await read('../../index.html')));
const source=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Script(source);
test('automatic renewal is restricted to the previously authorized Google identity and new server nonce',async()=>{
 const p=await read('../auth/android/InventoryGooglePlugin.java'),a=await read('../auth/android/InventoryAuthTransport.java');
 const r=p.slice(p.indexOf('private void startAssistantStatus'),p.indexOf('@PluginMethod public void nativeAssistantSend'));
 for(const x of ['attemptedAssistantExpiry==previous.expiredAt','auth.challenge()','setFilterByAuthorizedAccounts(true)','setAutoSelectEnabled(true)','setPreferImmediatelyAvailableCredentials(true)','previous.subject.equals(candidate)','previous.email.equalsIgnoreCase(email)','auth.exchange(challenge,jwt)','verified.verified','auth.rememberIdentity(candidate,email)','completeAssistantStatus(call)','handler.postDelayed','assistantForeground()'])assert.ok(r.includes(x),x);
 assert.ok(r.includes('if(!interactive||!"assistant_session_required".equals(e.getMessage()))throw e'));
 assert.doesNotMatch(r,/auth\.assistantSend|requestDrive\(|authorizeDrive\(|InventoryLocalStore|InventoryTrialPublisher/);
 assert.ok(a.includes('sessionToken=null;\n        if(!accountHintEligible'));
 assert.ok(a.includes('if(hadToken)persistRecord("")'));
 assert.ok(a.includes('deadline<=now&&now-deadline<=RENEWAL_HINT_MS'));
 assert.ok(a.includes('if("assistant_session_required".equals(e.getMessage()))clearSaved()'));
 const logout=a.slice(a.indexOf('synchronized void logout()'));
 assert.match(logout,/clearSaved\(\)/);
 assert.match(p,/NATIVE_ASSISTANT_RELEASED = false/);
});
test('session reconnect is explicit, single-flight and only checks status, never sends chat',async()=>{
 let calls=0,resolve;
 const p={nativeAssistantReconnect:()=>{calls++;return new Promise(r=>{resolve=r})}};
 const ctx={window:{MI08NativeAssistant:()=>true,MI08NativeChatBridge:()=>p},chatDirectReady07:false,chatAppStatus07:async()=>{throw {code:'assistant_session_required'}},Date:{now:()=>100000}};
 const start=source.indexOf('let chatNativePending07='),end=source.indexOf('function chatPage07(){',start);
 runInNewContext(source.slice(start,end)+'\nthis.state=()=>chatNativeState07;',ctx);
 assert.equal(await ctx.chatNativeCheck07(),false);assert.equal(ctx.state(),'session');assert.equal(calls,0);
 const first=ctx.chatNativeCheck07(true,true);assert.equal(first,ctx.chatNativeCheck07(true,true));await Promise.resolve();assert.equal(calls,1);
 resolve({ok:true,enabled:true});assert.equal(await first,true);assert.equal(ctx.state(),'ready');
 assert.ok(source.includes('id=\\"chat-reconnect07\\"'));assert.ok(source.includes("void refreshNative(true,true)"));
 assert.ok(source.includes('p.nativeAssistantSend({messages,freeConfirmed:true})'));
});

test('account renewal remembers identity only, never treats an expired session as verified',async()=>{
 const a=await read('../auth/android/InventoryAuthTransport.java'),p=await read('../auth/android/InventoryGooglePlugin.java');
 const ui=await read('../auth/android/google-auth-ui.js');
 assert.match(a,/accountRenewalIdentity\(\)/);assert.match(a,/if\(hadToken\)persistRecord\(""\)/);
 assert.match(a,/token\.isEmpty\(\)\?null:token/);
 assert.match(a,/if \(sessionToken == null \|\| expiresAt <= System.currentTimeMillis\(\)\) \{\s*expireLocal\(\);\s*return new State\(false, false, 0\)/);
 assert.match(p,/attemptedAccountExpiry==previous\.expiredAt/);
 assert.match(p,/requestAssistantCredential\(call,previous,challenge,false,true\)/);
 assert.match(p,/if\(accountMode\)completeAccountStatus\(call,verified\)/);
 assert.match(ui,/accountRemembered===true/);assert.match(ui,/addEventListener\('online',resumeAccount\)/);
});
