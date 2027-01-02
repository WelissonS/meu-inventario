// APK-only registration UI. No fetch, persistence, automatic submission or inventory writes.
export function mountProductAi08(parent,task,readText,bridge,online=()=>navigator.onLine!==false){
 if(!parent||parent.querySelector('.mi08-product-ai'))return;
 const panel=document.createElement('details');panel.className='card05 mi08-product-ai';
 const summary=document.createElement('summary');summary.textContent='Complementar com inteligência artificial';
 const hint=document.createElement('p');hint.className='muted small05';
 hint.textContent=task==='research'?'Tavily · pesquisa por nome e código de barras.':task==='purchase'?'OpenRouter · interpretação de texto. Gemini e Groq em preparação.':'OpenRouter · leitura de texto copiado da página. Firecrawl em preparação.';
 const label=document.createElement('label');label.textContent=task==='page'?'Cole apenas o texto comercial do produto':'Confira o texto que será enviado';
 const input=document.createElement('textarea');input.rows=3;input.maxLength=task==='research'?100:300;input.placeholder=task==='page'?'Nome, marca, variante e apresentação':'Nome e apresentação do produto';
 const btn=document.createElement('button');btn.type='button';btn.className='btn05 full';btn.textContent=task==='research'?'Pesquisar com Tavily':'Interpretar com IA';btn.disabled=true;
 const state=document.createElement('p');state.setAttribute('role','status');state.className='muted small05';state.textContent='Integração remota ainda não liberada. Cadastro local disponível.';
 const out=document.createElement('div');
 let ready=false,busy=false,checked=false;
 function update(){btn.disabled=!ready||busy||!online()||!input.value.trim();if(ready&&!online())state.textContent='Sem internet. Continue o cadastro local.';}
 input.addEventListener('input',update);
 panel.addEventListener('toggle',async()=>{
  if(!panel.open||checked)return;checked=true;input.value=String(readText()||'').slice(0,input.maxLength);update();
  try{const r=await bridge()?.productAiCapabilities();ready=r?.ok===true&&(task==='research'?r.lookupEnabled===true:r.textEnabled===true);}
  catch{ready=false;}
  if(ready)state.textContent='Envio somente após sua confirmação. Nenhum produto será salvo pela IA.';
  update();
 });
 btn.onclick=async()=>{
  if(!ready||busy||!online()||!panel.isConnected)return;
  const text=input.value.trim();if(!text)return;
  busy=true;update();out.replaceChildren();state.textContent='Confirme o envio no aplicativo.';
  try{
   const kind=task==='research'?'lookup':'interpret';
   const body=kind==='lookup'?{field:'identity',freeConfirmed:true,productName:text.normalize('NFC')}:{task,freeConfirmed:true,sources:[{id:'s1',text}]};
   const r=await bridge()?.productAiRequest({kind,body});
   if(!panel.isConnected)return;
   if(r?.cancelled===true){state.textContent='Envio cancelado. Seu texto foi mantido.';return;}
   if(r?.ok!==true||r.requiresReview!==true||r.inventoryWritesEnabled!==false||r.paidFallback!==false||r.automaticRetry!==false)throw Error('unconfirmed');
   state.textContent='Sugestões para conferência. Nada foi salvo.';
   const add=(title,description)=>{const item=document.createElement('div');item.className='card05';item.style.overflowWrap='anywhere';const h=document.createElement('strong');h.textContent=title;const p=document.createElement('p');p.style.whiteSpace='pre-line';p.textContent=description;item.append(h,p);out.append(item);};
   if(kind==='lookup'&&r.provider==='tavily'&&Array.isArray(r.sources)){
    for(const s of r.sources.slice(0,5))add(String(s.title||'Fonte'),String(s.text||'')+'\n'+String(s.url||''));
   }else if(kind==='interpret'&&r.provider==='openrouter'&&Array.isArray(r.products)){
    const labels={name:'Nome',brand:'Marca',manufacturer:'Fabricante',variant:'Variante',size:'Apresentação',barcode:'Código de barras',category:'Categoria',description:'Descrição'};
    for(const p of r.products.slice(0,30)){const lines=Object.keys(labels).filter(k=>typeof p.fields?.[k]==='string').map(k=>labels[k]+': '+p.fields[k]+' · Evidência: '+String(p.evidence?.[k]?.quote||''));if(lines.length)add('Produto a conferir',lines.join('\n'));}
   }else throw Error('unconfirmed');
   if(!out.childElementCount)state.textContent='Nenhuma informação confirmável. Continue com o cadastro existente.';
  }catch{if(panel.isConnected)state.textContent='Consulta não confirmada ou limitada. Seu texto foi mantido. Nenhuma nova tentativa automática.';}
  finally{busy=false;update();}
 };
 panel.append(summary,hint,label,input,btn,state,out);parent.append(panel);
}
