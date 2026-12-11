# Synthetic return browser validation — 2026-12-11

Worker experimental version 9, deployment f57f83cb-34e9-48ad-904f-595b250a2618; version ID d13075b1-4748-404d-8a3f-089274de9be4.
- Owner screenshot: uncertain, revision 2, message "Devolução reconciliada na nuvem". Return receipt 52345678-1234-4234-8234-123456789abc created at 23:27:34.868Z. SHA-256 3375f123dacd1974aad5256e90c2e0a00ad087f3add4aae0bc555444d73969e6.
- Independent 10/10 checks at 23:28:43.686Z confirmed stock v5, correct receipt and history, two new sync changes, no pending slot or intent, lock restored, size 184320 bytes. Six read-only D1 statements, zero administrative writes; Worker reconciled automatically.
- Subsequent owner screenshots: accepted receipt at local revision 3, then completed at revision 4, send and confirm buttons disabled. No reported intermediate failure during this return.
- Final verification at 23:30:29.273Z: temporary subdomain and previews disabled; production deployment unchanged; writes_enabled=0, 4 receipts, 4 events, 8 sync changes, 0 slots/intents/assets, stock v5, size 184320 bytes confirmed by metadata and query. No additional D1 writes during closeout.
- One physical browser, two logical fixture identities across separate tests. No cross-device pull, general write release, continuous financial verification or physical growth bound established. Reconciliation is fixed-operation experimental code, not a production implementation. Prior transient confirmation failure not conclusively diagnosed.
- Next: bounded read-only state pull for separate physical browsers, generalize and review safe synchronization; maintain closed endpoint until explicitly scoped test release. Production and R2 unaffected.
