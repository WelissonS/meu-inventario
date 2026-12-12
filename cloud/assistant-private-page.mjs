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
  $('#paste-draft').onclick=async()=>{if(busy)return;try{if(!navigator.clipboard?.readText)throw Error('clipboard');const text=await navigator.clipboard.readText();if(busy)return;if(!text.trim()||text.length>600){status.textContent='O rascunho está vazio ou excede 600 caracteres. Volte ao aplicativo e copie novamente.';return}if(input.value&&!confirm('Substituir o texto já digitado pelo rascunho copiado?'))return;input.value=text;status.textContent='Rascunho colado. Confira antes de enviar.';input.focus()}catch{status.textContent='Toque e segure no campo da mensagem e escolha Colar. Nada será enviado automaticamente.';input.focus()}};
  const providerName=p=>p==='openrouter'?'OpenRouter':'Gemini';
function renderAssistantText07(el,text){
 const lines=String(text).slice(0,12000).replace(/\r\n?/g,'\n').split('\n');
 function inline(node,value){for(const part of value.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g)){if(part.startsWith('**')&&part.endsWith('**')&&part.length>4){const b=document.createElement('strong');b.textContent=part.slice(2,-2);node.append(b)}else if(part.startsWith('`')&&part.endsWith('`')&&part.length>2){const c=document.createElement('code');c.textContent=part.slice(1,-1);node.append(c)}else node.append(document.createTextNode(part))}}
 let list=null;
 for(const line of lines){const bullet=/^\s*[-*]\s+(.+)$/.exec(line),number=/^\s*\d+\.\s+(.+)$/.exec(line),heading=/^#{1,6}\s+(.+)$/.exec(line);
  if(bullet||number){const tag=bullet?'ul':'ol';if(!list||list.tagName.toLowerCase()!==tag){list=document.createElement(tag);el.append(list)}const li=document.createElement('li');inline(li,(bullet||number)[1]);list.append(li);continue}
  list=null;if(!line.trim())continue;const block=document.createElement(heading?'h4':'p');inline(block,heading?heading[1]:line);el.append(block)
 }
}
  function add(role,text){const el=document.createElement('article'),label=document.createElement('small'),body=document.createElement('div');el.className=role==='Você'?'user':'assistant';label.textContent=role;if(role==='OpenRouter'||role==='Gemini')renderAssistantText07(body,text);else body.textContent=text;el.append(label,body);feed.append(el);el.scrollIntoView({block:'nearest'})}
  function show(){feed.replaceChildren();add('Assistente','Olá! Converse comigo em português. Não tenho acesso automático ao seu estoque. Você pode preparar uma pergunta com os dados selecionados no aplicativo ou digitar uma mensagem. Escolha um provedor e envie apenas informações que deseja compartilhar.');for(const m of history[mode.value])add(m.role==='user'?'Você':providerName(mode.value),m.text)}
function parseAssistantExchange07(raw){
 if(typeof raw!=='string'||raw.length>16000)return null;
 try{const r=JSON.parse(raw);if(!r||Object.keys(r).sort().join(',')!=='answer,kind,provider,question'||r.kind!=='meu-inventario-exchange-v1'||!['openrouter','gemini'].includes(r.provider)||typeof r.question!=='string'||!r.question.trim()||r.question.length>600||typeof r.answer!=='string'||!r.answer.trim()||r.answer.length>12000)return null;return r}catch{return null}
}
  $('#copy-exchange').onclick=async()=>{
   if(busy)return;const p=mode.value,pair=history[p].slice(-2);
   if(pair.length!==2||pair[0].role!=='user'||pair[1].role!=='assistant'){status.textContent='Envie uma pergunta e receba uma resposta antes de copiar.';return}
   const raw=JSON.stringify({kind:'meu-inventario-exchange-v1',provider:p,question:pair[0].text,answer:pair[1].text});
   if(!parseAssistantExchange07(raw)){status.textContent='Esta resposta excede o limite de importação.';return}
   if(!confirm('Copiar a última pergunta e resposta para a área de transferência? Volte ao aplicativo e use Trazer resposta da IA.'))return;
   try{await navigator.clipboard.writeText(raw);status.textContent='Pergunta e resposta copiadas. Volte ao aplicativo e toque em Trazer resposta da IA.'}catch{status.textContent='Não foi possível copiar neste navegador.'}
  };
  function setBusy(v){busy=v;mode.disabled=send.disabled=fresh.disabled=$('#copy-exchange').disabled=$('#paste-draft').disabled=$('#save').disabled=$('#open').disabled=$('#remove').disabled=v;status.textContent=v?'Aguardando resposta…':'Nenhuma consulta automática.';toolControls()}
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


  // Product tools reuse the existing protected, quota-gated endpoints. No automatic calls.
  const files=$('#product-photos'),photoSend=$('#photo-send'),researchSend=$('#research-send'),photoStatus=$('#photo-status'),researchStatus=$('#research-status'),photoPreview=$('#photo-preview'),photoResult=$('#photo-result'),researchResult=$('#research-result');
  let selectedPhotos=[],photoEpoch=0,photoUrls=[];
  const researchProducts=Object.freeze({estomazil:'Estomazil sem sabor · 5 g',closeup:'Closeup Proteção 360° Fresh Ice · 500 mL',aveia:'Jasmine Aveia Flocos Grossos · 170 g',nuvem:'Cuide-se Bem Nuvem · 400 mL',salonline:'Salon Line S.O.S Cachos Super Óleos · 500 mL'});
  const researchFields=Object.freeze({identity:'Identificação',composition:'Composição',barcode:'Código de barras',purpose:'Finalidade'});
  function toolControls(){files.disabled=busy;photoSend.disabled=busy||!selectedPhotos.length;researchSend.disabled=busy;$('#reconcile').disabled=busy;$('#research-product').disabled=$('#research-field').disabled=$('#research-name').disabled=busy}
  function resetPhotoPreview(){for(const url of photoUrls)URL.revokeObjectURL(url);photoUrls=[];photoPreview.replaceChildren()}
  function validPhotoSignature(bytes,type){
   if(type==='image/jpeg')return bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
   if(type==='image/png')return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
   if(type==='image/webp')return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
   return false;
  }
  async function decodePhoto07(f){
   if(typeof createImageBitmap==='function'){try{const b=await createImageBitmap(f);return {image:b,width:b.width,height:b.height,close:()=>b.close()}}catch{}}
   const url=URL.createObjectURL(f);
   try{const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('decode'));im.src=url});return {image:im,width:im.naturalWidth,height:im.naturalHeight,close:()=>{im.src='';URL.revokeObjectURL(url)}}}catch(e){URL.revokeObjectURL(url);throw e}
  }
  files.onchange=async()=>{
   const epoch=++photoEpoch;selectedPhotos=[];resetPhotoPreview();photoResult.replaceChildren();toolControls();
   const list=Array.from(files.files||[]);if(!list.length){photoStatus.textContent='Nenhuma fotografia selecionada.';return}
   if(list.length>3||list.some(f=>f.size<12||f.size>20*1024*1024)||list.reduce((n,f)=>n+f.size,0)>40*1024*1024){files.value='';photoStatus.textContent='Escolha 1 a 3 fotos, até 20 MiB cada e 40 MiB no total.';return}
   photoStatus.textContent='Preparando '+list.length+' fotografia(s) neste aparelho…';
   try{
    const prepared=[];
    for(const f of list){
     if(epoch!==photoEpoch)return;
     const bytes=new Uint8Array(await f.slice(0,16).arrayBuffer());
     const type=['image/jpeg','image/png','image/webp'].find(t=>validPhotoSignature(bytes,t));
     if(!type)throw Error('format');
     const decoded=await decodePhoto07(f.slice(0,f.size,type));let canvas;
     try{
      if(!decoded.width||!decoded.height||decoded.width*decoded.height>64000000)throw Error('dimensions');
      let scale=Math.min(1,1600/Math.max(decoded.width,decoded.height));canvas=document.createElement('canvas');
      let blob=null;
      for(const quality of [0.88,0.75,0.62,0.5]){
       canvas.width=Math.max(1,Math.round(decoded.width*scale));canvas.height=Math.max(1,Math.round(decoded.height*scale));
       const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('canvas');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(decoded.image,0,0,canvas.width,canvas.height);
       blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
       if(blob&&blob.type==='image/jpeg'&&blob.size>0&&blob.size<=1310720)break;
       blob=null;scale*=0.8;
      }
      if(!blob)throw Error('compressed_size');
      const output=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<output.length;i+=8192)raw+=String.fromCharCode(...output.subarray(i,i+8192));prepared.push({mimeType:'image/jpeg',data:btoa(raw),blob});
     }finally{decoded.close();if(canvas){canvas.width=0;canvas.height=0}}
    }
    if(epoch!==photoEpoch)return;
    selectedPhotos=prepared.map(({mimeType,data})=>({mimeType,data}));
    for(const x of prepared){const url=URL.createObjectURL(x.blob),im=document.createElement('img');photoUrls.push(url);im.src=url;im.alt='Fotografia preparada para análise';photoPreview.append(im)}
    photoStatus.textContent=prepared.length+' fotografia(s) pronta(s). '+Math.round(prepared.reduce((n,x)=>n+x.blob.size,0)/1024)+' KiB após redução. Confira o rótulo. Nada foi enviado.';
   }catch(e){if(epoch!==photoEpoch)return;files.value='';selectedPhotos=[];resetPhotoPreview();photoStatus.textContent=e.message==='format'?'Formato não compatível. Selecione JPEG, PNG ou WebP (não HEIC).':e.message==='dimensions'?'Fotografia acima de 64 megapixels. Reduza a resolução.':e.message==='compressed_size'?'Não foi possível reduzir a fotografia ao limite de envio.':'O navegador não conseguiu abrir ou preparar a fotografia. Tente outra imagem.'}
   finally{if(epoch===photoEpoch)toolControls()}
  };
  function resultField(container,label,value){if(typeof value!=='string'||!value.trim())return;const row=document.createElement('p'),title=document.createElement('strong');title.textContent=label+': ';row.append(title,document.createTextNode(value.slice(0,2500)));container.append(row)}
  async function toolPost(path,body,ms){
   const res=await fetch(path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(ms)});
   const r=await json(res,262144);if(res.status===429)throw Error('quota');if(!res.ok||r.ok!==true)throw Error('unavailable');return r;
  }
  photoSend.onclick=async()=>{
   if(busy||!selectedPhotos.length)return;
   if(!confirm('Enviar somente estas '+selectedPhotos.length+' fotografias preparadas ao OpenRouter gratuito para ler o rótulo? Nenhum produto será cadastrado ou alterado.'))return;
   setBusy(true);toolControls();photoResult.replaceChildren();photoStatus.textContent='Analisando rótulos…';
   try{
    const r=await toolPost('/v1/openrouter/vision',{mode:'vision',freeConfirmed:true,photoConsent:true,images:selectedPhotos},75000);
    if(r.provider!=='openrouter'||r.model!=='nvidia/nemotron-3.5-super-vl:free'||r.mode!=='vision'||r.requiresReview!==true||!r.result||typeof r.result.nome!=='string')throw Error('unavailable');
    const labels={nome:'Produto',marca:'Marca',variante:'Variante',apresentacao:'Apresentação',categoria:'Categoria sugerida',subcategoria:'Subcategoria sugerida',finalidade_rotulo:'Finalidade no rótulo',codigo_barras:'Código de barras',composicao_rotulo:'Composição no rótulo',validade_rotulo:'Validade lida',lote_fabricante:'Lote lido'};
    for(const [k,label] of Object.entries(labels))resultField(photoResult,label,r.result[k]);
    if(Array.isArray(r.result.lotes))for(const lot of r.result.lotes.slice(0,10)){if(lot&&typeof lot==='object'){const values=Object.entries(lot).filter(([k,v])=>/^(validade|validade_rotulo|lote|lote_fabricante)$/.test(k)&&typeof v==='string').map(([k,v])=>k+': '+v);resultField(photoResult,'Lote a conferir',values.join(' · '))}}
    const use=document.createElement('button');use.type='button';use.textContent='Usar identificação na conversa';use.onclick=()=>{if(busy)return;if(input.value&&!confirm('Substituir o rascunho atual pela identificação sugerida?'))return;mode.value='openrouter';show();archiveMode();input.value=('Produto sugerido pela fotografia, ainda não verificado: '+[r.result.nome,r.result.marca,r.result.variante,r.result.apresentacao].filter(v=>typeof v==='string'&&v.trim()).join(' · ')).slice(0,600);input.focus()};photoResult.append(use);
    photoStatus.textContent='Leitura concluída. Confira todos os campos no rótulo original antes de usar. Nenhum cadastro automático.';
   }catch(e){photoStatus.textContent=e.message==='quota'?'Limite ou franquia não confirmada. Análise bloqueada.':'Não foi possível confirmar a análise. Não houve repetição automática.'}
   finally{setBusy(false);toolControls()}
  };
  $('#research-product').onchange=()=>{$('#research-name-wrap').hidden=$('#research-product').value!=='custom'};
  for(const [value,label] of Object.entries(researchProducts)){const o=document.createElement('option');o.value=value;o.textContent=label;$('#research-product').append(o)}
  for(const [value,label] of Object.entries(researchFields)){const o=document.createElement('option');o.value=value;o.textContent=label;$('#research-field').append(o)}
  $('#reconcile').onclick=async()=>{
   if(busy)return;if(!confirm('Conferir o saldo Tavily para liberar uma consulta pendente? Não será feita pesquisa nem geração.'))return;
   setBusy(true);researchStatus.textContent='Conferindo a franquia…';
   try{const res=await fetch('/v1/tavily/reconcile',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(20000)});const r=await json(res,32768);if(!res.ok||r.searchCalls!==0||r.ok!==true)throw Error('pending');researchStatus.textContent=r.accountCounterConfirmed===false?'Pesquisa anterior registrada pelo comprovante de um crédito. A próxima consulta verificará a franquia gratuita.':'Nenhuma pendência de pesquisa. A próxima consulta verificará a franquia gratuita.'}
   catch{researchStatus.textContent='Saldo ainda não conciliado. Nenhuma pesquisa foi solicitada; o bloqueio permanece.'}
   finally{setBusy(false)}
  };
  researchSend.onclick=async()=>{
   if(busy)return;const productId=$('#research-product').value,field=$('#research-field').value,custom=productId==='custom',name=$('#research-name').value.trim().normalize('NFC');if(!Object.hasOwn(researchFields,field)||(!custom&&!Object.hasOwn(researchProducts,productId)))return;
   if(custom&&(name.split(/\s+/).length<2)){researchStatus.textContent='Informe também o tipo ou a variante do produto (ex.: sabonete Dove original).';return}
   if(custom&&(name.length<3||name.length>100||!/^[\p{L}\p{N}][\p{L}\p{N} .,+%°()&'’/-]*$/u.test(name)||!/\p{L}/u.test(name)||/https?|www\.|[0-9]{11,}/i.test(name))){researchStatus.textContent='Digite somente nome, marca e variante do produto (3 a 100 caracteres), sem URLs ou dados pessoais.';return}
   if(!confirm('Pesquisar '+researchFields[field]+' de '+(custom?name:researchProducts[productId])+' pelo Tavily, com reserva de um crédito gratuito? Somente os termos da pesquisa serão enviados. Não inclua dados pessoais.'))return;
   setBusy(true);toolControls();researchResult.replaceChildren();researchStatus.textContent='Consultando fontes…';
   try{
    const payload=custom?{mode:'product_lookup',freeConfirmed:true,productName:name,field}:{mode:'product_research',freeConfirmed:true,productId,field};
    const r=await toolPost('/v1/tavily/test',payload,60000);
    if(r.provider!=='tavily'||r.mode!==payload.mode||(custom?r.product?.label!==name:r.product?.id!==productId)||r.researchField!==field||r.inventoryWritesEnabled!==false||r.automaticSearch!==false||!Array.isArray(r.sources))throw Error('unavailable');
    for(const source of r.sources.slice(0,5)){
     if(!source||typeof source.title!=='string'||typeof source.url!=='string')continue;
     let url;try{url=new URL(source.url)}catch{continue}
     if(url.protocol!=='https:'||url.username||url.password||url.port||(custom?(!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url.hostname)||!/[a-z]{2,}$/.test(url.hostname)||/\.(?:local|localhost|internal|test|invalid|example|onion|home|lan)$/.test(url.hostname)):(!Array.isArray(r.allowedDomains)||!r.allowedDomains.some(d=>typeof d==='string'&&(url.hostname===d||url.hostname.endsWith('.'+d))))))continue;
     const block=document.createElement('article'),link=document.createElement('a');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent=source.title.slice(0,250);block.append(link);resultField(block,'Trecho original',typeof source.excerpt==='string'?source.excerpt.slice(0,480)+(source.excerpt.length>480?'…':''):'');resultField(block,'Correspondência',custom?'Fonte não verificada':source.productMatch?.classification==='potentially_relevant'?'Possivelmente relevante':source.productMatch?.classification==='incompatible'?'Variante incompatível':'Evidência insuficiente');researchResult.append(block)
    }
    researchStatus.textContent=(researchResult.children.length?'Fontes candidatas encontradas. Confira a variante e o rótulo.':'Nenhuma fonte candidata disponível.')+(r.requiresQuotaReview?' A confirmação do saldo está pendente; a próxima consulta verificará a franquia novamente.':'');
   }catch(e){researchStatus.textContent=e.message==='quota'?'Limite ou franquia não confirmada. Pesquisa bloqueada.':'Não foi possível confirmar a pesquisa. Não houve repetição automática.'}
   finally{setBusy(false);toolControls()}
  };
  toolControls();

  show();archiveMode();acceptInventoryDraft07();if(location.hash==='#ferramentas')$('#ferramentas').open=true;
 };
 const html='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Assistente | Meu Inventário</title><style nonce="'+nonce+'">:root{color-scheme:light dark;--accent:#17663d}*{box-sizing:border-box}body{font:16px/1.5 system-ui;margin:0;background:Canvas;color:CanvasText}main{max-width:780px;margin:auto;padding:18px;display:flex;flex-direction:column;min-height:100dvh;gap:12px}h1{font-size:24px;margin:0}header{display:flex;align-items:center;justify-content:space-between;gap:8px}p{margin:0}small{display:block;font-size:12px;opacity:.8}button,select,textarea,input{font:inherit;color:inherit;background:Canvas;border:1px solid GrayText;border-radius:10px;padding:10px}button{cursor:pointer}button:disabled{opacity:.6}.primary{background:var(--accent);color:#fff;border:0}#feed{flex:1;display:flex;flex-direction:column;gap:12px;min-height:220px}article{max-width:94%;padding:12px 14px;border:1px solid GrayText;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}.user{align-self:flex-end;background:var(--accent);color:#fff;border:0}.assistant{align-self:flex-start}form{display:flex;gap:8px;align-items:flex-end}textarea{flex:1;min-width:0;resize:vertical}label{font-size:13px}a{color:inherit}.archive{display:flex;gap:6px;flex-wrap:wrap}.archive select{flex:1 0 100%;min-width:0;order:-1;width:100%}.archive button{font-size:13px}details{border:1px solid GrayText;border-radius:12px;padding:12px}summary{font-weight:650;cursor:pointer}details[open]>:not(summary){margin-top:10px}details label,details select,details small{display:block}details select,details input[type=text]{width:100%}.photo-preview{display:flex;gap:8px;flex-wrap:wrap}.photo-preview img{width:88px;height:88px;object-fit:contain;border:1px solid GrayText;border-radius:8px}.tool-result{overflow-wrap:anywhere}.tool-result article{max-width:100%;margin-top:8px}.tool-result p{margin:6px 0}article p,article ul,article ol,article h4{margin:6px 0}article ul,article ol{padding-left:23px}article h4{font-size:1em}article code{overflow-wrap:anywhere}</style></head><body><main><header><div><small>MEU INVENTÁRIO</small><h1>Assistente</h1></div><button id="fresh" type="button">Nova conversa</button></header><label for="mode">Provedor de IA</label><select id="mode"><option value="openrouter">OpenRouter · modelo gratuito</option><option value="gemini">Gemini · sujeito à liberação</option></select><div class="archive"><button id="save" type="button">Salvar conversa</button><select id="open" aria-label="Conversas salvas"></select><button id="remove" type="button">Excluir salva</button></div><small id="archive-status">Histórico opcional no dispositivo.</small><details id="ferramentas"><summary>Identificar produto por fotografia</summary><p>Selecione até três imagens JPEG, PNG ou WebP (20 MiB por arquivo, 40 MiB no total). O envio será reduzido a até 1,25 MiB por foto. O navegador prepara uma cópia JPEG sem os metadados originais. Confira a legibilidade e envie somente fotos que deseja compartilhar.</p><label for="product-photos">Fotografias do rótulo</label><input id="product-photos" type="file" accept="image/*" multiple><div id="photo-preview" class="photo-preview"></div><button id="photo-send" type="button" class="primary" disabled>Analisar com OpenRouter gratuito</button><small id="photo-status" role="status">Nenhuma fotografia selecionada.</small><div id="photo-result" class="tool-result"></div></details><details><summary>Pesquisar informações do produto</summary><p>Informe nome, marca, variante e tamanho, se souber. Uma marca sozinha pode retornar páginas genéricas. Você também pode escolher um dos cinco produtos de referência. Resultados da busca livre são fontes não verificadas; confira o rótulo.</p><label for="research-product">Produto</label><select id="research-product"><option value="custom">Outro produto</option></select><div id="research-name-wrap"><label for="research-name">Nome, marca e variante</label><input id="research-name" type="text" maxlength="100" placeholder="Ex.: shampoo marca variante 300 mL"></div><label for="research-field">Informação</label><select id="research-field"></select><button id="research-send" type="button" class="primary">Pesquisar fontes</button><button id="reconcile" type="button">Conferir saldo sem pesquisar</button><small id="research-status" role="status">Nenhuma pesquisa automática.</small><div id="research-result" class="tool-result"></div></details><div id="feed" role="log" aria-live="polite"></div><p id="status" role="status">Nenhuma consulta automática.</p><button id="paste-draft" type="button">Colar rascunho do inventário</button><button id="copy-exchange" type="button">Copiar última resposta para o aplicativo</button><form id="form"><textarea id="message" rows="2" maxlength="600" required placeholder="Digite sua pergunta…" aria-label="Mensagem"></textarea><button id="send" class="primary" type="submit">Enviar</button></form><small>Histórico salvo somente quando solicitado. Ao enviar uma nova mensagem, até três pares anteriores da conversa aberta podem ser enviados ao mesmo provedor. Não altera produtos nem anexa o estoque. Feche esta aba para voltar ao aplicativo.</small></main><script nonce="'+nonce+'">('+client.toString()+')();</script></body></html>';
 return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; img-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
