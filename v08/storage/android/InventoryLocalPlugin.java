package br.com.meuinventario.dev;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;
import org.json.JSONArray;

// Trial APK only. Diagnostics use a separate disposable database.
// Copy preparation is local, explicit, and never replaces an existing snapshot.
@CapacitorPlugin(name="InventoryLocal")
public class InventoryLocalPlugin extends Plugin {
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean();
    private static void require(boolean b)throws Exception{if(!b)throw new Exception("sqlite_check_failed");}
    private static String fixture(int qty)throws Exception{
        StringBuilder large=new StringBuilder(160000);
        for(int i=0;i<160000;i++)large.append('x');
        JSONObject item=new JSONObject().put("id","diagnostic-lot").put("productId","diagnostic-product")
            .put("name","Produto fictício – teste").put("quantity",qty).put("status","Estoque")
            .put("expiry","2028-02-29").put("unknownField",large.toString());
        return new JSONObject().put("schemaVersion",1).put("items",new JSONArray().put(item))
            .put("settings",new JSONObject().put("lowThreshold",20)).toString();
    }
    private JSObject copyState(InventoryLocalStore.Snapshot snapshot) {
        JSObject out=new JSObject();
        out.put("ok",true);
        out.put("copyExists",snapshot!=null);
        out.put("primaryStorage",active()?"sqlite":"webview");
        out.put("inventoryWritesEnabled",active());
        if(snapshot!=null){
            out.put("revision",snapshot.revision);
            out.put("sha256",snapshot.sha256);
            out.put("bytes",snapshot.bytes);
            out.put("itemCount",snapshot.itemCount);
        }
        return out;
    }
    private boolean beginCopy(PluginCall call){
        if(!busy.compareAndSet(false,true)){call.reject("Operação local em andamento.","busy");return false;}
        return true;
    }
    // A read-only filesystem measurement of the fixed inventory database files.
    // No directory traversal, opening/creating a database, or cache deletion.
    @PluginMethod public void storageUsage(PluginCall call){
        if(!beginCopy(call))return;
        executor.execute(()->{
            try{
                if(!active())throw new IllegalStateException("sqlite_not_active");
                java.io.File database=getContext().getDatabasePath(InventoryLocalStore.DB_NAME);
                if(!database.isFile())throw new IllegalStateException("sqlite_missing");
                long main=database.length(),sidecars=0;
                for(String suffix:new String[]{"-wal","-shm","-journal"}){
                    java.io.File file=new java.io.File(database.getPath()+suffix);
                    if(file.isFile())sidecars=Math.addExact(sidecars,file.length());
                }
                JSObject out=new JSObject();
                out.put("ok",true);out.put("databaseBytes",main);
                out.put("sidecarBytes",sidecars);out.put("totalBytes",Math.addExact(main,sidecars));
                out.put("scope","sqlite_files_only");out.put("measuredAt",System.currentTimeMillis());
                call.resolve(out);
            }catch(Exception e){call.reject("Medição do SQLite indisponível.","sqlite_usage_unconfirmed");}
            finally{busy.set(false);}
        });
    }
    // This does not load, return, or modify any product records in the WebView.
    @PluginMethod public void inspectTrialCopy(PluginCall call){
        if(!beginCopy(call))return;
        executor.execute(()->{
            try(InventoryLocalStore store=new InventoryLocalStore(getContext())){
                call.resolve(copyState(store.read()));
            }catch(Exception e){call.reject("Não foi possível conferir o banco local.","sqlite_copy_unconfirmed");}
            finally{busy.set(false);}
        });
    }
    // Only the first explicit copy may be written. An existing copy must match
    // byte-for-byte; otherwise stop for review rather than replacing either side.
    @PluginMethod public void prepareTrialCopy(PluginCall call){
        String raw=call.getString("raw");
        if(raw==null||raw.isEmpty()||raw.length()>InventoryLocalStore.MAX_BYTES){
            call.reject("Formato de dados não confirmado.","sqlite_copy_invalid");return;
        }
        if(!beginCopy(call))return;
        getActivity().runOnUiThread(()->{
            try{
                new android.app.AlertDialog.Builder(getActivity())
                    .setTitle("Preparar cópia local experimental")
                    .setMessage("Copiar apenas os dados deste APK de teste para SQLite? O armazenamento anterior continuará intacto e nenhum dado será enviado ao Google Drive.")
                    .setNegativeButton("Cancelar",(d,w)->{busy.set(false);call.reject("Preparação cancelada.","cancelled");})
                    .setOnCancelListener(d->{busy.set(false);call.reject("Preparação cancelada.","cancelled");})
                    .setPositiveButton("Preparar",(d,w)->executor.execute(()->{
                        try(InventoryLocalStore store=new InventoryLocalStore(getContext())){
                            if(active())throw new java.io.IOException("sqlite_already_active");
                            InventoryLocalStore.validate(raw);
                            InventoryLocalStore.Snapshot snapshot=store.read();
                            if(snapshot==null)snapshot=store.commit(raw,0,null);
                            if(!raw.equals(snapshot.raw))throw new java.io.IOException("sqlite_copy_conflict");
                            // Verify persistent bytes after closing the database.
                            store.close();
                            try(InventoryLocalStore reopened=new InventoryLocalStore(getContext())){
                                InventoryLocalStore.Snapshot verified=reopened.read();
                                if(verified==null||!snapshot.sha256.equals(verified.sha256)||!raw.equals(verified.raw))
                                    throw new java.io.IOException("sqlite_copy_unconfirmed");
                                JSObject response=copyState(verified);
                                response.put("copyVerified",true);
                                call.resolve(response);
                            }
                        }catch(Exception e){call.reject("Cópia não confirmada. Os dados anteriores foram preservados.","sqlite_copy_unconfirmed");}
                        finally{busy.set(false);}
                    })).show();
            }catch(Exception e){busy.set(false);call.reject("Preparação indisponível.","sqlite_copy_unavailable");}
        });
    }
    // Persistent, one-way trial activation. The old WebView data is never erased.
    // A missing or corrupt SQLite database after activation must stop startup.
    private android.content.SharedPreferences modePrefs(){
        return getContext().getApplicationContext().getSharedPreferences("inventory_local_mode_v08",Context.MODE_PRIVATE);
    }
    private boolean active(){
        return modePrefs().getBoolean("sqlite_primary",false);
    }
    private JSObject activeSnapshot(InventoryLocalStore.Snapshot snapshot)throws Exception{
        if(!active()||snapshot==null)throw new java.io.IOException("sqlite_primary_unavailable");
        JSObject out=new JSObject();
        out.put("ok",true);out.put("primaryStorage","sqlite");
        out.put("inventoryWritesEnabled",true);out.put("raw",snapshot.raw);
        out.put("revision",snapshot.revision);out.put("sha256",snapshot.sha256);
        out.put("bytes",snapshot.bytes);out.put("itemCount",snapshot.itemCount);
        return out;
    }
    @PluginMethod public void storageMode(PluginCall call){
        if(!beginCopy(call))return;
        executor.execute(()->{
            try{
                boolean sqlite=active();
                if(getContext().getDatabasePath(InventoryLocalStore.DB_NAME).isFile()){
                    try(InventoryLocalStore store=new InventoryLocalStore(getContext())){
                        InventoryLocalStore.Snapshot snapshot=store.read();
                        if((sqlite&&snapshot==null)||(!sqlite&&snapshot!=null&&snapshot.revision>1))
                            throw new java.io.IOException("sqlite_mode_conflict");
                    }
                }else if(sqlite)throw new java.io.IOException("sqlite_primary_missing");
                JSObject out=new JSObject();out.put("ok",true);
                out.put("primaryStorage",sqlite?"sqlite":"webview");
                out.put("activationAvailable",!sqlite);
                call.resolve(out);
            }catch(Exception e){call.reject("Modo de armazenamento não confirmado.","sqlite_mode_unconfirmed");}
            finally{busy.set(false);}
        });
    }
    // User-confirmed activation, exposed only in the isolated experimental APK.
    @PluginMethod public void activateTrialStorage(PluginCall call){
        String raw=call.getString("raw");
        if(raw==null||raw.isEmpty()||raw.length()>InventoryLocalStore.MAX_BYTES){
            call.reject("Dados não confirmados.","sqlite_activation_invalid");return;
        }
        if(!beginCopy(call))return;
        getActivity().runOnUiThread(()->{
            try{
                new android.app.AlertDialog.Builder(getActivity())
                    .setTitle("Ativar armazenamento SQLite")
                    .setMessage("Usar o banco local neste APK experimental? A cópia antiga será preservada e a sincronização permanecerá desativada.")
                    .setNegativeButton("Cancelar",(d,w)->{busy.set(false);call.reject("Ativação cancelada.","cancelled");})
                    .setOnCancelListener(d->{busy.set(false);call.reject("Ativação cancelada.","cancelled");})
                    .setPositiveButton("Ativar",(d,w)->executor.execute(()->{
                        try(InventoryLocalStore store=new InventoryLocalStore(getContext())){
                            if(active())throw new java.io.IOException("sqlite_already_active");
                            if(!getContext().getDatabasePath(InventoryLocalStore.DB_NAME).isFile())throw new java.io.IOException("sqlite_copy_missing");
                            InventoryLocalStore.Snapshot copy=store.read();
                            if(copy==null||copy.revision!=1||!raw.equals(copy.raw))throw new java.io.IOException("sqlite_copy_conflict");
                            if(!modePrefs().edit().putBoolean("sqlite_primary",true).commit()||!active())
                                throw new java.io.IOException("sqlite_activation_unconfirmed");
                            JSObject out=new JSObject();out.put("ok",true);out.put("primaryStorage","sqlite");
                            out.put("reloadRequired",true);call.resolve(out);
                        }catch(Exception e){call.reject("Ativação não confirmada. Reabra o aplicativo antes de editar.","sqlite_activation_unconfirmed");}
                        finally{busy.set(false);}
                    })).show();
            }catch(Exception e){busy.set(false);call.reject("Ativação indisponível.","sqlite_activation_unavailable");}
        });
    }
    @PluginMethod public void readPrimary(PluginCall call){
        if(!beginCopy(call))return;
        executor.execute(()->{
            try{
                if(!active()||!getContext().getDatabasePath(InventoryLocalStore.DB_NAME).isFile())
                    throw new java.io.IOException("sqlite_primary_unavailable");
                try(InventoryLocalStore store=new InventoryLocalStore(getContext())){call.resolve(activeSnapshot(store.read()));}
            }catch(Exception e){call.reject("Banco principal não confirmado.","sqlite_primary_unavailable");}
            finally{busy.set(false);}
        });
    }
    @PluginMethod public void commitPrimary(PluginCall call){
        String raw=call.getString("raw"), hash=call.getString("expectedHash");
        Object rev=call.getData().opt("expectedRevision");
        Long revision=(rev instanceof Integer||rev instanceof Long)?((Number)rev).longValue():null;
        if(raw==null||raw.isEmpty()||raw.length()>InventoryLocalStore.MAX_BYTES||
                hash==null||!hash.matches("[a-f0-9]{64}")||revision==null||revision<1||revision>=9007199254740991L){
            call.reject("Gravação inválida.","sqlite_commit_invalid");return;
        }
        if(!beginCopy(call))return;
        executor.execute(()->{
            try{
                if(!active()||!getContext().getDatabasePath(InventoryLocalStore.DB_NAME).isFile())
                    throw new java.io.IOException("sqlite_primary_unavailable");
                try(InventoryLocalStore store=new InventoryLocalStore(getContext())){
                    InventoryLocalStore.Snapshot saved=store.commit(raw,revision,hash);
                    call.resolve(activeSnapshot(saved));
                }
            }catch(Exception e){call.reject("Gravação não confirmada.","sqlite_commit_unconfirmed");}
            finally{busy.set(false);}
        });
    }
    @PluginMethod public void diagnostic(PluginCall call){
        if(!busy.compareAndSet(false,true)){call.reject("Verificação em andamento.","busy");return;}
        executor.execute(()->{
            Context context=getContext().getApplicationContext();
            String name="inventory-v08-diagnostic-"+UUID.randomUUID()+".sqlite";
            InventoryLocalStore store=null;
            boolean passed=false,cleaned=false;
            int checks=0;
            try{
                store=new InventoryLocalStore(context,name);
                require(store.read()==null);checks++;
                String initial=fixture(1),edited=fixture(2);
                InventoryLocalStore.Snapshot first=store.commit(initial,0,null);
                require(first.revision==1&&first.itemCount==1&&first.raw.equals(initial)&&first.bytes>InventoryLocalStore.CHUNK);checks++;
                store.close();store=new InventoryLocalStore(context,name);
                InventoryLocalStore.Snapshot reopened=store.read();
                require(reopened.revision==1&&reopened.sha256.equals(first.sha256)&&reopened.raw.equals(initial));checks++;
                InventoryLocalStore.Snapshot second=store.commit(edited,reopened.revision,reopened.sha256);
                require(second.revision==2&&second.raw.equals(edited));checks++;
                require(store.commit(edited,second.revision,second.sha256).revision==2);checks++;
                boolean conflict=false;
                try{store.commit(initial,first.revision,first.sha256);}catch(java.io.IOException e){conflict="inventory_conflict".equals(e.getMessage());}
                require(conflict&&store.read().sha256.equals(second.sha256));checks++;
                boolean invalid=false;
                try{store.commit("{\"schemaVersion\":1,\"items\":[{}]}",second.revision,second.sha256);}
                catch(java.io.IOException e){invalid=true;}
                require(invalid&&store.read().raw.equals(edited));checks++;
                store.getWritableDatabase().execSQL("CREATE TRIGGER diagnostic_abort BEFORE INSERT ON inventory_chunks BEGIN SELECT RAISE(ABORT,'diagnostic rollback'); END");
                boolean rolledBack=false;
                try{store.commit(initial,second.revision,second.sha256);}catch(android.database.sqlite.SQLiteException e){rolledBack=true;}
                require(rolledBack&&store.read().revision==2&&store.read().raw.equals(edited));checks++;
                store.getWritableDatabase().execSQL("DROP TRIGGER diagnostic_abort");
                store.getWritableDatabase().execSQL("UPDATE inventory_chunks SET payload=zeroblob(length(payload)) WHERE part=0");
                boolean corruption=false;
                try{store.read();}catch(java.io.IOException e){corruption="inventory_integrity_failed".equals(e.getMessage());}
                require(corruption);checks++;
                passed=true;
            }catch(Exception e){passed=false;}
            finally{
                try{if(store!=null)store.close();}catch(Exception e){passed=false;}
                try{cleaned=context.deleteDatabase(name)&&!context.getDatabasePath(name).exists();}catch(Exception e){cleaned=false;}
                busy.set(false);
            }
            JSObject response=new JSObject();
            response.put("ok",passed&&cleaned);response.put("checksPassed",checks);response.put("checksTotal",9);
            response.put("diagnosticRemoved",cleaned);response.put("inventoryWritesEnabled",false);
            response.put("primaryStorage","webview");
            call.resolve(response);
        });
    }
}
