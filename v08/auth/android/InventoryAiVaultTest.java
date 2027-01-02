package br.com.meuinventario.dev;
import org.junit.Test;
import static org.junit.Assert.*;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
public class InventoryAiVaultTest {
 @Test public void ciphertextBoundToAccountAndProvider()throws Exception{
  KeyGenerator g=KeyGenerator.getInstance("AES");g.init(256);SecretKey key=g.generateKey();
  byte[] aad=InventoryAiVault.binding("123","gemini"),raw="fixture-only-key-1234".getBytes(StandardCharsets.UTF_8);
  byte[] a=InventoryAiVault.seal(key,aad,raw),b=InventoryAiVault.seal(key,aad,raw);
  assertFalse(java.util.Arrays.equals(a,b));assertFalse(new String(a,StandardCharsets.ISO_8859_1).contains("fixture-only-key"));
  assertArrayEquals(raw,InventoryAiVault.unseal(key,aad,a));
  assertThrows(Exception.class,()->InventoryAiVault.unseal(key,InventoryAiVault.binding("124","gemini"),a));
  assertThrows(Exception.class,()->InventoryAiVault.unseal(key,InventoryAiVault.binding("123","groq"),a));
  a[a.length-1]^=1;assertThrows(Exception.class,()->InventoryAiVault.unseal(key,aad,a));
 }
 @Test public void rejectsBadIdentityProviderAndSecret()throws Exception{
  assertThrows(Exception.class,()->InventoryAiVault.binding("../x","gemini"));
  assertThrows(Exception.class,()->InventoryAiVault.binding("123","unknown"));
  assertThrows(Exception.class,()->InventoryAiVault.clean("abc"));
  assertThrows(Exception.class,()->InventoryAiVault.clean("some key with spaces"));
  assertEquals("fixture-only-key-1234",InventoryAiVault.clean(" fixture-only-key-1234 "));
 }
}
