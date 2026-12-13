package br.com.meuinventario.dev;

import android.os.CancellationSignal;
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
        r.put("driveAuthorized", false);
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
                                    JSObject r = state(auth.exchange(challenge, jwt));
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
                JSObject r = new JSObject();
                r.put("loggedOut", true);
                r.put("identityVerified", false);
                r.put("driveAuthorized", false);
                finish(call, r);
            } catch (Exception e) { fail(call, "logout_unconfirmed"); }
        });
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
