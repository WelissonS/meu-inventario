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
final class InventoryDriveFolderTransport implements InventoryDriveProvision.Transport, InventoryDriveDiscovery.ReadOnlyTransport {
    interface SessionGuard { void check(String subject) throws Exception; }
    private static final String BASE = "https://www.googleapis.com/drive/v3/files";
    private static final String FIELDS = "nextPageToken,incompleteSearch,files(id,name,mimeType,trashed,parents,appProperties,ownedByMe)";
    private final String subject, token;
    private final SessionGuard guard;
    private final String pickedId;
    private final long until;
    private static final class HttpFailure extends IOException {
        final int status;
        HttpFailure(int status){super("drive_request_unconfirmed");this.status=status;}
    }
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
            int status=c.getResponseCode();
            if(status!=200 && status!=201)throw new HttpFailure(status);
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
    @Override public org.json.JSONArray generateIds(String expected,int count) throws Exception {
        if(count<1||count>5)throw new IOException("drive_count_invalid");
        return request(expected,"GET",BASE+"/generateIds?space=drive&type=files&count="+count,null).getJSONArray("ids");
    }
    @Override public JSONObject readChild(String expected,String id) throws Exception {
        try{return getFolder(expected,id);}catch(HttpFailure e){if(e.status==404)return null;throw e;}
    }
    @Override public void createChild(String expected,String rootId,String role,String id) throws Exception {
        if(!InventoryDriveRoot.validId(rootId)||!InventoryDriveRoot.validId(id)||rootId.equals(id))
            throw new IOException("drive_id_invalid");
        String name=InventoryDriveProvision.name(role);
        JSONObject parent=getFolder(expected,rootId);
        JSONObject props=parent.optJSONObject("appProperties"), caps=parent.optJSONObject("capabilities");
        if(!rootId.equals(parent.optString("id"))||!InventoryDriveRoot.MIME.equals(parent.optString("mimeType"))||
            !Boolean.FALSE.equals(parent.opt("trashed"))||!Boolean.TRUE.equals(parent.opt("ownedByMe"))||
            props==null||!InventoryDriveRoot.MARK.equals(props.optString("inventoryApp"))||!"root".equals(props.optString("inventoryRole"))||
            caps==null||!Boolean.TRUE.equals(caps.opt("canAddChildren")))throw new IOException("drive_root_unconfirmed");
        JSONObject body=new JSONObject().put("id",id).put("name",name).put("mimeType",InventoryDriveRoot.MIME)
            .put("parents",new org.json.JSONArray().put(rootId))
            .put("appProperties",new JSONObject().put("inventoryApp",InventoryDriveRoot.MARK).put("inventoryRole",role));
        try{request(expected,"POST",BASE+"?fields="+enc(InventoryDriveRoot.FIELDS),body);}
        catch(HttpFailure e){if(e.status!=409)throw e;}
    }
    @Override public JSONObject markRoot(String expected,String id,JSONObject properties) throws Exception {
        if(pickedId==null||!pickedId.equals(id)||properties==null||properties.length()!=2||
            !InventoryDriveRoot.MARK.equals(properties.optString("inventoryApp"))||
            !"root".equals(properties.optString("inventoryRole")))throw new IOException("drive_marker_invalid");
        return request(expected,"PATCH",BASE+"/"+id+"?fields="+enc(InventoryDriveRoot.FIELDS),new JSONObject().put("appProperties",properties));
    }
    // Trial namespace only, derived from the verified root, never supplied by JS.
    // Listing is read-only; an incomplete search is not evidence of an empty folder.
    String[] verifiedSyncScope(String expected) throws Exception {
        checkOwner(expected);
        JSONObject found=discover(expected);
        if(!"found".equals(found.optString("status")))throw new IOException("sync_root_unconfirmed");
        String root=found.getString("rootId"),folder=found.getJSONObject("folders").getJSONObject("sync").getString("id");
        if(!InventoryDriveRoot.validId(root)||!InventoryDriveRoot.validId(folder)||root.equals(folder))
            throw new IOException("sync_folder_invalid");
        JSONObject parent=getFolder(expected,folder);
        JSONObject props=parent.optJSONObject("appProperties");
        org.json.JSONArray parents=parent.optJSONArray("parents");
        if(!folder.equals(parent.optString("id"))||!InventoryDriveRoot.MIME.equals(parent.optString("mimeType"))||
            !Boolean.FALSE.equals(parent.opt("trashed"))||!Boolean.TRUE.equals(parent.opt("ownedByMe"))||
            props==null||!InventoryDriveRoot.MARK.equals(props.optString("inventoryApp"))||
            !"sync".equals(props.optString("inventoryRole"))||parents==null||parents.length()!=1||!root.equals(parents.optString(0)))
            throw new IOException("sync_folder_unconfirmed");
        return new String[]{root,folder};
    }
    JSONObject inspectTrialSync(String expected) throws Exception {
        String[] scope=verifiedSyncScope(expected);
        java.util.Set<String> ids=listTrialReceiptIds(expected,scope[1]);
        return new JSONObject().put("ok",true).put("readOnly",true).put("testOnly",true)
            .put("listingComplete",true).put("receiptCount",ids.size())
            .put("contentVerified",false).put("inventoryWritesEnabled",false);
    }
    // Internal native callers must derive the folder from verifiedSyncScope.
    java.util.Set<String> listTrialReceiptIds(String expected,String folder)throws Exception{
        if(!InventoryDriveRoot.validId(folder))throw new IOException("sync_folder_invalid");
        checkOwner(expected);
        String query="'"+folder+"' in parents and trashed = false and appProperties has { key='inventoryApp' and value='"+InventoryDriveRoot.MARK+"' } and appProperties has { key='inventoryRole' and value='syncReceiptTrial' }";
        java.util.HashSet<String> ids=new java.util.HashSet<>(),pages=new java.util.HashSet<>();
        String page=null;
        for(int i=0;i<10;i++){
            JSONObject result=request(expected,"GET",BASE+"?spaces=drive&corpora=user&pageSize=100&fields="+enc(FIELDS)+"&q="+enc(query)
                +(page==null?"":"&pageToken="+enc(page)),null);
            if(!Boolean.FALSE.equals(result.opt("incompleteSearch")))throw new IOException("sync_search_incomplete");
            org.json.JSONArray files=result.getJSONArray("files");
            if(files.length()>100)throw new IOException("sync_page_invalid");
            for(int j=0;j<files.length();j++){
                JSONObject file=files.getJSONObject(j),p=file.optJSONObject("appProperties");
                org.json.JSONArray ps=file.optJSONArray("parents");
                String id=file.optString("id");
                if(!InventoryDriveRoot.validId(id)||!ids.add(id)||!"application/json".equals(file.optString("mimeType"))||
                    !Boolean.TRUE.equals(file.opt("ownedByMe"))||!Boolean.FALSE.equals(file.opt("trashed"))||
                    ps==null||ps.length()!=1||!folder.equals(ps.optString(0))||
                    p==null||!InventoryDriveRoot.MARK.equals(p.optString("inventoryApp"))||!"syncReceiptTrial".equals(p.optString("inventoryRole")))
                    throw new IOException("sync_receipt_metadata_invalid");
            }
            page=result.optString("nextPageToken","");
            if(page.isEmpty()){
                checkOwner(expected);
                return java.util.Collections.unmodifiableSet(ids);
            }
            if(page.length()>4096||!pages.add(page))throw new IOException("sync_page_invalid");
        }
        throw new IOException("sync_listing_limit");
    }
    // Immutable trial objects: create only, never PATCH or DELETE. IDs must be
    // generated and journaled by the native publication coordinator before upload.
    private static boolean trialRole(String role){
        return "syncSnapshotTrial".equals(role)||"syncReceiptTrial".equals(role);
    }
    private static String syncDigest(byte[] bytes)throws Exception{
        byte[] hash=java.security.MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder b=new StringBuilder(64);
        for(byte v:hash)b.append(String.format(Locale.ROOT,"%02x",v&255));
        return b.toString();
    }
    private static void verifySyncMetadata(JSONObject meta,String id,String folder,String role,String digest)throws Exception{
        JSONObject p=meta.optJSONObject("appProperties");
        org.json.JSONArray parents=meta.optJSONArray("parents");
        if(!id.equals(meta.optString("id"))||!"application/json".equals(meta.optString("mimeType"))||
            !Boolean.FALSE.equals(meta.opt("trashed"))||!Boolean.TRUE.equals(meta.opt("ownedByMe"))||
            parents==null||parents.length()!=1||!folder.equals(parents.optString(0))||
            p==null||!InventoryDriveRoot.MARK.equals(p.optString("inventoryApp"))||
            !role.equals(p.optString("inventoryRole"))||!digest.equals(p.optString("sha256")))
            throw new IOException("sync_object_scope_invalid");
    }
    private byte[] readTrialObject(String expected,String folder,String id,String role,String digest,int limit)throws Exception{
        if(!InventoryDriveRoot.validId(id)||!trialRole(role)||!digest.matches("[a-f0-9]{64}")||limit<1||limit>4*1024*1024)
            throw new IOException("sync_object_invalid");
        verifySyncMetadata(getFolder(expected,id),id,folder,role,digest);
        checkOwner(expected);
        HttpsURLConnection c=(HttpsURLConnection)new URL(BASE+"/"+id+"?alt=media").openConnection();
        try{
            c.setInstanceFollowRedirects(false);c.setUseCaches(false);
            c.setConnectTimeout(10000);c.setReadTimeout(15000);
            c.setRequestMethod("GET");c.setRequestProperty("Authorization","Bearer "+token);
            if(c.getResponseCode()!=200)throw new IOException("sync_download_unconfirmed");
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){
                    if(n>limit-out.size())throw new IOException("sync_download_limit");
                    out.write(buffer,0,n);
                }
            }
            byte[] bytes=out.toByteArray();
            if(bytes.length==0||!digest.equals(syncDigest(bytes)))throw new IOException("sync_content_unconfirmed");
            checkOwner(expected);return bytes;
        }finally{c.disconnect();}
    }
    static final class TrialReceipt {
        final String fileId,receiptHash,snapshotId,contentHash,parent;
        final int bytes;
        TrialReceipt(String fileId,String receiptHash,String snapshotId,String contentHash,String parent,int bytes){
            this.fileId=fileId;this.receiptHash=receiptHash;this.snapshotId=snapshotId;this.contentHash=contentHash;this.parent=parent;this.bytes=bytes;
        }
    }
    static final class TrialHistory {
        final String root,folder;
        final java.util.Map<String,TrialReceipt> receipts;
        final java.util.Set<String> fileIds;
        final TrialReceipt head;
        final String raw;
        final int itemCount;
        TrialHistory(String root,String folder,java.util.Map<String,TrialReceipt> receipts,java.util.Set<String> fileIds,TrialReceipt head,String raw,int itemCount){
            this.root=root;this.folder=folder;this.receipts=java.util.Collections.unmodifiableMap(receipts);
            this.fileIds=fileIds;this.head=head;this.raw=raw;this.itemCount=itemCount;
        }
    }
    private TrialReceipt readReceipt(String expected,String[] scope,String id)throws Exception{
        JSONObject meta=getFolder(expected,id),props=meta.optJSONObject("appProperties");
        String digest=props==null?"":props.optString("sha256");
        byte[] receiptBytes=readTrialObject(expected,scope[1],id,"syncReceiptTrial",digest,4096);
        String receiptRaw=StandardCharsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
            .decode(java.nio.ByteBuffer.wrap(receiptBytes)).toString();
        JSONObject receipt=new JSONObject(receiptRaw);
        String snapshotId=receipt.optString("snapshotId"),hash=receipt.optString("contentHash");
        Object sizeValue=receipt.opt("byteCount"),parentValue=receipt.opt("parent");
        String parent=parentValue instanceof String?(String)parentValue:null;
        if(receipt.length()!=6||!"meu-inventario-sync-v1".equals(receipt.optString("format"))||
            !scope[0].equals(receipt.optString("rootId"))||!InventoryDriveRoot.validId(snapshotId)||
            id.equals(snapshotId)||!hash.matches("[a-f0-9]{64}")||!receipt.has("parent")||
            !(parentValue==JSONObject.NULL||(parent!=null&&parent.matches("[a-f0-9]{64}")&&!parent.equals(digest)))||
            !(sizeValue instanceof Integer||sizeValue instanceof Long))throw new IOException("sync_receipt_invalid");
        long size=((Number)sizeValue).longValue();
        if(size<1||size>4*1024*1024)throw new IOException("sync_snapshot_limit");
        String canonical="{\"format\":\"meu-inventario-sync-v1\",\"rootId\":\""+scope[0]+
            "\",\"snapshotId\":\""+snapshotId+"\",\"contentHash\":\""+hash+
            "\",\"byteCount\":"+size+",\"parent\":"+(parent==null?"null":"\""+parent+"\"")+"}";
        if(!canonical.equals(receiptRaw))throw new IOException("sync_receipt_noncanonical");
        return new TrialReceipt(id,digest,snapshotId,hash,parent,(int)size);
    }
    TrialHistory readTrialHistory(String expected)throws Exception{
        String[] scope=verifiedSyncScope(expected);
        java.util.Set<String> ids=listTrialReceiptIds(expected,scope[1]);
        // Bounded experimental history. Never treat a partial history as complete.
        if(ids.isEmpty()||ids.size()>32)throw new IOException("sync_history_limit");
        java.util.Map<String,TrialReceipt> graph=new java.util.HashMap<>();
        java.util.Set<String> parents=new java.util.HashSet<>(),snapshots=new java.util.HashSet<>();
        int roots=0;
        for(String id:ids){
            TrialReceipt r=readReceipt(expected,scope,id);
            if(graph.put(r.receiptHash,r)!=null||!snapshots.add(r.snapshotId)||ids.contains(r.snapshotId))
                throw new IOException("sync_duplicate_receipt");
            if(r.parent==null)roots++;else parents.add(r.parent);
        }
        if(roots!=1||!graph.keySet().containsAll(parents))throw new IOException("sync_history_conflict");
        TrialReceipt head=null;
        for(TrialReceipt r:graph.values())if(!parents.contains(r.receiptHash)){
            if(head!=null)throw new IOException("sync_history_conflict");
            head=r;
        }
        if(head==null)throw new IOException("sync_history_conflict");
        java.util.Set<String> seen=new java.util.HashSet<>();
        TrialReceipt cursor=head;
        while(cursor!=null){
            if(!seen.add(cursor.receiptHash))throw new IOException("sync_history_cycle");
            cursor=cursor.parent==null?null:graph.get(cursor.parent);
        }
        if(seen.size()!=graph.size())throw new IOException("sync_history_conflict");
        // Only the current snapshot is downloaded; old manifests prove ancestry.
        byte[] bytes=readTrialObject(expected,scope[1],head.snapshotId,"syncSnapshotTrial",head.contentHash,head.bytes);
        if(bytes.length!=head.bytes)throw new IOException("sync_snapshot_size");
        String raw=StandardCharsets.UTF_8.newDecoder().onMalformedInput(java.nio.charset.CodingErrorAction.REPORT)
            .decode(java.nio.ByteBuffer.wrap(bytes)).toString();
        int items=InventoryLocalStore.validate(raw);
        if(!ids.equals(listTrialReceiptIds(expected,scope[1])))throw new IOException("sync_history_changed");
        checkOwner(expected);
        return new TrialHistory(scope[0],scope[1],graph,ids,head,raw,items);
    }
    // A device without a checkpoint may safely bind to an older version only
    // if its durable local bytes exactly match that verified ancestor. Never
    // infer a match from product counts, names or timestamps.
    TrialReceipt matchLocalAncestor(String expected,TrialHistory history,InventoryLocalStore.Snapshot local)throws Exception{
        checkOwner(expected);
        TrialReceipt cursor=history.head;
        while(cursor!=null){
            if(cursor.contentHash.equals(local.sha256)&&cursor.bytes==local.bytes){
                byte[] bytes=readTrialObject(expected,history.folder,cursor.snapshotId,"syncSnapshotTrial",cursor.contentHash,cursor.bytes);
                byte[] localBytes=local.raw.getBytes(StandardCharsets.UTF_8);
                if(bytes.length!=cursor.bytes||!java.util.Arrays.equals(bytes,localBytes))
                    throw new IOException("sync_ancestor_content_mismatch");
                if(!history.fileIds.equals(listTrialReceiptIds(expected,history.folder)))
                    throw new IOException("sync_history_changed");
                checkOwner(expected);
                return cursor;
            }
            cursor=cursor.parent==null?null:history.receipts.get(cursor.parent);
        }
        return null;
    }
    JSONObject readInitialTrialSnapshot(String expected)throws Exception{
        TrialHistory history=readTrialHistory(expected);
        if(history.receipts.size()!=1||history.head.parent!=null)throw new IOException("sync_initial_receipt_required");
        return new JSONObject().put("ok",true).put("testOnly",true).put("verified",true)
            .put("raw",history.raw).put("sha256",history.head.contentHash).put("bytes",history.head.bytes).put("itemCount",history.itemCount);
    }
    // This transport is not exposed to the WebView and is not called until a
    // publication journal, owner confirmation and conflict checks are installed.
    void createVerifiedTrialObject(String expected,String expectedRoot,String id,String role,byte[] bytes)throws Exception{
        int limit="syncReceiptTrial".equals(role)?4096:4*1024*1024;
        if(!trialRole(role)||!InventoryDriveRoot.validId(id)||bytes==null||bytes.length<1||bytes.length>limit)
            throw new IOException("sync_upload_invalid");
        String[] scope=verifiedSyncScope(expected);
        if(!scope[0].equals(expectedRoot))throw new IOException("sync_root_changed");
        createVerifiedScopedTrialObject(expected,scope[1],id,role,bytes);
    }
    // Called only by the native coordinator with a freshly verified scope.
    void createVerifiedScopedTrialObject(String expected,String folder,String id,String role,byte[] bytes)throws Exception{
        int limit="syncReceiptTrial".equals(role)?4096:4*1024*1024;
        if(!InventoryDriveRoot.validId(folder)||!trialRole(role)||!InventoryDriveRoot.validId(id)||
            bytes==null||bytes.length<1||bytes.length>limit)throw new IOException("sync_upload_invalid");
        checkOwner(expected);
        String digest=syncDigest(bytes);
        JSONObject previous=readChild(expected,id);
        if(previous==null){
            String boundary="inventory_"+java.util.UUID.randomUUID().toString().replace("-","");
            JSONObject meta=new JSONObject().put("id",id).put("name",
                ("syncReceiptTrial".equals(role)?"experimental-versao-":"experimental-inventario-")+digest+".json")
                .put("mimeType","application/json").put("parents",new org.json.JSONArray().put(folder))
                .put("appProperties",new JSONObject().put("inventoryApp",InventoryDriveRoot.MARK)
                    .put("inventoryRole",role).put("sha256",digest));
            byte[] prefix=("--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+
                "\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n").getBytes(StandardCharsets.UTF_8);
            byte[] suffix=("\r\n--"+boundary+"--\r\n").getBytes(StandardCharsets.UTF_8);
            checkOwner(expected);
            HttpsURLConnection c=(HttpsURLConnection)new URL("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id").openConnection();
            try{
                c.setInstanceFollowRedirects(false);c.setUseCaches(false);c.setConnectTimeout(10000);c.setReadTimeout(15000);
                c.setRequestMethod("POST");c.setRequestProperty("Authorization","Bearer "+token);
                c.setRequestProperty("Content-Type","multipart/related; boundary="+boundary);
                c.setDoOutput(true);c.setFixedLengthStreamingMode(prefix.length+bytes.length+suffix.length);
                try(OutputStream out=c.getOutputStream()){out.write(prefix);out.write(bytes);out.write(suffix);}
                int status=c.getResponseCode();
                if(status!=200&&status!=201&&status!=409)throw new HttpFailure(status);
            }finally{c.disconnect();}
        }else verifySyncMetadata(previous,id,folder,role,digest);
        byte[] verified=readTrialObject(expected,folder,id,role,digest,limit);
        if(!java.util.Arrays.equals(bytes,verified))throw new IOException("sync_readback_mismatch");
    }
}
