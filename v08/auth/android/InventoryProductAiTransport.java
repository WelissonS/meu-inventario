package br.com.meuinventario.dev;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicBoolean;
import okhttp3.*;
import okio.BufferedSink;
import org.json.*;

// Native product queries only; fixed routes, one shot, standard TLS, no credentials in the WebView.
final class InventoryProductAiTransport {
 private static final HttpUrl BASE=HttpUrl.get("https://meu-inventario-auth.welissonsantos-wsgj.workers.dev/v08/native-product-ai/");
 private static final OkHttpClient CLIENT=InventoryAssistantTransport.isolatedClient().build();
 private static final MediaType JSON=MediaType.get("application/json; charset=utf-8");
 static JSONObject payload(String kind,JSONObject b)throws Exception{
  if(b==null||b.length()!=3||!Boolean.TRUE.equals(b.opt("freeConfirmed")))throw new IOException("product_input_invalid");
  if("lookup".equals(kind)){
   Object n=b.opt("productName"),field=b.opt("field");
   if(!"identity".equals(field)||!(n instanceof String)||((String)n).length()<3||((String)n).length()>100||!((String)n).matches("[\\p{L}\\p{N}][\\p{L}\\p{N} .,+%°()&'’/-]*")||
      ((String)n).matches("(?is).*(https?|www\\.|[0-9]{11,}).*"))throw new IOException("product_input_invalid");
   return new JSONObject().put("field","identity").put("freeConfirmed",true).put("productName",n);
  }
  if(!"interpret".equals(kind)||!("purchase".equals(b.opt("task"))||"page".equals(b.opt("task"))))throw new IOException("product_input_invalid");
  JSONArray sources=b.optJSONArray("sources");JSONObject s=sources==null?null:sources.optJSONObject(0);
  if(sources==null||sources.length()!=1||s==null||s.length()!=2||!"s1".equals(s.opt("id"))||!(s.opt("text") instanceof String))throw new IOException("product_input_invalid");
  String text=s.getString("text");if(text.trim().isEmpty()||text.length()>300)throw new IOException("product_input_invalid");
  return new JSONObject().put("task",b.getString("task")).put("freeConfirmed",true).put("sources",new JSONArray().put(new JSONObject().put("id","s1").put("text",text)));
 }
 static JSONObject validated(String kind,JSONObject r,JSONObject body)throws Exception{
  if(!Boolean.TRUE.equals(r.opt("ok"))||!Boolean.TRUE.equals(r.opt("requiresReview"))||!Boolean.FALSE.equals(r.opt("inventoryWritesEnabled"))||!Boolean.FALSE.equals(r.opt("paidFallback"))||!Boolean.FALSE.equals(r.opt("automaticRetry")))throw new IOException("product_response_unconfirmed");
  JSONObject out=new JSONObject().put("ok",true).put("requiresReview",true).put("inventoryWritesEnabled",false).put("paidFallback",false).put("automaticRetry",false);
  if("lookup".equals(kind)){
   if(!"tavily".equals(r.opt("provider"))||!(r.opt("reportedCredits") instanceof Number)||((Number)r.opt("reportedCredits")).doubleValue()!=1)throw new IOException("product_response_unconfirmed");
   JSONArray rows=r.optJSONArray("sources"),clean=new JSONArray();if(rows==null||rows.length()>5)throw new IOException("product_response_unconfirmed");
   for(int i=0;i<rows.length();i++){
    JSONObject s=rows.getJSONObject(i);if(!Boolean.FALSE.equals(s.opt("identityVerified")))throw new IOException("product_response_unconfirmed");
    String url=s.getString("url"),title=s.getString("title"),text=s.getString("text");
    HttpUrl u=HttpUrl.parse(url);if(u==null||!u.isHttps()||!u.username().isEmpty()||!u.password().isEmpty()||url.length()>2048||title.length()>250||text.length()>2000)throw new IOException("product_response_unconfirmed");
    clean.put(new JSONObject().put("title",title).put("text",text).put("url",url).put("identityVerified",false));
   }
   return out.put("provider","tavily").put("sources",clean);
  }
  if(!"interpret".equals(kind)||!"openrouter".equals(r.opt("provider"))||!"nvidia/nemotron-3.5-super-vl:free".equals(r.opt("model"))||!r.has("reportedCost")||
   (!r.isNull("reportedCost")&&(!(r.opt("reportedCost") instanceof Number)||((Number)r.opt("reportedCost")).doubleValue()!=0)))throw new IOException("product_response_unconfirmed");
  JSONArray rows=r.optJSONArray("products"),clean=new JSONArray();if(rows==null||rows.length()>30)throw new IOException("product_response_unconfirmed");
  String evidenceText=body.getJSONArray("sources").getJSONObject(0).getString("text");
  for(int i=0;i<rows.length();i++){
   JSONObject p=rows.getJSONObject(i),fields=p.optJSONObject("fields"),evidence=p.optJSONObject("evidence"),cf=new JSONObject(),ce=new JSONObject();
   if(fields==null||evidence==null||!Boolean.TRUE.equals(p.opt("requiresReview")))throw new IOException("product_response_unconfirmed");
   for(String k:new String[]{"name","brand","manufacturer","variant","size","barcode","category","description"}){
    Object v=fields.opt(k);JSONObject e=evidence.optJSONObject(k);if(!(v instanceof String)||e==null||!"s1".equals(e.opt("sourceId"))||!(e.opt("quote") instanceof String))continue;
    String value=(String)v,quote=e.getString("quote");
    if(value.isEmpty()||value.length()>(k.equals("description")?600:160)||quote.isEmpty()||quote.length()>800||!evidenceText.contains(quote))continue;
    cf.put(k,value);ce.put(k,new JSONObject().put("quote",quote).put("sourceId","s1"));
   }
   clean.put(new JSONObject().put("fields",cf).put("evidence",ce).put("requiresReview",true));
  }
  return out.put("provider","openrouter").put("products",clean);
 }
 static JSONObject request(String token,long expiry,String kind,JSONObject body)throws Exception{
  return requestWithClient(CLIENT,BASE,token,expiry,kind,body);
 }
 static JSONObject requestWithClient(OkHttpClient client,HttpUrl base,String token,long expiry,String kind,JSONObject body)throws Exception{
  JSONObject safe=payload(kind,body);
  if(token==null||!token.matches("[a-f0-9]{64}")||expiry<=System.currentTimeMillis())throw new IOException("product_session_required");
  if(!base.isHttps()||!base.encodedPath().equals("/v08/native-product-ai/")||!base.username().isEmpty()||!base.password().isEmpty()||base.query()!=null||base.fragment()!=null)throw new IOException("product_input_invalid");
  byte[] bytes=safe.toString().getBytes(StandardCharsets.UTF_8);if(bytes.length>("lookup".equals(kind)?512:4096))throw new IOException("product_input_invalid");
  Request req=new Request.Builder().url(base.newBuilder().addPathSegment(kind).build()).tag(AtomicBoolean.class,new AtomicBoolean(false))
   .header("Authorization","Bearer "+token).header("Accept","application/json").header("Cache-Control","no-store")
   .header("X-Inventory-Intent","lookup".equals(kind)?"product-lookup-v1":"product-text-v1")
   .post(new RequestBody(){public MediaType contentType(){return JSON;}public long contentLength(){return bytes.length;}public boolean isOneShot(){return true;}public void writeTo(BufferedSink sink)throws IOException{sink.write(bytes);}}).build();
  try(Response r=client.newCall(req).execute()){
   if(r.code()==401)throw new IOException("product_session_required");if(r.code()==429)throw new IOException("product_quota_hold");
   if(r.code()!=200||!r.header("Cache-Control","").toLowerCase(Locale.ROOT).contains("no-store")||!r.header("Content-Type","").toLowerCase(Locale.ROOT).matches("application/json(?:\\s*;.*)?"))throw new IOException("product_response_unconfirmed");
   ResponseBody rb=r.body();if(rb==null||rb.contentLength()>65536)throw new IOException("product_response_unconfirmed");
   ByteArrayOutputStream out=new ByteArrayOutputStream();try(InputStream in=rb.byteStream()){byte[] buf=new byte[1024];int n;while((n=in.read(buf))!=-1){if(out.size()+n>65536)throw new IOException("product_response_unconfirmed");out.write(buf,0,n);}}
   if(expiry<=System.currentTimeMillis())throw new IOException("product_session_required");
   return validated(kind,new JSONObject(StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(out.toByteArray())).toString()),safe);
  }
 }
}
