package br.com.meuinventario.dev;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.security.KeyStore;
import java.nio.charset.StandardCharsets;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;

// Read-only private distribution credential, never in WebView, backup or logs.
final class InventoryUpdateCredential {
    private static final String ALIAS="inventory-v08-update-read-v1";
    private final AtomicFile file;
    InventoryUpdateCredential(Context context){
        file=new AtomicFile(new File(context.getNoBackupFilesDir(),"inventory-update-read.bin"));
    }
    static boolean valid(String token){return token!=null&&token.matches("github_pat_[A-Za-z0-9_]{20,240}");}
    private SecretKey key(boolean create)throws Exception{
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        java.security.Key current=store.getKey(ALIAS,null);
        if(current instanceof SecretKey)return (SecretKey)current;
        if(!create)throw new IOException("update_key_missing");
        KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
        return gen.generateKey();
    }
    synchronized void write(String token)throws Exception{
        if(!valid(token))throw new IOException("update_token_invalid");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,key(true));
        byte[] iv=cipher.getIV(),bytes=cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
        if(iv.length!=12)throw new IOException("update_token_invalid");
        FileOutputStream stream=file.startWrite();
        try{stream.write(iv);stream.write(bytes);file.finishWrite(stream);}
        catch(Exception e){file.failWrite(stream);throw e;}
    }
    synchronized String read()throws Exception{
        if(!file.getBaseFile().exists())return null;
        byte[] bytes=file.readFully();
        if(bytes.length<29||bytes.length>512)throw new IOException("update_token_invalid");
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,key(false),new GCMParameterSpec(128,java.util.Arrays.copyOfRange(bytes,0,12)));
        String token=new String(cipher.doFinal(java.util.Arrays.copyOfRange(bytes,12,bytes.length)),StandardCharsets.UTF_8);
        if(!valid(token))throw new IOException("update_token_invalid");
        return token;
    }
    synchronized void clear(){file.delete();}
}
