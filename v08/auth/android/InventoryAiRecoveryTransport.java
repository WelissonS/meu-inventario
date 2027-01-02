package br.com.meuinventario.dev;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.Arrays;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.*;
import okio.BufferedSink;
import org.json.JSONObject;

// Native only. Fixed host, one request, no browser, no redirects, no cookies.
// Transport receives plaintext only inside native memory over verified TLS.
final class InventoryAiRecoveryTransport {
    private static final HttpUrl BASE=HttpUrl.get("https://meu-inventario-auth.welissonsantos-wsgj.workers.dev/v08/native-ai-vault/");
    private static final OkHttpClient CLIENT=InventoryAssistantTransport.isolatedClient().build();
    private static final MediaType JSON=MediaType.get("application/json; charset=utf-8");
    private static final int MAX=8192;
    static final class Record {
        final int revision; final String secret;
        Record(int revision,String secret){this.revision=revision;this.secret=secret;}
    }
    static int revision(JSONObject r)throws Exception{
        Object v=r.opt("revision");
        if(!(v instanceof Number))throw new IOException("ai_recovery_unconfirmed");
        double d=((Number)v).doubleValue();
        if(!Double.isFinite(d)||d!=Math.floor(d)||d<0||d>2147483646)throw new IOException("ai_recovery_unconfirmed");
        return (int)d;
    }
    static Record validated(JSONObject r,String id,boolean write)throws Exception{
        if(!Boolean.TRUE.equals(r.opt("ok"))||!id.equals(r.opt("provider"))||r.length()!=(write?3:4))
            throw new IOException("ai_recovery_unconfirmed");
        int rev=revision(r);
        if(write){if(rev!=1||r.has("secret"))throw new IOException("ai_recovery_unconfirmed");return new Record(rev,null);}
        if(!r.has("secret"))throw new IOException("ai_recovery_unconfirmed");
        if(rev==0){if(!r.isNull("secret"))throw new IOException("ai_recovery_unconfirmed");return new Record(0,null);}
        Object value=r.opt("secret");
        if(!(value instanceof String)||!InventoryAiVault.clean((String)value).equals(value))throw new IOException("ai_recovery_unconfirmed");
        return new Record(rev,(String)value);
    }
    // null: read. Non-null: initial publication ONLY (revision zero). Never replace existing remote keys.
    static Record request(String token,long expiresAt,String id,String initialSecret)throws Exception{
        return requestWithClient(CLIENT,BASE,token,expiresAt,id,initialSecret);
    }
    static Record requestWithClient(OkHttpClient client,HttpUrl base,String token,long expiresAt,String id,String initialSecret)throws Exception{
        return validated(exchange(client,base,token,expiresAt,id,initialSecret),id,initialSecret!=null);
    }
    static java.util.Map<String,Record> all(String token,long expiresAt)throws Exception{
        return validatedAll(exchange(CLIENT,BASE,token,expiresAt,"all",null));
    }
    static java.util.Map<String,Record> validatedAll(JSONObject r)throws Exception{
        if(!Boolean.TRUE.equals(r.opt("ok"))||r.length()!=2||!(r.opt("records") instanceof org.json.JSONArray))throw new IOException("ai_recovery_unconfirmed");
        org.json.JSONArray rows=r.getJSONArray("records");
        if(rows.length()!=InventoryAiVault.IDS.length)throw new IOException("ai_recovery_unconfirmed");
        java.util.Map<String,Record> out=new java.util.LinkedHashMap<>();
        for(int i=0;i<rows.length();i++){
            JSONObject row=rows.getJSONObject(i);String id=row.optString("provider","");
            if(!InventoryAiVault.supported(id)||out.containsKey(id)||row.length()!=3||row.has("ok"))throw new IOException("ai_recovery_unconfirmed");
            out.put(id,validated(new JSONObject(row.toString()).put("ok",true),id,false));
        }
        return java.util.Collections.unmodifiableMap(out);
    }
    private static JSONObject exchange(OkHttpClient client,HttpUrl base,String token,long expiresAt,String id,String initialSecret)throws Exception{
        if(token==null||!token.matches("[a-f0-9]{64}")||expiresAt<=System.currentTimeMillis())throw new IOException("ai_session_required");
        if((!InventoryAiVault.supported(id)&&!("all".equals(id)&&initialSecret==null))||!base.isHttps()||!base.username().isEmpty()||!base.password().isEmpty()||
           base.query()!=null||base.fragment()!=null||!base.encodedPath().equals("/v08/native-ai-vault/"))throw new IOException("ai_request_invalid");
        boolean write=initialSecret!=null;
        int max="all".equals(id)?32768:MAX;
        byte[] payload=write?new JSONObject().put("expectedRevision",0).put("secret",InventoryAiVault.clean(initialSecret)).toString().getBytes(StandardCharsets.UTF_8):null;
        try{
            if(write&&payload.length>4096)throw new IOException("ai_request_invalid");
            Request.Builder b=new Request.Builder().url(base.newBuilder().addPathSegment(id).build())
                .tag(AtomicBoolean.class,new AtomicBoolean(false)).header("Authorization","Bearer "+token)
                .header("Accept","application/json").header("Cache-Control","no-store")
                .header("X-Inventory-Intent","ai-vault-v1");
            if(write)b.put(new RequestBody(){
                @Override public MediaType contentType(){return JSON;}
                @Override public long contentLength(){return payload.length;}
                @Override public boolean isOneShot(){return true;}
                @Override public void writeTo(BufferedSink sink)throws IOException{sink.write(payload);}
            });else b.get();
            okhttp3.Call call=client.newCall(b.build());call.timeout().timeout(20,TimeUnit.SECONDS);
            try(Response r=call.execute()){
                if(r.code()==401)throw new IOException("ai_session_required");
                if(r.code()==409)throw new IOException("ai_revision_conflict");
                if(r.code()==429)throw new IOException("ai_recovery_limited");
                if(r.code()!=200)throw new IOException("ai_recovery_unconfirmed");
                ResponseBody rb=r.body();String type=r.header("Content-Type"),cache=r.header("Cache-Control","");
                if(rb==null||type==null||!type.toLowerCase(Locale.ROOT).matches("application/json(?:\\s*;.*)?")||
                   !cache.toLowerCase(Locale.ROOT).contains("no-store")||rb.contentLength()>max)throw new IOException("ai_recovery_unconfirmed");
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                try(InputStream in=rb.byteStream()){
                    byte[] buf=new byte[1024];int n;
                    try{while((n=in.read(buf))!=-1){if(out.size()+n>max||Thread.currentThread().isInterrupted())throw new IOException("ai_recovery_unconfirmed");out.write(buf,0,n);}}
                    finally{Arrays.fill(buf,(byte)0);}
                }
                if(expiresAt<=System.currentTimeMillis())throw new IOException("ai_session_required");
                byte[] raw=out.toByteArray();
                try{return new JSONObject(StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(raw)).toString());}
                finally{Arrays.fill(raw,(byte)0);}
            }
        }finally{if(payload!=null)Arrays.fill(payload,(byte)0);}
    }
}
