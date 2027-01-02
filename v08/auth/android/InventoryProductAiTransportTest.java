package br.com.meuinventario.dev;
import org.junit.Test;
import static org.junit.Assert.*;
import org.json.*;
import java.io.IOException;
public class InventoryProductAiTransportTest {
 @Test public void strictMinimalPayloadAndReleaseGates()throws Exception{
  JSONObject b=new JSONObject().put("field","identity").put("freeConfirmed",true).put("productName","Perfume Exemplo 100 ml");
  assertEquals(b.toString(),InventoryProductAiTransport.payload("lookup",b).toString());
  assertThrows(IOException.class,()->InventoryProductAiTransport.payload("lookup",b.put("key","fixture-only")));
  assertFalse(InventoryGooglePlugin.productReleased("lookup"));assertFalse(InventoryGooglePlugin.productReleased("interpret"));
 }
 @Test public void reviewOnlyAndNoExtraFields()throws Exception{
  JSONObject b=new JSONObject().put("field","identity").put("freeConfirmed",true).put("productName","Perfume Exemplo");
  JSONObject r=new JSONObject().put("ok",true).put("requiresReview",true).put("inventoryWritesEnabled",false).put("paidFallback",false).put("automaticRetry",false).put("provider","tavily").put("reportedCredits",1)
   .put("sources",new JSONArray().put(new JSONObject().put("title","Produto").put("text","100 ml").put("url","https://fixture-shop.com/p").put("identityVerified",false).put("extra","fixture")));
  JSONObject result=InventoryProductAiTransport.validated("lookup",r,b);
  assertFalse(result.getJSONArray("sources").getJSONObject(0).has("extra"));
  assertThrows(IOException.class,()->InventoryProductAiTransport.validated("lookup",r.put("reportedCredits",2),b));
 }
}
