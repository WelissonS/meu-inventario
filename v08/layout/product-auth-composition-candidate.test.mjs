import {test} from 'node:test';import assert from 'node:assert/strict';import {composeProductAuthCandidate} from '../auth/product-auth-composition-candidate.mjs';
test('candidate exact namespaces never fall back to legacy or enable by default',async()=>{
 let legacyCalls=0;const env={V08_AUTH_ORIGIN:'https://auth.fixture.invalid',V08_AUTH_ENABLED:'1',V08_AUTH_MODE:'owner'};
 const h=composeProductAuthCandidate({env,legacy:async()=>{legacyCalls++;return new Response('legacy');}});
 const r=p=>h(new Request(env.V08_AUTH_ORIGIN+p));
 assert.equal(await (await r('/v08/native-auth/status')).text(),'legacy');
 for(const p of ['/v08/native-product-ai/interpret','/v08/native-product-ai/lookup','/v08/native-ai-vault/all'])assert.equal((await r(p)).status,503);
 assert.equal(legacyCalls,1);
 env.V08_PRODUCT_RELEASE_APPROVED='1';
 assert.equal((await r('/v08/native-product-ai/unknown')).status,404);
 assert.equal((await r('/v08/native-product-ai/interpret')).status,503);
 assert.equal((await r('/v08/native-product-ai/lookup')).status,503);
 assert.equal((await r('/v08/native-ai-vault/all')).status,503);
 assert.equal((await h(new Request('https://wrong.fixture.invalid/v08/native-product-ai/interpret'))).status,503);
 assert.equal(legacyCalls,1);
});
