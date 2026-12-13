package br.com.meuinventario.dev;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.MessageDigest;

// Native verification of a private staged APK. No installation, permission
// request or network access. Only a fixed, app-private staging file is accepted.
final class InventoryUpdateVerifier {
    static final String PACKAGE="br.com.meuinventario.dev";
    static final long MAX_BYTES=32L*1024*1024;
    static final class Verified {
        final long versionCode,bytes;
        final String sha256;
        Verified(long versionCode,long bytes,String sha256){
            this.versionCode=versionCode;this.bytes=bytes;this.sha256=sha256;
        }
    }
    static File stagingFile(Context context)throws IOException{
        File root=new File(context.getCacheDir(),"inventory-update-v08");
        if(!root.isDirectory()&&!root.mkdirs())throw new IOException("update_staging_unavailable");
        File file=new File(root,"candidate.apk");
        if(!root.getCanonicalFile().equals(file.getCanonicalFile().getParentFile()))
            throw new IOException("update_path_invalid");
        return file;
    }
    private static int signatureFlags(){
        return Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
    }
    private static long version(PackageInfo info){
        return Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode;
    }
    private static byte[] singleSigner(PackageInfo info)throws Exception{
        Signature[] signatures;
        if(Build.VERSION.SDK_INT>=28){
            if(info.signingInfo==null||info.signingInfo.hasMultipleSigners())throw new IOException("update_signer_invalid");
            signatures=info.signingInfo.getApkContentsSigners();
        }else signatures=info.signatures;
        if(signatures==null||signatures.length!=1)throw new IOException("update_signer_invalid");
        return MessageDigest.getInstance("SHA-256").digest(signatures[0].toByteArray());
    }
    private static String hex(byte[] bytes){
        StringBuilder out=new StringBuilder(bytes.length*2);
        for(byte b:bytes)out.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        return out.toString();
    }
    static Verified verify(Context context,long expectedVersion,long expectedBytes,String expectedHash)throws Exception{
        if(!PACKAGE.equals(context.getPackageName())||expectedVersion<1||expectedVersion>2100000000L||
            expectedBytes<1||expectedBytes>MAX_BYTES||expectedHash==null||!expectedHash.matches("[a-f0-9]{64}"))
            throw new IOException("update_manifest_invalid");
        File file=stagingFile(context);
        if(!file.isFile()||file.length()!=expectedBytes)throw new IOException("update_size_invalid");
        MessageDigest sha=MessageDigest.getInstance("SHA-256");
        long total=0;
        try(FileInputStream in=new FileInputStream(file)){
            byte[] buffer=new byte[65536];int n;
            while((n=in.read(buffer))!=-1){
                total+=n;if(total>expectedBytes)throw new IOException("update_size_invalid");
                sha.update(buffer,0,n);
            }
        }
        String actual=hex(sha.digest());
        if(total!=expectedBytes||!actual.equals(expectedHash))throw new IOException("update_hash_invalid");
        PackageManager pm=context.getPackageManager();
        PackageInfo installed=pm.getPackageInfo(PACKAGE,signatureFlags());
        PackageInfo archive=pm.getPackageArchiveInfo(file.getAbsolutePath(),signatureFlags());
        if(archive==null||!PACKAGE.equals(archive.packageName)||!PACKAGE.equals(installed.packageName)||
            version(archive)!=expectedVersion||expectedVersion<=version(installed)||
            !MessageDigest.isEqual(singleSigner(installed),singleSigner(archive)))
            throw new IOException("update_apk_identity_invalid");
        return new Verified(expectedVersion,total,actual);
    }
}
