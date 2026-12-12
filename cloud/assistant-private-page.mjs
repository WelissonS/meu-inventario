// Owner-authenticated assistant page for the existing API origin. No inventory storage or automatic generation.
export function assistantPrivatePage07(version){
 const nonce=crypto.randomUUID().replaceAll('-','');
 const client=()=>{
  const $=s=>document.querySelector(s),feed=$('#feed'),form=$('#form'),input=$('#message'),mode=$('#mode'),send=$('#send'),status=$('#status'),fresh=$('#fresh');

// Explicit local conversation archive. No inventory data or automatic transmission.
function mountConversationArchive07(storageKey,controls,getMessages,restoreMessages,isBusy){
 const {save,open,remove,status}=controls,limit=12,byteLimit=256*1024;
 const fail=()=>{status.textContent='Histórico não confirmado. As conversas abertas continuam disponíveis nesta tela.'};
 const validMessages=a=>Array.isArray(a)&&a.length>=2&&a.length<=40&&a.length%2===0&&a.every((m,i)=>m&&m.role===(i%2?'assistant':'user')&&typeof m.text==='string'&&m.text.trim()&&m.text.length<=(i%2?12000:600)&&(!Object.hasOwn(m,'source')||['local','openrouter','gemini','system'].includes(m.source)));
 function read(){
  const raw=localStorage.getItem(storageKey);
  if(raw===null)return {raw:null,records:[]};
  if(new TextEncoder().encode(raw).length>byteLimit)throw Error('archive_size');
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>limit||!records.every(x=>x&&typeof x.id==='string'&&/^[a-f0-9-]{36}$/.test(x.id)&&typeof x.title==='string'&&x.title.length<=60&&Number.isSafeInteger(x.at)&&x.at>0&&validMessages(x.messages))||new Set(records.map(x=>x.id)).size!==records.length)throw Error('archive_invalid');
  return {raw,records};
 }
 async function write(action){
  if(isBusy())return;
  if(!globalThis.isSecureContext||typeof navigator.locks?.request!=='function'){fail();return}
  try{await navigator.locks.request(storageKey+'-lock',{mode:'exclusive'},()=>{
   const before=read(),next=action(before.records);
   if(next===null)return;
   const raw=JSON.stringify(next);
   if(next.length>limit||new TextEncoder().encode(raw).length>byteLimit){status.textContent='Limite local atingido. Remova uma conversa salva antes de adicionar outra.';return}
   if(localStorage.getItem(storageKey)!==before.raw)throw Error('archive_changed');
   localStorage.setItem(storageKey,raw);if(localStorage.getItem(storageKey)!==raw)throw Error('archive_unconfirmed');
   refresh();status.textContent='Histórico atualizado neste dispositivo.';
  })}catch{fail()}
 }
 function refresh(){
  try{const {records}=read(),selected=open.value;open.replaceChildren();const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Conversas salvas ('+records.length+'/'+limit+')';open.append(placeholder);
   for(const x of records){const o=document.createElement('option');o.value=x.id;o.textContent=x.title+' · '+new Date(x.at).toLocaleDateString('pt-BR');open.append(o)}
   open.value=records.some(x=>x.id===selected)?selected:'';
  }catch{fail()}
 }
 save.onclick=()=>{if(isBusy())return;const messages=getMessages();if(!validMessages(messages)){status.textContent='Envie uma pergunta antes de salvar.';return}
  if(!confirm('Salvar uma cópia desta conversa neste navegador? Ela ficará disponível para quem tiver acesso a este dispositivo.'))return;
  const snapshot=JSON.parse(JSON.stringify(messages));write(records=>[{id:crypto.randomUUID(),title:snapshot[0].text.trim().slice(0,60),at:Date.now(),messages:snapshot},...records]);
 };
 open.onchange=()=>{if(isBusy()||!open.value)return;try{const x=read().records.find(r=>r.id===open.value);if(!x)return;if(getMessages().length&&!confirm('Abrir esta conversa salva? Salve a conversa atual antes, se desejar conservá-la.')){open.value='';return}restoreMessages(JSON.parse(JSON.stringify(x.messages)));status.textContent='Conversa aberta. Nada foi enviado automaticamente.';open.value=''}catch{fail()}};
 remove.onclick=()=>{if(isBusy())return;const ids=readSafe();if(!ids.length){status.textContent='Não há conversas salvas.';return}const choices=ids.map((x,i)=>(i+1)+'. '+x.title).join('\n');const answer=prompt('Número da conversa a excluir do histórico local:\n'+choices);if(answer===null)return;const ix=Number(answer)-1;if(!Number.isInteger(ix)||ix<0||ix>=ids.length)return;const selected=ids[ix];if(!confirm('Excluir somente esta conversa salva? '+selected.title))return;write(records=>records.filter(x=>x.id!==selected.id))};
 function readSafe(){try{return read().records}catch{fail();return []}}
 refresh();
}

  const history={openrouter:[],gemini:[]};let busy=false;
  const providerName=p=>p==='openrouter'?'OpenRouter':'Gemini';
  function add(role,text){const el=document.createElement('article'),label=document.createElement('small'),body=document.createElement('div');el.className=role==='Você'?'user':'assistant';label.textContent=role;body.textContent=text;el.append(label,body);feed.append(el);el.scrollIntoView({block:'nearest'})}
  function show(){feed.replaceChildren();add('Assistente','Olá! Converse comigo em português. Não tenho acesso automático ao seu estoque. Você pode preparar uma pergunta com os dados selecionados no aplicativo ou digitar uma mensagem. Escolha um provedor e envie apenas informações que deseja compartilhar.');for(const m of history[mode.value])add(m.role==='user'?'Você':providerName(mode.value),m.text)}
  function setBusy(v){busy=v;mode.disabled=send.disabled=fresh.disabled=$('#save').disabled=$('#open').disabled=$('#remove').disabled=v;status.textContent=v?'Aguardando resposta…':'Nenhuma consulta automática.'}
  async function json(res,max=65536){if(!res.headers.get('content-type')?.includes('application/json')||!res.body)throw Error('unavailable');const rd=res.body.getReader(),dec=new TextDecoder('utf-8',{fatal:true});let raw='',n=0;try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>max){await rd.cancel();throw Error('unavailable')}raw+=dec.decode(value,{stream:true})}raw+=dec.decode()}finally{rd.releaseLock()}return JSON.parse(raw)}
  function archiveMode(){mountConversationArchive07('meu-inventario-assistant-archive-v1-'+mode.value,{save:$('#save'),open:$('#open'),remove:$('#remove'),status:$('#archive-status')},()=>history[mode.value],rows=>{history[mode.value]=rows;show()},()=>busy)}
  mode.onchange=()=>{show();archiveMode()};
  fresh.onclick=()=>{if(busy)return;if(history[mode.value].length&&!confirm('Iniciar uma nova conversa neste provedor?'))return;history[mode.value]=[];show()};
  form.onsubmit=async e=>{
   e.preventDefault();if(busy)return;const q=input.value.trim();if(!q||q.length>600)return;
   const p=mode.value,isOR=p==='openrouter',model=isOR?'nvidia/nemotron-3.5-super-vl:free':'gemini-3.5-flash-lite';
   if(!confirm('Enviar a mensagem e até três pares anteriores desta conversa a '+providerName(p)+'? Somente a rota gratuita, sem repetir automaticamente. Não inclua dados privados.'))return;
   setBusy(true);input.value='';add('Você',q);
   try{
    const base=isOR?'/v1/assistant/openrouter':'/v1/assistant';
    const pre=await fetch(base+'/status',{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
    const gate=await json(pre,8192);
    if(!pre.ok||gate.ok!==true||gate.enabled!==true||gate.provider!==p||gate.model!==model||gate.paidFallback!==false||gate.inventoryWritesEnabled!==false)throw Error('not_released');
    let previous=history[p].slice(-6);
    if(isOR){previous=previous.map(m=>({role:m.role,text:m.text.slice(0,1600)}));while(previous.length&&new TextEncoder().encode(JSON.stringify([...previous,{role:'user',text:q}])).length>6000)previous.splice(0,2)}
    else previous=previous.map(m=>({role:m.role,text:m.text.slice(0,m.role==='user'?600:2000)}));
    const payload=isOR?{freeConfirmed:true,messages:[...previous,{role:'user',text:q}]}:{freeConfirmed:true,message:q,history:previous};
    const res=await fetch(base+'/chat',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json','X-Inventory-Intent':'assistant-chat-v1'},body:JSON.stringify(payload),signal:AbortSignal.timeout(45000)});
    const r=await json(res);
    if(res.status===429)throw Error('quota');
    if(r.error==='chat_delivery_unconfirmed')throw Error(r.transportIssue==='timeout'?'provider_timeout':'provider_connection');
    if(r.error==='chat_provider_invalid_json'||r.error==='chat_response_invalid')throw Error('provider_response');
    if(r.error==='chat_provider_unavailable')throw Error('provider_http');
    if(!res.ok||r.ok!==true||r.provider!==p||r.model!==model||r.automaticRetry!==false||r.paidFallback!==false||r.inventoryWritesEnabled!==false||typeof r.answer!=='string'||!r.answer.trim()||r.answer.length>12000)throw Error('unavailable');
    history[p].push({role:'user',text:q},{role:'assistant',text:r.answer});history[p]=history[p].slice(-40);add(providerName(p),r.answer);
   }catch(e){add('Sistema',e.message==='quota'?'Limite ou franquia não confirmada. A IA foi bloqueada.':e.message==='not_released'?'Este provedor ainda não está liberado. Nenhuma geração foi solicitada.':e.message==='provider_timeout'?'O provedor não respondeu dentro do prazo. Não houve repetição automática.':e.message==='provider_connection'?'Falha de conexão com o provedor. Não houve repetição automática.':e.message==='provider_response'?'O provedor retornou uma resposta inválida ou vazia. Não houve repetição automática.':e.message==='provider_http'?'O provedor recusou a solicitação. Não houve repetição automática.':'Não foi possível confirmar a resposta. Não houve repetição automática.')}
   finally{setBusy(false)}
  };

  function acceptInventoryDraft07(){
   const parent=window.opener,origin='https://welissons.github.io',match=/^#draft=([a-f0-9-]{36})$/.exec(location.hash);
   if(!parent||!match)return;
   const nonce=match[1];let timeout;
   const stop=()=>{removeEventListener('message',receive);clearTimeout(timeout)};
   function receive(e){
    if(e.origin!==origin||e.source!==parent||!e.data||e.data.type!=='inventory-draft-v1'||e.data.nonce!==nonce||typeof e.data.text!=='string'||!e.data.text.trim()||e.data.text.length>600)return;
    if(busy||input.value){stop();status.textContent='Não substituí a mensagem já digitada. Cole o contexto manualmente se desejar.';return}
    stop();input.value=e.data.text;status.textContent='Rascunho recebido do inventário. Confira antes de enviar.';
    try{parent.postMessage({type:'inventory-draft-received-v1',nonce},origin)}catch{}
    try{historyReplace()}catch{}
   }
   function historyReplace(){window.history.replaceState(null,'',location.pathname)}
   addEventListener('message',receive);
   timeout=setTimeout(stop,120000);
   try{parent.postMessage({type:'inventory-draft-ready-v1',nonce},origin)}catch{stop()}
  }

  show();archiveMode();acceptInventoryDraft07();
 };
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Assistente | Meu Inventário</title><style nonce="'+nonce+'">:root{color-scheme:light dark;--accent:#17663d}*{box-sizing:border-box}body{font:16px/1.5 system-ui;margin:0;background:Canvas;color:CanvasText}main{max-width:780px;margin:auto;padding:18px;display:flex;flex-direction:column;min-height:100dvh;gap:12px}h1{font-size:24px;margin:0}header{display:flex;align-items:center;justify-content:space-between;gap:8px}p{margin:0}small{display:block;font-size:12px;opacity:.8}button,select,textarea{font:inherit;color:inherit;background:Canvas;border:1px solid GrayText;border-radius:10px;padding:10px}button{cursor:pointer}button:disabled{opacity:.6}.primary{background:var(--accent);color:#fff;border:0}#feed{flex:1;display:flex;flex-direction:column;gap:12px;min-height:220px}article{max-width:94%;padding:12px 14px;border:1px solid GrayText;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}.user{align-self:flex-end;background:var(--accent);color:#fff;border:0}.assistant{align-self:flex-start}form{display:flex;gap:8px;align-items:flex-end}textarea{flex:1;min-width:0;resize:vertical}label{font-size:13px}a{color:inherit}.archive{display:flex;gap:6px;flex-wrap:wrap}.archive select{flex:1;min-width:130px}.archive button{font-size:13px}</style></head><body><main><header><div><small>MEU INVENTÁRIO</small><h1>Assistente</h1></div><button id="fresh" type="button">Nova conversa</button></header><label for="mode">Provedor de IA</label><select id="mode"><option value="openrouter">OpenRouter · modelo gratuito</option><option value="gemini">Gemini · sujeito à liberação</option></select><div class="archive"><button id="save" type="button">Salvar conversa</button><select id="open" aria-label="Conversas salvas"></select><button id="remove" type="button">Excluir salva</button></div><small id="archive-status">Histórico opcional no dispositivo.</small><div id="feed" role="log" aria-live="polite"></div><p id="status" role="status">Nenhuma consulta automática.</p><form id="form"><textarea id="message" rows="2" maxlength="600" required placeholder="Digite sua pergunta…" aria-label="Mensagem"></textarea><button id="send" class="primary" type="submit">Enviar</button></form><small>Histórico salvo somente quando solicitado. Ao enviar uma nova mensagem, até três pares anteriores da conversa aberta podem ser enviados ao mesmo provedor. Não altera produtos nem anexa o estoque. Feche esta aba para voltar ao aplicativo.</small></main><script nonce="'+nonce+'">('+client.toString()+')();</script></body></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
