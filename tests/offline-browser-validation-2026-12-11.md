# Offline browser validation — 2026-12-11

Scope: synthetic-only authenticated migration-test Worker version 3, four modules from development branch. No real inventory, AI calls, or cloud mutation transport.

Observed via owner screenshots:
- Initial persisted queue revision 1, one entry, zero attempts.
- Duplicate enqueue rejected with operation_or_unit_pending, revision unchanged.
- Closing/reopening IndexedDB connections returned identical content.
- Two concurrent local connections: one persisted operation, one revision conflict; isolated race queue emptied, original queue unchanged.
- Simulated interrupted send: revision 2, same entry, uncertain state, one attempt.
- After instructed browser closure and reopening, initial load recovered revision 2, one entry, same displayed identifier prefix and uncertain state, one attempt. Screenshot evidence; browser process termination itself not instrumented.
- No real HTTP mutation or receipt reconciliation executed. Offline page boot without internet not tested; no service worker installed by lab. Cross-device sync not tested.

Lab publication closed via Cloudflare subdomain API on 2026-12-11; API readback confirmed enabled=false and previews_enabled=false. Access policy retained. Production deployment unchanged. Sandbox: writes_enabled=0, 3 units, 1 migration receipt, 1 reserved migration slot, 0 mutation receipts and 0 registered devices. No change to database.

Remaining UI improvements: Portuguese error explanation, disable movement button when unit has pending entry.
Remaining release blockers: isolated cloud mutation fixture, physical storage growth bounds, account quota verification, authenticated real receipts, complete offline boot, full migration and explicit owner production release.

This is a manual acceptance record, not an automated browser test report.
