import {test} from 'node:test';import assert from 'node:assert/strict';import {createLinkPhotoPolicy08} from './link-photo-policy.mjs';
const p=createLinkPhotoPolicy08(),base='https://fixture-shop.com/product';
test('gallery keeps only HTTPS candidates of the exact product and not unrelated variants',()=>{
 const a={name:'Perfume Exemplo',title:'Perfume Exemplo 100 ml',image:'https://cdn.shop.com/main.png'};
 const b={name:'Perfume Exemplo 100 ml',gallery08:['https://cdn.shop.com/large.png','https://cdn.shop.com/large.png','https://cdn.shop.com/logo.png','http://cdn.shop.com/bad.png','https://127.0.0.1/a.png']};
 assert.deepEqual(p.candidates(a,{all:[b,{name:'Perfume Exemplo 50 ml',gallery08:['https://cdn.shop.com/wrong.png']}]},base),[a.image,'https://cdn.shop.com/large.png']);
 assert.deepEqual(p.vtexImages(JSON.stringify([{productName:'Perfume Exemplo',items:[{images:[{imageUrl:'https://cdn.shop.com/a.png'}]},{images:[{imageUrl:'https://cdn.shop.com/b.png'}]}]}]),'Perfume Exemplo'),[]);
});
test('transparent edges count as white and small thumbnails rank below real high resolution',()=>{
 const pixels=new Uint8ClampedArray(64*64*4);
 assert.equal(p.white(pixels,64,64),1);
 assert.ok(p.rank({width:1000,height:1000,white:1})>p.rank({width:400,height:400,white:1}));
 assert.equal(p.rank({width:120,height:120,white:1}),-1);
});
