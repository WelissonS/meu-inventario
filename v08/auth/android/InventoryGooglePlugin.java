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

    private String clientId() {
        int res = getContext().getResources().getIdentifier("inventory_google_web_client_id", "string", getContext().getPackageName());
        return res == 0 ? "" : getContext().getString(res);
    }
    private boolean configured() { return clientId().matches("[0-9]+-[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com"); }
    private JSObject state(InventoryAuthTransport.State s) {
        JSObject r = new JSObject();
        r.put("configured", configured());
        r.put("identityVerified", s.verified);
        r.put("ownerApprovalPending", s.approvalPending);
        r.put("expiresAt", s.expiresAt);
        if (!s.verified) { ownerSubject = null; driveVerified = false; }
        r.put("driveAuthorized", false);
        r.put("driveConnectionVerified", s.verified && driveVerified);
        return r;
    }
    private void fail(PluginCall call, String code) {
        busy.set(false);
        call.reject("Autenticação não concluída. Nenhum dado do inventário foi alterado.", code);
    }
    private void finish(PluginCall call, JSObject result) {
        busy.set(false);
        call.resolve(result);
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
    @PluginMethod public void status(PluginCall call) {
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try { finish(call, state(auth.status())); }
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
                if (existing.verified) { finish(call, state(existing)); return; }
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
                                    driveVerified = false;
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
                ownerSubject = null; driveVerified = false;
                JSObject r = new JSObject();
                r.put("loggedOut", true);
                r.put("identityVerified", false);
                r.put("driveAuthorized", false);
                finish(call, r);
            } catch (Exception e) { fail(call, "logout_unconfirmed"); }
        });
    }
    // Explicit user action, no background authorization or Drive writes.
    @PluginMethod public void authorizeDrive(PluginCall call) {
        if (!begin(call)) return;
        runNetwork(call, () -> {
            try {
                if (!auth.status().verified || ownerSubject == null) { fail(call, "drive_identity_required"); return; }
                driveVerified = false;
                getActivity().runOnUiThread(() -> {
                    try {
                        Identity.getAuthorizationClient(getActivity()).authorize(InventoryDriveAuthorization.request())
                            .addOnSuccessListener(result -> {
                                try {
                                    if (result.hasResolution()) {
                                        PendingIntent pending = result.getPendingIntent();
                                        if (pending == null) { fail(call, "drive_consent_unavailable"); return; }
                                        Intent intent = new Intent(getActivity(), DriveConsentActivity.class);
                                        intent.putExtra("pending", pending);
                                        startActivityForResult(call, intent, "driveConsentResult");
                                    } else verifyDrive(call, result);
                                } catch (Exception e) { fail(call, "drive_consent_unavailable"); }
                            }).addOnFailureListener(e -> fail(call, "drive_consent_unavailable"));
                    } catch (Exception e) { fail(call, "drive_consent_unavailable"); }
                });
            } catch (Exception e) { fail(call, "drive_identity_required"); }
        });
    }
    @ActivityCallback private void driveConsentResult(PluginCall call, ActivityResult result) {
        if (call == null) { busy.set(false); return; }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            fail(call, "drive_consent_cancelled"); return;
        }
        try { verifyDrive(call, Identity.getAuthorizationClient(getActivity())
            .getAuthorizationResultFromIntent(result.getData())); }
        catch (Exception e) { fail(call, "drive_consent_unavailable"); }
    }
    private void verifyDrive(PluginCall call, AuthorizationResult result) {
        runNetwork(call, () -> {
            try {
                if (!auth.status().verified || ownerSubject == null) throw new Exception("drive_identity_required");
                InventoryDriveAuthorization.verify(result, ownerSubject);
                InventoryAuthTransport.State verified = auth.status();
                if (!verified.verified) throw new Exception("drive_identity_required");
                driveVerified = true;
                finish(call, state(verified));
            } catch (Exception e) { driveVerified = false; fail(call, "drive_verification_failed"); }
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
                JSObject r = new JSObject(); r.put("top", Math.min(160, dp)); call.resolve(r);
            } catch (Exception e) { call.reject("Insets indisponíveis", "insets_unavailable"); }
        });
    }
}
