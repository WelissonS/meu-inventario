// Google ID-token verification boundary for the experimental APK.
// Inject the established jose library (jwtVerify/createRemoteJWKSet).
// No network route, session issuance, Drive permission or automatic enrollment here.
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const validSubject = s => typeof s === 'string' && /^[0-9]{1,255}$/.test(s);
const validNonce = s => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);

export function createGoogleIdentityVerifier({ jose, clientId, androidClientId, ownerSubject, ownerGmail }) {
  if (!jose || typeof jose.jwtVerify !== 'function' || typeof jose.createRemoteJWKSet !== 'function') throw Error('auth_configuration_missing');
  if (typeof clientId !== 'string' || !/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) throw Error('auth_configuration_missing');
  if (typeof androidClientId !== 'string' || !/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(androidClientId) || androidClientId === clientId || androidClientId.split('-')[0] !== clientId.split('-')[0]) throw Error('auth_configuration_missing');
  // First-time enrollment is explicit and separate from normal sign-in.
  if (ownerSubject != null && !validSubject(ownerSubject)) throw Error('auth_configuration_missing');
  if (ownerSubject == null && (typeof ownerGmail !== 'string' || !/^[a-z0-9._+%-]+@gmail\.com$/.test(ownerGmail))) throw Error('auth_configuration_missing');
  const keySet = jose.createRemoteJWKSet(new URL(JWKS), { timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000 });
  return async function verify({ idToken, expectedNonce, enrollment = false }) {
    // expectedNonce MUST come from a server-issued, expiring challenge. The
    // route MUST consume it atomically before binding an owner or issuing a session.
    if (!validNonce(expectedNonce) || typeof idToken !== 'string' || idToken.length > 16384 || idToken.split('.').length !== 3) throw Error('google_credential_rejected');
    if (enrollment !== (ownerSubject == null)) throw Error('google_credential_rejected');
    let payload;
    try {
      ({ payload } = await jose.jwtVerify(idToken, keySet, {
        algorithms: ['RS256'], issuer: ISSUERS, audience: clientId,
        requiredClaims: ['iss', 'aud', 'sub', 'iat', 'exp', 'nonce'],
        maxTokenAge: '5m', clockTolerance: 10
      }));
    } catch { throw Error('google_credential_rejected'); }
    if (!validSubject(payload.sub) || payload.aud !== clientId || payload.nonce !== expectedNonce) throw Error('google_credential_rejected');
    // Google may omit azp when the audience is the authorized presenter.
    if (payload.azp !== undefined && payload.azp !== androidClientId && payload.azp !== clientId) throw Error('google_credential_rejected');
    if (ownerSubject != null) {
      if (payload.sub !== ownerSubject) throw Error('google_credential_rejected');
      return Object.freeze({ subject: payload.sub, identityVerified: true, enrollmentRequired: false });
    }
    if (payload.email_verified !== true || typeof payload.email !== 'string' || payload.email.toLowerCase() !== ownerGmail) throw Error('google_credential_rejected');
    // This result is not a session. The route must bind this subject atomically
    // with explicit owner approval; never overwrite an existing binding.
    return Object.freeze({ subject: payload.sub, identityVerified: true, enrollmentRequired: true });
  };
}
