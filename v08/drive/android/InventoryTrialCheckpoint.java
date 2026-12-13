package br.com.meuinventario.dev;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import org.json.JSONObject;

// The acknowledged checkpoint stays on the device, never in Cloudflare.
// It can advance only after a verified remote version matches durable SQLite.
final class InventoryTrialCheckpoint {
    private static final Object LOCK=new Object();
    private final SharedPreferences prefs;
    InventoryTrialCheckpoint(Context context){
        prefs=context.getApplicationContext().getSharedPreferences("inventory_trial_sync_v08",Context.MODE_PRIVATE);
    }
    static final class Entry {
        final String subject,root,receiptHash,contentHash;
        Entry(String subject,String root,String receiptHash,String contentHash)throws Exception{
            if(subject==null||!subject.matches("[0-9]{1,255}")||!InventoryDriveRoot.validId(root)||
                receiptHash==null||!receiptHash.matches("[a-f0-9]{64}")||
                contentHash==null||!contentHash.matches("[a-f0-9]{64}"))throw new IOException("sync_checkpoint_invalid");
            this.subject=subject;this.root=root;this.receiptHash=receiptHash;this.contentHash=contentHash;
        }
        String encode()throws Exception{
            return new JSONObject().put("format",1).put("subject",subject).put("root",root)
                .put("receiptHash",receiptHash).put("contentHash",contentHash).toString();
        }
        boolean same(Entry e){
            return e!=null&&subject.equals(e.subject)&&root.equals(e.root)&&receiptHash.equals(e.receiptHash)&&contentHash.equals(e.contentHash);
        }
    }
    Entry read()throws Exception{
        synchronized(LOCK){
            String raw=prefs.getString("acknowledged",null);
            if(raw==null)return null;
            JSONObject o=new JSONObject(raw);
            if(o.length()!=5||o.getInt("format")!=1)throw new IOException("sync_checkpoint_invalid");
            return new Entry(o.getString("subject"),o.getString("root"),o.getString("receiptHash"),o.getString("contentHash"));
        }
    }
    String base(String subject,InventoryDriveFolderTransport.TrialHistory history)throws Exception{
        Entry saved=read();
        if(saved==null)return null;
        if(!saved.subject.equals(subject)||!saved.root.equals(history.root))throw new IOException("sync_checkpoint_scope_changed");
        InventoryDriveFolderTransport.TrialReceipt ancestor=history.receipts.get(saved.receiptHash);
        if(ancestor==null||!saved.contentHash.equals(ancestor.contentHash))throw new IOException("sync_checkpoint_ancestor_missing");
        return saved.contentHash;
    }
    // Only bootstrap an absent checkpoint from a byte-verified ancestor.
    // An existing checkpoint must never be moved backward.
    void bootstrapAncestor(String subject,InventoryDriveFolderTransport.TrialHistory history,
        InventoryDriveFolderTransport.TrialReceipt ancestor,InventoryLocalStore.Snapshot local)throws Exception{
        synchronized(LOCK){
            if(read()!=null||ancestor==null||history.receipts.get(ancestor.receiptHash)!=ancestor||
                !ancestor.contentHash.equals(local.sha256)||ancestor.bytes!=local.bytes)
                throw new IOException("sync_checkpoint_bootstrap_invalid");
            Entry next=new Entry(subject,history.root,ancestor.receiptHash,ancestor.contentHash);
            if(!prefs.edit().putString("acknowledged",next.encode()).commit()||!next.same(read()))
                throw new IOException("sync_checkpoint_unconfirmed");
        }
    }
    void acknowledge(String subject,InventoryDriveFolderTransport.TrialHistory history,InventoryLocalStore.Snapshot local)throws Exception{
        synchronized(LOCK){
            base(subject,history);
            if(!history.head.contentHash.equals(local.sha256)||!history.raw.equals(local.raw))
                throw new IOException("sync_checkpoint_content_mismatch");
            Entry next=new Entry(subject,history.root,history.head.receiptHash,history.head.contentHash);
            if(!prefs.edit().putString("acknowledged",next.encode()).commit()||!next.same(read()))
                throw new IOException("sync_checkpoint_unconfirmed");
        }
    }
}
