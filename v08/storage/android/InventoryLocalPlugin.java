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

// Diagnostic-only bridge. No actual inventory data may enter or leave it.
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
