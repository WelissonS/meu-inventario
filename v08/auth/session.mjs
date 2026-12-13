// Private authentication core; not a published Worker route.
// The owner subject must be explicitly approved and configured before use.
// Tokens are bearer credentials, never expose them to the WebView or logs.
// A session grants no Drive permission and does not bypass existing AI quotas.
// Default: one hour, eight concurrent sessions, no automatic refresh.
export const sessionSchema = 'CREATE TABLE IF NOT EXISTS v08_auth_sessions (token_hash TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK(expires_at > issued_at));';

export function createSessionService({store, ownerSubject, now=()=>Date.now(), random=()=>{
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}, digest=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('')}) {
  if(typeof ownerSubject!=='string'||!/^[0-9]{1,255}$/.test(ownerSubject))throw Error('auth_configuration_missing');
  const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
  const time=()=>{const t=now();if(!Number.isSafeInteger(t)||t<0)throw Error('auth_unavailable');return t};
  const hash=async token=>{if(!valid(token))throw Error('session_rejected');const h=await digest(token);if(!valid(h))throw Error('auth_unavailable');return h};
  return Object.freeze({
    // Only call with the internal result of a consumed Google challenge.
    // Never accept this identity object from HTTP input.
    async issue(verified) {
      if(verified?.identityVerified!==true||verified.enrollmentRequired!==false||verified.subject!==ownerSubject)throw Error('session_rejected');
      const token=random(), tokenHash=await hash(token), issuedAt=time(), expiresAt=issuedAt+3600000;
      if(await store.issue({tokenHash,subject:ownerSubject,issuedAt,expiresAt})!==true)throw Error('auth_unavailable');
      return Object.freeze({sessionToken:token,expiresAt});
    },
    async authenticate(token) {
      const tokenHash=await hash(token), t=time(), row=await store.find({tokenHash,subject:ownerSubject,time:t});
      if(row?.subject!==ownerSubject||!Number.isSafeInteger(row.expiresAt)||row.expiresAt<=t)throw Error('session_rejected');
      return Object.freeze({subject:ownerSubject,expiresAt:row.expiresAt});
    },
    async logout(token) {
      const tokenHash=await hash(token);
      // Idempotent; expired or already revoked tokens reveal no state.
      await store.revoke({tokenHash,subject:ownerSubject});
      return {loggedOut:true};
    }
  });
}

export function createD1SessionStore(db) {
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  return Object.freeze({
    async issue({tokenHash,subject,issuedAt,expiresAt}) {
      const result=await db.batch([
        stmt('DELETE FROM v08_auth_sessions WHERE expires_at <= ?',issuedAt),
        stmt('INSERT INTO v08_auth_sessions (token_hash,subject,issued_at,expires_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM v08_auth_sessions) < 8',tokenHash,subject,issuedAt,expiresAt)
      ]);
      return result?.[1]?.success===true&&result[1].meta?.changes===1;
    },
    async find({tokenHash,subject,time}) {
      const row=await stmt('SELECT subject,expires_at FROM v08_auth_sessions WHERE token_hash=? AND subject=? AND expires_at>?',tokenHash,subject,time).first();
      return row?{subject:row.subject,expiresAt:row.expires_at}:null;
    },
    async revoke({tokenHash,subject}) {
      const result=await stmt('DELETE FROM v08_auth_sessions WHERE token_hash=? AND subject=?',tokenHash,subject).run();
      if(result?.success!==true)throw Error('auth_unavailable');
    }
  });
}
