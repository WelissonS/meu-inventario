import {runPhotoBrowserLab} from './backup-photo-browser-lab.mjs';
const by=id=>document.getElementById(id);
let busy=false;
const fields=['count','decoder','png','jpeg','gif','webp','direct','single','split'];
by('run').addEventListener('click',async()=>{
 if(busy)return;
 busy=true;by('run').disabled=true;by('status').textContent='Verificando…';
 for(const f of fields)by(f).textContent='—';
 try{
  if(!isSecureContext||typeof createImageBitmap!=='function'||!crypto?.subtle)throw Error('native_decoder_unavailable');
  const r=await runPhotoBrowserLab();
  if(r.status!=='verified'||r.passed!==r.total||r.nativeDecoderUsed!==true)throw Error('native_verification_unconfirmed');
  by('count').textContent=r.passed+'/'+r.total;
  by('decoder').textContent='createImageBitmap — confirmado';
  for(const t of ['png','jpeg','gif','webp']){const f=r.formats[t];by(t).textContent='Aprovado · '+f.width+' × '+f.height+' · '+f.bytes+' bytes'}
  for(const f of ['direct','single','split'])by(f).textContent='Aprovado';
  by('status').textContent='Todas as verificações concluídas. Nenhum dado do inventário foi alterado.';
 }catch(e){by('status').textContent='Teste não confirmado: '+(e instanceof Error?e.message:'erro desconhecido')}
 finally{busy=false;by('run').disabled=false}
});
