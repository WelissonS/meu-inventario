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
    private boolean busy = false;
    private String clientId() {
        int res = getContext().getResources().getIdentifier("inventory_google_web_client_id", "string", getContext().getPackageName());
        return res == 0 ? "" : getContext().getString(res);
    }
    private boolean configured() { return clientId().matches("[0-9]+-[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com"); }
    @PluginMethod public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("configured", configured());
        r.put("identityVerified", false);
        r.put("driveAuthorized", false);
        call.resolve(r);
    }
    // This first native trial only requests a credential. It does not establish a
    // trusted identity, bind an inventory, expose a JWT to the WebView or access Drive.
    @PluginMethod public void signIn(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!configured()) { call.reject("Configuração Google pendente", "google_not_configured"); return; }
            if (busy) { call.reject("Operação em andamento", "busy"); return; }
            busy = true;
            try {
                GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId()).build();
                GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
                CredentialManager.create(getActivity()).getCredentialAsync(getActivity(), request, new CancellationSignal(),
                    ContextCompat.getMainExecutor(getActivity()), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            busy = false;
                            try {
                                Credential c = response.getCredential();
                                if (!(c instanceof CustomCredential) || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) {
                                    call.reject("Credencial inesperada", "credential_invalid"); return;
                                }
                                GoogleIdTokenCredential google = GoogleIdTokenCredential.createFrom(c.getData());
                                if (google.getIdToken().isEmpty()) { call.reject("Credencial vazia", "credential_invalid"); return; }
                                // Discard the token. A future verified server exchange must use a nonce
                                // and validate signature, issuer, audience, expiration and subject.
                                JSObject r = new JSObject();
                                r.put("credentialReceived", true);
                                r.put("identityVerified", false);
                                r.put("driveAuthorized", false);
                                call.resolve(r);
                            } catch (Exception e) { call.reject("Credencial não reconhecida", "credential_invalid"); }
                        }
                        @Override public void onError(GetCredentialException error) {
                            busy = false;
                            call.reject("Seleção não concluída", "google_credential_unavailable");
                        }
                    });
            } catch (Exception e) { busy = false; call.reject("Login indisponível", "google_credential_unavailable"); }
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
