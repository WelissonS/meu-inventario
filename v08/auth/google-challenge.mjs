// Internal service only: do not expose via HTTP until rate limits, owner enrollment,
// configuration, session issuance and existing Access policies have been reviewed.
// A global 32-record cap is not a per-client rate limiter.
export const challengeSchema = 'CREATE TABLE IF NOT EXISTS v08_auth_challenges (nonce TEXT PRIMARY KEY NOT NULL, enrollment INTEGER NOT NULL CHECK(enrollment IN (0,1)), expires_at INTEGER NOT NULL);';

export function createChallengeService({store, verify, now = ()=>Date.now(), random = ()=> {
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}, enrollmentEnabled=false}) {
  const valid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{43}$/.test(x);
  return Object.freeze({
    async issue({enrollment=false}={}) {
      if(typeof enrollment!=='boolean'||(enrollment&&!enrollmentEnabled))throw Error('auth_unavailable');
      const nonce=random(), time=now();
      if(!valid(nonce)||!Number.isSafeInteger(time)||time<0)throw Error('auth_unavailable');
      const expiresAt=time+300000;
      if(await store.issue({nonce, enrollment, time, expiresAt})!==true)throw Error('auth_unavailable');
      return {nonce,expiresAt};
    },
    async exchange({nonce,idToken}={}) {
      if(!valid(nonce)||typeof idToken!=='string'||idToken.length>16384||idToken.split('.').length!==3)throw Error('google_credential_rejected');
      const challenge=await store.find({nonce,time:now()});
      if(!challenge||typeof challenge.enrollment!=='boolean'||(challenge.enrollment&&!enrollmentEnabled))throw Error('google_credential_rejected');
      const result=await verify({idToken,expectedNonce:nonce,enrollment:challenge.enrollment});
      if(result?.identityVerified!==true||result.enrollmentRequired!==challenge.enrollment||typeof result.subject!=='string'||!/^[0-9]{1,255}$/.test(result.subject))throw Error('google_credential_rejected');
      if(await store.consume({nonce,time:now(),enrollment:challenge.enrollment})!==true)throw Error('google_credential_rejected');
      // Internal result only. No raw token, owner enrollment, session or Drive grant.
      return Object.freeze({subject:result.subject,identityVerified:true,enrollmentRequired:challenge.enrollment});
    }
  });
}

export function createD1ChallengeStore(db) {
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  return Object.freeze({
    async issue({nonce,enrollment,time,expiresAt}) {
      // Bounded live records, expired rows pruned. No user inventory touched.
      const result=await db.batch([
        stmt('DELETE FROM v08_auth_challenges WHERE expires_at <= ?',time),
        stmt('INSERT INTO v08_auth_challenges (nonce,enrollment,expires_at) SELECT ?,?,? WHERE (SELECT COUNT(*) FROM v08_auth_challenges) < 32',nonce,Number(enrollment),expiresAt)
      ]);
      return result?.[1]?.success===true&&result[1].meta?.changes===1;
    },
    async find({nonce,time}) {
      const row=await stmt('SELECT enrollment FROM v08_auth_challenges WHERE nonce=? AND expires_at>?',nonce,time).first();
      if(!row||![0,1].includes(row.enrollment))return null;
      return {enrollment:row.enrollment===1};
    },
    async consume({nonce,time,enrollment}) {
      const r=await stmt('DELETE FROM v08_auth_challenges WHERE nonce=? AND expires_at>? AND enrollment=?',nonce,time,Number(enrollment)).run();
      return r.success===true&&r.meta?.changes===1;
    }
  });
}
