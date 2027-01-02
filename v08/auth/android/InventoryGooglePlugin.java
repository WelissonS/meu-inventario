package br.com.meuinventario.dev;

import android.os.CancellationSignal;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import android.view.WindowInsets;
import android.os.Build;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CustomCredential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "InventoryGoogle")
public class InventoryGooglePlugin extends Plugin {
    private final java.util.concurrent.ExecutorService network =
        java.util.concurrent.Executors.newSingleThreadExecutor();
    private final java.util.concurrent.atomic.AtomicBoolean busy =
        new java.util.concurrent.atomic.AtomicBoolean(false);
    private final InventoryAuthTransport auth = new InventoryAuthTransport();
    private String ownerSubject;
    private boolean driveVerified;
    private String driveEmail, rootName, pendingRoot;
    private org.json.JSONArray rootPath;
    private boolean rootPathComplete;
    private long pendingUntil, authUntil;
    private boolean foldersReady;
    private long lastSilentDriveAttempt;
    @Override public void load(){auth.attach(getContext());}
    private boolean restoreDriveIfNeeded(PluginCall call,InventoryAuthTransport.State current){
        if(!current.verified)return false;
        if(ownerSubject==null)ownerSubject=auth.subject();
        if(driveEmail==null)driveEmail=auth.email();
        authUntil=current.expiresAt;
        long now=android.os.SystemClock.elapsedRealtime();
        if(!driveVerified&&ownerSubject!=null&&driveEmail!=null&&
            (lastSilentDriveAttempt==0||now-lastSilentDriveAttempt>=60000L)){
            lastSilentDriveAttempt=now;
            getActivity().runOnUiThread(()->requestDrive(call,false,null));return true;
        }
        return false;
    }
    private void clearDrive() { driveVerified=false; driveEmail=null; rootName=null; rootPath=null; rootPathComplete=false; pendingRoot=null; pendingUntil=0; foldersReady=false; }
    private void acceptRoot(org.json.JSONObject r) { rootName=r.optBoolean("bound")?r.optString("name",null):null; foldersReady=r.optBoolean("foldersReady"); rootPath=r.optJSONArray("pathNames"); rootPathComplete=r.optBoolean("pathComplete"); }

    private String clientId() {
        int res = getContext().getResources().getIdentifier("inventory_google_web_client_id", "string", getContext().getPackageName());
        return res == 0 ? "" : getContext().getString(res);
    }
    private boolean configured() { return clientId().matches("[0-9]+-[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com"); }
    private JSObject state(InventoryAuthTransport.State s) {
        JSObject r = new JSObject();
        r.put("configured", configured());
        r.put("identityVerified", s.verified);
        r.put("accountRemembered",auth.accountRemembered());
        r.put("ownerApprovalPending", s.approvalPending);
        r.put("expiresAt", s.expiresAt);
        if (!s.verified) { ownerSubject = null; clearDrive(); authUntil=0; }
        r.put("driveAuthorized", false);
        r.put("driveConnectionVerified", s.verified && driveVerified);
        r.put("rootBound",s.verified && rootName!=null);
        if(s.verified && rootName!=null) {r.put("rootName",rootName); if(rootPath!=null){r.put("rootPath",rootPath);r.put("rootPathComplete",rootPathComplete);}}
        r.put("foldersReady",s.verified && foldersReady);
        return r;
    }
    private void fail(PluginCall call, String code) {
        busy.set(false);
        call.reject("Autenticação não concluída. Nenhum dado do inventário foi alterado.", code);
    }
    private void finish(PluginCall call, JSObject result) {
        busy.set(false);
        call.resolve(result);
        if(AI_RECOVERY_RELEASED&&result.optBoolean("identityVerified",false))
            scheduleAiRecovery(result.optLong("expiresAt",0));
    }
    private boolean begin(PluginCall call) {
        if (!busy.compareAndSet(false, true)) {
            call.reject("Operação em andamento", "busy"); return false;
        }
        return true;
    }
    private void runNetwork(PluginCall call, Runnable job) {
        try { network.execute(job); }
        catch (java.util.concurrent.RejectedExecutionException e) { fail(call, "auth_unavailable"); }
    }
    // Release gate: only change after isolated server verification and explicit authorization.
    private static final boolean NATIVE_ASSISTANT_RELEASED = false;
    private boolean assistantForeground(){
        if(getActivity()==null||getActivity().isFinishing()||getActivity().isDestroyed()||
           !getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED))return false;
        android.net.Uri uri=android.net.Uri.parse(getBridge().getWebView().getUrl()==null?"":getBridge().getWebView().getUrl());
        return "https".equals(uri.getScheme())&&"localhost".equals(uri.getHost())&&uri.getPort()==-1;
    }
    private void assistantFail(PluginCall call,String code){
        busy.set(false);call.reject("Operação do assistente não confirmada.",code);
    }
    private String assistantError(Exception e){
        String code=e.getMessage();
        return "assistant_quota_hold".equals(code)||"assistant_session_required".equals(code)||
            "assistant_input_invalid".equals(code)?code:"assistant_response_unconfirmed";
    }
    // Reauthentication is foreground, bounded, and independent of generation.
    private long attemptedAssistantExpiry,attemptedAccountExpiry;
    private long lastManualReconnect;
    private void completeAssistantStatus(PluginCall call)throws Exception{
        org.json.JSONObject r=auth.assistantStatus();
        JSObject out=new JSObject();out.put("ok",true);out.put("enabled",r.getBoolean("enabled"));
        finish(call,out);
    }
    @PluginMethod public void nativeAssistantStatus(PluginCall call){
        startAssistantStatus(call,false);
    }
    @PluginMethod public void nativeAssistantReconnect(PluginCall call){
        startAssistantStatus(call,true);
    }
    private void startAssistantStatus(PluginCall call,boolean interactive){
        if(!NATIVE_ASSISTANT_RELEASED){JSObject out=new JSObject();out.put("ok",true);out.put("enabled",false);call.resolve(out);return;}
        if(!begin(call))return;
        if(getActivity()==null){assistantFail(call,"assistant_unavailable");return;}
        getActivity().runOnUiThread(()->{
            if(!assistantForeground()){assistantFail(call,"assistant_unavailable");return;}
            runNetwork(call,()->{
                try{
                    InventoryAuthTransport.RenewalIdentity previous=auth.renewalIdentity();
                    if(previous==null){
                        try{completeAssistantStatus(call);return;}
                        catch(Exception e){
                            // Rejected or revoked server sessions must never silently reauthenticate.
                            if(!interactive||!"assistant_session_required".equals(e.getMessage()))throw e;
                        }
                    }
                    if(!configured())throw new java.io.IOException("assistant_session_required");
                    if(!interactive){
                        if(previous==null||attemptedAssistantExpiry==previous.expiredAt)
                            throw new java.io.IOException("assistant_session_required");
                        attemptedAssistantExpiry=previous.expiredAt;
                    }else{
                        long now=android.os.SystemClock.elapsedRealtime();
                        if(lastManualReconnect!=0&&now-lastManualReconnect<5000L)
                            throw new java.io.IOException("assistant_session_required");
                        lastManualReconnect=now;
                    }
                    InventoryAuthTransport.Challenge challenge=auth.challenge();
                    getActivity().runOnUiThread(()->requestAssistantCredential(call,previous,challenge,interactive,false));
                }catch(Exception e){assistantFail(call,assistantError(e));}
            });
        });
    }
    // Parsing an unverified claim is only a preflight REJECTION check, never authentication.
    private static String candidateSubject(String jwt)throws Exception{
        if(jwt==null||jwt.length()>16384)throw new java.io.IOException("identity_invalid");
        String[] parts=jwt.split("\\.",-1);
        if(parts.length!=3)throw new java.io.IOException("identity_invalid");
        byte[] raw=android.util.Base64.decode(parts[1],android.util.Base64.URL_SAFE|android.util.Base64.NO_WRAP|android.util.Base64.NO_PADDING);
        String sub=new org.json.JSONObject(new String(raw,java.nio.charset.StandardCharsets.UTF_8)).optString("sub","");
        if(!sub.matches("[0-9]{1,255}"))throw new java.io.IOException("identity_invalid");
        return sub;
    }
    private void requestAssistantCredential(PluginCall call,InventoryAuthTransport.RenewalIdentity previous,
                                            InventoryAuthTransport.Challenge challenge,boolean interactive,boolean accountMode){
        if(!assistantForeground()){renewalFailed(call,accountMode);return;}
        final CancellationSignal signal=new CancellationSignal();
        final android.os.Handler handler=new android.os.Handler(android.os.Looper.getMainLooper());
        final java.util.concurrent.atomic.AtomicBoolean completed=new java.util.concurrent.atomic.AtomicBoolean(false);
        final Runnable timeout=()->{if(completed.compareAndSet(false,true)){signal.cancel();renewalFailed(call,accountMode);}};
        try{
            GetCredentialRequest.Builder builder=new GetCredentialRequest.Builder();
            if(interactive)builder.addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId()).setNonce(challenge.nonce).build());
            else builder.addCredentialOption(new GetGoogleIdOption.Builder().setServerClientId(clientId())
                .setFilterByAuthorizedAccounts(true).setAutoSelectEnabled(true).setNonce(challenge.nonce).build())
                .setPreferImmediatelyAvailableCredentials(true);
            GetCredentialRequest request=builder.build();
            handler.postDelayed(timeout,interactive?90000L:30000L);
            CredentialManager.create(getActivity()).getCredentialAsync(getActivity(),request,signal,
                ContextCompat.getMainExecutor(getActivity()),new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
                    @Override public void onResult(GetCredentialResponse response){
                        if(!completed.compareAndSet(false,true))return;
                        handler.removeCallbacks(timeout);
                        try{
                            if(!assistantForeground())throw new java.io.IOException("assistant_session_required");
                            Credential c=response.getCredential();
                            if(!(c instanceof CustomCredential)||!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType()))
                                throw new java.io.IOException("credential_invalid");
                            GoogleIdTokenCredential google=GoogleIdTokenCredential.createFrom(c.getData());
                            String jwt=google.getIdToken(),email=google.getId(),candidate=candidateSubject(jwt);
                            if(email==null||email.length()>320||!email.matches("[^\\s@]+@[^\\s@]+")||
                               (previous!=null&&(!previous.subject.equals(candidate)||!previous.email.equalsIgnoreCase(email))))
                                throw new java.io.IOException("assistant_session_required");
                            runNetwork(call,()->{
                                try{
                                    // The existing server verifies signature, audience, nonce, expiry and owner.
                                    InventoryAuthTransport.State verified=auth.exchange(challenge,jwt);
                                    if(!verified.verified||!candidate.equals(InventoryDriveAuthorization.verifiedSubject(jwt)))
                                        throw new java.io.IOException("assistant_session_required");
                                    if(ownerSubject!=null&&!ownerSubject.equals(candidate))clearDrive();
                                    ownerSubject=candidate;driveEmail=email;authUntil=verified.expiresAt;
                                    auth.rememberIdentity(candidate,email);
                                    // No Drive request, no inventory read/write, no chat or provider call.
                                    if(accountMode)completeAccountStatus(call,verified);else completeAssistantStatus(call);
                                }catch(Exception e){if(accountMode)renewalFailed(call,true);else assistantFail(call,assistantError(e));}
                            });
                        }catch(Exception e){renewalFailed(call,accountMode);}
                    }
                    @Override public void onError(GetCredentialException e){
                        if(!completed.compareAndSet(false,true))return;
                        handler.removeCallbacks(timeout);renewalFailed(call,accountMode);
                    }
                });
        }catch(Exception e){
            if(completed.compareAndSet(false,true)){handler.removeCallbacks(timeout);renewalFailed(call,accountMode);}
        }
    }
    @PluginMethod public void nativeAssistantSend(PluginCall call){
        if(!NATIVE_ASSISTANT_RELEASED){call.reject("IA direta ainda não liberada.","assistant_unavailable");return;}
        if(!begin(call))return;
        if(getActivity()==null){assistantFail(call,"assistant_unavailable");return;}
        final org.json.JSONArray messages;
        final String preview;
        try{
            org.json.JSONObject payload=InventoryAssistantTransport.payload(call.getArray("messages"),Boolean.TRUE.equals(call.getBoolean("freeConfirmed")));
            messages=payload.getJSONArray("messages");
            StringBuilder text=new StringBuilder("Enviar ao OpenRouter as mensagens abaixo, sujeito à franquia gratuita? Nenhum dado adicional será anexado.\n\n");
            for(int i=0;i<messages.length();i++){org.json.JSONObject m=messages.getJSONObject(i);text.append(i%2==0?"Você: ":"IA: ").append(m.getString("text")).append("\n\n");}
            preview=text.toString();
        }catch(Exception e){assistantFail(call,"assistant_input_invalid");return;}
        getActivity().runOnUiThread(()->{
            if(!assistantForeground()){assistantFail(call,"assistant_unavailable");return;}
            try{
                new android.app.AlertDialog.Builder(getActivity()).setTitle("Confirmar envio à IA").setMessage(preview)
                    .setNegativeButton("Cancelar",(dialog,which)->assistantFail(call,"assistant_cancelled"))
                    .setOnCancelListener(dialog->assistantFail(call,"assistant_cancelled"))
                    .setPositiveButton("Enviar",(dialog,which)->{
                        if(!assistantForeground()){assistantFail(call,"assistant_unavailable");return;}
                        runNetwork(call,()->{
                            try{
                                if(!auth.assistantStatus().getBoolean("enabled")){assistantFail(call,"assistant_unavailable");return;}
                                org.json.JSONObject r=auth.assistantSend(messages,true);
                                JSObject out=new JSObject();out.put("ok",true);out.put("answer",r.getString("answer"));finish(call,out);
                            }catch(Exception e){assistantFail(call,assistantError(e));}
                        });
                    }).show();
            }catch(Exception e){assistantFail(call,"assistant_unavailable");}
        });
    }
    private void completeAccountStatus(PluginCall call,InventoryAuthTransport.State current){
        if(!restoreDriveIfNeeded(call,current))finish(call,state(current));
    }
    private void renewalFailed(PluginCall call,boolean accountMode){
        // Failed reauthentication never marks the session verified or uses an old bearer.
        if(accountMode)finish(call,state(new InventoryAuthTransport.State(false,false,0)));
        else assistantFail(call,"assistant_session_required");
    }
    @PluginMethod public void status(PluginCall call) {
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try {
                InventoryAuthTransport.State current=auth.status();
                InventoryAuthTransport.RenewalIdentity previous=auth.accountRenewalIdentity();
                if(current.verified||previous==null||!configured()||attemptedAccountExpiry==previous.expiredAt||getActivity()==null){
                    completeAccountStatus(call,current);return;
                }
                getActivity().runOnUiThread(()->{
                    if(!assistantForeground()){completeAccountStatus(call,current);return;}
                    attemptedAccountExpiry=previous.expiredAt;
                    runNetwork(call,()->{try{
                        InventoryAuthTransport.Challenge challenge=auth.challenge();
                        getActivity().runOnUiThread(()->requestAssistantCredential(call,previous,challenge,false,true));
                    }catch(Exception e){renewalFailed(call,true);}});
                });
            }
            catch (Exception e) { fail(call, "auth_status_unavailable"); }
        });
    }

    // The nonce is issued by the server, never supplied by WebView JS.
    @PluginMethod public void signIn(PluginCall call) {
        if (!configured()) { call.reject("Configuração Google pendente", "google_not_configured"); return; }
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try {
                InventoryAuthTransport.State existing = auth.status();
                if (existing.verified) {
                    if(!restoreDriveIfNeeded(call,existing))finish(call,state(existing));return;
                }
                InventoryAuthTransport.Challenge challenge = auth.challenge();
                getActivity().runOnUiThread(() -> requestGoogle(call, challenge));
            } catch (Exception e) { fail(call, "auth_unavailable"); }
        });
    }
    private void requestGoogle(PluginCall call, InventoryAuthTransport.Challenge challenge) {
        try {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId())
                .setNonce(challenge.nonce).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(getActivity()).getCredentialAsync(getActivity(), request, new CancellationSignal(),
                ContextCompat.getMainExecutor(getActivity()), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onResult(GetCredentialResponse response) {
                        try {
                            Credential c = response.getCredential();
                            if (!(c instanceof CustomCredential) || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                                fail(call, "credential_invalid"); return;
                            }
                            GoogleIdTokenCredential google = GoogleIdTokenCredential.createFrom(c.getData());
                            String jwt = google.getIdToken();
                            runNetwork(call, () -> {
                                try {
                                    InventoryAuthTransport.State verified = auth.exchange(challenge, jwt);
                                    ownerSubject = verified.verified ? InventoryDriveAuthorization.verifiedSubject(jwt) : null;
                                    clearDrive(); authUntil=verified.expiresAt;
                                    // Pin silent Drive recovery to the account selected by Credential Manager.
                                    // The subsequent userinfo check still verifies the immutable subject.
                                    String accountId=google.getId();
                                    if(verified.verified && ownerSubject!=null && accountId!=null &&
                                            accountId.length()<=320 && accountId.matches("[^\\s@]+@[^\\s@]+")) {
                                        driveEmail=accountId;
                                        auth.rememberIdentity(ownerSubject,accountId);
                                        lastSilentDriveAttempt=android.os.SystemClock.elapsedRealtime();
                                        getActivity().runOnUiThread(()->requestDrive(call,false,null)); return;
                                    }
                                    JSObject r = state(verified);
                                    r.put("credentialReceived", true);
                                    finish(call, r);
                                } catch (Exception e) { fail(call, "auth_exchange_failed"); }
                            });
                        } catch (Exception e) { fail(call, "credential_invalid"); }
                    }
                    @Override public void onError(GetCredentialException error) { fail(call, "google_credential_unavailable"); }
                });
        } catch (Exception e) { fail(call, "google_credential_unavailable"); }
    }
    @PluginMethod public void logout(PluginCall call) {
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try {
                auth.logout();
                aiAutoState="not_started";attemptedAccountExpiry=0;attemptedAssistantExpiry=0;
                pendingAutoReceive=null;pendingAutoSubject=null;
                automaticPrefs().edit().remove("owner").remove("root").commit();
                ownerSubject = null; clearDrive(); authUntil=0;lastSilentDriveAttempt=0;
                JSObject r = new JSObject();
                r.put("loggedOut", true);
                r.put("identityVerified", false);
                r.put("driveAuthorized", false);
                finish(call, r);
            } catch (Exception e) { fail(call, "logout_unconfirmed"); }
        });
    }

    // Only a verified app identity may view masked metadata or open a native key dialog.
    // Never accept a key in a PluginCall and never return it to JavaScript.
    private String aiOwner()throws Exception{
        InventoryAuthTransport.State s=auth.status();
        String subject=auth.subject();
        if(!s.verified||s.expiresAt<=System.currentTimeMillis()||subject==null||!subject.matches("[0-9]{1,255}"))
            throw new java.io.IOException("ai_identity_required");
        return subject;
    }
    // Both gates deliberately false; no HTTP calls before independently approved release.
    static final boolean PRODUCT_TEXT_RELEASED=false,PRODUCT_LOOKUP_RELEASED=false;
    static boolean productReleased(String kind){return "lookup".equals(kind)?PRODUCT_LOOKUP_RELEASED:"interpret".equals(kind)&&PRODUCT_TEXT_RELEASED;}
    @PluginMethod public void productAiCapabilities(PluginCall call){
        JSObject out=new JSObject();out.put("ok",true);out.put("textEnabled",PRODUCT_TEXT_RELEASED);out.put("lookupEnabled",PRODUCT_LOOKUP_RELEASED);call.resolve(out);
    }
    @PluginMethod public void productAiRequest(PluginCall call){
        final String kind=call.getString("kind","");
        if(!productReleased(kind)){call.reject("Consulta ainda não liberada","product_unavailable");return;}
        if(!begin(call))return;
        final org.json.JSONObject body;final String preview;
        try{
            body=InventoryProductAiTransport.payload(kind,call.getObject("body"));
            preview="lookup".equals(kind)?body.getString("productName"):body.getJSONArray("sources").getJSONObject(0).getString("text");
        }catch(Exception e){assistantFail(call,"product_input_invalid");return;}
        if(getActivity()==null){assistantFail(call,"product_unavailable");return;}
        getActivity().runOnUiThread(()->{
            if(!assistantForeground()){assistantFail(call,"product_unavailable");return;}
            try{
                new android.app.AlertDialog.Builder(getActivity()).setTitle("Confirmar consulta de produto")
                 .setMessage("Enviar apenas este texto ao "+("lookup".equals(kind)?"Tavily":"OpenRouter")+", sujeito ao limitador existente? Nenhum produto será salvo.\n\n"+preview)
                 .setNegativeButton("Cancelar",(d,w)->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);})
                 .setOnCancelListener(d->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);})
                 .setPositiveButton("Enviar",(d,w)->{
                    if(!assistantForeground()){assistantFail(call,"product_unavailable");return;}
                    runNetwork(call,()->{try{
                        String owner=aiOwner();org.json.JSONObject r=auth.productAiRequest(owner,kind,body);
                        if(!owner.equals(aiOwner())||!aiForegroundLifecycle())throw new java.io.IOException("product_session_required");
                        JSObject out=new JSObject();for(java.util.Iterator<String> it=r.keys();it.hasNext();){String k=it.next();out.put(k,r.get(k));}finish(call,out);
                    }catch(Exception e){assistantFail(call,"product_response_unconfirmed");}});
                 }).show();
            }catch(Exception e){assistantFail(call,"product_unavailable");}
        });
    }

    static final boolean AI_RECOVERY_RELEASED=false;
    private final InventoryAiRecovery.OncePerSession aiAutoOnce=new InventoryAiRecovery.OncePerSession();
    private volatile String aiAutoState="not_started";
    private void scheduleAiRecovery(long expiry){
        if(!AI_RECOVERY_RELEASED||getActivity()==null)return;
        getActivity().runOnUiThread(()->{
            if(!assistantForeground()||!busy.compareAndSet(false,true))return;
            try{network.execute(()->{
                try{
                    String owner=auth.subject();
                    if(!aiAutoOnce.claim(owner,expiry,System.currentTimeMillis()))return;
                    aiAutoState="checking";
                    if(!owner.equals(aiOwner())||!aiForegroundLifecycle())throw new java.io.IOException("ai_identity_changed");
                    InventoryAiVault vault=new InventoryAiVault(getContext());
                    boolean missing=false;for(String id:InventoryAiVault.IDS)if(vault.readNative(owner,id)==null)missing=true;
                    if(!missing){aiAutoState="nothing_missing";return;}
                    java.util.Map<String,InventoryAiRecoveryTransport.Record> records=auth.aiRecoveryAll(owner);
                    // Fresh verification after network; the existing busy lock serializes local edits and logout.
                    if(!owner.equals(aiOwner())||!aiForegroundLifecycle())throw new java.io.IOException("ai_identity_changed");
                    int restored=InventoryAiRecovery.restoreMissing(owner,records,new InventoryAiRecovery.Local(){
                        public String read(String who,String provider)throws Exception{return vault.readNative(who,provider);}
                        public void insertMissing(String who,String provider,String value)throws Exception{vault.insertMissing(who,provider,value);}
                    },who->{if(!who.equals(auth.subject())||System.currentTimeMillis()>=expiry||!aiForegroundLifecycle())throw new java.io.IOException("ai_identity_changed");});
                    aiAutoState=restored>0?"restored":"nothing_missing";
                }catch(Exception e){aiAutoState="unconfirmed";}
                finally{busy.set(false);}
            });}catch(java.util.concurrent.RejectedExecutionException e){busy.set(false);aiAutoState="unconfirmed";}
        });
    }
    private boolean aiForegroundLifecycle(){
        return getActivity()!=null&&!getActivity().isFinishing()&&!getActivity().isDestroyed()&&
          getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED);
    }
    private boolean aiDialogOpen=false;
    @PluginMethod public void aiKeyStatus(PluginCall call){
        if(!begin(call))return;
        runNetwork(call,()->{try{
            String owner=aiOwner();
            org.json.JSONArray rows=new org.json.JSONArray();InventoryAiVault vault=new InventoryAiVault(getContext());
            for(String id:InventoryAiVault.IDS){
                try{rows.put(vault.status(owner,id));}
                catch(Exception locked){rows.put(new org.json.JSONObject().put("id",id).put("state","unavailable"));}
            }
            JSObject out=new JSObject();out.put("ok",true);out.put("providers",rows);out.put("syncEnabled",AI_RECOVERY_RELEASED);out.put("autoRecoveryState",AI_RECOVERY_RELEASED?aiAutoState:"disabled");out.put("providerCallsEnabled",false);
            finish(call,out);
        }catch(Exception e){assistantFail(call,"ai_identity_required");}});
    }
    @PluginMethod public void aiKeyRemove(PluginCall call){
        final String id=call.getString("id","");
        if(AI_RECOVERY_RELEASED||!InventoryAiVault.supported(id)){
            call.reject("Remoção indisponível","ai_removal_unavailable");return;
        }
        if(!begin(call))return;
        runNetwork(call,()->{try{
            final String owner=aiOwner();
            if(getActivity()==null){assistantFail(call,"ai_unavailable");return;}
            getActivity().runOnUiThread(()->{
                if(!assistantForeground()){assistantFail(call,"ai_unavailable");return;}
                try{
                    new android.app.AlertDialog.Builder(getActivity())
                      .setTitle("Remover chave deste aparelho?")
                      .setMessage("A chave de "+id+" será removida apenas do cofre local. Isso não revoga a chave no site do provedor. Seus produtos não serão alterados.")
                      .setNegativeButton("Cancelar",(d,w)->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);})
                      .setOnCancelListener(d->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);})
                      .setPositiveButton("Remover",(d,w)->{
                          if(!assistantForeground()){assistantFail(call,"ai_unavailable");return;}
                          runNetwork(call,()->{try{
                              if(AI_RECOVERY_RELEASED||!owner.equals(aiOwner())||!aiForegroundLifecycle())throw new java.io.IOException("ai_identity_changed");
                              InventoryAiVault vault=new InventoryAiVault(getContext());
                              vault.removeLocal(owner,id);
                              if(!"missing".equals(vault.status(owner,id).optString("state")))throw new java.io.IOException("ai_removal_unconfirmed");
                              JSObject o=new JSObject();o.put("ok",true);o.put("state","missing");finish(call,o);
                          }catch(Exception e){assistantFail(call,"ai_removal_unconfirmed");}});
                      }).show();
                }catch(Exception e){assistantFail(call,"ai_unavailable");}
            });
        }catch(Exception e){assistantFail(call,"ai_identity_required");}});
    }
    @PluginMethod public void aiKeyEdit(PluginCall call){
        final String id=call.getString("id","");
        if(!InventoryAiVault.supported(id)){call.reject("Provedor indisponível","ai_provider_invalid");return;}
        if(!begin(call))return;
        runNetwork(call,()->{try{
            final String owner=aiOwner();
            getActivity().runOnUiThread(()->{
                if(!assistantForeground()||aiDialogOpen){assistantFail(call,"ai_unavailable");return;}
                aiDialogOpen=true;
                android.widget.EditText input=new android.widget.EditText(getActivity());
                input.setSingleLine(true);
                input.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
                input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(2048)});
                input.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
                input.setSaveEnabled(false);
                input.setHint("Cole a chave de API");
                android.widget.LinearLayout fields=new android.widget.LinearLayout(getActivity());
                fields.setOrientation(android.widget.LinearLayout.VERTICAL);
                int pad=(int)(20*getContext().getResources().getDisplayMetrics().density);
                fields.setPadding(pad,0,pad,0);
                fields.addView(input);
                android.widget.Button paste=new android.widget.Button(getActivity());
                paste.setText("Colar");
                fields.addView(paste);
                paste.setOnClickListener(v->{
                    if(!assistantForeground())return;
                    try{
                        android.content.ClipboardManager clipboard=(android.content.ClipboardManager)getContext().getSystemService(android.content.Context.CLIPBOARD_SERVICE);
                        android.content.ClipData clip=clipboard==null?null:clipboard.getPrimaryClip();
                        CharSequence text=clip==null||clip.getItemCount()!=1?null:clip.getItemAt(0).getText();
                        if(text==null||text.length()>2048){input.setError("Copie uma chave em texto primeiro");return;}
                        input.setText(InventoryAiVault.clean(text.toString()));
                    }catch(Exception e){input.setError("Não foi possível colar uma chave válida");}
                });
                android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(getActivity())
                  .setTitle("Chave de API · "+id)
                  .setMessage("Salvar ou substituir apenas neste aparelho. A chave não será testada nem usada para chamadas à IA nesta etapa.")
                  .setView(fields).setNegativeButton("Cancelar",null).setPositiveButton("Guardar no aparelho",null).create();
                final boolean[] saving={false};
                dialog.setOnDismissListener(d->{aiDialogOpen=false;input.setText("");if(!saving[0]){JSObject out=new JSObject();out.put("cancelled",true);finish(call,out);}});
                if(dialog.getWindow()!=null)dialog.getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
                dialog.show();
                dialog.getButton(android.app.AlertDialog.BUTTON_POSITIVE).setOnClickListener(v->{
                    final String value;
                    try{value=InventoryAiVault.clean(input.getText().toString());}catch(Exception invalid){input.setError("Chave inválida");return;}
                    if(!assistantForeground()){dialog.dismiss();return;}
                    saving[0]=true;input.setText("");dialog.dismiss();
                    runNetwork(call,()->{try{
                        if(!owner.equals(aiOwner()))throw new java.io.IOException("ai_identity_changed");
                        new InventoryAiVault(getContext()).store(owner,id,value);
                        JSObject out=new JSObject();out.put("ok",true);finish(call,out);
                    }catch(Exception e){assistantFail(call,"ai_save_unconfirmed");}});
                });
            });
        }catch(Exception e){assistantFail(call,"ai_identity_required");}});
    }

    // Future explicit sync action. No key or token may enter/leave PluginCall.
    @PluginMethod public void aiKeyRecover(PluginCall call){
        if(!AI_RECOVERY_RELEASED){call.reject("Recuperação ainda não liberada","ai_unavailable");return;}
        final String id=call.getString("id","");
        if(!InventoryAiVault.supported(id)){call.reject("Provedor indisponível","ai_provider_invalid");return;}
        if(!begin(call))return;
        runNetwork(call,()->{try{
            final String owner=aiOwner();
            getActivity().runOnUiThread(()->{
                if(!assistantForeground()){assistantFail(call,"ai_unavailable");return;}
                android.app.AlertDialog dialog=new android.app.AlertDialog.Builder(getActivity())
                    .setTitle("Sincronizar chave · "+id)
                    .setMessage("Recuperar a chave desta conta Google ou guardar a primeira cópia no cofre remoto criptografado. Se as chaves forem diferentes, nenhuma será substituída. Nenhuma IA será consultada.")
                    .setNegativeButton("Cancelar",(d,w)->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);})
                    .setPositiveButton("Sincronizar",(d,w)->{
                        if(!assistantForeground()){assistantFail(call,"ai_unavailable");return;}
                        runNetwork(call,()->{try{
                            InventoryAiVault vault=new InventoryAiVault(getContext());
                            InventoryAiRecovery.Local local=new InventoryAiRecovery.Local(){
                                public String read(String who,String provider)throws Exception{return vault.readNative(who,provider);}
                                public void insertMissing(String who,String provider,String value)throws Exception{vault.insertMissing(who,provider,value);}
                            };
                            InventoryAiRecovery.Remote remote=new InventoryAiRecovery.Remote(){
                                public InventoryAiRecoveryTransport.Record read(String who,String provider)throws Exception{return auth.aiRecovery(who,provider,null);}
                                public void publishMissing(String who,String provider,String value)throws Exception{auth.aiRecovery(who,provider,value);}
                            };
                            String state=InventoryAiRecovery.syncOne(owner,id,local,remote,who->{
                                if(!who.equals(aiOwner()))throw new java.io.IOException("ai_identity_changed");
                            },true);
                            JSObject out=new JSObject();out.put("ok",true);out.put("state",state);finish(call,out);
                        }catch(Exception e){assistantFail(call,"ai_recovery_unconfirmed");}});
                    }).create();
                dialog.setOnCancelListener(d->{JSObject o=new JSObject();o.put("cancelled",true);finish(call,o);});
                dialog.show();
            });
        }catch(Exception e){assistantFail(call,"ai_identity_required");}});
    }

    // Automatic recovery is read-only and never launches a consent screen.
    @PluginMethod public void authorizeDrive(PluginCall call) {
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try {
                if (!auth.status().verified || ownerSubject == null) { fail(call,"drive_identity_required"); return; }
                getActivity().runOnUiThread(()->requestDrive(call,true,null));
            } catch(Exception e){fail(call,"drive_identity_required");}
        });
    }
    private void requestDrive(PluginCall call, boolean interactive, String bindId) {
        try {
            android.accounts.Account account=driveEmail==null?null:new android.accounts.Account(driveEmail,"com.google");
            Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                .addOnSuccessListener(result -> {
                    if(result.hasResolution()) {
                        if(bindId!=null){ fail(call,"drive_reauthorization_required"); return; }
                        if(!interactive){ finishWithoutDrive(call); return; }
                        launchConsent(call,result,"driveConsentResult");
                    } else verifyDrive(call,result,bindId);
                }).addOnFailureListener(e -> {if(bindId!=null)fail(call,"drive_reauthorization_required");else if(!interactive)finishWithoutDrive(call);else fail(call,"drive_consent_unavailable");});
        } catch(Exception e){if(bindId!=null)fail(call,"drive_reauthorization_required");else if(!interactive)finishWithoutDrive(call);else fail(call,"drive_consent_unavailable");}
    }
    private void finishWithoutDrive(PluginCall call) {
        runNetwork(call,()->{try{clearDrive();finish(call,state(auth.status()));}catch(Exception e){fail(call,"drive_verification_failed");}});
    }
    private void launchConsent(PluginCall call, AuthorizationResult result, String callback) {
        try {
            PendingIntent pending=result.getPendingIntent();
            if(pending==null){fail(call,"drive_consent_unavailable");return;}
            Intent intent=new Intent(getActivity(),DriveConsentActivity.class);
            intent.putExtra("pending",pending);
            startActivityForResult(call,intent,callback);
        }catch(Exception e){fail(call,"drive_consent_unavailable");}
    }
    @ActivityCallback private void driveConsentResult(PluginCall call,ActivityResult result) {
        if(call==null){busy.set(false);return;}
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){fail(call,"drive_consent_cancelled");return;}
        try{verifyDrive(call,Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData()),null);}
        catch(Exception e){fail(call,"drive_consent_unavailable");}
    }
    private void verifyDrive(PluginCall call,AuthorizationResult result,String bindId) {
        runNetwork(call,()->{
            try {
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null)throw new Exception("drive_identity_required");
                authUntil=before.expiresAt;
                driveEmail=InventoryDriveAuthorization.verify(result,ownerSubject);
                InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(ownerSubject,result.getAccessToken(),bindId,
                    subject->{if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("drive_session_expired");});
                InventoryDriveRoot root=new InventoryDriveRoot(transport);
                if(bindId!=null){
                    // Display the selected name in a native confirmation dialog before changing metadata.
                    org.json.JSONObject inspected=root.inspect(ownerSubject,bindId);
                    String name=inspected.getString("name");
                    getActivity().runOnUiThread(()->new android.app.AlertDialog.Builder(getActivity())
                        .setTitle("Vincular pasta principal")
                        .setMessage("Usar a pasta "+name+" como pasta principal do Meu Inventário? Nenhum arquivo será movido ou excluído.")
                        .setNegativeButton("Cancelar",(d,w)->finishWithoutDrive(call))
                        .setPositiveButton("Vincular",(d,w)->runNetwork(call,()->{
                            try {
                                if(!auth.status().verified)throw new Exception("drive_identity_required");
                                acceptRoot(root.bind(ownerSubject,bindId,true));
                                InventoryAuthTransport.State after=auth.status();
                                driveVerified=after.verified;finish(call,state(after));
                            }catch(Exception e){clearDrive();fail(call,"drive_binding_unconfirmed");}
                        })).setOnCancelListener(d->finishWithoutDrive(call)).show());
                    return;
                }
                acceptRoot(root.restore(ownerSubject));
                InventoryAuthTransport.State after=auth.status();
                driveVerified=after.verified;
                finish(call,state(after));
            }catch(Exception e){clearDrive();fail(call,"drive_verification_failed");}
        });
    }
    @PluginMethod public void selectRoot(PluginCall call) {
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                if(!auth.status().verified||ownerSubject==null||!driveVerified||driveEmail==null||rootName!=null)
                    throw new Exception("drive_selection_not_ready");
                android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                getActivity().runOnUiThread(()->{
                    try{
                        Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveRoot.pickerRequest(account))
                            .addOnSuccessListener(result->{if(result.hasResolution())launchConsent(call,result,"rootPickerResult");else finishPicker(call,result);})
                            .addOnFailureListener(e->fail(call,"drive_picker_unavailable"));
                    }catch(Exception e){fail(call,"drive_picker_unavailable");}
                });
            }catch(Exception e){fail(call,"drive_selection_not_ready");}
        });
    }
    @ActivityCallback private void rootPickerResult(PluginCall call,ActivityResult result){
        if(call==null){busy.set(false);return;}
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){fail(call,"drive_picker_cancelled");return;}
        try{finishPicker(call,Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(result.getData()));}
        catch(Exception e){fail(call,"drive_picker_unavailable");}
    }
    private void finishPicker(PluginCall call,AuthorizationResult result){
        try{
            String id=InventoryDriveRoot.selectedId(result);
            // Discard Picker-only token. Request a new combined token and verify its subject
            // before reading or marking the chosen folder.
            requestDrive(call,false,id);
        }catch(Exception e){fail(call,"drive_selection_invalid");}
    }
    // Explicit inspection only; no product transfer or changes to Drive.
    @PluginMethod public void inspectTrialSync(PluginCall call) {
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null||!driveVerified||driveEmail==null||!foldersReady)
                    throw new java.io.IOException("sync_identity_required");
                authUntil=before.expiresAt;
                final String subject=ownerSubject;
                final android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                getActivity().runOnUiThread(()->{
                    try{
                        Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                            .addOnSuccessListener(result->{
                                if(result.hasResolution()){fail(call,"sync_reauthorization_required");return;}
                                runNetwork(call,()->{
                                    try{
                                        if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)
                                            throw new java.io.IOException("sync_session_expired");
                                        InventoryDriveAuthorization.verify(result,subject);
                                        InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(subject,result.getAccessToken(),null,
                                            expected->{if(!expected.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");});
                                        org.json.JSONObject inspection=transport.inspectTrialSync(subject);
                                        transport.checkOwner(subject);
                                        JSObject out=new JSObject();
                                        out.put("ok",inspection.getBoolean("ok"));
                                        out.put("readOnly",inspection.getBoolean("readOnly"));
                                        out.put("testOnly",inspection.getBoolean("testOnly"));
                                        out.put("listingComplete",inspection.getBoolean("listingComplete"));
                                        out.put("receiptCount",inspection.getInt("receiptCount"));
                                        out.put("contentVerified",false);
                                        out.put("inventoryWritesEnabled",false);
                                        finish(call,out);
                                    }catch(Exception e){fail(call,"sync_inspection_unconfirmed");}
                                });
                            }).addOnFailureListener(e->fail(call,"sync_authorization_unavailable"));
                    }catch(Exception e){fail(call,"sync_authorization_unavailable");}
                });
            }catch(Exception e){fail(call,"sync_identity_required");}
        });
    }
    @PluginMethod public void publishTrialInventory(PluginCall call){
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null||!driveVerified||driveEmail==null||!foldersReady)
                    throw new java.io.IOException("sync_identity_required");
                authUntil=before.expiresAt;
                final String subject=ownerSubject;
                final android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                final InventoryLocalStore.Snapshot snapshot=InventoryTrialPublisher.readLocal(getContext());
                getActivity().runOnUiThread(()->{
                    try{
                        new android.app.AlertDialog.Builder(getActivity())
                            .setTitle("Enviar inventário experimental")
                            .setMessage("Enviar "+snapshot.itemCount+" grupo(s) de produtos fictícios deste APK ao seu Google Drive? Serão criados arquivos experimentais. Nenhum dado oficial será substituído.")
                            .setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                            .setOnCancelListener(d->fail(call,"cancelled"))
                            .setPositiveButton("Enviar",(d,w)->{
                                try{
                                    Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                                        .addOnSuccessListener(result->{
                                            if(result.hasResolution()){fail(call,"sync_reauthorization_required");return;}
                                            runNetwork(call,()->{
                                                try{
                                                    if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)
                                                        throw new java.io.IOException("sync_session_expired");
                                                    InventoryDriveAuthorization.verify(result,subject);
                                                    InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(subject,result.getAccessToken(),null,
                                                        expected->{if(!expected.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");});
                                                    org.json.JSONObject resultJson=new InventoryTrialPublisher(getContext(),transport).publish(subject,snapshot);
                                                    JSObject out=new JSObject();
                                                    java.util.Iterator<String> keys=resultJson.keys();
                                                    while(keys.hasNext()){String k=keys.next();out.put(k,resultJson.get(k));}
                                                    finish(call,out);
                                                }catch(Exception e){
                                                    busy.set(false);
                                                    call.reject("Envio não confirmado. Os arquivos experimentais podem já existir; os dados locais foram preservados.","sync_publication_unconfirmed");
                                                }
                                            });
                                        }).addOnFailureListener(e->fail(call,"sync_authorization_unavailable"));
                                }catch(Exception e){fail(call,"sync_authorization_unavailable");}
                            }).show();
                    }catch(Exception e){fail(call,"sync_confirmation_unavailable");}
                });
            }catch(Exception e){fail(call,"sync_publication_not_ready");}
        });
    }
    // Return only an explicitly approved, verified experimental snapshot.
    // The existing SQLite gate performs the actual conditional local save.
    @PluginMethod public void recoverInitialTrial(PluginCall call){
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null||!driveVerified||driveEmail==null||!foldersReady)
                    throw new java.io.IOException("sync_identity_required");
                authUntil=before.expiresAt;
                final String subject=ownerSubject;
                final android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                final InventoryLocalStore.Snapshot local=InventoryTrialPublisher.readLocal(getContext());
                if(local.itemCount!=0||new InventoryTrialOutbox(getContext()).read()!=null)
                    throw new java.io.IOException("sync_local_not_empty");
                getActivity().runOnUiThread(()->{
                    try{
                        Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                            .addOnSuccessListener(result->{
                                if(result.hasResolution()){fail(call,"sync_reauthorization_required");return;}
                                runNetwork(call,()->{
                                    try{
                                        if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");
                                        InventoryDriveAuthorization.verify(result,subject);
                                        InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(subject,result.getAccessToken(),null,
                                            expected->{if(!expected.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");});
                                        org.json.JSONObject recovered=transport.readInitialTrialSnapshot(subject);
                                        int count=recovered.getInt("itemCount");
                                        getActivity().runOnUiThread(()->{
                                            try{
                                                new android.app.AlertDialog.Builder(getActivity())
                                                    .setTitle("Recuperar cópia experimental")
                                                    .setMessage("Foram conferidos "+count+" grupo(s) no seu Drive. Importar a cópia de teste neste inventário vazio, incluindo suas configurações? Nenhum arquivo do Drive será alterado.")
                                                    .setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                                                    .setOnCancelListener(d->fail(call,"cancelled"))
                                                    .setPositiveButton("Recuperar",(d,w)->runNetwork(call,()->{
                                                        try{
                                                            transport.checkOwner(subject);
                                                            InventoryLocalStore.Snapshot now=InventoryTrialPublisher.readLocal(getContext());
                                                            if(now.revision!=local.revision||!now.sha256.equals(local.sha256))
                                                                throw new java.io.IOException("sync_local_changed");
                                                            JSObject out=new JSObject();
                                                            java.util.Iterator<String> keys=recovered.keys();
                                                            while(keys.hasNext()){String k=keys.next();out.put(k,recovered.get(k));}
                                                            out.put("expectedLocalHash",local.sha256);
                                                            finish(call,out);
                                                        }catch(Exception e){fail(call,"sync_recovery_unconfirmed");}
                                                    })).show();
                                            }catch(Exception e){fail(call,"sync_confirmation_unavailable");}
                                        });
                                    }catch(Exception e){fail(call,"sync_recovery_unconfirmed");}
                                });
                            }).addOnFailureListener(e->fail(call,"sync_authorization_unavailable"));
                    }catch(Exception e){fail(call,"sync_authorization_unavailable");}
                });
            }catch(Exception e){fail(call,"sync_recovery_not_ready");}
        });
    }
    // Pair matching experimental inventories and report future directions.
    // This method never overwrites a product or uploads to Drive.
    private android.content.SharedPreferences automaticPrefs(){
        return getContext().getSharedPreferences("inventory_trial_auto_v08",android.content.Context.MODE_PRIVATE);
    }
    // A persistent device-local opt-in is bound to the verified owner and root.
    // Until the foreground scheduler is integrated, no code invokes this path.
    @PluginMethod public void setAutomaticTrial(PluginCall call){
        if(!begin(call))return;
        if(Boolean.FALSE.equals(call.getBoolean("enabled"))){
            boolean ok=automaticPrefs().edit().remove("owner").remove("root").commit();
            if(!ok){fail(call,"sync_preference_unconfirmed");return;}
            JSObject out=new JSObject();out.put("ok",true);out.put("enabled",false);finish(call,out);return;
        }
        if(!Boolean.TRUE.equals(call.getBoolean("enabled"))){fail(call,"sync_preference_invalid");return;}
        runNetwork(call,()->{
            try{
                InventoryAuthTransport.State state=auth.status();
                InventoryTrialCheckpoint.Entry c=new InventoryTrialCheckpoint(getContext()).read();
                if(!state.verified||!driveVerified||!foldersReady||c==null||!c.subject.equals(ownerSubject))
                    throw new java.io.IOException("sync_pairing_required");
                getActivity().runOnUiThread(()->{
                    try{
                        new android.app.AlertDialog.Builder(getActivity())
                            .setTitle("Sincronização automática experimental")
                            .setMessage("Permitir enviar e receber alterações fictícias enquanto o aplicativo estiver aberto e conectado? Em caso de conflito, a sincronização será interrompida.")
                            .setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                            .setOnCancelListener(d->fail(call,"cancelled"))
                            .setPositiveButton("Ativar",(d,w)->{
                                if(!c.subject.equals(ownerSubject)||!automaticPrefs().edit().putString("owner",c.subject).putString("root",c.root).commit()){
                                    fail(call,"sync_preference_unconfirmed");return;
                                }
                                JSObject out=new JSObject();out.put("ok",true);out.put("enabled",true);finish(call,out);
                            }).show();
                    }catch(Exception e){fail(call,"sync_confirmation_unavailable");}
                });
            }catch(Exception e){fail(call,"sync_pairing_required");}
        });
    }
    @PluginMethod public void automaticTrialState(PluginCall call){
        JSObject out=new JSObject();
        out.put("ok",true);out.put("enabled",automaticPrefs().contains("owner")&&automaticPrefs().contains("root"));
        out.put("identityVerified",ownerSubject!=null&&System.currentTimeMillis()<authUntil);
        out.put("driveVerified",driveVerified&&foldersReady);
        out.put("busy",busy.get());
        call.resolve(out);
    }
    private InventoryDriveFolderTransport.TrialHistory pendingAutoReceive;
    private String pendingAutoSubject;
    @PluginMethod public void acknowledgeAutomaticReceive(PluginCall call){
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                InventoryDriveFolderTransport.TrialHistory history=pendingAutoReceive;
                String subject=pendingAutoSubject;
                if(history==null||subject==null||!subject.equals(ownerSubject)||
                    System.currentTimeMillis()>=authUntil||
                    !subject.equals(automaticPrefs().getString("owner",""))||
                    !history.root.equals(automaticPrefs().getString("root","")))
                    throw new java.io.IOException("sync_acknowledgement_unconfirmed");
                InventoryLocalStore.Snapshot local=InventoryTrialPublisher.readLocal(getContext());
                new InventoryTrialCheckpoint(getContext()).acknowledge(subject,history,local);
                pendingAutoReceive=null;pendingAutoSubject=null;
                JSObject out=new JSObject();out.put("ok",true);finish(call,out);
            }catch(Exception e){fail(call,"sync_acknowledgement_unconfirmed");}
        });
    }
    @PluginMethod public void inspectPairedTrial(PluginCall call){pairedTrial(call,false,false,false);}
    @PluginMethod public void receivePairedTrial(PluginCall call){pairedTrial(call,true,false,false);}
    @PluginMethod public void sendPairedTrial(PluginCall call){pairedTrial(call,false,true,false);}
    @PluginMethod public void automaticPairedTrial(PluginCall call){pairedTrial(call,true,true,true);}
    private void pairedTrial(PluginCall call,boolean receive,boolean send,boolean automatic){
        if(!begin(call))return;
        final String expectedHash=call.getString("expectedLocalHash","");
        runNetwork(call,()->{
            try{
                if(automatic){
                    android.content.SharedPreferences p=automaticPrefs();
                    long now=System.currentTimeMillis(),last=p.getLong("lastAttempt",0);
                    java.text.SimpleDateFormat format=new java.text.SimpleDateFormat("yyyy-MM-dd",java.util.Locale.ROOT);
                    format.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
                    String day=format.format(new java.util.Date(now));
                    int count=day.equals(p.getString("day",""))?p.getInt("count",0):0;
                    InventoryTrialCheckpoint.Entry c=new InventoryTrialCheckpoint(getContext()).read();
                    if(!expectedHash.matches("[a-f0-9]{64}")||c==null||!c.subject.equals(p.getString("owner",""))||
                        !c.root.equals(p.getString("root",""))||!c.subject.equals(ownerSubject)||!getActivity().hasWindowFocus())
                        throw new java.io.IOException("sync_automatic_not_ready");
                    if(last>now||now-last<60000L||count>=120){
                        JSObject out=new JSObject();out.put("ok",true);out.put("testOnly",true);out.put("action","cooldown");
                        out.put("automaticSync",true);out.put("inventoryWritesEnabled",false);
                        out.put("reason",count>=120?"daily_limit":"interval");finish(call,out);return;
                    }
                    if(!p.edit().putLong("lastAttempt",now).putString("day",day).putInt("count",count+1).commit())
                        throw new java.io.IOException("sync_preference_unconfirmed");
                }
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null||!driveVerified||driveEmail==null||!foldersReady)
                    throw new java.io.IOException("sync_identity_required");
                authUntil=before.expiresAt;
                final String subject=ownerSubject;
                final android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                getActivity().runOnUiThread(()->{
                    try{
                        Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                            .addOnSuccessListener(result->{
                                if(result.hasResolution()){fail(call,"sync_reauthorization_required");return;}
                                runNetwork(call,()->{
                                    try{
                                        if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");
                                        InventoryDriveAuthorization.verify(result,subject);
                                        InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(subject,result.getAccessToken(),null,
                                            expected->{if(!expected.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("sync_session_expired");});
                                        InventoryDriveFolderTransport.TrialHistory history=transport.readTrialHistory(subject);
                                        InventoryLocalStore.Snapshot local=InventoryTrialPublisher.readLocal(getContext());
                                        InventoryTrialCheckpoint checkpoint=new InventoryTrialCheckpoint(getContext());
                                        String base=checkpoint.base(subject,history),action;
                                        if(automatic&&(!expectedHash.equals(local.sha256)||base==null||
                                            !subject.equals(automaticPrefs().getString("owner",""))||
                                            !history.root.equals(automaticPrefs().getString("root",""))||
                                            !getActivity().hasWindowFocus()))throw new java.io.IOException("sync_automatic_state_changed");
                                        if(base==null&&!local.sha256.equals(history.head.contentHash)){
                                            InventoryDriveFolderTransport.TrialReceipt ancestor=transport.matchLocalAncestor(subject,history,local);
                                            if(ancestor!=null){
                                                InventoryLocalStore.Snapshot now=InventoryTrialPublisher.readLocal(getContext());
                                                if(now.revision!=local.revision||!now.raw.equals(local.raw)||!now.sha256.equals(local.sha256))
                                                    throw new java.io.IOException("sync_local_changed");
                                                transport.checkOwner(subject);
                                                checkpoint.bootstrapAncestor(subject,history,ancestor,now);
                                                base=checkpoint.base(subject,history);
                                            }
                                        }
                                        if(local.sha256.equals(history.head.contentHash)&&local.raw.equals(history.raw)){
                                            transport.checkOwner(subject);
                                            checkpoint.acknowledge(subject,history,local);action="equal";
                                        }else if(base==null)action="unpaired";
                                        else if(local.sha256.equals(base))action="pull_candidate";
                                        else if(history.head.contentHash.equals(base))action="push_candidate";
                                        else action="conflict";
                                        if(automatic&&"push_candidate".equals(action)){
                                            org.json.JSONObject resultJson=new InventoryTrialPublisher(getContext(),transport).publishUpdate(subject,local,history);
                                            JSObject out=new JSObject();
                                            java.util.Iterator<String> keys=resultJson.keys();
                                            while(keys.hasNext()){String k=keys.next();out.put(k,resultJson.get(k));}
                                            out.put("automaticSync",true);finish(call,out);return;
                                        }
                                        if(automatic&&"pull_candidate".equals(action)){
                                            transport.checkOwner(subject);
                                            InventoryLocalStore.Snapshot now=InventoryTrialPublisher.readLocal(getContext());
                                            if(now.revision!=local.revision||!now.raw.equals(local.raw)||
                                                !history.fileIds.equals(transport.listTrialReceiptIds(subject,history.folder))||
                                                !local.sha256.equals(checkpoint.base(subject,history)))throw new java.io.IOException("sync_state_changed");
                                            JSObject out=new JSObject();
                                            out.put("ok",true);out.put("testOnly",true);out.put("action","receive_candidate");
                                            out.put("raw",history.raw);out.put("sha256",history.head.contentHash);
                                            out.put("bytes",history.head.bytes);out.put("itemCount",history.itemCount);
                                            out.put("expectedLocalHash",local.sha256);out.put("automaticSync",true);
                                            pendingAutoReceive=history;pendingAutoSubject=subject;
                                            out.put("inventoryWritesEnabled",false);finish(call,out);return;
                                        }
                                        if(send&&"push_candidate".equals(action)){
                                            getActivity().runOnUiThread(()->{
                                                try{
                                                    new android.app.AlertDialog.Builder(getActivity())
                                                        .setTitle("Enviar atualização experimental")
                                                        .setMessage("Publicar as alterações locais de "+local.itemCount+" grupo(s) como nova versão no Drive? A versão anterior será preservada.")
                                                        .setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                                                        .setOnCancelListener(d->fail(call,"cancelled"))
                                                        .setPositiveButton("Enviar",(d,w)->runNetwork(call,()->{
                                                            try{
                                                                org.json.JSONObject resultJson=new InventoryTrialPublisher(getContext(),transport).publishUpdate(subject,local,history);
                                                                JSObject out=new JSObject();
                                                                java.util.Iterator<String> keys=resultJson.keys();
                                                                while(keys.hasNext()){String k=keys.next();out.put(k,resultJson.get(k));}
                                                                finish(call,out);
                                                            }catch(Exception e){
                                                                busy.set(false);
                                                                call.reject("Envio não confirmado. Uma cópia experimental pode já existir no Drive. O inventário local foi preservado.","sync_update_unconfirmed");
                                                            }
                                                        })).show();
                                                }catch(Exception e){fail(call,"sync_confirmation_unavailable");}
                                            });
                                            return;
                                        }
                                        if(receive&&"pull_candidate".equals(action)){
                                            getActivity().runOnUiThread(()->{
                                                try{
                                                    new android.app.AlertDialog.Builder(getActivity())
                                                        .setTitle("Receber atualização experimental")
                                                        .setMessage("A versão do Drive tem "+history.itemCount+" grupo(s). Este aparelho não possui alterações desde a última versão confirmada. Receber a atualização?")
                                                        .setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                                                        .setOnCancelListener(d->fail(call,"cancelled"))
                                                        .setPositiveButton("Receber",(d,w)->runNetwork(call,()->{
                                                            try{
                                                                transport.checkOwner(subject);
                                                                InventoryLocalStore.Snapshot now=InventoryTrialPublisher.readLocal(getContext());
                                                                if(now.revision!=local.revision||!now.sha256.equals(local.sha256)||
                                                                    !now.raw.equals(local.raw)||!history.fileIds.equals(transport.listTrialReceiptIds(subject,history.folder))||
                                                                    !local.sha256.equals(checkpoint.base(subject,history)))throw new java.io.IOException("sync_state_changed");
                                                                JSObject out=new JSObject();
                                                                out.put("ok",true);out.put("testOnly",true);out.put("action","receive_candidate");
                                                                out.put("raw",history.raw);out.put("sha256",history.head.contentHash);
                                                                out.put("bytes",history.head.bytes);out.put("itemCount",history.itemCount);
                                                                out.put("expectedLocalHash",local.sha256);out.put("automaticSync",false);
                                                                out.put("inventoryWritesEnabled",false);finish(call,out);
                                                            }catch(Exception e){fail(call,"sync_receive_unconfirmed");}
                                                        })).show();
                                                }catch(Exception e){fail(call,"sync_confirmation_unavailable");}
                                            });
                                            return;
                                        }
                                        JSObject out=new JSObject();
                                        out.put("ok",true);out.put("testOnly",true);out.put("action",action);
                                        out.put("localItemCount",local.itemCount);out.put("remoteItemCount",history.itemCount);
                                        out.put("inventoryWritesEnabled",false);out.put("automaticSync",automatic);
                                        finish(call,out);
                                    }catch(Exception e){
                                        String code=e.getMessage();
                                        if(automatic&&code!=null&&code.matches("(sync|drive)_[a-z_]{1,60}"))fail(call,code);
                                        else fail(call,"sync_inspection_unconfirmed");
                                    }
                                });
                            }).addOnFailureListener(e->fail(call,"sync_authorization_unavailable"));
                    }catch(Exception e){fail(call,"sync_authorization_unavailable");}
                });
            }catch(Exception e){
                String code=e.getMessage();
                fail(call,automatic&&code!=null&&code.matches("sync_[a-z_]{1,60}")?code:"sync_identity_required");
            }
        });
    }
    @PluginMethod public void prepareFolders(PluginCall call) {
        if(!begin(call))return;
        runNetwork(call,()->{
            try{
                if(!auth.status().verified||ownerSubject==null||!driveVerified||driveEmail==null||rootName==null)
                    throw new Exception("drive_root_unconfirmed");
                if(foldersReady){finish(call,state(auth.status()));return;}
                final android.accounts.Account account=new android.accounts.Account(driveEmail,"com.google");
                getActivity().runOnUiThread(()->new android.app.AlertDialog.Builder(getActivity())
                    .setTitle("Preparar pastas do inventário")
                    .setMessage("Criar apenas as subpastas necessárias em "+rootName+"? Faça a preparação inicial neste único aparelho. Nenhum arquivo existente será movido ou excluído.")
                    .setNegativeButton("Cancelar",(d,w)->finishWithoutDrive(call))
                    .setPositiveButton("Preparar",(d,w)->{
                        try{
                            Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request(account))
                                .addOnSuccessListener(result->{
                                    if(result.hasResolution()){fail(call,"drive_reauthorization_required");return;}
                                    provisionFolders(call,result);
                                }).addOnFailureListener(e->fail(call,"drive_reauthorization_required"));
                        }catch(Exception e){fail(call,"drive_reauthorization_required");}
                    }).setOnCancelListener(d->finishWithoutDrive(call)).show());
            }catch(Exception e){fail(call,"drive_root_unconfirmed");}
        });
    }
    private void provisionFolders(PluginCall call,AuthorizationResult result){
        runNetwork(call,()->{
            try{
                InventoryAuthTransport.State before=auth.status();
                if(!before.verified||ownerSubject==null)throw new Exception("drive_identity_required");
                authUntil=before.expiresAt;
                driveEmail=InventoryDriveAuthorization.verify(result,ownerSubject);
                InventoryDriveFolderTransport transport=new InventoryDriveFolderTransport(ownerSubject,result.getAccessToken(),null,
                    subject->{if(!subject.equals(ownerSubject)||System.currentTimeMillis()>=authUntil)throw new java.io.IOException("drive_session_expired");});
                new InventoryDriveProvision(getContext(),transport).provision(ownerSubject,true);
                acceptRoot(new InventoryDriveRoot(transport).restore(ownerSubject));
                InventoryAuthTransport.State after=auth.status();
                driveVerified=after.verified;
                finish(call,state(after));
            }catch(Exception e){foldersReady=false;fail(call,"drive_provision_unconfirmed");}
        });
    }
    // Non-exported activity forwards the system consent result only to the native plugin.
    public static class DriveConsentActivity extends Activity {
        @Override protected void onCreate(android.os.Bundle saved) {
            super.onCreate(saved);
            if (saved != null) return;
            try {
                PendingIntent pending = (PendingIntent)getIntent().getParcelableExtra("pending");
                if (pending == null) throw new IllegalStateException();
                startIntentSenderForResult(pending.getIntentSender(), 81, null, 0, 0, 0);
            } catch (Exception e) { setResult(RESULT_CANCELED); finish(); }
        }
        @Override protected void onActivityResult(int request, int result, Intent data) {
            super.onActivityResult(request, result, data);
            if (request == 81) { setResult(result, data); finish(); }
        }
    }
    @PluginMethod public void safeTop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                android.view.View web = getBridge().getWebView();
                WindowInsets insets = getActivity().getWindow().getDecorView().getRootWindowInsets();
                int top = 0;
                if (insets != null) {
                    if (Build.VERSION.SDK_INT >= 30) top = insets.getInsets(WindowInsets.Type.statusBars() | WindowInsets.Type.displayCutout()).top;
                    else top = insets.getSystemWindowInsetTop();
                }
                int[] loc = new int[2]; web.getLocationOnScreen(loc);
                double dp = Math.max(0, top - Math.max(0,loc[1])) / getContext().getResources().getDisplayMetrics().density;
                int bottom = 0;
                if (insets != null) {
                    if (Build.VERSION.SDK_INT >= 30) bottom = insets.getInsets(WindowInsets.Type.navigationBars() | WindowInsets.Type.displayCutout()).bottom;
                    else bottom = insets.getSystemWindowInsetBottom();
                }
                android.view.View decor = getActivity().getWindow().getDecorView();
                int[] decorLoc = new int[2]; decor.getLocationOnScreen(decorLoc);
                int overlap = Math.max(0, (loc[1] + web.getHeight()) - (decorLoc[1] + decor.getHeight() - bottom));
                double bottomDp = Math.min(bottom, overlap) / getContext().getResources().getDisplayMetrics().density;
                JSObject r = new JSObject(); r.put("top", Math.min(160, dp)); r.put("bottom", Math.min(160, bottomDp)); call.resolve(r);
            } catch (Exception e) { call.reject("Insets indisponíveis", "insets_unavailable"); }
        });
    }
}
