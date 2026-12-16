import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync('index.html','utf8');
const script=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
new Function(script);
const code=script.slice(script.indexOf('function galleryUrls07('),script.indexOf('const galleryHtmlBase07='));
const ui=script.slice(script.indexOf('function galleryWhite07('),script.indexOf('const galleryApplyPhotoBase07='));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.route('https://example.com/**',r=>r.fulfill({status:200,contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="'+(r.request().url().includes('white')?'white':'black')+'"/></svg>'}));
 page.on('pageerror',e=>console.error('Browser error:',e.message));
 await page.setContent('<dialog id="dlg" open><div id="host"></div></dialog>');
 await page.addScriptTag({content:"const $=s=>document.querySelector(s);"+script.match(/const BADIMG0614=[^\n]+/)[0]+"\n"+code+ui+"\nwindow.picks=[];window.start=()=>mountGallery07($('#host'),['https://example.com/dark.jpg','https://example.com/white.jpg'],'https://example.com/dark.jpg',(u,a)=>picks.push([u,!!a]));"});
 assert.deepEqual(await page.evaluate(()=>galleryUrls07(['','/white.jpg','/white.jpg#x','/logo.png','http://example.com/x.jpg'],'https://example.com/p')),['https://example.com/white.jpg']);
 assert.equal(await page.evaluate(()=>typeof window.start),'function');
 await page.evaluate(()=>window.start());
 await page.getByText('Fundo branco sugerido',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>picks),[['https://example.com/white.jpg',true]]);
 await page.getByRole('button',{name:'Foto 1',exact:true}).click();
 assert.equal(await page.evaluate(()=>picks.at(-1)[0]),'https://example.com/dark.jpg');
 await page.evaluate(()=>{$('#host').replaceChildren();picks=[];galleryScore07=async u=>{await new Promise(r=>setTimeout(r,500));return u.includes('white')?1:0};window.start()});
 await page.getByRole('button',{name:'Foto 1',exact:true}).click();
 await page.getByText('Fundo branco sugerido',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>picks),[['https://example.com/dark.jpg',false]]);
 console.log('Gallery URL filtering, white background scoring, manual override and recommendation passed');
}finally{await browser.close()}
