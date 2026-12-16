package br.com.meuinventario.dev;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

// Native-only client. No bridge, feature activation, credentials in URLs or retries.
// Server verifies the bearer and applies the existing shared quota on every request.
final class InventoryAssistantTransport {
    private static final String BASE="https://meu-inventario-api.welissonsantos-wsgj.workers.dev/v08/native-assistant/";
    private static final String MODEL="nvidia/nemotron-3.5-super-vl:free";
    private static final int MAX_RESPONSE=65536;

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
        if(cost!=null&&cost!=JSONObject.NULL&&(!(cost instanceof Number)||((Number)cost).doubleValue()!=0.0))
            throw new IOException("assistant_response_unconfirmed");
        if(!(answer instanceof String)||((String)answer).trim().isEmpty()||((String)answer).length()>12000)
            throw new IOException("assistant_response_unconfirmed");
        return out.put("answer",answer);
    }

    static JSONObject request(String token,long expiresAt,JSONObject body)throws Exception{
        if(token==null||!token.matches("[a-f0-9]{64}")||expiresAt<=System.currentTimeMillis())
            throw new IOException("assistant_session_required");
        boolean chat=body!=null;
        byte[] bytes=chat?body.toString().getBytes(StandardCharsets.UTF_8):null;
        if(chat&&bytes.length>18000)throw new IOException("assistant_input_invalid");
        HttpsURLConnection c=(HttpsURLConnection)new URL(BASE+(chat?"chat":"status")).openConnection();
        try{
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(chat?45000:10000);
            c.setRequestMethod(chat?"POST":"GET");
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("Cache-Control","no-store");
            c.setRequestProperty("Authorization","Bearer "+token);
            // Do not share web cookies or modify global cookie configuration.
            if(java.net.CookieHandler.getDefault()!=null)
                throw new IOException("assistant_transport_not_isolated");
            if(chat){
                c.setRequestProperty("X-Inventory-Intent","assistant-chat-v1");
                c.setRequestProperty("Content-Type","application/json");
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            }
            int code=c.getResponseCode();
            if(code==401)throw new IOException("assistant_session_required");
            if(code==429)throw new IOException("assistant_quota_hold");
            if(code!=200)throw new IOException("assistant_response_unconfirmed");
            String type=c.getContentType();
            if(type==null||!type.toLowerCase(Locale.ROOT).matches("application/json(?:\\s*;.*)?"))
                throw new IOException("assistant_response_unconfirmed");
            ByteArrayOutputStream raw=new ByteArrayOutputStream();
            long deadline=System.nanoTime()+java.util.concurrent.TimeUnit.SECONDS.toNanos(chat?50:15);
            try(InputStream in=c.getInputStream()){
                byte[] buffer=new byte[2048];int n;
                while((n=in.read(buffer))!=-1){
                    if(raw.size()+n>MAX_RESPONSE||System.nanoTime()>deadline||Thread.currentThread().isInterrupted())
                        throw new IOException("assistant_response_unconfirmed");
                    raw.write(buffer,0,n);
                }
            }
            if(expiresAt<=System.currentTimeMillis())throw new IOException("assistant_session_required");
            String json=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(raw.toByteArray())).toString();
            return validated(new JSONObject(json),chat);
        }finally{c.disconnect();}
    }
}
