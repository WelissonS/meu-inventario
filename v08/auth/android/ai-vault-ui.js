(() => {
 const providers=[
 ["gemini","Gemini","Texto e imagem","Interpretação de etiquetas e dados comerciais.","https://aistudio.google.com/apikey","https://ai.google.dev/gemini-api/docs/get-started",["Entre no Google AI Studio com sua conta Google.","Abra API keys e escolha Create API key. Selecione ou crie um projeto sem habilitar faturamento.","Nomeie a chave, se a opção estiver disponível, e copie o valor."]],
 ["groq","Groq","Texto e imagem (modelos compatíveis)","Interpretação textual rápida de dados comerciais.","https://console.groq.com/keys","https://console.groq.com/docs/quickstart",["Entre no GroqCloud ou crie sua conta.","Escolha o projeto e abra API Keys. Toque em Create API Key.","Informe o nome da chave e copie o valor exibido."]],
 ["openrouter","OpenRouter","Texto e imagem (modelos gratuitos compatíveis)","Interpretação de produtos com modelos autorizados.","https://openrouter.ai/keys","https://openrouter.ai/docs/quickstart",["Entre na sua conta OpenRouter.","Abra API Keys no painel e escolha criar uma chave no workspace correto.","Informe o nome da chave e revise os controles de crédito. Copie a chave imediatamente; ela não será exibida inteira novamente."]],
 ["tavily","Tavily","Busca","Pesquisa de produtos, fontes e códigos de barras.","https://app.tavily.com","https://help.tavily.com/articles/9170796666-how-can-i-create-an-api-key",["Entre na plataforma Tavily ou crie uma conta.","No painel, localize API Keys e toque em + para criar outra chave.","Defina o nome e confira o limite mensal disponível. Copie a chave."]],
 ["exa","Exa","Busca","Localização complementar de fontes comerciais.","https://dashboard.exa.ai/api-keys","https://docs.exa.ai/reference/quickstart",["Entre no painel Exa ou crie sua conta.","Abra API Keys e procure a opção de criar uma chave.","Informe um nome se solicitado e copie a chave."]],
 ["firecrawl","Firecrawl","Busca e páginas","Extração de informações comerciais de páginas.","https://www.firecrawl.dev","https://docs.firecrawl.dev/introduction",["Entre no site Firecrawl ou crie uma conta.","Abra o Dashboard e localize API Keys.","Crie uma chave se necessário e copie o valor."]]
 ];
 const plugin=()=>window.Capacitor?.Plugins?.InventoryGoogle;
 let active=null,pending=null,editing=false;
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,fn,cls='btn05')=>{const b=node('button',text,cls);b.type='button';b.onclick=fn;return b;};
 const link=(text,url)=>{const a=node('a',text,'btn05');a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
 const brand=id=>window.MI08Brand?.(id)||node('span','','mi08-brand');
 function state(p){return p?.state==='missing'?'Sem chave':p?.state==='stored_not_verified'&&p.stored===true?'Guardada · não testada':p?.state==='unavailable'?'Cofre indisponível':'Não confirmado';}
 function mount(){
  const slot=document.getElementById('mi08-ai-vault');if(!slot||slot.dataset.mounted)return;
  slot.dataset.mounted='true';
  const model={slot,selected:null,records:new Map(),verified:false,syncEnabled:false,message:'Verificando chaves da conta…'};
  active=model;
  const alive=()=>active===model&&slot.isConnected;
  async function check(){
   if(!alive()||editing)return;
   if(pending){await pending.catch(()=>{});if(alive()&&active===model&&!model.verified)await check();return;}
   model.verified=false;model.records.clear();model.message='Verificando chaves da conta…';draw();
   const work=(async()=>{
    try{
     if(navigator.onLine===false)throw Error('offline');
     if(window.MI08AccountStatus)await window.MI08AccountStatus();
     const r=await plugin()?.aiKeyStatus();
     if(!alive())return;
     if(r?.ok!==true||!Array.isArray(r.providers))throw Error('unconfirmed');
     for(const p of r.providers)if(providers.some(x=>x[0]===p.id))model.records.set(p.id,p);
     model.verified=true;model.syncEnabled=r.syncEnabled===true;model.message='Chaves locais protegidas. Testes de conexão e sincronização ainda não liberados.';
    }catch{if(alive())model.message=navigator.onLine===false?'Sem internet. O inventário local continua disponível.':'Sessão ainda não confirmada. Verifique a conta Google se necessário.';}
   })();
   pending=work;
   try{await work;}finally{if(pending===work)pending=null;if(alive())draw();}
  }
  function draw(){
   if(!alive())return;slot.replaceChildren();
   const status=node('p',model.message,'muted small05');status.setAttribute('role','status');slot.append(status);
   if(!model.selected){
    const list=node('div','','list05');
    for(const p of providers){
     const [id,name,role]=p;
     const row=button('',()=>{model.selected=id;draw();},'srow05 btnrow05 mi08-provider-row');
     const tx=node('span','','tx');tx.append(node('strong',name),node('small',role));
     row.append(brand(id),tx,node('span',state(model.records.get(id)),'mi08-provider-state'),node('span','›'));
     list.append(row);
    }
    slot.append(list,button('Verificar novamente',check));return;
   }
   const p=providers.find(x=>x[0]===model.selected),[id,name,role,description,site,docs,steps]=p,record=model.records.get(id);
   const detail=node('section','','mi08-provider-detail');
   detail.append(button('‹ Todas as ferramentas',()=>{model.selected=null;draw();}));
   const heading=node('div','','mi08-provider-heading'),title=node('div');title.append(node('h3',name),node('small',role,'muted'));heading.append(brand(id),title);detail.append(heading,node('p',description),node('p',state(record),'muted'));
   const stored=record?.state==='stored_not_verified'&&record.stored===true;
   if(stored&&typeof record.tail==='string'&&/^[!-~]{4}$/.test(record.tail))detail.append(node('p','Chave: •••• '+record.tail));
   const edit=button(stored?'Trocar chave protegida':'Já tem a chave? Adicionar',async()=>{
    if(!alive()||!model.verified||pending||editing)return;edit.disabled=true;editing=true;
    try{await plugin()?.aiKeyEdit({id});}catch{}finally{editing=false;if(alive())await check();}
   },'primary full');
   edit.disabled=!model.verified||!['missing','stored_not_verified'].includes(record?.state);
   detail.append(edit,node('p','O campo de chave e o botão Colar ficam na janela protegida do Android. Guardar não significa que a chave foi validada.','muted small05'));
   if(stored){
    const test=node('button','Testar e ligar','btn05 full');test.type='button';test.disabled=true;
    detail.append(test,node('p','Teste e ativação aguardam a verificação da franquia e a integração com o limitador central.','muted small05'));
    const remove=button('Remover chave deste aparelho',async()=>{
     if(!alive()||!model.verified||model.syncEnabled||pending||editing)return;
     editing=true;remove.disabled=true;
     let feedback='';
     try{const r=await plugin()?.aiKeyRemove({id});
      if(r?.cancelled===true)feedback='Remoção cancelada.';
      else if(r?.ok===true&&r.state==='missing')feedback='Chave local removida. Revogação no provedor é separada.';
      else throw Error('unconfirmed');
     }catch{feedback='Remoção não confirmada. Confira o estado da chave.';}
     finally{editing=false;if(alive()){await check();if(alive()){model.message=feedback;draw();}}}
    },'btn05 full mi08-key-remove');
    remove.disabled=!model.verified||model.syncEnabled;
    detail.append(remove,node('p','A remoção exige confirmação nativa e não revoga a chave no site do provedor.','muted small05'));
   }
   const metrics=node('div','','card05');metrics.append(node('h3','Consumo e limites'));
   const grid=node('div','','mi08-provider-metrics');
   for(const label of ['Franquia','Uso contabilizado','Saldo disponível','Renovação'])grid.append(node('span',label),node('b','Não verificado'));
   metrics.append(grid,node('p','Sem consulta ao provedor: os valores reais da sua chave ainda não foram verificados. Os limitadores existentes continuam ativos.','muted small05'));detail.append(metrics);
   const guide=node('div','','card05');guide.append(node('h3','Não tem a chave? Siga os passos'),link('Abrir '+name,site));
   const ol=node('ol');for(const step of steps)ol.append(node('li',step));ol.append(node('li','Volte ao Meu Inventário, toque em Adicionar e depois em Colar na janela protegida.'));guide.append(ol,node('small','Nome sugerido para identificar a chave:'));
   const copy=node('div','','srow05');copy.append(node('strong','Meu Inventário'),button('Copiar',async()=>{try{await window.MI08CopyDraft('Meu Inventário');}catch{}}));guide.append(copy,link('Documentação oficial',docs),node('p','Confira as condições da franquia antes de criar a chave. Não habilite cobrança ou crédito para este teste. Se a chave aparecer apenas uma vez, copie-a antes de fechar.','muted small05'));detail.append(guide);
   const errors=node('div','','card05');errors.append(node('h3','Se algo der errado'),node('p','Chave recusada: será necessário verificar ou trocar a chave quando a validação estiver liberada.'),node('p','Limite atingido: nenhuma consulta adicional nem fallback pago.'),node('p','Sem internet: continue usando o inventário local.'));detail.append(errors);
   slot.append(detail);
  }
  model.check=check;draw();void check();
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active?.slot.isConnected&&!pending&&!editing)void active.check();});
 if(typeof settings05==='function'){const original=settings05;settings05=function(...args){const r=original.apply(this,args);mount();return r;};mount();}
})();
