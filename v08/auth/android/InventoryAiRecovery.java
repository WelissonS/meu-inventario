package br.com.meuinventario.dev;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

// Conservative initial sync; neither side overwrites another. No background retries.
// All operations run inside the existing serialized native plugin flow.
final class InventoryAiRecovery {
    interface Local {
        String read(String owner,String id)throws Exception;
        void insertMissing(String owner,String id,String secret)throws Exception;
    }
    interface Remote {
        InventoryAiRecoveryTransport.Record read(String owner,String id)throws Exception;
        void publishMissing(String owner,String id,String secret)throws Exception;
    }
    interface Identity { void require(String owner)throws Exception; }
    static String syncOne(String owner,String id,Local local,Remote remote,Identity identity,boolean allowPublish)throws Exception{
        InventoryAiVault.binding(owner,id);identity.require(owner);
        String before=local.read(owner,id);
        InventoryAiRecoveryTransport.Record received=remote.read(owner,id);
        identity.require(owner);
        String current=local.read(owner,id);
        if(!same(before,current))return "conflict";
        if(received.revision==0){
            if(received.secret!=null)throw new IOException("ai_recovery_unconfirmed");
            if(current==null)return "missing";
            if(!allowPublish)return "local_only";
            remote.publishMissing(owner,id,current);return "published";
        }
        if(received.revision<1||received.secret==null)throw new IOException("ai_recovery_unconfirmed");
        if(current==null){local.insertMissing(owner,id,received.secret);return "restored";}
        return same(current,received.secret)?"matching":"conflict";
    }
    // Automatic recovery only fills missing records. Never publish or replace.
    static int restoreMissing(String owner,java.util.Map<String,InventoryAiRecoveryTransport.Record> records,Local local,Identity identity)throws Exception{
        identity.require(owner);
        if(records.size()!=InventoryAiVault.IDS.length)throw new IOException("ai_recovery_unconfirmed");
        for(String id:InventoryAiVault.IDS){
            InventoryAiVault.binding(owner,id);
            InventoryAiRecoveryTransport.Record r=records.get(id);
            if(r==null||r.revision<0||(r.revision==0)!=(r.secret==null))throw new IOException("ai_recovery_unconfirmed");
            if(r.secret!=null)InventoryAiVault.clean(r.secret);
        }
        int restored=0;
        for(String id:InventoryAiVault.IDS){
            identity.require(owner);
            InventoryAiRecoveryTransport.Record r=records.get(id);
            if(r.secret!=null&&local.read(owner,id)==null){local.insertMissing(owner,id,r.secret);restored++;}
        }
        return restored;
    }
    static final class OncePerSession {
        private String owner;private long expiry;
        synchronized boolean claim(String subject,long deadline,long now){
            if(subject==null||!subject.matches("[0-9]{1,255}")||deadline<=now)return false;
            if(subject.equals(owner)&&expiry==deadline)return false;
            owner=subject;expiry=deadline;return true;
        }
    }
    private static boolean same(String a,String b){
        if(a==null||b==null)return a==b;
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8),b.getBytes(StandardCharsets.UTF_8));
    }
}
