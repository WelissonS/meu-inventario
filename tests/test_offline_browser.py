"""Browser integration test; requires Playwright and a permitted local HTTP origin.
Run: python tests/test_offline_browser.py
Uses a temporary Chromium profile, synthetic IDs, and only the two draft modules.
No Cloudflare, AI, production inventory or external application requests.
"""
import hashlib
import json
import shutil
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
MODULES = {
    "offline-movement-queue.mjs": "f53e3c660fdb6c599e0b0cbfa5e898373eb8e665",
    "offline-movement-store.mjs": "3df180769a9c6b9a0611db625f4f6f15e5beead8",
}
with tempfile.TemporaryDirectory(prefix="inventory-browser-test-") as tmp:
    root = Path(tmp)
    for name, sha in MODULES.items():
        data = (ROOT / name).read_bytes()
        assert hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest() == sha
        (root / name).write_bytes(data)
    (root / "index.html").write_text("""<!doctype html><meta charset=utf-8>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; connect-src 'none'; worker-src 'none'">
<script type=module>import {openMovementStore} from './offline-movement-store.mjs';window.openStore=openMovementStore;window.ready=true;</script>""")
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=tmp))
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    url = f"http://127.0.0.1:{server.server_port}/index.html"
    checks, external = {}, []
    try:
        with sync_playwright() as p:
            def launch():
                kw = {"executable_path": shutil.which("chromium")} if shutil.which("chromium") else {}
                ctx = p.chromium.launch_persistent_context(str(root / "profile"), headless=True, **kw)
                def guard(route):
                    if route.request.url.startswith(url.rsplit("/", 1)[0]+"/"):
                        route.continue_()
                    else:
                        external.append(route.request.url)
                        route.abort()
                ctx.route("**/*", guard)
                return ctx
            def page(ctx):
                pg = ctx.new_page()
                pg.goto(url, timeout=10000)
                pg.wait_for_function("window.ready===true", timeout=5000)
                return pg
            ctx = launch()
            pg = page(ctx)
            first = pg.evaluate("""async()=>{
                const d='fixture-browser',t={id:'fixture-a',state:'stock',version:1,deleted_at:null};
                let missing=false;try{await openStore(d)}catch(e){missing=e.message==='queue_missing_requires_explicit_initialization'}
                const s=await openStore(d,{initialize:true});const q=await s.enqueue({kind:'transfer',target:t});
                const id=q.entries[0].operation.id,r=await s.prepareManualSend(id),snap=await s.receiptSnapshot(id);
                const saved=await s.load();s.close();
                return {missing,queued:q.entries[0].status==='queued',durable:r.persisted&&r.transportEnabled===false,saved,snap}
            }""")
            checks.update({k:first[k] for k in ("missing","queued","durable")})
            ctx.close()
            ctx = launch()
            pg, other = page(ctx), page(ctx)
            after = pg.evaluate("""async()=>{const s=await openStore('fixture-browser');try{return await s.load()}finally{s.close()}}""")
            checks["restart_exact"] = first["saved"] == after
            checks["uncertain_after_restart"] = after["entries"][0]["status"] == "uncertain"
            other.evaluate("""async()=>{const s=await openStore('fixture-browser');try{await s.enqueue({kind:'return',target:{id:'fixture-b',state:'in_use',version:1,deleted_at:null}})}finally{s.close()}}""")
            checks["stale_receipt_blocked"] = pg.evaluate("""async snap=>{
                const s=await openStore('fixture-browser'),op=snap.operation,e={operationId:op.id,device:op.device,requestHash:snap.hash,result:{operationId:op.id,kind:op.kind,unitId:op.unit,version:2,state:'in_use'}};
                try{await s.reconcileSnapshot(snap,e);return false}catch(e){return e.message==='receipt_snapshot_changed'}finally{s.close()}
            }""", first["snap"])
            pg.evaluate("""async()=>{const s=await openStore('fixture-race',{initialize:true});s.close()}""")
            for tab in (pg,other):
                tab.evaluate("""async()=>{window.s=await openStore('fixture-race');window.results=[]}""")
            for i in range(10):
                for name,tab in (("a",pg),("b",other)):
                    tab.evaluate("""({name,i})=>{const k=results.length;results.push(null);s.enqueue({kind:'transfer',target:{id:'fixture-'+name+i,state:'stock',version:1,deleted_at:null}}).then(q=>{results[k]={ok:true,id:q.entries.find(e=>e.operation.unit==='fixture-'+name+i).operation.id}},e=>{results[k]={ok:false,error:e.message}})}""",{"name":name,"i":i})
            for tab in (pg,other):
                tab.wait_for_function("results.length===10&&results.every(x=>x!==null)",timeout=5000)
            results=pg.evaluate("results")+other.evaluate("results")
            stored=pg.evaluate("s.load()")
            accepted=[r["id"] for r in results if r["ok"]]
            refused=[r["error"] for r in results if not r["ok"]]
            checks["no_lost_accepted"]=len(accepted)==len(stored["entries"])==stored["revision"] and set(accepted)=={e["operation"]["id"] for e in stored["entries"]}
            checks["only_expected_rejections"]=all(x=="queue_revision_conflict" for x in refused)
            ctx.close()
            checks["no_external_requests"]=not external
            print(json.dumps({"checks":checks,"passed":sum(checks.values()),"total":len(checks),"race_accepted":len(accepted),"race_rejected":len(refused),"race_conflict_observed":bool(refused)},indent=2))
            assert all(checks.values())
    finally:
        server.shutdown()
        server.server_close()
