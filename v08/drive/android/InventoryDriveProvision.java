package br.com.meuinventario.dev;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

// Only creates the five fixed children of an already bound root. The durable
// journal is written before the first POST, never replaced after a timeout.
// First provisioning must run on one chosen device; simultaneous provisioning
// on multiple devices is NOT coordinated by the local journal.
final class InventoryDriveProvision {
    static final String[] ROLES={"info","sync","images","backups","assistant"};
    static final String[] NAMES={"Informações","Sincronização","Imagens","Backups","Assistente"};
    interface Transport extends InventoryDriveRoot.Transport {
        JSONArray generateIds(String subject,int count) throws Exception;
        JSONObject readChild(String subject,String id) throws Exception;
        void createChild(String subject,String rootId,String role,String id) throws Exception;
    }
    private static final Object LOCK=new Object();
    private final Transport transport;
    private final SharedPreferences journal;
    InventoryDriveProvision(Context context,Transport transport){
        this.transport=transport;
        this.journal=context.getSharedPreferences("inventory_drive_provision_v1",Context.MODE_PRIVATE);
    }
    static String name(String role) throws IOException {
        for(int i=0;i<ROLES.length;i++)if(ROLES[i].equals(role))return NAMES[i];
        throw new IOException("drive_role_invalid");
    }
    private static boolean id(String s){return InventoryDriveRoot.validId(s);}
    private static String root(JSONObject found) throws Exception{
        if(!("found".equals(found.optString("status"))||"incomplete".equals(found.optString("status"))))
            throw new IOException("drive_root_unconfirmed");
        String id=found.getString("rootId");
        if(!InventoryDriveProvision.id(id))throw new IOException("drive_root_invalid");
        return id;
    }
    private static String child(JSONObject found,String role) throws Exception{
        JSONObject entry=found.getJSONObject("folders").getJSONObject(role);
        if(entry.isNull("id"))return null;
        String value=entry.getString("id");
        if(!id(value))throw new IOException("drive_child_invalid");
        return value;
    }
    private static boolean valid(JSONObject f,String role,String id,String parent){
        if(f==null||!id.equals(f.optString("id"))||!InventoryDriveRoot.MIME.equals(f.optString("mimeType"))||
            !Boolean.FALSE.equals(f.opt("trashed"))||!Boolean.TRUE.equals(f.opt("ownedByMe")))return false;
        JSONObject props=f.optJSONObject("appProperties");
        JSONArray parents=f.optJSONArray("parents");
        if(props==null||!InventoryDriveRoot.MARK.equals(props.optString("inventoryApp"))||
            !role.equals(props.optString("inventoryRole"))||parents==null)return false;
        for(int i=0;i<parents.length();i++)if(parent.equals(parents.optString(i)))return true;
        return false;
    }
    JSONObject provision(String subject,boolean confirmed) throws Exception{
        if(!confirmed||subject==null||!subject.matches("[0-9]{1,255}"))throw new IOException("drive_confirmation_required");
        synchronized(LOCK){
            transport.checkOwner(subject);
            JSONObject found=transport.discover(subject);
            String rootId=root(found);
            if(!new InventoryDriveRoot(transport).restore(subject).optBoolean("bound"))throw new IOException("drive_root_unconfirmed");
            String key="owner_"+subject;
            String saved=journal.getString(key,null);
            JSONObject plan;
            if(saved==null){
                ArrayList<String> missing=new ArrayList<>();
                for(String role:ROLES)if(child(found,role)==null)missing.add(role);
                if(missing.isEmpty())return new JSONObject().put("ready",true).put("created",false);
                JSONArray ids=transport.generateIds(subject,missing.size());
                if(ids==null||ids.length()!=missing.size())throw new IOException("drive_ids_unconfirmed");
                JSONObject entries=new JSONObject();
                HashSet<String> used=new HashSet<>();
                used.add(rootId);
                for(String role:ROLES){String existing=child(found,role);if(existing!=null)used.add(existing);}
                for(int i=0;i<ids.length();i++){
                    String value=ids.getString(i);
                    if(!id(value)||!used.add(value))throw new IOException("drive_ids_invalid");
                    entries.put(missing.get(i),value);
                }
                plan=new JSONObject().put("version",1).put("rootId",rootId).put("entries",entries);
                String serialized=plan.toString();
                if(!journal.edit().putString(key,serialized).commit()||!serialized.equals(journal.getString(key,null)))
                    throw new IOException("drive_journal_unconfirmed");
            }else plan=new JSONObject(saved);
            if(plan.optInt("version")!=1||!rootId.equals(plan.optString("rootId")))throw new IOException("drive_journal_conflict");
            JSONObject entries=plan.getJSONObject("entries");
            if(entries.length()<1||entries.length()>5)throw new IOException("drive_journal_invalid");
            HashSet<String> ids=new HashSet<>();
            ids.add(rootId);
            java.util.Iterator<String> keys=entries.keys();
            while(keys.hasNext()){
                String role=keys.next();name(role);
                String planned=entries.getString(role);
                if(!id(planned)||!ids.add(planned))throw new IOException("drive_journal_invalid");
            }
            for(String role:ROLES){
                if(!entries.has(role))continue;
                String planned=entries.getString(role);
                found=transport.discover(subject);
                if(!rootId.equals(root(found)))throw new IOException("drive_root_changed");
                String existing=child(found,role);
                if(existing!=null&&!planned.equals(existing))throw new IOException("drive_child_conflict");
                JSONObject current=transport.readChild(subject,planned);
                if(current==null){
                    // The transport rechecks the bound parent before creating.
                    transport.createChild(subject,rootId,role,planned);
                    current=transport.readChild(subject,planned);
                }
                if(!valid(current,role,planned,rootId))throw new IOException("drive_child_unconfirmed");
            }
            found=transport.discover(subject);
            if(!rootId.equals(root(found))||!"found".equals(found.optString("status")))throw new IOException("drive_verification_pending");
            for(String role:ROLES)if(entries.has(role)&&!entries.getString(role).equals(child(found,role)))
                throw new IOException("drive_child_conflict");
            transport.checkOwner(subject);
            if(!journal.edit().remove(key).commit())throw new IOException("drive_journal_unconfirmed");
            return new JSONObject().put("ready",true).put("created",true);
        }
    }
}
