package br.com.meuinventario.dev;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

// Native BYOK. No ordinary backup, provider network, or WebView secret bridge.
final class InventoryAiVault {
    static final String[] IDS={"gemini","groq","openrouter","tavily","exa","firecrawl"};
    private static final String ALIAS="inventory-ai-vault-v1";
    private static final int MAX=4096;
    private final File directory;
    InventoryAiVault(Context c){directory=new File(c.getNoBackupFilesDir(),"inventory-ai-vault-v1");}
    static boolean supported(String id){return Arrays.asList(IDS).contains(id);}
    static byte[] binding(String owner,String id)throws IOException{
        if(owner==null||!owner.matches("[0-9]{1,255}")||!supported(id))throw new IOException("ai_identity_invalid");
        return ("inventory-ai-vault-v1:"+owner+":"+id).getBytes(StandardCharsets.UTF_8);
    }
    static String clean(String raw)throws IOException{
        String s=raw==null?"":raw.trim();
        if(!s.matches("[!-~]{8,2048}"))throw new IOException("ai_key_invalid");
        return s;
    }
    static byte[] seal(SecretKey key,byte[] aad,byte[] plain)throws Exception{
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key);c.updateAAD(aad);
        byte[] iv=c.getIV(),body=c.doFinal(plain);
        if(iv.length!=12||body.length+12>MAX)throw new IOException("ai_vault_invalid");
        byte[] out=new byte[12+body.length];System.arraycopy(iv,0,out,0,12);System.arraycopy(body,0,out,12,body.length);return out;
    }
    static byte[] unseal(SecretKey key,byte[] aad,byte[] closed)throws Exception{
        if(closed==null||closed.length<28||closed.length>MAX)throw new IOException("ai_vault_invalid");
        Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,closed,0,12));c.updateAAD(aad);
        return c.doFinal(closed,12,closed.length-12);
    }
    private static synchronized SecretKey key(boolean create)throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        java.security.Key found=ks.getKey(ALIAS,null);
        if(found instanceof SecretKey)return (SecretKey)found;
        if(!create)throw new IOException("ai_vault_locked");
        KeyGenerator gen=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return gen.generateKey();
    }
    private AtomicFile file(String owner,String id)throws Exception{
        byte[] hash=MessageDigest.getInstance("SHA-256").digest(binding(owner,id));
        StringBuilder name=new StringBuilder();for(byte b:hash)name.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return new AtomicFile(new File(directory,name+".bin"));
    }
    synchronized void store(String owner,String id,String raw)throws Exception{
        String value=clean(raw);byte[] plain=value.getBytes(StandardCharsets.UTF_8);
        byte[] closed;try{closed=seal(key(true),binding(owner,id),plain);}finally{Arrays.fill(plain,(byte)0);}
        if(!directory.isDirectory()&&!directory.mkdirs())throw new IOException("ai_vault_unavailable");
        AtomicFile f=file(owner,id);FileOutputStream out=null;
        try{out=f.startWrite();out.write(closed);f.finishWrite(out);}
        catch(Exception e){if(out!=null)f.failWrite(out);throw e;}
    }
    synchronized String readNative(String owner,String id)throws Exception{
        AtomicFile f=file(owner,id);
        byte[] closed;
        try(FileInputStream in=f.openRead()){
            ByteArrayOutputStream buf=new ByteArrayOutputStream();byte[] part=new byte[512];int n;
            while((n=in.read(part))!=-1){if(buf.size()+n>MAX)throw new IOException("ai_vault_invalid");buf.write(part,0,n);}closed=buf.toByteArray();
        }catch(FileNotFoundException absent){if(f.getBaseFile().exists())throw absent;return null;}
        byte[] plain=unseal(key(false),binding(owner,id),closed);
        try{return clean(new String(plain,StandardCharsets.UTF_8));}
        finally{Arrays.fill(plain,(byte)0);}
    }
    synchronized void insertMissing(String owner,String id,String secret)throws Exception{
        if(readNative(owner,id)!=null)throw new IOException("ai_revision_conflict");
        store(owner,id,secret);
    }
    // Explicit local removal only. The caller must reject removal when remote recovery
    // is released until a revisioned remote tombstone protocol is available.
    synchronized void removeLocal(String owner,String id)throws Exception{
        AtomicFile f=file(owner,id);
        File base=f.getBaseFile();
        f.delete();
        if(base.exists()||new File(base.getPath()+".bak").exists()||new File(base.getPath()+".new").exists())
            throw new IOException("ai_removal_unconfirmed");
    }
    synchronized JSONObject status(String owner,String id)throws Exception{
        String value=readNative(owner,id);
        if(value==null)return new JSONObject().put("id",id).put("stored",false).put("state","missing");
        return new JSONObject().put("id",id).put("stored",true).put("tail",value.substring(value.length()-4)).put("state","stored_not_verified");
    }
}
