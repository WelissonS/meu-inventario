package br.com.meuinventario.dev;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;
import java.io.IOException;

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
}
