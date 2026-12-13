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
        if (sessionToken == null || expiresAt <= System.currentTimeMillis()) {
            sessionToken = null; expiresAt = 0;
            return new State(false, false, 0);
        }
        JSONObject r;
        try { r = request("status", "GET", null, sessionToken); }
        catch (IOException e) {
            if ("credential_rejected".equals(e.getMessage())) { sessionToken = null; expiresAt = 0; }
            throw e;
        }
        if (!Boolean.TRUE.equals(r.opt("identityVerified")) || r.optLong("expiresAt", 0) != expiresAt)
            throw new IOException("auth_response_invalid");
        return new State(true, false, expiresAt);
    }

    synchronized void logout() throws Exception {
        if (sessionToken == null) return;
        if (expiresAt <= System.currentTimeMillis()) { sessionToken = null; expiresAt = 0; return; }
        // Keep the credential privately in memory on network failure so revocation can retry.
        JSONObject r = request("logout", "POST", null, sessionToken);
        if (!Boolean.TRUE.equals(r.opt("loggedOut"))) throw new IOException("auth_response_invalid");
        sessionToken = null; expiresAt = 0;
    }
}
