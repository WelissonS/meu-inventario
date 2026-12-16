package br.com.meuinventario.dev;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import okhttp3.Authenticator;
import okhttp3.CookieJar;
import okhttp3.HttpUrl;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;
import okio.BufferedSink;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

// Native-only client. No bridge, feature activation, credentials in URLs or retries.
// Server verifies the bearer and applies the existing shared quota on every request.
final class InventoryAssistantTransport {
    private static final String BASE="https://meu-inventario-auth.welissonsantos-wsgj.workers.dev/v08/native-assistant/";
    private static final String MODEL="nvidia/nemotron-3.5-super-vl:free";
    private static final int MAX_RESPONSE=65536;
    private static final MediaType JSON=MediaType.get("application/json; charset=utf-8");
    private static final OkHttpClient CLIENT=isolatedClient().build();

    // Independent cookie store, authenticator, cache and retry policy.
    // Keep normal platform TLS verification; no custom production trust or hostname verifier.
    static OkHttpClient.Builder isolatedClient(){
        return new OkHttpClient.Builder().cookieJar(CookieJar.NO_COOKIES)
            .authenticator(Authenticator.NONE).proxyAuthenticator(Authenticator.NONE)
            .cache(null).followRedirects(false).followSslRedirects(false)
            .retryOnConnectionFailure(false).connectTimeout(10,TimeUnit.SECONDS)
            .readTimeout(45,TimeUnit.SECONDS).writeTimeout(10,TimeUnit.SECONDS)
            .callTimeout(55,TimeUnit.SECONDS)
            .addNetworkInterceptor(chain->{
                AtomicBoolean sent=chain.request().tag(AtomicBoolean.class);
                if(sent==null||!sent.compareAndSet(false,true))
                    throw new IOException("assistant_response_unconfirmed");
                return chain.proceed(chain.request());
            });
    }

    static JSONObject payload(JSONArray messages,boolean freeConfirmed)throws Exception{
        if(!freeConfirmed||messages==null||messages.length()<1||messages.length()>9||messages.length()%2!=1)
            throw new IOException("assistant_input_invalid");
        JSONArray clean=new JSONArray();
        int bytes=0;
        for(int i=0;i<messages.length();i++){
            JSONObject m=messages.optJSONObject(i);
            String role=i%2==0?"user":"assistant";
            if(m==null||m.length()!=2||!role.equals(m.opt("role"))||!(m.opt("text") instanceof String))
                throw new IOException("assistant_input_invalid");
            String text=(String)m.opt("text");
            bytes+=text.getBytes(StandardCharsets.UTF_8).length;
            if(text.trim().isEmpty()||text.length()>1600||bytes>6000)
                throw new IOException("assistant_input_invalid");
            clean.put(new JSONObject().put("role",role).put("text",text));
        }
        return new JSONObject().put("freeConfirmed",true).put("messages",clean);
    }

    static JSONObject validated(JSONObject r,boolean chat)throws Exception{
        if(!Boolean.TRUE.equals(r.opt("ok"))||!"openrouter".equals(r.opt("provider"))||
           !MODEL.equals(r.opt("model"))||!Boolean.FALSE.equals(r.opt("paidFallback"))||
           !Boolean.FALSE.equals(r.opt("automaticRetry"))||!Boolean.FALSE.equals(r.opt("inventoryWritesEnabled")))
            throw new IOException("assistant_response_unconfirmed");
        JSONObject out=new JSONObject().put("ok",true).put("provider","openrouter").put("model",MODEL);
        if(!chat){
            Object enabled=r.opt("enabled");
            if(!(enabled instanceof Boolean))throw new IOException("assistant_response_unconfirmed");
            return out.put("enabled",enabled);
        }
        Object cost=r.opt("reportedCost"),answer=r.opt("answer");
        if(!r.has("reportedCost")||(cost!=JSONObject.NULL&&(!(cost instanceof Number)||((Number)cost).doubleValue()!=0.0)))
            throw new IOException("assistant_response_unconfirmed");
        if(!(answer instanceof String)||((String)answer).trim().isEmpty()||((String)answer).length()>12000)
            throw new IOException("assistant_response_unconfirmed");
        return out.put("answer",answer);
    }

    static JSONObject request(String token,long expiresAt,JSONObject body)throws Exception{
        return requestWithClient(CLIENT,HttpUrl.get(BASE),token,expiresAt,body);
    }

    // Package-private seam for HTTPS loopback fixtures, never exposed to the bridge.
    static JSONObject requestWithClient(OkHttpClient client,HttpUrl base,String token,long expiresAt,JSONObject body)throws Exception{
        if(token==null||!token.matches("[a-f0-9]{64}")||expiresAt<=System.currentTimeMillis())
            throw new IOException("assistant_session_required");
        if(!base.isHttps()||!base.username().isEmpty()||!base.password().isEmpty()||
           base.query()!=null||base.fragment()!=null||!base.encodedPath().equals("/v08/native-assistant/"))
            throw new IOException("assistant_input_invalid");
        boolean chat=body!=null;
        byte[] bytes=chat?body.toString().getBytes(StandardCharsets.UTF_8):null;
        if(chat&&bytes.length>18000)throw new IOException("assistant_input_invalid");
        Request.Builder request=new Request.Builder().url(base.newBuilder().addPathSegment(chat?"chat":"status").build())
            .tag(AtomicBoolean.class,new AtomicBoolean(false))
            .header("Accept","application/json").header("Cache-Control","no-store")
            .header("Authorization","Bearer "+token);
        if(chat){
            request.header("X-Inventory-Intent","assistant-chat-v1").post(new RequestBody(){
                @Override public MediaType contentType(){return JSON;}
                @Override public long contentLength(){return bytes.length;}
                @Override public boolean isOneShot(){return true;}
                @Override public void writeTo(BufferedSink sink)throws IOException{sink.write(bytes);}
            });
        }else request.get();
        okhttp3.Call call=client.newCall(request.build());
        call.timeout().timeout(chat?55:20,TimeUnit.SECONDS);
        try(Response response=call.execute()){
            int code=response.code();
            if(code==401)throw new IOException("assistant_session_required");
            if(code==429)throw new IOException("assistant_quota_hold");
            if(code!=200)throw new IOException("assistant_response_unconfirmed");
            ResponseBody rb=response.body();
            String type=response.header("Content-Type");
            if(rb==null||type==null||!type.toLowerCase(Locale.ROOT).matches("application/json(?:\\s*;.*)?")||
               rb.contentLength()>MAX_RESPONSE)throw new IOException("assistant_response_unconfirmed");
            ByteArrayOutputStream raw=new ByteArrayOutputStream();
            try(InputStream in=rb.byteStream()){
                byte[] buffer=new byte[2048];int n;
                while((n=in.read(buffer))!=-1){
                    if(raw.size()+n>MAX_RESPONSE||Thread.currentThread().isInterrupted())
                        throw new IOException("assistant_response_unconfirmed");
                    raw.write(buffer,0,n);
                }
            }
            if(expiresAt<=System.currentTimeMillis())throw new IOException("assistant_session_required");
            String json=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(raw.toByteArray())).toString();
            return validated(new JSONObject(json),chat);
        }
    }
}
