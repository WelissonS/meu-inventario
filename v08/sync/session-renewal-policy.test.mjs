import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sessionRenewalAdmission,RENEWAL_POLICY} from './session-renewal-policy.mjs';
const base={optedIn:true,foreground:true,online:true,idle:true,sessionState:'expired',pinnedSubject:'12345',checkpointSubject:'12345',failures:0,lastAttemptAt:null};
const now=2000000;
test('only a previously authorized and expired session can renew',()=>{
 assert.equal(sessionRenewalAdmission(base,now).allowed,true);
 for(const sessionState of ['valid','revoked','logged_out','missing','unknown'])
  assert.equal(sessionRenewalAdmission({...base,sessionState},now).allowed,false);
});
test('renewal is forbidden during edits, offline, background and after opt-out',()=>{
 for(const field of ['optedIn','foreground','online','idle'])assert.equal(sessionRenewalAdmission({...base,[field]:false},now).allowed,false);
});
test('no renewal for a different Google subject or invalid checkpoint',()=>{
 for(const checkpointSubject of ['98765',null,''])assert.equal(sessionRenewalAdmission({...base,checkpointSubject},now).allowed,false);
});
test('failed automatic renewal requires explicit reconnect and attempts are rate limited',()=>{
 assert.equal(sessionRenewalAdmission({...base,failures:1},now).reason,'manual_reconnect');
 assert.equal(sessionRenewalAdmission({...base,lastAttemptAt:now-1},now).reason,'cooldown');
 assert.equal(sessionRenewalAdmission({...base,lastAttemptAt:now-RENEWAL_POLICY.retryIntervalMs},now).allowed,true);
 assert.equal(sessionRenewalAdmission({...base,lastAttemptAt:now+1},now).allowed,false);
});
