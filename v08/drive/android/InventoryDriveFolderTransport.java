package br.com.meuinventario.dev;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// Fixed Drive API operations. Never accepts a URL, access token, or folder ID
// from JavaScript. Use only a token whose scopes and subject were verified.
final class InventoryDriveFolderTransport implements InventoryDriveRoot.Transport, InventoryDriveDiscovery.ReadOnlyTransport {
    interface SessionGuard { void check(String subject) throws Exception; }
    private static final String BASE = "https://www.googleapis.com/drive/v3/files";
    private static final String FIELDS = "nextPageToken,incompleteSearch,files(id,name,mimeType,trashed,parents,appProperties,ownedByMe)";
    private final String subject, token;
    private final SessionGuard guard;
    private final String pickedId;
    private final long until;
    InventoryDriveFolderTransport(String subject, String verifiedToken, String pickedId, SessionGuard guard) {
        if (subject == null || !subject.matches("[0-9]{1,255}") || verifiedToken == null ||
            verifiedToken.length()>8192 || !verifiedToken.matches("[!-~]+") || guard == null ||
            (pickedId != null && !InventoryDriveRoot.validId(pickedId)))
            throw new IllegalArgumentException("drive_identity_required");
        this.subject=subject; this.token=verifiedToken; this.pickedId=pickedId; this.guard=guard;
        until=android.os.SystemClock.elapsedRealtime()+120000L;
    }
    @Override public void checkOwner(String expected) throws Exception {
        if (!subject.equals(expected) || android.os.SystemClock.elapsedRealtime()>=until)
            throw new IOException("drive_session_expired");
        guard.check(expected);
    }
    private static String enc(String s) throws Exception { return URLEncoder.encode(s,"UTF-8"); }
    private JSONObject request(String expected, String method, String url, JSONObject body) throws Exception {
        checkOwner(expected);
        HttpsURLConnection c=(HttpsURLConnection)new URL(url).openConnection();
        try {
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(10000);c.setReadTimeout(15000);
            c.setRequestMethod(method);c.setRequestProperty("Authorization","Bearer "+token);
            c.setRequestProperty("Accept","application/json");
            if(body!=null) {
                byte[] bytes=body.toString().getBytes(StandardCharsets.UTF_8);
                if(bytes.length>1024)throw new IOException("drive_body_invalid");
                c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");
                c.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            if(c.getResponseCode()!=200)throw new IOException("drive_request_unconfirmed");
            String type=c.getContentType();
            if(type==null||!type.toLowerCase(Locale.ROOT).startsWith("application/json"))
                throw new IOException("drive_response_invalid");
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] b=new byte[4096];int n;
                while((n=in.read(b))!=-1){
                    if(out.size()+n>262144)throw new IOException("drive_response_limit");
                    out.write(b,0,n);
                }
            }
            JSONObject result=new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
            checkOwner(expected);return result;
        } finally {c.disconnect();}
    }
    @Override public JSONObject listFolders(String expected,String role,String parent,String pageToken) throws Exception {
        String q=InventoryDriveDiscovery.query(role,parent);
        if(pageToken!=null&&(pageToken.isEmpty()||pageToken.length()>4096))throw new IOException("drive_page_invalid");
        return request(expected,"GET",BASE+"?spaces=drive&corpora=user&pageSize=100&fields="+enc(FIELDS)+"&q="+enc(q)
            +(pageToken==null?"":"&pageToken="+enc(pageToken)),null);
    }
    @Override public JSONObject getFolder(String expected,String id) throws Exception {
        if(!InventoryDriveRoot.validId(id))throw new IOException("drive_id_invalid");
        return request(expected,"GET",BASE+"/"+id+"?fields="+enc(InventoryDriveRoot.FIELDS),null);
    }
    @Override public JSONObject discover(String expected) throws Exception {
        return new InventoryDriveDiscovery(this).discover(expected);
    }
    @Override public JSONObject markRoot(String expected,String id,JSONObject properties) throws Exception {
        if(pickedId==null||!pickedId.equals(id)||properties==null||properties.length()!=2||
            !InventoryDriveRoot.MARK.equals(properties.optString("inventoryApp"))||
            !"root".equals(properties.optString("inventoryRole")))throw new IOException("drive_marker_invalid");
        return request(expected,"PATCH",BASE+"/"+id+"?fields="+enc(InventoryDriveRoot.FIELDS),new JSONObject().put("appProperties",properties));
    }
}
