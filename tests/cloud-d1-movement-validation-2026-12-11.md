# D1 durable movement validation — 2026-12-11

Synthetic database only: meu-inventario-sync-sandbox. Fixture blob aa678918e6513d26668d903fbf47446800c405c8, Worker source 0.7-infra.144.
- 57 schema definitions verified before each commit.
- Initial unit stock v1; phone transfer committed via D1 administrative batch, in_use v2.
- Stale tablet transfer at v1 rejected by receipt device NOT NULL constraint; transaction rolled back.
- Tablet return at v2 committed, stock v3.
- Both successful batches used 65536-byte experimental D1 reservation, zero R2 reserve, 13 statements each; independent reconciliation checked receipt, intent hash, history, change records and size, then released slot.
- Duplicate receipt insertion rejected by unique operation ID constraint; transaction rolled back. This verifies DB-level uniqueness, not yet authenticated HTTP replay behavior.
- Final: writes_enabled=0, stock v3, 2 receipts, 2 events, 4 sync changes, 0 slots, 0 intents, 0 assets, size 184320 bytes (unchanged).
- Before second commit: 30288 reported daily account read rows, 525 write rows, 5611520 account bytes. Manual Workers Free evidence from owner screenshots; no continuous billing or physical D1 growth guarantee.
- Official production deployment checked unchanged before commits; temporary browser endpoint closed. No R2 writes or AI requests.
- Next: test real receipt lookup using the synthetic D1, then authenticated Worker adapter. No production authorization.
