import {test} from 'node:test';
import assert from 'node:assert/strict';
import {automaticSyncAdmission,AUTO_POLICY} from './automatic-policy.mjs';
const good={enabled:true,foreground:true,online:true,identityVerified:true,driveVerified:true,paired:true,
 busy:false,draft:false,conflict:false,lastAttemptAt:null,lastEditAt:null,failures:0};
const check=(changes={},now=1000000)=>automaticSyncAdmission({...good,...changes},now);
test('only an opted-in online paired foreground session can start',()=>{
 assert.equal(check().allowed,true);
 for(const key of ['enabled','foreground','online','identityVerified','driveVerified','paired'])
  assert.equal(check({[key]:false}).allowed,false,key);
 for(const key of ['busy','draft','conflict'])
  assert.equal(check({[key]:true}).allowed,false,key);
 assert.equal(check({conflict:undefined}).allowed,false);
});
test('debounce edits and limit network attempts with exponential backoff',()=>{
 assert.equal(check({lastEditAt:999999}).nextAt,999999+AUTO_POLICY.editQuietMs);
 assert.equal(check({lastAttemptAt:999999}).nextAt,999999+AUTO_POLICY.minimumIntervalMs);
 assert.equal(check({lastAttemptAt:900000,failures:2}).nextAt,1140000);
 assert.equal(check({lastAttemptAt:900000,failures:0}).allowed,true);
 assert.equal(check({failures:5}).reason,'manual_review_after_failures');
 assert.equal(check({lastAttemptAt:1000001}).reason,'invalid_state');
});
