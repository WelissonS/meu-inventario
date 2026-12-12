// Owner-authenticated assistant page for the existing API origin. No inventory storage or automatic generation.
export function assistantPrivatePage07(version){
 const nonce=crypto.randomUUID().replaceAll('-','');
 const client=()=>{
  const $=s=>document.querySelector(s),feed=$('#feed'),form=$('#form'),input=$('#message'),mode=$('#mode'),send=$('#send'),status=$('#status'),fresh=$('#fresh');
  const history={openrouter:[],gemini:[]};let busy=false;
  const providerName=p=>p==='openrouter'?'OpenRouter':'Gemini';
  function add(role,text){const el=document.createElement('article'),label=document.createElement('small'),body=document.createElement('div');el.className=role==='Você'?'user':'assistant';label.textContent=role;body.textContent=text;el.append(label,body);feed.append(el);el.scrollIntoView({block:'nearest'})}
  function show(){feed.replaceChildren();add('Assistente','Olá! Converse comigo em português. Não tenho acesso automático ao seu estoque. Escolha um provedor e envie apenas informações que deseja compartilhar.');for(const m of history[mode.value])add(m.role==='user'?'Você':providerName(mode.value),m.text)}
  function setBusy(v){busy=v;mode.disabled=send.disabled=fresh.disabled=v;status.textContent=v?'Aguardando resposta…':'Nenhuma consulta automática.'}
  async function json(res,max=65536){if(!res.headers.get('content-type')?.includes('application/json')||!res.body)throw Error('unavailable');const rd=res.body.getReader(),dec=new TextDecoder('utf-8',{fatal:true});let raw='',n=0;try{for(;;){const {done,value}=await rd.read();if(done)break;n+=value.byteLength;if(n>max){await rd.cancel();throw Error('unavailable')}raw+=dec.decode(value,{stream:true})}raw+=dec.decode()}finally{rd.releaseLock()}return JSON.parse(raw)}
  mode.onchange=show;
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
    if(!res.ok||r.ok!==true||r.provider!==p||r.model!==model||r.automaticRetry!==false||r.paidFallback!==false||r.inventoryWritesEnabled!==false||typeof r.answer!=='string'||!r.answer.trim()||r.answer.length>12000)throw Error('unavailable');
    history[p].push({role:'user',text:q},{role:'assistant',text:r.answer});history[p]=history[p].slice(-40);add(providerName(p),r.answer);
   }catch(e){add('Sistema',e.message==='quota'?'Limite ou franquia não confirmada. A IA foi bloqueada.':e.message==='not_released'?'Este provedor ainda não está liberado. Nenhuma geração foi solicitada.':'Não foi possível confirmar a resposta. Não houve repetição automática.')}
   finally{setBusy(false)}
  };
  show();
 };
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Assistente | Meu Inventário</title><style nonce="'+nonce+'">:root{color-scheme:light dark;--accent:#17663d}*{box-sizing:border-box}body{font:16px/1.5 system-ui;margin:0;background:Canvas;color:CanvasText}main{max-width:780px;margin:auto;padding:18px;display:flex;flex-direction:column;min-height:100dvh;gap:12px}h1{font-size:24px;margin:0}header{display:flex;align-items:center;justify-content:space-between;gap:8px}p{margin:0}small{display:block;font-size:12px;opacity:.8}button,select,textarea{font:inherit;color:inherit;background:Canvas;border:1px solid GrayText;border-radius:10px;padding:10px}button{cursor:pointer}button:disabled{opacity:.6}.primary{background:var(--accent);color:#fff;border:0}#feed{flex:1;display:flex;flex-direction:column;gap:12px;min-height:220px}article{max-width:94%;padding:12px 14px;border:1px solid GrayText;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}.user{align-self:flex-end;background:var(--accent);color:#fff;border:0}.assistant{align-self:flex-start}form{display:flex;gap:8px;align-items:flex-end}textarea{flex:1;min-width:0;resize:vertical}label{font-size:13px}a{color:inherit}</style></head><body><main><header><div><small>MEU INVENTÁRIO</small><h1>Assistente</h1></div><button id="fresh" type="button">Nova conversa</button></header><label for="mode">Provedor de IA</label><select id="mode"><option value="openrouter">OpenRouter · modelo gratuito</option><option value="gemini">Gemini · sujeito à liberação</option></select><div id="feed" role="log" aria-live="polite"></div><p id="status" role="status">Nenhuma consulta automática.</p><form id="form"><textarea id="message" rows="2" maxlength="600" required placeholder="Digite sua pergunta…" aria-label="Mensagem"></textarea><button id="send" class="primary" type="submit">Enviar</button></form><small>Conversa temporária. Não altera produtos nem anexa o estoque. Feche esta aba para voltar ao aplicativo.</small></main><script nonce="'+nonce+'">('+client.toString()+')();</script></body></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
