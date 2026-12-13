import {openSqliteGate} from './sqlite-gate.mjs';

// Called before the legacy main script is allowed to render/edit. An error in
// mode discovery or SQLite loading is fatal, not permission to fall back.
export async function openNativeStorage({plugin,digest,validate}){
 if(!plugin||typeof plugin.storageMode!=='function')throw Error('native_storage_missing');
 const mode=await plugin.storageMode();
 if(mode?.ok!==true||!['webview','sqlite'].includes(mode.primaryStorage))throw Error('native_storage_mode_invalid');
 if(mode.primaryStorage==='webview')return Object.freeze({primaryStorage:'webview',gate:null});
 if(typeof plugin.readPrimary!=='function'||typeof plugin.commitPrimary!=='function')throw Error('native_sqlite_bridge_missing');
 const verifiedResponse=r=>{
  if(r?.primaryStorage!=='sqlite'||r.inventoryWritesEnabled!==true)throw Error('native_sqlite_mode_changed');
  return r;
 };
 const gate=await openSqliteGate({
  read:async()=>verifiedResponse(await plugin.readPrimary()),
  commit:async candidate=>verifiedResponse(await plugin.commitPrimary(candidate)),
  digest,validate
 });
 return Object.freeze({primaryStorage:'sqlite',gate});
}
