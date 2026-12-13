package br.com.meuinventario.dev;

import android.content.Context;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

// Fixed private release channel; no arbitrary URL or credential from WebView.
final class InventoryUpdateTransport {
    private static final String BASE="https://api.github.com/repos/WelissonS/meu-inventario-atualizacoes";
    interface Progress { void update(long bytes,long total); }
    static final class Candidate {
        final long version,bytes,assetId;
        final String name,hash;
        final JSONArray notes;
        Candidate(JSONObject m,long assetId)throws Exception{
            version=m.getLong("versionCode");bytes=m.getLong("apkBytes");
            name=m.getString("versionName");hash=m.getString("sha256");notes=m.getJSONArray("notes");
            this.assetId=assetId;
            if(m.length()!=9||m.getInt("format")!=1||!"personal-trial".equals(m.getString("channel"))||
                !InventoryUpdateVerifier.PACKAGE.equals(m.getString("packageName"))||version<1||version>2100000000L||
                bytes<1||bytes>InventoryUpdateVerifier.MAX_BYTES||!hash.matches("[a-f0-9]{64}")||
                !name.matches("[0-9]+\\.[0-9]+\\.[0-9]+(?:-[a-z0-9.-]{1,32})?")||
                !("meu-inventario-"+version+".apk").equals(m.getString("assetName"))||notes.length()>20||assetId<1)
                throw new IOException("update_manifest_invalid");
            for(int i=0;i<notes.length();i++)if(!(notes.get(i) instanceof String)||notes.getString(i).trim().isEmpty()||notes.getString(i).length()>500)
                throw new IOException("update_manifest_invalid");
        }
    }
    private final String token;
    InventoryUpdateTransport(String token)throws IOException{
        if(token==null||!token.matches("github_pat_[A-Za-z0-9_]{20,240}"))throw new IOException("update_channel_unconfigured");
        this.token=token;
    }
    private HttpsURLConnection open(URL url,boolean authenticated,String accept)throws Exception{
        if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null||(url.getPort()!=-1&&url.getPort()!=443))
            throw new IOException("update_url_invalid");
        String host=url.getHost();
        if(authenticated?!"api.github.com".equals(host):!host.equals("release-assets.githubusercontent.com")&&!host.equals("objects.githubusercontent.com"))
            throw new IOException("update_url_invalid");
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(20000);c.setUseCaches(false);
        c.setRequestProperty("Accept",accept);c.setRequestProperty("User-Agent","Meu-Inventario-Personal-Update");
        if(authenticated){c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("X-GitHub-Api-Version","2022-11-28");}
        return c;
    }
    private byte[] bounded(HttpsURLConnection c,int max)throws Exception{
        try(InputStream in=c.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[4096];int n;
            while((n=in.read(b))!=-1){if(out.size()+n>max)throw new IOException("update_response_limit");out.write(b,0,n);}
            return out.toByteArray();
        }
    }
    private JSONObject json(String suffix)throws Exception{
        HttpsURLConnection c=open(new URL(BASE+suffix),true,"application/vnd.github+json");
        try{
            int code=c.getResponseCode();
            if(code!=200)throw new IOException("update_channel_unavailable");
            return new JSONObject(new String(bounded(c,131072),StandardCharsets.UTF_8));
        }finally{c.disconnect();}
    }
    private HttpsURLConnection asset(long id)throws Exception{
        if(id<1)throw new IOException("update_asset_invalid");
        HttpsURLConnection c=open(new URL(BASE+"/releases/assets/"+id),true,"application/octet-stream");
        try{
            int status=c.getResponseCode();
            if(status==200)return c;
            if(status!=302&&status!=307)throw new IOException("update_asset_unavailable");
            String location=c.getHeaderField("Location");
            if(location==null)throw new IOException("update_asset_unavailable");
            HttpsURLConnection next=open(new URL(location),false,"application/octet-stream");
            try{if(next.getResponseCode()!=200)throw new IOException("update_asset_unavailable");}
            catch(Exception e){next.disconnect();throw e;}
            c.disconnect();return next;
        }catch(Exception e){c.disconnect();throw e;}
    }
    private JSONObject uniqueAsset(JSONArray assets,String name)throws Exception{
        JSONObject found=null;
        for(int i=0;i<assets.length();i++){
            JSONObject a=assets.getJSONObject(i);
            if(name.equals(a.optString("name"))){
                if(found!=null||!"uploaded".equals(a.optString("state"))||a.optLong("id",0)<1)throw new IOException("update_asset_invalid");
                found=a;
            }
        }
        if(found==null)throw new IOException("update_asset_missing");
        return found;
    }
    Candidate latest()throws Exception{
        JSONObject repo=json("");
        if(!repo.optBoolean("private")||!"WelissonS/meu-inventario-atualizacoes".equalsIgnoreCase(repo.optString("full_name")))
            throw new IOException("update_private_channel_required");
        JSONObject release=json("/releases/latest");
        if(release.optBoolean("draft")||release.optBoolean("prerelease"))throw new IOException("update_release_invalid");
        JSONArray assets=release.getJSONArray("assets");
        if(assets.length()>20)throw new IOException("update_release_invalid");
        JSONObject metadata=uniqueAsset(assets,"inventory-update.json");
        HttpsURLConnection c=asset(metadata.getLong("id"));
        JSONObject m;
        try{m=new JSONObject(new String(bounded(c,16384),StandardCharsets.UTF_8));}finally{c.disconnect();}
        JSONObject apk=uniqueAsset(assets,m.getString("assetName"));
        Candidate candidate=new Candidate(m,apk.getLong("id"));
        if(apk.getLong("size")!=candidate.bytes)throw new IOException("update_size_invalid");
        return candidate;
    }
    void download(Context context,Candidate candidate,Progress progress)throws Exception{
        File target=InventoryUpdateVerifier.stagingFile(context);
        File partial=new File(target.getParentFile(),"candidate.part");
        if(target.exists()&&!target.delete())throw new IOException("update_staging_unavailable");
        HttpsURLConnection c=asset(candidate.assetId);
        boolean ok=false;
        try{
            long length=c.getContentLengthLong();
            if(length>=0&&length!=candidate.bytes)throw new IOException("update_size_invalid");
            long total=0;
            try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(partial)){
                byte[] b=new byte[65536];int n;
                while((n=in.read(b))!=-1){
                    total+=n;if(total>candidate.bytes)throw new IOException("update_size_invalid");
                    out.write(b,0,n);progress.update(total,candidate.bytes);
                }
                out.getFD().sync();
            }
            if(total!=candidate.bytes||!partial.renameTo(target))throw new IOException("update_download_incomplete");
            InventoryUpdateVerifier.verify(context,candidate.version,candidate.bytes,candidate.hash);
            ok=true;
        }finally{c.disconnect();partial.delete();if(!ok)target.delete();}
    }
}
