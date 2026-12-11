"""Offline integration test. Uses synthetic rows in a temporary SQLite file only.
Run: python tests/test_movement_reservation.py
The fixture is schema-only and uses operation plans from Worker 0.7-infra.144.
No credentials, network calls, cloud database or inventory file.
"""
import hashlib
import json
import sqlite3
import tempfile
from pathlib import Path

fixture = json.loads(Path(__file__).with_name("movement-reservation-fixture.json").read_text())
assert fixture["sourceVersion"] == "0.7-infra.144"
assert len(fixture["schema"]) == 57 and len(fixture["cases"]) == 3
a, b, c = fixture["cases"]
now = fixture["stamp"]
unit = a["op"]["unit"]
def canonical(x):
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"))

with tempfile.TemporaryDirectory(prefix="inventory-movement-test-") as tmp:
    path = Path(tmp) / "synthetic.sqlite"
    def connect():
        db = sqlite3.connect(path)
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA synchronous=FULL")
        return db
    db = connect()
    for obj in fixture["schema"]:
        db.execute(obj["sql"])
    with db:
        db.execute("INSERT INTO inventory_control VALUES(1,1,50000000,250000000,5,?)", (now,))
        db.executemany("INSERT INTO devices(id,label) VALUES(?,?)",
                       [("fixture-phone","Phone"),("fixture-tablet","Tablet")])
        db.execute("INSERT INTO products(id,canonical_name,created_at,updated_at) VALUES('p_fixture','Synthetic product',?,?)", (now,now))
        db.execute("INSERT INTO acquisitions(id,product_id,acquired_quantity,created_at,updated_at) VALUES('a_fixture','p_fixture',1,?,?)", (now,now))
        db.execute("INSERT INTO lot_groups(id,acquisition_id,group_quantity,created_at,updated_at) VALUES('l_fixture','a_fixture',1,?,?)", (now,now))
        db.execute("INSERT INTO units(id,lot_group_id,state,created_at,updated_at) VALUES(?,'l_fixture','stock',?,?)", (unit,now,now))
        db.execute("UPDATE inventory_control SET writes_enabled=0")
    checks = {}
    def get(sql,args=()):
        return db.execute(sql,args).fetchone()
    def count():
        return tuple(get("SELECT COUNT(*) FROM "+t)[0] for t in
                     ["mutation_receipts","unit_events","sync_changes","storage_write_slot","inventory_write_intent"])
    def batch(statements):
        for st in statements:
            db.execute(st["sql"],st["params"])
    def reject(fn,fragment):
        try:
            with db: fn()
        except sqlite3.Error as exc:
            return fragment in str(exc)
        return False
    def acquire(case):
        batch(case["intent"])
    def reserve(case):
        acquire(case)
        base = get("PRAGMA page_count")[0]*get("PRAGMA page_size")[0]
        db.execute("UPDATE storage_write_slot SET phase='reserved',d1_base=?,r2_base=0,d1_reserve=65536,r2_reserve=0",(base,))
        return base
    def write(case):
        batch(case["plan"]["statements"])
    def release():
        db.execute("UPDATE storage_write_slot SET phase='reconciled'")
        db.execute("DELETE FROM storage_write_slot")
    def reopen():
        global db
        db.close()
        db=connect()
    checks["worker_hashes"]=all(hashlib.sha256(canonical(x["op"]).encode()).hexdigest()==x["hash"] for x in [a,b,c])
    checks["locked"]=reject(lambda:acquire(a),"inventory_writes_locked")
    with db: db.execute("UPDATE inventory_control SET writes_enabled=1")
    checks["missing_reservation"]=reject(lambda:write(a),"NOT NULL constraint failed")
    with db: base=reserve(a)
    pages=get("PRAGMA page_count")[0]
    checks["local_page_cap"]=get(f"PRAGMA max_page_count={pages+16}")[0]==pages+16
    checks["exclusive_slot"]=reject(lambda:acquire(b),"storage_slot_busy")
    checks["premature_release_blocked"]=reject(lambda:db.execute("DELETE FROM storage_write_slot"),"storage_slot_reconciliation_required")
    with db: write(a)
    reopen()
    checks["durable_commit"]=get("SELECT state,version FROM units")==("in_use",2) and count()==(1,1,2,1,1)
    checks["receipt_exact"]=get("SELECT device_id,request_hash,result_json FROM mutation_receipts WHERE operation_id=?",(a["op"]["id"],))==(a["op"]["device"],a["hash"],canonical(a["plan"]["result"]))
    checks["budget_after_commit"]=path.stat().st_size<=base+65536
    checks["duplicate_blocked"]=reject(lambda:write(a),"NOT NULL constraint failed") and count()==(1,1,2,1,1)
    with db: release()
    checks["intent_cascade"]=count()==(1,1,2,0,0)
    with db: reserve(b)
    checks["stale_device"]=reject(lambda:write(b),"NOT NULL constraint failed") and count()==(1,1,2,1,1) and get("SELECT state,version FROM units")==("in_use",2)
    with db: db.execute("UPDATE storage_write_slot SET phase='uncertain'")
    checks["uncertain_persisted"]=get("SELECT phase FROM storage_write_slot")==("uncertain",)
    checks["uncertain_release_blocked"]=reject(lambda:db.execute("DELETE FROM storage_write_slot"),"storage_slot_reconciliation_required")
    # Explicit local test-only reconciliation after confirming stale operation has no receipt/events.
    assert get("SELECT COUNT(*) FROM mutation_receipts WHERE operation_id=?",(b["op"]["id"],))==(0,)
    assert get("SELECT COUNT(*) FROM unit_events WHERE id=?",("e_"+b["op"]["id"],))==(0,)
    with db: release(); reserve(c)
    with db: write(c); release(); db.execute("UPDATE inventory_control SET writes_enabled=0")
    reopen()
    checks["second_commit"]=get("SELECT state,version FROM units")==("stock",3) and count()==(2,2,4,0,0)
    checks["lock_restored"]=get("SELECT writes_enabled FROM inventory_control")==(0,)
    checks["integrity"]=get("PRAGMA integrity_check")==("ok",) and not db.execute("PRAGMA foreign_key_check").fetchall()
    print(json.dumps({"scope":"local temporary SQLite, never D1","checks":checks,"passed":sum(checks.values()),"total":len(checks)},indent=2))
    assert all(checks.values())
    db.close()
