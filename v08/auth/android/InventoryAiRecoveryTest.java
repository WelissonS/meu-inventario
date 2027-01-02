package br.com.meuinventario.dev;
import org.junit.Test;
import static org.junit.Assert.*;
import org.json.JSONObject;
import okhttp3.OkHttpClient;
import okhttp3.mockwebserver.*;
import okhttp3.tls.*;
import java.io.IOException;

public class InventoryAiRecoveryTest {
 static final String KEY="fixture-key-1234",OTHER="fixture-key-5678";
 static class Fixture implements InventoryAiRecovery.Local,InventoryAiRecovery.Identity{
  String local,remote;int revision,reads,writes,inserts;boolean valid=true;
  public String read(String owner,String id){return local;}
  public void insertMissing(String owner,String id,String s)throws Exception{if(local!=null)throw new IOException();local=s;inserts++;}
  public InventoryAiRecoveryTransport.Record remoteRecord(){return new InventoryAiRecoveryTransport.Record(revision,remote);}
  public void publishMissing(String owner,String id,String s)throws Exception{if(revision!=0)throw new IOException();remote=s;revision=1;writes++;}
  public void require(String owner)throws Exception{if(!valid||!owner.equals("123"))throw new IOException();}
  String run(boolean publish)throws Exception{
   InventoryAiRecovery.Remote r=new InventoryAiRecovery.Remote(){
    public InventoryAiRecoveryTransport.Record read(String owner,String id){reads++;return remoteRecord();}
    public void publishMissing(String owner,String id,String s)throws Exception{Fixture.this.publishMissing(owner,id,s);}
   };
   return InventoryAiRecovery.syncOne("123","gemini",this,r,this,publish);
  }
 }
 @Test public void restoresOnlyMissingAndNeverOverwrites()throws Exception{
  Fixture f=new Fixture();f.remote=KEY;f.revision=1;
  assertEquals("restored",f.run(false));assertEquals(KEY,f.local);assertEquals(1,f.inserts);
  assertEquals("matching",f.run(true));f.local=OTHER;assertEquals("conflict",f.run(true));
  assertEquals(OTHER,f.local);assertEquals(KEY,f.remote);assertEquals(0,f.writes);
  f.valid=false;assertThrows(IOException.class,()->f.run(true));assertEquals(3,f.reads);
 }
 @Test public void publishesOnlyWithConsentAndNoRemoteRevision()throws Exception{
  Fixture f=new Fixture();f.local=KEY;
  assertEquals("local_only",f.run(false));assertEquals(0,f.writes);
  assertEquals("published",f.run(true));assertEquals(1,f.writes);assertEquals("matching",f.run(true));
  assertEquals(1,f.writes);
 }
 @Test public void validatesExactResponseAndRevision()throws Exception{
  JSONObject r=new JSONObject().put("ok",true).put("provider","gemini").put("revision",1).put("secret",KEY);
  assertEquals(KEY,InventoryAiRecoveryTransport.validated(r,"gemini",false).secret);
  assertThrows(IOException.class,()->InventoryAiRecoveryTransport.validated(r,"groq",false));
  assertThrows(IOException.class,()->InventoryAiRecoveryTransport.validated(r.put("revision",1.5),"gemini",false));
  assertThrows(IOException.class,()->InventoryAiRecoveryTransport.validated(r.put("revision",0),"gemini",false));
 }
 @Test public void autoRestoreValidatesBatchAndDoesNotOverwrite()throws Exception{
  org.json.JSONArray rows=new org.json.JSONArray();
  for(String id:InventoryAiVault.IDS)rows.put(new JSONObject().put("provider",id).put("revision",1).put("secret",KEY));
  JSONObject data=new JSONObject().put("ok",true).put("records",rows);
  java.util.Map<String,InventoryAiRecoveryTransport.Record> records=InventoryAiRecoveryTransport.validatedAll(data);
  java.util.Map<String,String> local=new java.util.HashMap<>();local.put("gemini",OTHER);
  InventoryAiRecovery.Local adapter=new InventoryAiRecovery.Local(){
   public String read(String owner,String id){return local.get(id);}
   public void insertMissing(String owner,String id,String key)throws Exception{if(local.putIfAbsent(id,key)!=null)throw new IOException();}
  };
  assertEquals(5,InventoryAiRecovery.restoreMissing("123",records,adapter,who->{}));
  assertEquals(OTHER,local.get("gemini"));assertEquals(0,InventoryAiRecovery.restoreMissing("123",records,adapter,who->{}));
  assertThrows(IOException.class,()->InventoryAiRecovery.restoreMissing("123",records,adapter,who->{throw new IOException();}));
  rows.put(1,rows.getJSONObject(0));assertThrows(IOException.class,()->InventoryAiRecoveryTransport.validatedAll(data));
  InventoryAiRecovery.OncePerSession once=new InventoryAiRecovery.OncePerSession();
  assertTrue(once.claim("123",2000,1000));assertFalse(once.claim("123",2000,1001));assertFalse(once.claim("123",2000,2000));
  assertTrue(once.claim("123",3000,2001));
 }
 @Test public void nativeHttpsTransportNoRedirectNoRetry()throws Exception{
  HeldCertificate cert=new HeldCertificate.Builder().commonName("localhost").addSubjectAlternativeName("localhost").build();
  HandshakeCertificates st=new HandshakeCertificates.Builder().heldCertificate(cert).build();
  HandshakeCertificates ct=new HandshakeCertificates.Builder().addTrustedCertificate(cert.certificate()).build();
  try(MockWebServer server=new MockWebServer()){
   server.useHttps(st.sslSocketFactory(),false);server.start();
   OkHttpClient client=InventoryAssistantTransport.isolatedClient().sslSocketFactory(ct.sslSocketFactory(),ct.trustManager()).build();
   okhttp3.HttpUrl base=server.url("/v08/native-ai-vault/");String token="a".repeat(64);long exp=System.currentTimeMillis()+60000;
   server.enqueue(new MockResponse().setHeader("Content-Type","application/json").setHeader("Cache-Control","no-store").setBody(new JSONObject().put("ok",true).put("provider","gemini").put("revision",1).put("secret",KEY).toString()));
   assertEquals(KEY,InventoryAiRecoveryTransport.requestWithClient(client,base,token,exp,"gemini",null).secret);
   RecordedRequest first=server.takeRequest();assertEquals("/v08/native-ai-vault/gemini",first.getPath());assertNull(first.getHeader("Cookie"));assertNull(first.getHeader("Origin"));
   server.enqueue(new MockResponse().setResponseCode(409));
   assertEquals("ai_revision_conflict",assertThrows(IOException.class,()->InventoryAiRecoveryTransport.requestWithClient(client,base,token,exp,"gemini",KEY)).getMessage());
   RecordedRequest put=server.takeRequest();assertEquals("PUT",put.getMethod());assertEquals(0,new JSONObject(put.getBody().readUtf8()).getInt("expectedRevision"));
   server.enqueue(new MockResponse().setResponseCode(307).setHeader("Location",server.url("/other")));
   assertThrows(IOException.class,()->InventoryAiRecoveryTransport.requestWithClient(client,base,token,exp,"gemini",null));
   assertEquals(3,server.getRequestCount());
  }
 }
}
