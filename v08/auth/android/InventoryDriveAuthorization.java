package br.com.meuinventario.dev;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.common.api.Scope;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

// Read-only first connection. Tokens stay in native code and are discarded after
// the probe; no Drive writes, offline grant, or arbitrary WebView URL bridge.
final class InventoryDriveAuthorization {
    static final String DRIVE = "https://www.googleapis.com/auth/drive.file";
    static final String EMAIL = "https://www.googleapis.com/auth/userinfo.email";
    static final String PROFILE = "https://www.googleapis.com/auth/userinfo.profile";
    private static final Set<String> ALLOWED = new HashSet<>(Arrays.asList(
        DRIVE, EMAIL, PROFILE, "openid", "email", "profile"));
    static AuthorizationRequest request() { return request(null); }
    static AuthorizationRequest request(android.accounts.Account account) {
        AuthorizationRequest.Builder builder = AuthorizationRequest.builder()
            .setRequestedScopes(Arrays.asList(new Scope(DRIVE), new Scope("openid"),
                new Scope(EMAIL), new Scope(PROFILE)))
            .setOptOutIncludingGrantedScopes(true);
        if (account != null) builder.setAccount(account);
        return builder.build();
    }
    // Only call after successful server verification of this EXACT ID token.
    static String verifiedSubject(String jwt) throws Exception {
        if (jwt == null || jwt.length() > 16384) throw new IOException("identity_invalid");
        String[] parts = jwt.split("\\.", -1);
        if (parts.length != 3) throw new IOException("identity_invalid");
        byte[] bytes = android.util.Base64.decode(parts[1],
            android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING);
        String sub = new JSONObject(new String(bytes, StandardCharsets.UTF_8)).optString("sub", "");
        if (!sub.matches("[0-9]{1,255}")) throw new IOException("identity_invalid");
        return sub;
    }
    static String verify(AuthorizationResult result, String expectedSubject) throws Exception {
        if (result == null || result.hasResolution() || expectedSubject == null ||
            !expectedSubject.matches("[0-9]{1,255}")) throw new IOException("drive_identity_required");
        List<String> scopes = result.getGrantedScopes();
        if (scopes == null || !scopes.contains(DRIVE) || !ALLOWED.containsAll(scopes))
            throw new IOException("drive_scope_invalid");
        String token = result.getAccessToken();
        if (token == null || token.isEmpty() || token.length() > 8192 ||
            !token.matches("[!-~]+")) throw new IOException("drive_token_invalid");
        JSONObject user = get("https://openidconnect.googleapis.com/v1/userinfo", token);
        if (!expectedSubject.equals(user.optString("sub", "")))
            throw new IOException("drive_account_mismatch");
        // Read only the metadata of at most one app-created folder; no user file
        // names/content returned to JS. This also checks Drive API availability.
        String query = "trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='inventoryApp' and value='meu-inventario-v08' }";
        String endpoint = "https://www.googleapis.com/drive/v3/files?spaces=drive&corpora=user&pageSize=1&fields=files%28id%29%2CincompleteSearch&q="
            + java.net.URLEncoder.encode(query, "UTF-8");
        JSONObject drive = get(endpoint, token);
        if (drive.optJSONArray("files") == null || drive.optBoolean("incompleteSearch", false))
            throw new IOException("drive_probe_invalid");
        String email=user.optString("email","");
        if (!Boolean.TRUE.equals(user.opt("email_verified")) || email.length()>320 || !email.matches("[^\\s@]+@[^\\s@]+")) throw new IOException("drive_account_invalid");
        return email;
    }
    private static JSONObject get(String endpoint, String token) throws Exception {
        HttpsURLConnection c = (HttpsURLConnection)new URL(endpoint).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setRequestMethod("GET");
            c.setRequestProperty("Authorization", "Bearer " + token);
            c.setRequestProperty("Accept", "application/json");
            if (c.getResponseCode() != 200) throw new IOException("drive_connection_unconfirmed");
            String type = c.getContentType();
            if (type == null || !type.toLowerCase(java.util.Locale.ROOT).startsWith("application/json"))
                throw new IOException("drive_response_invalid");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (InputStream in = c.getInputStream()) {
                byte[] b = new byte[2048]; int n;
                while ((n = in.read(b)) != -1) {
                    if (out.size() + n > 32768) throw new IOException("drive_response_invalid");
                    out.write(b, 0, n);
                }
            }
            return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        } finally { c.disconnect(); }
    }
}
