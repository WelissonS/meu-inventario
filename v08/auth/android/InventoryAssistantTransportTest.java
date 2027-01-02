package br.com.meuinventario.dev;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;
import java.io.IOException;
import java.net.CookieHandler;
import java.net.CookieManager;
import java.net.HttpCookie;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.mockwebserver.MockWebServer;
import okhttp3.mockwebserver.MockResponse;
import okhttp3.mockwebserver.RecordedRequest;
import okhttp3.tls.HeldCertificate;
import okhttp3.tls.HandshakeCertificates;

public class InventoryAssistantTransportTest {
    private JSONObject msg(String role,String text)throws Exception{return new JSONObject().put("role",role).put("text",text);}
    private JSONObject response()throws Exception{return new JSONObject().put("ok",true).put("provider","openrouter")
      .put("model","nvidia/nemotron-3.5-super-vl:free").put("paidFallback",false).put("automaticRetry",false)
      .put("inventoryWritesEnabled",false).put("answer","Resposta fictícia").put("reportedCost",0).put("enabled",true);}
    @Test public void validatesPayloadAndConsent()throws Exception{
        JSONArray m=new JSONArray().put(msg("user","Teste"));
        assertEquals("Teste",InventoryAssistantTransport.payload(m,true).getJSONArray("messages").getJSONObject(0).getString("text"));
        assertThrows(IOException.class,()->InventoryAssistantTransport.payload(m,false));
        assertThrows(IOException.class,()->InventoryAssistantTransport.payload(new JSONArray().put(msg("assistant","x")),true));
        assertThrows(IOException.class,()->InventoryAssistantTransport.payload(new JSONArray().put(msg("user","x".repeat(1601))),true));
        JSONArray excessive=new JSONArray().put(msg("user","é".repeat(1500))).put(msg("assistant","é".repeat(1500))).put(msg("user","x"));
        assertThrows(IOException.class,()->InventoryAssistantTransport.payload(excessive,true));
    }
    @Test public void validatesResponseAndRejectsUnsafePolicy()throws Exception{
        assertEquals("Resposta fictícia",InventoryAssistantTransport.validated(response(),true).getString("answer"));
        assertTrue(InventoryAssistantTransport.validated(response(),false).getBoolean("enabled"));
        for(String key:new String[]{"paidFallback","automaticRetry","inventoryWritesEnabled"})
            assertThrows(IOException.class,()->InventoryAssistantTransport.validated(response().put(key,true),true));
        assertThrows(IOException.class,()->InventoryAssistantTransport.validated(response().put("reportedCost",1),true));
        assertThrows(IOException.class,()->InventoryAssistantTransport.validated(response().put("model","paid"),true));
        assertThrows(IOException.class,()->InventoryAssistantTransport.validated(response().put("answer",""),true));
        assertThrows(IOException.class,()->InventoryAssistantTransport.request("a".repeat(64),0,null));
    }
    private static final String TOKEN="a".repeat(64);
    private MockResponse jsonResponse()throws Exception{
        return new MockResponse().setHeader("Content-Type","application/json").setBody(response().toString());
    }
    @Test public void isolatedHttpsTransportUsesNoCookiesOrRedirectsAndNeverRepeatsChat()throws Exception{
        HeldCertificate cert=new HeldCertificate.Builder().commonName("localhost").addSubjectAlternativeName("localhost").build();
        HandshakeCertificates serverTls=new HandshakeCertificates.Builder().heldCertificate(cert).build();
        HandshakeCertificates clientTls=new HandshakeCertificates.Builder().addTrustedCertificate(cert.certificate()).build();
        CookieHandler previous=CookieHandler.getDefault();
        try(MockWebServer server=new MockWebServer()){
            server.useHttps(serverTls.sslSocketFactory(),false);
            server.start();
            okhttp3.HttpUrl base=server.url("/v08/native-assistant/");
            CookieManager global=new CookieManager();
            global.getCookieStore().add(base.uri(),new HttpCookie("global","fixture"));
            CookieHandler.setDefault(global);
            OkHttpClient client=InventoryAssistantTransport.isolatedClient()
                .sslSocketFactory(clientTls.sslSocketFactory(),clientTls.trustManager()).build();
            long expiry=System.currentTimeMillis()+120000;
            JSONObject body=InventoryAssistantTransport.payload(new JSONArray().put(msg("user","Teste fictício")),true);
            server.enqueue(jsonResponse().setHeader("Set-Cookie","server=fixture; Path=/; Secure"));
            assertTrue(InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,null).getBoolean("enabled"));
            RecordedRequest status=server.takeRequest(2,TimeUnit.SECONDS);
            assertNotNull(status);assertEquals("GET",status.getMethod());assertEquals("/v08/native-assistant/status",status.getPath());
            assertNull(status.getHeader("Cookie"));assertNull(status.getHeader("Origin"));
            server.enqueue(jsonResponse());
            assertEquals("Resposta fictícia",InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body).getString("answer"));
            RecordedRequest chat=server.takeRequest(2,TimeUnit.SECONDS);
            assertNotNull(chat);assertEquals("POST",chat.getMethod());assertEquals("/v08/native-assistant/chat",chat.getPath());
            assertEquals("Bearer "+TOKEN,chat.getHeader("Authorization"));assertEquals("assistant-chat-v1",chat.getHeader("X-Inventory-Intent"));
            assertNull(chat.getHeader("Cookie"));assertNull(chat.getHeader("Origin"));
            assertEquals("Teste fictício",new JSONObject(chat.getBody().readUtf8()).getJSONArray("messages").getJSONObject(0).getString("text"));
            server.enqueue(new MockResponse().setResponseCode(307).setHeader("Location",server.url("/unexpected")));
            assertThrows(IOException.class,()->InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body));
            server.enqueue(new MockResponse().setResponseCode(503).setHeader("Retry-After","0"));
            assertThrows(IOException.class,()->InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body));
            server.enqueue(new MockResponse().setResponseCode(429));
            assertEquals("assistant_quota_hold",assertThrows(IOException.class,()->InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body)).getMessage());
            server.enqueue(new MockResponse().setResponseCode(401));
            assertEquals("assistant_session_required",assertThrows(IOException.class,()->InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body)).getMessage());
            server.enqueue(new MockResponse().setHeader("Content-Type","application/json").setBody("x".repeat(65537)));
            assertThrows(IOException.class,()->InventoryAssistantTransport.requestWithClient(client,base,TOKEN,expiry,body));
            assertEquals(7,server.getRequestCount());
            for(int i=0;i<5;i++){RecordedRequest failed=server.takeRequest(2,TimeUnit.SECONDS);assertNotNull(failed);assertEquals("/v08/native-assistant/chat",failed.getPath());assertNull(failed.getHeader("Cookie"));}
            client.connectionPool().evictAll();
        }finally{CookieHandler.setDefault(previous);}
    }
    @org.junit.Test public void accountHintSurvivesLocalExpiryWithoutExtendingSession(){
        long now=9000000000L;
        org.junit.Assert.assertTrue(InventoryAuthTransport.accountHintEligible(now-86400001L,now));
        org.junit.Assert.assertTrue(InventoryAuthTransport.accountHintEligible(1,now));
        org.junit.Assert.assertFalse(InventoryAuthTransport.accountHintEligible(0,now));
        org.junit.Assert.assertFalse(InventoryAuthTransport.accountHintEligible(now+1,now));
        org.junit.Assert.assertFalse(InventoryAuthTransport.renewalWindow(now-86400001L,now));
    }
    @org.junit.Test public void renewalWindowBoundedAndNeverTreatsFutureSessionAsExpired(){
        long now=200000000L;
        org.junit.Assert.assertFalse(InventoryAuthTransport.renewalWindow(0,now));
        org.junit.Assert.assertFalse(InventoryAuthTransport.renewalWindow(now+1,now));
        org.junit.Assert.assertTrue(InventoryAuthTransport.renewalWindow(now,now));
        org.junit.Assert.assertTrue(InventoryAuthTransport.renewalWindow(now-86400000L,now));
        org.junit.Assert.assertFalse(InventoryAuthTransport.renewalWindow(now-86400001L,now));
    }
}
