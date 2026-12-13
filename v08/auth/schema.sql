-- Authentication records ONLY. Apply exclusively to a dedicated technical database.
-- No production inventory, images or AI data.
CREATE TABLE IF NOT EXISTS v08_auth_challenges (nonce TEXT PRIMARY KEY NOT NULL, enrollment INTEGER NOT NULL CHECK(enrollment IN (0,1)), expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v08_auth_sessions (token_hash TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, issued_at INTEGER NOT NULL, expires_at INTEGER NOT NULL CHECK(expires_at > issued_at));
CREATE TABLE IF NOT EXISTS v08_auth_candidate (slot INTEGER PRIMARY KEY CHECK(slot=1), subject TEXT NOT NULL, verified_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS v08_auth_rate (action TEXT PRIMARY KEY CHECK(action IN ('challenge','exchange','status','logout')), minute_slot INTEGER NOT NULL, minute_count INTEGER NOT NULL, day_slot INTEGER NOT NULL, day_count INTEGER NOT NULL);
