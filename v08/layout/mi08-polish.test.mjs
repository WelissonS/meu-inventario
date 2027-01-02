import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Script,runInNewContext} from 'node:vm';
import {applyLayout} from './mi08-layout.mjs';
import {applyPolish,automaticLocal,productQuickActions} from './mi08-polish.mjs';
const base=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const out=applyPolish(applyLayout(base));
const source=out.slice(out.indexOf('<script>')+8,out.lastIndexOf('</script>'));
test('modern chat keeps the original callable contract and syntax',()=>{
 new Script(source);
 const begin=source.indexOf('function chatPage07(){');
 const end=source.indexOf(' const feed=',begin);
 const markup=JSON.parse(source.slice(source.indexOf('main.innerHTML=',begin)+15,end).trim().replace(/;$/,''));
 for(const id of ['chat-new07','chat-context07','chat-save07','chat-open07','chat-remove07','chat-archive-status07','chat-feed07','chat-prompts07','chat-mode07','chat-form07','chat-input07','chat-mode-note07','chat-copy07','chat-connect07','chat-import07','chat-private-link07']){
  assert.equal(markup.split('id="'+id+'"').length-1,1,id);
 }
 assert.match(markup,/Como posso ajudar\?/);
 assert.match(markup,/value="auto">Automático/);assert.doesNotMatch(markup,/Gemini · não liberado|Histórico local · salve/);assert.match(source,/fillStyle='#fff';g.fillRect\(0,0,c.width,c.height\);g.drawImage\(im/);
 assert.match(markup,/Anexos diretos ainda não estão integrados/);
 assert.match(markup,/id="mi08-dictate" aria-label="Ditar mensagem"/);
 assert.match(source,/if\(!window\.MI08NativeAssistant\(\)&&!confirm\('Enviar esta mensagem/);
 assert.match(source,/p\.nativeAssistantSend\(\{messages,freeConfirmed:true\}\)/);
 assert.match(source,/openAssistantDraft07\(q,note,submit\)/);
 assert.match(source,/mountConversationArchive07\(key\+'-assistant-archive-v1'/);
 assert.match(source,/const provider='openrouter';/);
});
test('automatic only routes known inventory requests to local, never bypasses remote approval',()=>{
 for(const q of ['resumodoestoque','meuestoque','vencimentos','emuso','reposicao'])assert.equal(automaticLocal(q),true);
 for(const q of ['pesquise','analisefoto','comoutilizaromeuproduto','apagar','meuestoqueepesquise',''])assert.equal(automaticLocal(q),false);
});
test('groups unify research and AI without removing the catalog settings route',()=>{
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const runtime=source.slice(start,end);
 const keys=['conta08','sync08','local08','backup','aparencia','alertas','pesquisa','ia08','nuvem','update08','sobre','diag08'];
 const moved=[],rows=keys.map(k=>({key:k,getAttribute:()=> "openSet06('"+k+"')"}));
 const list={children:rows,before(h,g){moved.push([h.textContent,g.rows.map(r=>r.key)])},remove(){this.removed=true}};
 const ctx={window:{},set06:null,settings06:()=>42,cloudReadSettings07:()=>'<p>old protected services</p>',ico:()=>'',CLOUD_READ_ORIGIN07:'https://example.invalid',document:{addEventListener(){},querySelector:()=>list,createElement:()=>({rows:[],append(r){this.rows.push(r)}})}};
 runInNewContext(runtime,ctx);assert.equal(ctx.settings06({}),42);assert.equal(list.removed,true);
 assert.deepEqual(moved.map(g=>g[1]).flat(),keys.filter(k=>k!=='pesquisa'));
 const services=ctx.cloudReadSettings07();for(const name of ['Google Drive','GitHub','Cloudflare','OpenRouter','Gemini','Tavily'])assert.ok(services.includes(name));assert.match(services,/old protected services/);
});
test('layout contains no new remote endpoints or inventory mutation',()=>{
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 assert.doesNotMatch(source.slice(start,end),/\bfetch\(|\blocalStorage\b|\bsave\(|\.click\(/);
 assert.match(out,/mi08-usage-meter/);
});
test('native sync hides status only in APK overlay without changing eligibility',async()=>{
 const ui=await readFile(new URL('../storage/android/automatic-sync-ui.js',import.meta.url),'utf8');
 assert.match(ui,/if\(window\.MI08\)return; \/\/ User preference/);
 assert.match(ui,/automaticPairedTrial\(\{expectedLocalHash:hash\}\)/);
 assert.match(ui,/browsing\.has\(view\)/);
});

test('outside taps and input focus dismiss history without intercepting the destination',()=>{
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const listeners={},inside={},outside={},panel={open:true,contains:t=>t===inside};
 const ctx={window:{},settings06:()=>{},cloudReadSettings07:()=>'',document:{addEventListener:(type,fn)=>listeners[type]=fn,querySelectorAll:()=>panel.open?[panel]:[]}};
 runInNewContext(source.slice(start,end),ctx);
 listeners.pointerdown({target:inside});assert.equal(panel.open,true);
 listeners.pointerdown({target:outside});assert.equal(panel.open,false);
 panel.open=true;listeners.focusin({target:outside});assert.equal(panel.open,false);
});

test('native input is explicit, retains paste validation and never sends dictation automatically',async()=>{
 const native=await readFile(new URL('../android/InventoryInputPlugin.java',import.meta.url),'utf8');
 const build=await readFile(new URL('../android/prepare-native.mjs',import.meta.url),'utf8');
 assert.match(native,/hasWindowFocus\(\)/);assert.match(native,/getPrimaryClip\(\)/);
 assert.match(native,/RecognizerIntent\.ACTION_RECOGNIZE_SPEECH/);assert.match(native,/EXTRA_LANGUAGE,"pt-BR"/);
 assert.match(build,/registerPlugin\(InventoryInputPlugin.class\)/);
 assert.match(source,/await window\.MI08PasteText\(\),u=urlIn0612\(t\)/);
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const win={Capacitor:{Plugins:{InventoryInput:{pasteText:async()=>({text:'https://example.invalid/product'}),dictate:async()=>({text:'meu estoque'})}}}};
 const events=[],input={isConnected:true,value:'',dispatchEvent:e=>events.push(e.type)},button={disabled:false},note={textContent:''};
 const ctx={window:win,settings06:()=>{},cloudReadSettings07:()=>'',document:{addEventListener(){}},Event,confirm:()=>true};
 runInNewContext(source.slice(start,end),ctx);
 assert.equal(await win.MI08PasteText(),'https://example.invalid/product');
 await win.MI08Dictate(button,input,note);
 assert.equal(input.value,'meu estoque');assert.deepEqual(events,['input']);assert.equal(button.disabled,false);
 assert.match(source,/g.rotate\(direction===-1\?-Math.PI\/2:Math.PI\/2\)/);
 assert.match(source,/applyPhoto06\('new',rotated\)/);
});

test('cloud service marks are bundled and are rendered beside existing names and links',()=>{
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const ctx={window:{},settings06:()=>{},cloudReadSettings07:()=>'',ico:()=>'',CLOUD_READ_ORIGIN07:'https://example.invalid',document:{addEventListener(){}}};
 runInNewContext(source.slice(start,end),ctx);
 const html=ctx.cloudReadSettings07();
 for(const name of ['Cloudflare','OpenRouter','Gemini','Tavily']){
  assert.ok(html.includes('<title>'+name+'</title>'),name);
  assert.ok(html.includes('<strong>'+name+'</strong>'),name);
 }
 assert.doesNotMatch(html,/<img\b|<script\b|<foreignObject\b/i);
 assert.equal((html.match(/class="mi08-brand"/g)||[]).length,6);
});

test('dictation handles cancellation, missing service, permission, busy, detached input and preserves draft',async()=>{
 const native=await readFile(new URL('../android/InventoryInputPlugin.java',import.meta.url),'utf8');
 const dictate=native.slice(native.indexOf('public void dictate('),native.indexOf('@ActivityCallback'));
 assert.doesNotMatch(dictate,/hasWindowFocus\(/);
 assert.match(dictate,/Lifecycle\.State\.RESUMED/);
 assert.match(dictate,/ActivityNotFoundException/);assert.match(dictate,/SecurityException/);
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const events=[],input={isConnected:true,value:'rascunho',dispatchEvent:e=>events.push(e.type)},button={disabled:false},note={textContent:''};
 let consent=true,calls=0,handler=async()=>({text:'novo'});
 const plugin={dictate:async()=>{calls++;return handler()}};
 const win={Capacitor:{Plugins:{InventoryInput:plugin}}};
 runInNewContext(source.slice(start,end),{window:win,settings06:()=>{},cloudReadSettings07:()=>'',document:{addEventListener(){}},Event,confirm:()=>consent});
 consent=false;await win.MI08Dictate(button,input,note);assert.equal(calls,0);
 consent=true;button.disabled=true;await win.MI08Dictate(button,input,note);assert.equal(calls,0);button.disabled=false;
 for(const [code,message] of [['cancelled',/^$/],['speech_no_handler',/Nenhum serviço/],['speech_permission',/permissões/],['speech_inactive',/Volte ao aplicativo/],['speech_empty',/Nenhuma fala/],['busy',/andamento/]]){
  handler=async()=>{throw {code}};await win.MI08Dictate(button,input,note);
  assert.match(note.textContent,message);assert.equal(input.value,'rascunho');assert.equal(button.disabled,false);
 }
 handler=async()=>({text:'  '});await win.MI08Dictate(button,input,note);assert.match(note.textContent,/Nenhuma fala/);
 handler=async()=>{input.isConnected=false;return {text:'não inserir'}};await win.MI08Dictate(button,input,note);assert.equal(input.value,'rascunho');assert.equal(button.disabled,false);input.isConnected=true;
 handler=async()=>({text:'novo'});await win.MI08Dictate(button,input,note);assert.equal(input.value,'rascunho novo');assert.deepEqual(events,['input']);assert.equal(note.textContent,'');
 input.value='a'.repeat(599);await win.MI08Dictate(button,input,note);assert.equal(input.value.length,600);
 delete win.Capacitor.Plugins.InventoryInput;await win.MI08Dictate(button,input,note);assert.match(note.textContent,/microfone do teclado/);
});

test('rotate local and remote previews safely, keep source on failure and ignore stale callbacks',()=>{
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const local='data:image/png;base64,AAAA',remote='https://example.invalid/product.png',rotated='data:image/jpeg;base64,BBBB';
 const preview={isConnected:true,closest:()=>({open:true})},images=[],alerts=[],commits=[],draws=[];
 class FakeImage{constructor(){images.push(this);this.naturalWidth=800;this.naturalHeight=400}removeAttribute(){}}
 const ctx={window:{},settings06:()=>{},cloudReadSettings07:()=>'',captured:local,URL,Image:FakeImage,setTimeout:()=>1,clearTimeout(){},alert:m=>alerts.push(m),applyPhoto06:(t,v)=>{commits.push([t,v]);ctx.captured=v},document:{addEventListener(){},getElementById:()=>preview,createElement:()=>({getContext:()=>({fillRect(){},translate(){},rotate:r=>draws.push(r),drawImage(){}}),toDataURL:()=>rotated})}};
 runInNewContext(source.slice(start,end),ctx);
 const rotate=ctx.window.MI08RotateNew;
 rotate(-1);assert.equal(images[0].crossOrigin,undefined);images[0].onload();assert.deepEqual(commits,[['new',rotated]]);assert.equal(draws[0],-Math.PI/2);
 ctx.captured=remote;rotate(1);assert.equal(images[1].crossOrigin,'anonymous');assert.equal(images[1].referrerPolicy,'no-referrer');rotate(1);assert.equal(images.length,2);images[1].onload();assert.equal(draws[1],Math.PI/2);assert.equal(ctx.captured,rotated);
 ctx.captured=remote;rotate(1);images[2].onerror();assert.equal(ctx.captured,remote);assert.match(alerts.at(-1),/original foi mantida/);
 rotate(1);ctx.captured=local;images[3].onload();assert.equal(ctx.captured,local);assert.equal(commits.length,2);
 ctx.captured='http://example.invalid/a.png';rotate(1);assert.equal(images.length,4);assert.match(alerts.at(-1),/HTTPS/);
});

test('product ficha actions use original handlers and escape barcode and product identity',()=>{
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const encode=s=>esc(JSON.stringify(s)),icon=()=>'<svg></svg>',has=v=>typeof v==='string'&&!!v.trim();
 const id='p"1<',a={barcode:'123<script>'},snapshot=JSON.stringify(a);
 const markup=productQuickActions(id,a,encode,esc,icon,has);
 assert.match(markup,/aria-label="Ações do produto"/);
 assert.ok(markup.includes('onclick="addForm('+encode(id)+')"'));
 assert.ok(markup.includes('onclick="photoMenu06('+encode(id)+')"'));
 assert.match(markup,/123&lt;script&gt;/);assert.doesNotMatch(markup,/<script>/);
 assert.equal(JSON.stringify(a),snapshot);
 assert.doesNotMatch(productQuickActions(id,{},encode,esc,icon,has),/Código de barras/);
 const start=source.indexOf('detail=function(id){',source.indexOf('function src0613(a){'));
 const end=source.indexOf('// ---------- produto parecido ----------',start);
 const detail=source.slice(start,end);
 assert.match(detail,/productQuickActions\(id,a,encode,escape,icon,has\)/);
 assert.equal((detail.match(/Adicionar unidades/g)||[]).length,1);
 assert.match(detail,/editProd0613/);assert.match(detail,/consumptionDetail/);assert.match(detail,/Histórico/);assert.match(detail,/Nenhuma unidade ativa/);
 const unit=source.slice(source.indexOf('function unit0613(x,cls){'),source.indexOf('function src0613(a){'));
 assert.match(unit,/Lote: \$\{E\(x\.lot\)\}/);assert.match(unit,/remaining03/);assert.match(unit,/finish/);assert.match(unit,/move/);
});

test('Android assistant handoff copies only explicit bounded drafts and preserves protected origin',async()=>{
 const native=await readFile(new URL('../android/InventoryInputPlugin.java',import.meta.url),'utf8');
 const copy=native.slice(native.indexOf('public void copyDraft('),native.indexOf('public void dictate('));
 assert.match(copy,/text.length\(\)>600/);assert.match(copy,/Lifecycle\.State\.RESUMED/);
 assert.match(copy,/setPrimaryClip\(clip\)/);assert.match(copy,/EXTRA_IS_SENSITIVE/);
 assert.doesNotMatch(copy,/https?:|startActivity|fetch\(/);
 const start=source.indexOf('(function polishRuntime(){'),end=source.indexOf('hydrate04();\nrender();',start);
 const writes=[],webWrites=[];
 const win={Capacitor:{isNativePlatform:()=>true,Plugins:{InventoryInput:{copyDraft:async payload=>{writes.push(payload.text);return {copied:true}}}}}};
 const ctx={window:win,location:{origin:'https://localhost'},navigator:{clipboard:{writeText:async t=>webWrites.push(t)}},settings06:()=>{},cloudReadSettings07:()=>'',document:{addEventListener(){}}};
 runInNewContext(source.slice(start,end),ctx);
 assert.equal(win.MI08NativeAssistant(),true);
 await assert.rejects(()=>win.MI08CopyDraft(''));await assert.rejects(()=>win.MI08CopyDraft('x'.repeat(601)));
 assert.deepEqual(writes,[]);await win.MI08CopyDraft('rascunho fictício');assert.deepEqual(writes,['rascunho fictício']);assert.deepEqual(webWrites,[]);
 win.Capacitor.Plugins.InventoryInput.copyDraft=async()=>({copied:false});
 await assert.rejects(()=>win.MI08CopyDraft('falha'));assert.deepEqual(webWrites,[]);
 ctx.location.origin='https://welissons.github.io';await win.MI08CopyDraft('web');assert.deepEqual(webWrites,['web']);
 const draft=source.slice(source.indexOf('function openAssistantDraft07'),source.indexOf('function openAssistantInventoryContext07'));
 assert.match(draft,/MI08NativeAssistant\(\)/);assert.match(draft,/MI08CopyDraft\(text\)/);
 assert.match(draft,/noopener noreferrer/);assert.doesNotMatch(draft,/fetch\(|app-chat|encodeURIComponent\(text\)/);
 const direct=source.slice(source.indexOf('async function chatAppStatus07'),source.indexOf('async function chatRemoteSend07'));
 assert.match(direct,/location.origin!=='https:\/\/welissons.github.io'/);
 assert.match(direct,/p.paidFallback!==false/);assert.match(direct,/freeConfirmed:true/);
 assert.match(source,/chatDirectReady07\|\|window.MI08NativeAssistant\(\)/);
});

test('native direct chat uses bridge only when available and connected; no browser fallback',async()=>{
 const start=source.indexOf('async function chatAppStatus07'),end=source.indexOf('async function chatRemoteSend07');
 const calls=[];let enabled=false,ready=false;
 const p={nativeAssistantStatus:async()=>({ok:true,enabled}),nativeAssistantSend:async body=>{calls.push(body);return {ok:true,answer:'Resposta fictícia'}}};
 const ctx={window:{MI08NativeAssistant:()=>true,MI08NativeChatBridge:()=>p},location:{origin:'https://localhost'},chatDirectReady07:false,TextEncoder,fetch:()=>{throw Error('web fetch forbidden')}};
 runInNewContext(source.slice(start,end),ctx);
 assert.equal(await ctx.chatAppStatus07(),false);
 await assert.rejects(()=>ctx.chatOrSend07('teste',[]),/assistant_unavailable/);assert.equal(calls.length,0);
 enabled=true;assert.equal(await ctx.chatAppStatus07(),true);ctx.chatDirectReady07=true;
 assert.equal(await ctx.chatOrSend07('teste',[]),'Resposta fictícia');
 assert.equal(JSON.stringify(calls[0]),JSON.stringify({messages:[{role:'user',text:'teste'}],freeConfirmed:true}));
 p.nativeAssistantSend=async()=>{throw {code:'assistant_cancelled'}};
 await assert.rejects(()=>ctx.chatOrSend07('teste',[]),/assistant_cancelled/);
 assert.match(source,/cancelled=true;chatDraft07=q;return/);
});
