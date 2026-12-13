package br.com.meuinventario.dev;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import org.json.JSONObject;

// Private durable outbox for the first experimental publication. No network,
// no writes to the inventory database. Keep exact bytes and preassigned IDs
// across restarts so a retry cannot silently publish a different snapshot.
final class InventoryTrialOutbox {
    static final int MAX=4*1024*1024;
    private static final int MAGIC=0x494E5631;
    private static final Object LOCK=new Object();
    private final AtomicFile file;
    InventoryTrialOutbox(Context context){
        file=new AtomicFile(new File(context.getApplicationContext().getFilesDir(),"inventory-v08-trial-outbox.bin"));
    }
    static String hash(byte[] bytes)throws Exception{
        StringBuilder s=new StringBuilder(64);
        for(byte b:MessageDigest.getInstance("SHA-256").digest(bytes))
            s.append(Character.forDigit((b&255)>>>4,16)).append(Character.forDigit(b&15,16));
        return s.toString();
    }
    static final class Entry {
        final String subject,root,snapshotId,receiptId,digest;
        final byte[] bytes;
        final long revision;
        Entry(String subject,String root,String snapshotId,String receiptId,long revision,byte[] bytes)throws Exception{
            if(subject==null||!subject.matches("[0-9]{1,255}")||!InventoryDriveRoot.validId(root)||
               !InventoryDriveRoot.validId(snapshotId)||!InventoryDriveRoot.validId(receiptId)||
               root.equals(snapshotId)||root.equals(receiptId)||snapshotId.equals(receiptId)||
               revision<1||revision>=9007199254740991L||bytes==null||bytes.length<1||bytes.length>MAX)
                throw new IOException("sync_outbox_invalid");
            this.subject=subject;this.root=root;this.snapshotId=snapshotId;this.receiptId=receiptId;
            this.revision=revision;this.bytes=bytes.clone();this.digest=hash(this.bytes);
            String raw=StandardCharsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
                .onUnmappableCharacter(java.nio.charset.CodingErrorAction.REPORT).decode(java.nio.ByteBuffer.wrap(this.bytes)).toString();
            InventoryLocalStore.validate(raw);
        }
        // Canonical field order matches the JS receipt protocol. IDs and hashes
        // are restricted ASCII, so platform-specific JSON escaping is avoided.
        byte[] receiptBytes(){
            String text="{\"format\":\"meu-inventario-sync-v1\",\"rootId\":\""+root+
                "\",\"snapshotId\":\""+snapshotId+"\",\"contentHash\":\""+digest+
                "\",\"byteCount\":"+bytes.length+",\"parent\":null}";
            return text.getBytes(StandardCharsets.UTF_8);
        }
        boolean same(Entry e){
            return subject.equals(e.subject)&&root.equals(e.root)&&snapshotId.equals(e.snapshotId)&&
                receiptId.equals(e.receiptId)&&revision==e.revision&&Arrays.equals(bytes,e.bytes);
        }
    }
    Entry read()throws Exception{
        synchronized(LOCK){
            // AtomicFile may recover a previous file after interrupted writing.
            if(!file.getBaseFile().exists()&&!new File(file.getBaseFile().getPath()+".bak").exists())return null;
            try(DataInputStream in=new DataInputStream(new BufferedInputStream(file.openRead()))){
                if(in.readInt()!=MAGIC)throw new IOException("sync_outbox_format");
                String subject=in.readUTF(),root=in.readUTF(),snapshot=in.readUTF(),receipt=in.readUTF();
                long revision=in.readLong();String hash=in.readUTF();int size=in.readInt();
                if(size<1||size>MAX)throw new IOException("sync_outbox_size");
                byte[] bytes=new byte[size];in.readFully(bytes);
                if(in.read()!=-1)throw new IOException("sync_outbox_extra_data");
                Entry e=new Entry(subject,root,snapshot,receipt,revision,bytes);
                if(!e.digest.equals(hash))throw new IOException("sync_outbox_integrity");
                return e;
            }
        }
    }
    Entry stage(Entry candidate)throws Exception{
        synchronized(LOCK){
            Entry current=read();
            if(current!=null){
                if(!current.same(candidate))throw new IOException("sync_outbox_conflict");
                return current;
            }
            FileOutputStream stream=file.startWrite();
            try{
                DataOutputStream out=new DataOutputStream(new BufferedOutputStream(stream));
                out.writeInt(MAGIC);out.writeUTF(candidate.subject);out.writeUTF(candidate.root);
                out.writeUTF(candidate.snapshotId);out.writeUTF(candidate.receiptId);
                out.writeLong(candidate.revision);out.writeUTF(candidate.digest);
                out.writeInt(candidate.bytes.length);out.write(candidate.bytes);out.flush();
                file.finishWrite(stream);
            }catch(Exception e){file.failWrite(stream);throw e;}
            Entry persisted=read();
            if(persisted==null||!persisted.same(candidate))throw new IOException("sync_outbox_unconfirmed");
            return persisted;
        }
    }
    // Deliberately retain the initial publication record for future pairing.
    // No automatic cleanup or replacement of an unresolved outbox.
}
