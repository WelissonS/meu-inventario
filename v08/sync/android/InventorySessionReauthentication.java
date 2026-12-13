package br.com.meuinventario.dev;

import android.app.Activity;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CustomCredential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import java.util.concurrent.atomic.AtomicBoolean;

// Staged native reauthentication helper. It must be invoked only after the
// caller has checked expired-session provenance, the pinned checkpoint owner,
// foreground/idle state and explicit consent for possible Google UI.
// No session is granted here: the Worker must verify the fresh nonce/JWT.
final class InventorySessionReauthentication {
    interface Result {
        void credential(String jwt,String email);
        void unavailable();
    }
    static void request(Activity activity,String clientId,String nonce,String expectedSubject,String expectedEmail,Result result){
        if(activity==null||activity.isFinishing()||activity.isDestroyed()||!activity.hasWindowFocus()||
            clientId==null||!clientId.matches("[0-9]+-[A-Za-z0-9_-]+\\.apps\\.googleusercontent\\.com")||
            nonce==null||!nonce.matches("[A-Za-z0-9_-]{43}")||
            expectedSubject==null||!expectedSubject.matches("[0-9]{1,255}")||
            expectedEmail==null||expectedEmail.length()>320||!expectedEmail.matches("[^\\s@]+@[^\\s@]+")){
            result.unavailable();return;
        }
        Handler handler=new Handler(Looper.getMainLooper());
        AtomicBoolean finished=new AtomicBoolean(false);
        CancellationSignal signal=new CancellationSignal();
        Runnable timeout=()->{if(finished.compareAndSet(false,true)){signal.cancel();result.unavailable();}};
        handler.postDelayed(timeout,20000L);
        try{
            GetGoogleIdOption option=new GetGoogleIdOption.Builder()
                .setServerClientId(clientId).setNonce(nonce)
                .setFilterByAuthorizedAccounts(true).setAutoSelectEnabled(true).build();
            GetCredentialRequest request=new GetCredentialRequest.Builder()
                .addCredentialOption(option).setPreferImmediatelyAvailableCredentials(true).build();
            CredentialManager.create(activity).getCredentialAsync(activity,request,signal,
                ContextCompat.getMainExecutor(activity),new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>(){
                    @Override public void onResult(GetCredentialResponse response){
                        if(!finished.compareAndSet(false,true))return;
                        handler.removeCallbacks(timeout);
                        String jwt,email;
                        try{
                            Credential credential=response.getCredential();
                            if(!(credential instanceof CustomCredential)||!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType()))
                                throw new IllegalStateException();
                            GoogleIdTokenCredential google=GoogleIdTokenCredential.createFrom(credential.getData());
                            jwt=google.getIdToken();email=google.getId();
                            // This is only an untrusted early mismatch check.
                            // The server must independently verify the signed JWT.
                            if(jwt==null||jwt.length()>16384||!jwt.matches("[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+")||
                                !expectedEmail.equalsIgnoreCase(email)||!expectedSubject.equals(InventoryDriveAuthorization.verifiedSubject(jwt)))
                                throw new IllegalStateException();
                        }catch(Exception invalid){result.unavailable();return;}
                        result.credential(jwt,email);
                    }
                    @Override public void onError(GetCredentialException error){
                        if(finished.compareAndSet(false,true)){handler.removeCallbacks(timeout);result.unavailable();}
                    }
                });
        }catch(Exception unavailable){
            if(finished.compareAndSet(false,true)){handler.removeCallbacks(timeout);signal.cancel();result.unavailable();}
        }
    }
}
