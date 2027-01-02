package br.com.meuinventario.dev;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// Native-only transport. Call on a background executor, not the UI thread.
// Never return Google ID tokens or session tokens across the Capacitor bridge.
final class InventoryAuthTransport {
    private static final String BASE =
        "https://meu-inventario-auth.welissonsantos-wsgj.workers.dev/v08/native-auth/";
    private static final int MAX_RESPONSE = 32768;
    private String sessionToken;
    private long expiresAt;
    private String rememberedSubject, rememberedEmail;
    private android.util.AtomicFile saved;
    private boolean loaded;
    private static final String KEY_ALIAS="inventory-v08-session-v1";
    synchronized void attach(android.content.Context context){
        saved=new android.util.AtomicFile(new java.io.File(context.getNoBackupFilesDir(),"inventory-v08-session.bin"));
    }
    private javax.crypto.SecretKey key(boolean create)throws Exception{
        java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        java.security.Key existing=ks.getKey(KEY_ALIAS,null);
        if(existing instanceof javax.crypto.SecretKey)return (javax.crypto.SecretKey)existing;
        if(!create)throw new IOException("session_key_missing");
        javax.crypto.KeyGenerator gen=javax.crypto.KeyGenerator.getInstance("AES","AndroidKeyStore");
        gen.init(new android.security.keystore.KeyGenParameterSpec.Builder(KEY_ALIAS,
            android.security.keystore.KeyProperties.PURPOSE_ENCRYPT|android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return gen.generateKey();
    }
    private static boolean validIdentity(String subject,String email){
        return subject!=null&&subject.matches("[0-9]{1,255}")&&email!=null&&email.length()<=320&&email.matches("[^\\s@]+@[^\\s@]+");
    }
    private void clearSaved(){
        sessionToken=null;expiresAt=0;rememberedSubject=null;rememberedEmail=null;
        if(saved!=null)saved.delete();
    }
    // The legacy assistant retains its 24-hour renewal window. The account screen
    // may remember the same encrypted identity longer, never an expired bearer.
    private static final long RENEWAL_HINT_MS=24L*60*60*1000;
    static boolean renewalWindow(long deadline,long now){
        return deadline>0&&deadline<=now&&now-deadline<=RENEWAL_HINT_MS;
    }
    static final class RenewalIdentity {
        final String subject,email; final long expiredAt;
        RenewalIdentity(String subject,String email,long expiredAt){
            this.subject=subject;this.email=email;this.expiredAt=expiredAt;
        }
    }
    static boolean accountHintEligible(long deadline,long now){
        return deadline>0&&deadline<=now;
    }
    private void expireLocal(){
        boolean hadToken=sessionToken!=null;
        sessionToken=null;
        if(!accountHintEligible(expiresAt,System.currentTimeMillis())||!validIdentity(rememberedSubject,rememberedEmail)){clearSaved();return;}
        // Persist identity only; never keep a usable expired bearer. If storage fails,
        // the old encrypted record is still rejected as a session on the next restore.
        if(hadToken)persistRecord("");
    }
    synchronized RenewalIdentity accountRenewalIdentity(){
        restore();
        if(expiresAt<=System.currentTimeMillis())expireLocal();
        return sessionToken==null&&accountHintEligible(expiresAt,System.currentTimeMillis())&&validIdentity(rememberedSubject,rememberedEmail)
            ?new RenewalIdentity(rememberedSubject,rememberedEmail,expiresAt):null;
    }
    synchronized boolean accountRemembered(){
        restore();
        return validIdentity(rememberedSubject,rememberedEmail);
    }
    synchronized RenewalIdentity renewalIdentity(){
        restore();
        if(expiresAt<=System.currentTimeMillis())expireLocal();
        return sessionToken==null&&renewalWindow(expiresAt,System.currentTimeMillis())&&validIdentity(rememberedSubject,rememberedEmail)
            ?new RenewalIdentity(rememberedSubject,rememberedEmail,expiresAt):null;
    }
    private void restore(){
        if(loaded)return;
        loaded=true;
        if(saved==null)return;
        try(java.io.DataInputStream in=new java.io.DataInputStream(saved.openRead())){
            int version=in.readInt(),size=in.readInt();
            if(version!=1||size<29||size>4096)throw new IOException("session_format_invalid");
            byte[] iv=new byte[12],encrypted=new byte[size-12];in.readFully(iv);in.readFully(encrypted);
            if(in.read()!=-1)throw new IOException("session_extra_data");
            javax.crypto.Cipher cipher=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(javax.crypto.Cipher.DECRYPT_MODE,key(false),new javax.crypto.spec.GCMParameterSpec(128,iv));
            JSONObject o=new JSONObject(new String(cipher.doFinal(encrypted),StandardCharsets.UTF_8));
            String token=o.getString("token"),subject=o.getString("subject"),email=o.getString("email");
            long deadline=o.getLong("expiresAt");
            if((!token.matches("[a-f0-9]{64}")&&!(token.isEmpty()&&accountHintEligible(deadline,System.currentTimeMillis())))||
                !validIdentity(subject,email)||deadline<=0||deadline>System.currentTimeMillis()+3630000L)
                throw new IOException("session_invalid");
            sessionToken=token.isEmpty()?null:token;expiresAt=deadline;rememberedSubject=subject;rememberedEmail=email;
            if(expiresAt<=System.currentTimeMillis())expireLocal();
        }catch(java.io.FileNotFoundException absent){}catch(Exception invalid){clearSaved();}
    }
    synchronized String subject(){restore();return rememberedSubject;}
    synchronized String email(){restore();return rememberedEmail;}
    synchronized boolean rememberIdentity(String subject,String email){
        if(saved==null||sessionToken==null||!validIdentity(subject,email))return false;
        rememberedSubject=subject;rememberedEmail=email;
        return persistRecord(sessionToken);
    }
    private boolean persistRecord(String token){
        if(saved==null)return false;
        java.io.FileOutputStream stream=null;
        try{
            JSONObject o=new JSONObject().put("token",token).put("expiresAt",expiresAt)
                .put("subject",rememberedSubject).put("email",rememberedEmail);
            javax.crypto.Cipher cipher=javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(javax.crypto.Cipher.ENCRYPT_MODE,key(true));
            byte[] iv=cipher.getIV(),encrypted=cipher.doFinal(o.toString().getBytes(StandardCharsets.UTF_8));
            if(iv.length!=12||encrypted.length+iv.length>4096)throw new IOException("session_format_invalid");
            stream=saved.startWrite();
            java.io.DataOutputStream out=new java.io.DataOutputStream(stream);
            out.writeInt(1);out.writeInt(iv.length+encrypted.length);out.write(iv);out.write(encrypted);out.flush();
            saved.finishWrite(stream);return true;
        }catch(Exception e){if(stream!=null)saved.failWrite(stream);return false;}
    }

    static final class Challenge {
        final String nonce;
        final long expiresAt;
        Challenge(String nonce, long expiresAt) {
            this.nonce = nonce; this.expiresAt = expiresAt;
        }
    }
    static final class State {
        final boolean verified, approvalPending;
        final long expiresAt;
        State(boolean verified, boolean approvalPending, long expiresAt) {
            this.verified = verified; this.approvalPending = approvalPending; this.expiresAt = expiresAt;
        }
    }

    private JSONObject request(String action, String method, JSONObject body, String token) throws Exception {
        if (!action.equals("challenge") && !action.equals("exchange")
                && !action.equals("status") && !action.equals("logout")) throw new IOException("auth_request_invalid");
        HttpsURLConnection c = (HttpsURLConnection) new URL(BASE + action).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setRequestMethod(method);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Cache-Control", "no-store");
            if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                if (bytes.length > 18432) throw new IOException("auth_request_invalid");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                c.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out = c.getOutputStream()) { out.write(bytes); }
            }
            int code = c.getResponseCode();
            if (code == 401) throw new IOException("credential_rejected");
            if (code == 429) throw new IOException("try_later");
            if (code != 200) throw new IOException("auth_unavailable");
            String type = c.getContentType();
            if (type == null || !type.toLowerCase(java.util.Locale.ROOT).matches("application/json(?:\\s*;.*)?")) {
                throw new IOException("auth_response_invalid");
            }
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] buffer = new byte[2048];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (bytes.size() + n > MAX_RESPONSE) throw new IOException("auth_response_invalid");
                    bytes.write(buffer, 0, n);
                }
            }
            JSONObject result = new JSONObject(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
            if (!Boolean.TRUE.equals(result.opt("ok"))) throw new IOException("auth_response_invalid");
            return result;
        } finally { c.disconnect(); }
    }

    synchronized Challenge challenge() throws Exception {
        JSONObject r = request("challenge", "POST", new JSONObject(), null);
        String nonce = r.optString("nonce", "");
        long deadline = r.optLong("expiresAt", 0);
        if (!nonce.matches("[A-Za-z0-9_-]{43}") || deadline <= System.currentTimeMillis()
                || deadline > System.currentTimeMillis() + 330000L) throw new IOException("auth_response_invalid");
        return new Challenge(nonce, deadline);
    }

    synchronized State exchange(Challenge challenge, String googleIdToken) throws Exception {
        if (challenge == null || challenge.expiresAt <= System.currentTimeMillis() ||
            googleIdToken == null || googleIdToken.length() > 16384 ||
            !googleIdToken.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+"))
            throw new IOException("credential_rejected");
        if (sessionToken != null) throw new IOException("logout_required");
        JSONObject input = new JSONObject().put("nonce", challenge.nonce).put("idToken", googleIdToken);
        JSONObject r = request("exchange", "POST", input, null);
        if (!Boolean.TRUE.equals(r.opt("identityVerified"))) throw new IOException("credential_rejected");
        if (Boolean.TRUE.equals(r.opt("ownerApprovalPending"))) {
            if (r.has("sessionToken")) throw new IOException("auth_response_invalid");
            return new State(false, true, 0);
        }
        if (!Boolean.FALSE.equals(r.opt("ownerApprovalPending"))) throw new IOException("auth_response_invalid");
        String token = r.optString("sessionToken", "");
        long deadline = r.optLong("expiresAt", 0);
        if (!token.matches("[a-f0-9]{64}") || deadline <= System.currentTimeMillis()
            || deadline > System.currentTimeMillis() + 3630000L) throw new IOException("auth_response_invalid");
        sessionToken = token; expiresAt = deadline;
        return new State(true, false, expiresAt);
    }

    synchronized State status() throws Exception {
        restore();
        if (sessionToken == null || expiresAt <= System.currentTimeMillis()) {
            expireLocal();
            return new State(false, false, 0);
        }
        JSONObject r;
        try { r = request("status", "GET", null, sessionToken); }
        catch (IOException e) {
            if ("credential_rejected".equals(e.getMessage())) { clearSaved(); }
            throw e;
        }
        if (!Boolean.TRUE.equals(r.opt("identityVerified")) || r.optLong("expiresAt", 0) != expiresAt)
            throw new IOException("auth_response_invalid");
        return new State(true, false, expiresAt);
    }

    // Internal only; bridge activation and user confirmation are a separate step.
    synchronized JSONObject assistantStatus() throws Exception {
        restore();
        if(sessionToken==null||expiresAt<=System.currentTimeMillis()){
            expireLocal();throw new IOException("assistant_session_required");
        }
        try{return InventoryAssistantTransport.request(sessionToken,expiresAt,null);}
        catch(IOException e){if("assistant_session_required".equals(e.getMessage()))clearSaved();throw e;}
    }
    synchronized JSONObject assistantSend(org.json.JSONArray messages,boolean freeConfirmed) throws Exception {
        restore();
        JSONObject body=InventoryAssistantTransport.payload(messages,freeConfirmed);
        if(sessionToken==null||expiresAt<=System.currentTimeMillis()){
            expireLocal();throw new IOException("assistant_session_required");
        }
        try{return InventoryAssistantTransport.request(sessionToken,expiresAt,body);}
        catch(IOException e){if("assistant_session_required".equals(e.getMessage()))clearSaved();throw e;}
    }

    synchronized JSONObject productAiRequest(String owner,String kind,JSONObject body)throws Exception{
        restore();
        if(!InventoryGooglePlugin.productReleased(kind)||sessionToken==null||expiresAt<=System.currentTimeMillis()||owner==null||!owner.equals(rememberedSubject))throw new IOException("product_session_required");
        try{return InventoryProductAiTransport.request(sessionToken,expiresAt,kind,body);}
        catch(IOException e){if("product_session_required".equals(e.getMessage()))clearSaved();throw e;}
    }
    // Never return the bearer or recovered secret to the bridge.
    synchronized InventoryAiRecoveryTransport.Record aiRecovery(String owner,String id,String initialSecret)throws Exception{
        restore();
        if(!InventoryGooglePlugin.AI_RECOVERY_RELEASED||sessionToken==null||expiresAt<=System.currentTimeMillis()||
           owner==null||!owner.equals(rememberedSubject))throw new IOException("ai_session_required");
        try{return InventoryAiRecoveryTransport.request(sessionToken,expiresAt,id,initialSecret);}
        catch(IOException e){if("ai_session_required".equals(e.getMessage()))clearSaved();throw e;}
    }

    synchronized java.util.Map<String,InventoryAiRecoveryTransport.Record> aiRecoveryAll(String owner)throws Exception{
        restore();
        if(!InventoryGooglePlugin.AI_RECOVERY_RELEASED||sessionToken==null||expiresAt<=System.currentTimeMillis()||
           owner==null||!owner.equals(rememberedSubject))throw new IOException("ai_session_required");
        try{return InventoryAiRecoveryTransport.all(sessionToken,expiresAt);}
        catch(IOException e){if("ai_session_required".equals(e.getMessage()))clearSaved();throw e;}
    }

    synchronized void logout() throws Exception {
        restore();
        if (sessionToken == null || expiresAt <= System.currentTimeMillis()) { clearSaved(); return; }
        // Keep the credential privately in memory on network failure so revocation can retry.
        JSONObject r = request("logout", "POST", null, sessionToken);
        if (!Boolean.TRUE.equals(r.opt("loggedOut"))) throw new IOException("auth_response_invalid");
        clearSaved();
    }
}
