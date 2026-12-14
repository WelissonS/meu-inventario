// Native back navigation. Keep the original routes, edit actions and save gates.
(()=>{
 const history=[],limit=40;
 const snapshot=()=>({view,filter,family,query,dedicatedQuery,listMode,set06,scroll:document.getElementById('main')?.scrollTop||0});
 const same=(a,b)=>['view','filter','family','set06'].every(k=>a[k]===b[k]);
 function remember(before){if(!same(before,snapshot())){history.push(before);if(history.length>limit)history.shift()}}
 const wrap=original=>function(...args){const before=snapshot();const result=original.apply(this,args);remember(before);return result};
 go=wrap(go);openSet06=wrap(openSet06);
 // The visible settings back arrow consumes its own history entry.
 const originalClose=closeSet06;
 closeSet06=function(...args){
  const before=snapshot(),result=originalClose.apply(this,args);
  if(history.length&&same(history[history.length-1],snapshot()))history.pop();
  else if(!same(before,snapshot())&&history.length&&history[history.length-1].view==='Ajustes'&&history[history.length-1].set06)history.pop();
  return result;
 };
 function blocked(){
  try{return localSessionHeld07||document.body.hasAttribute('aria-busy')||
    localGate07.checkCurrent().status==='pending'}catch{return true}
 }
 function closeDialog(d){
  if(d.id==='native-update-prompt'||d.id==='confirm04'){
   d.dispatchEvent(new Event('cancel',{cancelable:true}));return;
  }
  const editing=!!d.querySelector('input:not([type=hidden]):not([type=button]):not([readonly]):not([disabled]),textarea:not([readonly]):not([disabled]),select:not([disabled]),[contenteditable=true]');
  if(editing&&!confirm('Voltar e descartar alterações que ainda não foram salvas nesta tela?'))return;
  if(d.id==='dlg'){
   const back=d.querySelector('.dtop05 button[aria-label="Voltar"],button.back[onclick],button[aria-label="Fechar foto"]');
   if(back&&!back.disabled){back.click();return}
   closeDlg();return;
  }
  if(d.id==='dlg06'){close2();return}
  if(d.dispatchEvent(new Event('cancel',{cancelable:true}))&&d.open)d.close();
 }
 // Track modal opening order, including reused dialogs.
 const dialogs=[];
 const nativeShow=HTMLDialogElement.prototype.showModal;
 HTMLDialogElement.prototype.showModal=function(...args){
  const result=nativeShow.apply(this,args);
  const ix=dialogs.indexOf(this);if(ix>=0)dialogs.splice(ix,1);dialogs.push(this);
  return result;
 };
 function restore(s){
  cloudClear07();view=s.view;filter=s.filter;family=s.family;query=s.query;dedicatedQuery=s.dedicatedQuery;listMode=s.listMode;set06=s.set06;
  render();document.getElementById('main')?.scrollTo(0,s.scroll);
 }
 window.__inventoryAndroidBack=function(){
  if(blocked())return 'handled';
  const open=dialogs.filter(d=>d.isConnected&&d.open);
  const modal=open.at(-1)||Array.from(document.querySelectorAll('dialog[open]')).at(-1);
  if(modal){closeDialog(modal);return 'handled'}
  const popup=document.querySelector('.mi08-history[open],.mi08-attachments[open]');
  if(popup){popup.open=false;return 'handled'}
  if(view==='Assistente'&&chatRemoteBusy07)return 'handled';
  if(view==='Ajustes'&&set06){
   const previous=history.at(-1);
   if(previous?.view==='Ajustes'){restore(history.pop());return 'handled'}
   closeSet06();return 'handled';
  }
  while(history.length){const previous=history.pop();if(!same(previous,snapshot())){restore(previous);return 'handled'}}
  if(view!=='Início'){restore({view:'Início',filter:'',family:'',query:'',dedicatedQuery:'',listMode,set06:null,scroll:0});return 'handled'}
  return confirm('Sair do Meu Inventário? Seus dados salvos serão mantidos.')?'exit':'handled';
 };
})();
