package br.com.meuinventario.dev;

import android.content.Context;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

// First publication only. No pull, automatic sync, overwrite or delete.
// Both immutable files are uploaded in order. A concurrent first publication
// may create divergent receipts; this is a conflict, never a last-writer win.
final class InventoryTrialPublisher {
    private static final Object LOCK=new Object();
    private final Context context;
    private final InventoryDriveFolderTransport drive;
    private final InventoryTrialOutbox outbox;
    InventoryTrialPublisher(Context context,InventoryDriveFolderTransport drive){
        this.context=context.getApplicationContext();this.drive=drive;
        this.outbox=new InventoryTrialOutbox(context);
    }
    static InventoryLocalStore.Snapshot readLocal(Context context)throws Exception{
        if(!context.getSharedPreferences("inventory_local_mode_v08",Context.MODE_PRIVATE).getBoolean("sqlite_primary",false)||
           !context.getDatabasePath(InventoryLocalStore.DB_NAME).isFile())throw new IOException("sync_sqlite_required");
        try(InventoryLocalStore store=new InventoryLocalStore(context)){
            InventoryLocalStore.Snapshot s=store.read();
            if(s==null||s.bytes<1||s.bytes>InventoryTrialOutbox.MAX)throw new IOException("sync_snapshot_limit");
            return s;
        }
    }
    private static void sameLocal(InventoryLocalStore.Snapshot expected,InventoryLocalStore.Snapshot actual)throws Exception{
        if(expected.revision!=actual.revision||!expected.sha256.equals(actual.sha256)||!expected.raw.equals(actual.raw))
            throw new IOException("sync_local_changed");
    }
    private static void checkReceipts(Set<String> ids,String own)throws Exception{
        if(!ids.isEmpty()&&!(own!=null&&ids.size()==1&&ids.contains(own)))
            throw new IOException("sync_existing_history");
    }
    JSONObject publish(String subject,InventoryLocalStore.Snapshot confirmed)throws Exception{
        synchronized(LOCK){
            drive.checkOwner(subject);
            sameLocal(confirmed,readLocal(context));
            String[] scope=drive.verifiedSyncScope(subject);
            InventoryTrialOutbox.Entry pending=outbox.read();
            byte[] bytes=confirmed.raw.getBytes(StandardCharsets.UTF_8);
            if(bytes.length!=confirmed.bytes||!confirmed.sha256.equals(InventoryTrialOutbox.hash(bytes)))
                throw new IOException("sync_local_integrity");
            if(pending!=null&&(!pending.subject.equals(subject)||!pending.root.equals(scope[0])||
                pending.revision!=confirmed.revision||!pending.digest.equals(confirmed.sha256)||
                !java.util.Arrays.equals(pending.bytes,bytes)))throw new IOException("sync_outbox_conflict");
            checkReceipts(drive.listTrialReceiptIds(subject,scope[1]),pending==null?null:pending.receiptId);
            if(pending==null){
                JSONArray ids=drive.generateIds(subject,2);
                if(ids.length()!=2)throw new IOException("sync_generated_ids_invalid");
                pending=outbox.stage(new InventoryTrialOutbox.Entry(subject,scope[0],ids.getString(0),
                    ids.getString(1),confirmed.revision,bytes));
            }
            sameLocal(confirmed,readLocal(context));
            drive.createVerifiedScopedTrialObject(subject,scope[1],pending.snapshotId,"syncSnapshotTrial",pending.bytes);
            sameLocal(confirmed,readLocal(context));
            checkReceipts(drive.listTrialReceiptIds(subject,scope[1]),pending.receiptId);
            drive.createVerifiedScopedTrialObject(subject,scope[1],pending.receiptId,"syncReceiptTrial",pending.receiptBytes());
            Set<String> after=drive.listTrialReceiptIds(subject,scope[1]);
            if(after.size()!=1||!after.contains(pending.receiptId))throw new IOException("sync_publication_unconfirmed");
            drive.checkOwner(subject);
            sameLocal(confirmed,readLocal(context));
            return new JSONObject().put("ok",true).put("testOnly",true).put("published",true)
                .put("verified",true).put("itemCount",confirmed.itemCount).put("revision",confirmed.revision)
                .put("inventoryWritesEnabled",false).put("automaticSync",false);
        }
    }
    // Append one child version; never overwrite the remote head. A concurrent
    // publication creates a detectable branch rather than losing either copy.
    JSONObject publishUpdate(String subject,InventoryLocalStore.Snapshot confirmed,
        InventoryDriveFolderTransport.TrialHistory history)throws Exception{
        synchronized(LOCK){
            drive.checkOwner(subject);
            sameLocal(confirmed,readLocal(context));
            InventoryTrialCheckpoint checkpoint=new InventoryTrialCheckpoint(context);
            String base=checkpoint.base(subject,history);
            if(base==null||!base.equals(history.head.contentHash)||base.equals(confirmed.sha256)||
               history.receipts.size()>=32)throw new IOException("sync_update_not_ready");
            if(!history.fileIds.equals(drive.listTrialReceiptIds(subject,history.folder)))
                throw new IOException("sync_history_changed");
            String parent=history.head.receiptHash;
            InventoryTrialOutbox journal=new InventoryTrialOutbox(context,parent);
            byte[] bytes=confirmed.raw.getBytes(StandardCharsets.UTF_8);
            if(bytes.length!=confirmed.bytes||!confirmed.sha256.equals(InventoryTrialOutbox.hash(bytes)))
                throw new IOException("sync_local_integrity");
            InventoryTrialOutbox.Entry pending=journal.read();
            if(pending!=null&&(!pending.subject.equals(subject)||!pending.root.equals(history.root)||
                pending.revision!=confirmed.revision||!pending.digest.equals(confirmed.sha256)||
                !java.util.Arrays.equals(pending.bytes,bytes)))throw new IOException("sync_outbox_conflict");
            if(pending==null){
                JSONArray ids=drive.generateIds(subject,2);
                if(ids.length()!=2)throw new IOException("sync_generated_ids_invalid");
                pending=journal.stage(new InventoryTrialOutbox.Entry(subject,history.root,ids.getString(0),
                    ids.getString(1),confirmed.revision,bytes,parent));
            }
            sameLocal(confirmed,readLocal(context));
            drive.createVerifiedScopedTrialObject(subject,history.folder,pending.snapshotId,"syncSnapshotTrial",pending.bytes);
            sameLocal(confirmed,readLocal(context));
            if(!history.fileIds.equals(drive.listTrialReceiptIds(subject,history.folder)))
                throw new IOException("sync_history_changed");
            drive.createVerifiedScopedTrialObject(subject,history.folder,pending.receiptId,"syncReceiptTrial",pending.receiptBytes());
            java.util.Set<String> expected=new java.util.HashSet<>(history.fileIds);
            expected.add(pending.receiptId);
            if(!expected.equals(drive.listTrialReceiptIds(subject,history.folder)))throw new IOException("sync_publication_unconfirmed");
            InventoryDriveFolderTransport.TrialHistory after=drive.readTrialHistory(subject);
            if(!history.root.equals(after.root)||!expected.equals(after.fileIds)||
                !pending.receiptId.equals(after.head.fileId)||!parent.equals(after.head.parent)||
                !confirmed.sha256.equals(after.head.contentHash)||!confirmed.raw.equals(after.raw))
                throw new IOException("sync_publication_unconfirmed");
            drive.checkOwner(subject);
            sameLocal(confirmed,readLocal(context));
            checkpoint.acknowledge(subject,after,confirmed);
            return new JSONObject().put("ok",true).put("testOnly",true).put("action","published")
                .put("verified",true).put("itemCount",confirmed.itemCount)
                .put("inventoryWritesEnabled",false).put("automaticSync",false);
        }
    }
}
