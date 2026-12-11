# Synthetic browser sync validation — 2026-12-11
Scope: one fixed transfer, test D1 only; production deployment .133 unchanged, no R2 binding.
- Worker test version 7, deployment 79dbba62-1648-4a6a-892c-d6fd07639b8d.
- Owner screenshot: uncertain, revision 2, response received. D1 committed at 22:55:30.474Z: stock v3 -> in_use v4, receipt 42345678-1234-4234-8234-123456789abc, SHA256 0f3d038176eeb8ba15546c80fbfbc499788a5178b4f2b40795f20066b4c2862f.
- Independent 12/12 reconciliation checks passed; reservation released, lock restored.
- Owner screenshot: accepted receipt, revision 3. Next manual pull returned held, cause not identified. D1 unchanged; two read-only adapter checks and pure queue completion passed.
- After manual local reload and confirmation, owner screenshot: completed, revision 4, send and confirmation buttons disabled. No second write.
- Final independent D1 check at 23:01:29.597Z: writes_enabled=0, 3 receipts, 3 events, 6 sync changes, no slots/intents/assets, in_use v4, 184320 bytes. Temporary subdomain and previews verified disabled.
- Validation is one physical browser with synthetic data, not two-device sync or general production release. Intermittent browser failure remains a diagnostic issue; reconciliation was manual, physical growth bound and continuous billing verification not established.
- Next: preserve evidence, diagnose held response with safe granular statuses; develop general bounded sandbox sync and two-device tests. No real inventory migration or production write authorization.
