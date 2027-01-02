// APK-only. No new search provider or automatic inventory writes.
export function createLinkPhotoPolicy08(){
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 function url(value,base){
  try{
   const s=typeof value==='string'?value:value?.contentUrl||value?.url;
   if(typeof s!=='string'||!s.trim()||s.length>2048)return '';
   const u=new URL(s,base),h=u.hostname;
   if(u.protocol!=='https:'||u.username||u.password||u.port||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(h)||!/[a-z]{2,}$/.test(h)||/\.(?:local|internal|localhost|test|invalid|example|onion|home|lan)$/.test(h)||/\.svg(?:$|\?)/i.test(u.href)||/(?:^|[\/_.-])(?:logo|icon|sprite|banner|placeholder|pixel|loading|payment)(?:[\/_.-]|$)/i.test(u.pathname))return '';
   u.hash='';return u.href;
  }catch{return '';}
 }
 function urls(values,base){return [...new Set(values.map(v=>url(v,base)).filter(Boolean))].slice(0,12);}
 function structuredImages(html,base,expected){
  if(typeof html!=='string'||html.length>4000000)return [];
  const doc=new DOMParser().parseFromString(html,'text/html'),products=[];
  let count=0;
  function walk(v,depth=0){
   if(!v||typeof v!=='object'||depth>8||++count>300)return;
   if(Array.isArray(v)){for(const x of v.slice(0,30))walk(x,depth+1);return;}
   if([].concat(v['@type']||[]).some(t=>/^(Product|IndividualProduct|Drug)$/i.test(t)))products.push(v);
   else{walk(v['@graph'],depth+1);walk(v.mainEntity,depth+1);}
  }
  for(const s of [...doc.querySelectorAll('script[type="application/ld+json"]')].slice(0,20))try{walk(JSON.parse(s.textContent));}catch{}
  // Only one exact product object; don't select the first variant from a product group.
  const matches=products.filter(p=>norm(p.name)===norm(expected));
  if(matches.length!==1)return [];
  const p=matches[0],out=[].concat(p.image||[]);
  // Scope zoom/srcset to explicitly labelled product gallery, never general page imagery.
  for(const im of [...doc.querySelectorAll('[class*="product-gallery"] img,[class*="productGallery"] img,[class*="product-images"] img,[class*="productImages"] img')].slice(0,20)){
   if(norm(im.getAttribute('alt'))!==norm(expected))continue;
   out.push(im.getAttribute('data-zoom-image'),im.getAttribute('data-large-image'));
   for(const value of [im.getAttribute('srcset'),im.getAttribute('data-srcset')]){
    if(!value)continue;
    const candidates=value.split(',').map(x=>x.trim().match(/^(\S+)\s+(\d+)w$/)).filter(Boolean).sort((a,b)=>Number(b[2])-Number(a[2]));
    if(candidates.length)out.push(candidates[0][1]);
   }
   out.push(im.getAttribute('data-src'),im.getAttribute('src'));
  }
  return urls(out,base);
 }
 function vtexImages(raw,expected){
  try{
   const s=String(raw),arr=JSON.parse(s.slice(s.indexOf('[{'),s.lastIndexOf('}]')+2));
   if(!Array.isArray(arr)||arr.length!==1||norm(arr[0].productName)!==norm(expected)||arr[0].items?.length!==1)return [];
   return urls((arr[0].items[0].images||[]).map(i=>String(i.imageUrl||'').replace(/^http:/,'https:')));
  }catch{return [];}
 }
 function candidates(product,raw,base){
  const names=new Set([norm(product.name),norm(product.title)].filter(Boolean));
  const selected=[product.imageBig||product.image];
  for(const x of [raw,...(Array.isArray(raw.all)?raw.all:[])]){
   if(names.has(norm(x.name)))selected.push(...(x.gallery08||[]));
  }
  return urls(selected,base);
 }
 function white(data,w,h){
  let n=0,good=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   if(x>=w*.12&&x<w*.88&&y>=h*.12&&y<h*.88)continue;
   let i=(y*w+x)*4,a=data[i+3]/255;n++;
   if(Math.min(data[i],data[i+1],data[i+2])*a+255*(1-a)>=240)good++;
  }return n?good/n:0;
 }
 function rank(info){
  if(!info||!Number.isFinite(info.white)||info.white<.85||Math.min(info.width,info.height)<240)return -1;
  return Math.min(info.width*info.height,1440000)/1440000+info.white;
 }
 function encode(bitmap){
  const width=bitmap?.naturalWidth||bitmap?.width,height=bitmap?.naturalHeight||bitmap?.height;
  if(!bitmap||width<1||height<1||width*height>32000000)throw Error('photo_size_review');
  // Never upscale. White composite prevents black alpha backgrounds. Maximum ~256 KiB JPEG.
  for(const max of [1200,1000,800,600,480]){
   const c=document.createElement('canvas'),s=Math.min(1,max/Math.max(width,height));
   c.width=Math.max(1,Math.round(width*s));c.height=Math.max(1,Math.round(height*s));
   const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bitmap,0,0,c.width,c.height);
   for(const q of [.9,.82,.74]){
    const data=c.toDataURL('image/jpeg',q);
    if(/^data:image\/jpeg;base64,/.test(data)&&data.length<=349548)return data;
   }
  }throw Error('photo_size_review');
 }
 return {urls,structuredImages,vtexImages,candidates,white,rank,encode};
}
export function mountLinkGallery08(host,product,policy,onPick){
 if(!host||!product.gallery08?.length||host.querySelector('.mi08-link-gallery'))return;
 const panel=document.createElement('details');panel.className='card05 mi08-link-gallery';
 const summary=document.createElement('summary');summary.textContent='Escolher foto da página ('+product.gallery08.length+')';
 const note=document.createElement('p');note.className='muted small05';note.textContent='Abra para comparar resolução e fundo. A foto atual não será substituída sem sua escolha.';
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px';
 panel.append(summary,note,grid);host.append(panel);
 let started=false,busy=false,best=null;
 const rows=[];
 panel.addEventListener('toggle',()=>{
  if(!panel.open||started)return;started=true;
  for(const [i,url] of product.gallery08.entries()){
   const btn=document.createElement('button');btn.type='button';btn.className='btn05';btn.style.cssText='display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0';
   const image=document.createElement('img');image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.crossOrigin='anonymous';image.style.cssText='width:100%;height:100px;object-fit:contain;background:white;border-radius:6px';
   const label=document.createElement('small');label.textContent='Foto '+(i+1);btn.append(image,label);grid.append(btn);
   const row={btn,label,image,url,readable:false};rows.push(row);
   let fallback=false;
   image.onerror=()=>{if(!fallback){fallback=true;image.removeAttribute('crossorigin');image.src=url;}else label.textContent='Foto indisponível';};
   image.onload=()=>{
    if(!panel.isConnected)return;
    label.textContent=image.naturalWidth+' × '+image.naturalHeight;row.dim=label.textContent;
    if(fallback){label.textContent+=' · somente visualização';return;}
    try{
     const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.drawImage(image,0,0,64,64);
     const score=policy.rank({width:image.naturalWidth,height:image.naturalHeight,white:policy.white(g.getImageData(0,0,64,64).data,64,64)});
     row.readable=true;
     if(score>=0&&(!best||score>best.score)){if(best)best.row.label.textContent=best.row.dim;best={score,row};label.textContent=row.dim+' · fundo sugerido';}
    }catch{label.textContent+=' · fundo não verificado';}
   };
   btn.onclick=()=>{
    if(busy||!panel.isConnected||!row.readable){note.textContent='Não foi possível copiar esta foto com segurança. Use outra imagem ou cole a foto manualmente. A foto atual foi mantida.';return;}
    busy=true;
    try{
     const data=policy.encode(image);
     onPick(data);
    }catch{note.textContent='Não foi possível preparar a foto. A foto atual foi mantida.';}
    finally{busy=false;}
   };
   image.src=url;
  }
 });
}
