package br.com.meuinventario.dev;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;
import java.util.List;
import java.io.IOException;
import org.json.JSONObject;
import org.json.JSONArray;

// Native-only root-folder binding. No arbitrary URL, Drive token or file ID
// accepted from the WebView. An explicitly picked folder is required to bind.
// The marker is private appProperties metadata, not a rename or a move.
final class InventoryDriveRoot {
    static final String MIME = "application/vnd.google-apps.folder";
    static final String MARK = "meu-inventario-v08";
    static final String FIELDS = "id,name,mimeType,trashed,ownedByMe,parents,appProperties,capabilities(canAddChildren,canEdit)";
    interface Transport {
        void checkOwner(String subject) throws Exception;
        JSONObject getFolder(String subject, String folderId) throws Exception;
        JSONObject discover(String subject) throws Exception;
        JSONObject markRoot(String subject, String folderId, JSONObject properties) throws Exception;
    }
    private final Transport transport;
    InventoryDriveRoot(Transport transport) { this.transport = transport; }
    static AuthorizationRequest pickerRequest(android.accounts.Account account) {
        if (account == null) throw new IllegalArgumentException("drive_identity_required");
        return AuthorizationRequest.builder()
            .setAccount(account)
            .setRequestedScopes(Collections.singletonList(new Scope(InventoryDriveAuthorization.DRIVE)))
            .setOptOutIncludingGrantedScopes(true)
            .setPrompt(AuthorizationRequest.Prompt.CONSENT)
            .addResourceParameter(AuthorizationRequest.ResourceParameter.PICKER_OAUTH_TRIGGER, "true")
            .addResourceParameter(AuthorizationRequest.ResourceParameter.PICKER_ALLOW_FOLDER_SELECTION, "true")
            .addResourceParameter(AuthorizationRequest.ResourceParameter.PICKER_ALLOW_MULTIPLE, "false")
            .addResourceParameter(AuthorizationRequest.ResourceParameter.PICKER_MIMETYPES, MIME)
            .build();
    }
    static boolean validId(String s) { return s != null && s.matches("[A-Za-z0-9_-]{1,200}"); }
    static String selectedId(AuthorizationResult result) throws IOException {
        if (result == null || result.hasResolution()) throw new IOException("drive_selection_unconfirmed");
        List<String> scopes = result.getGrantedScopes();
        if (scopes == null || scopes.size() != 1 || !scopes.contains(InventoryDriveAuthorization.DRIVE))
            throw new IOException("drive_scope_invalid");
        android.os.Bundle params = result.getTokenResponseParams();
        String id = params == null ? null : params.getString("picked_file_ids");
        if (!validId(id)) throw new IOException("drive_single_folder_required");
        return id;
    }
    private static JSONObject validateFolder(JSONObject folder, String id) throws Exception {
        if (folder == null || !validId(id) || !id.equals(folder.optString("id")) ||
            !MIME.equals(folder.optString("mimeType")) || !Boolean.FALSE.equals(folder.opt("trashed")) ||
            !Boolean.TRUE.equals(folder.opt("ownedByMe"))) throw new IOException("drive_folder_invalid");
        JSONObject capabilities = folder.optJSONObject("capabilities");
        if (capabilities == null || !Boolean.TRUE.equals(capabilities.opt("canAddChildren")) ||
            !Boolean.TRUE.equals(capabilities.opt("canEdit"))) throw new IOException("drive_folder_not_writable");
        JSONObject props = folder.optJSONObject("appProperties");
        if (props == null) props = new JSONObject();
        boolean marked = props.has("inventoryApp") || props.has("inventoryRole");
        if (marked && (!MARK.equals(props.optString("inventoryApp")) || !"root".equals(props.optString("inventoryRole"))))
            throw new IOException("drive_folder_already_assigned");
        return props;
    }
    // Inspect without making any changes. The bridge may display the folder name,
    // but the chosen ID stays in native state until the user confirms.
    JSONObject inspect(String subject, String pickedId) throws Exception {
        if (!validId(pickedId)) throw new IOException("drive_selection_invalid");
        transport.checkOwner(subject);
        JSONObject folder = transport.getFolder(subject, pickedId);
        validateFolder(folder, pickedId);
        transport.checkOwner(subject);
        return new JSONObject().put("name", folder.getString("name")).put("confirmationRequired",true);
    }
    JSONObject bind(String subject, String pickedId, boolean confirmed) throws Exception {
        if (!confirmed || !validId(pickedId)) throw new IOException("drive_confirmation_required");
        transport.checkOwner(subject);
        JSONObject before = transport.discover(subject);
        String status = before.optString("status");
        if ("root_conflict".equals(status) || "child_conflict".equals(status))
            throw new IOException("drive_root_conflict");
        if (!"not_found".equals(status) && !"found".equals(status) && !"incomplete".equals(status))
            throw new IOException("drive_discovery_unconfirmed");
        String existing = before.optString("rootId", "");
        if (!existing.isEmpty() && !pickedId.equals(existing))
            throw new IOException("drive_root_change_requires_review");
        JSONObject folder = transport.getFolder(subject, pickedId);
        JSONObject props = validateFolder(folder, pickedId);
        if (!MARK.equals(props.optString("inventoryApp")) || !"root".equals(props.optString("inventoryRole"))) {
            transport.checkOwner(subject);
            // Send only the two private keys, preserving unrelated metadata.
            transport.markRoot(subject, pickedId, new JSONObject().put("inventoryApp", MARK).put("inventoryRole","root"));
        }
        transport.checkOwner(subject);
        JSONObject verified = transport.getFolder(subject, pickedId);
        JSONObject confirmedProps = validateFolder(verified, pickedId);
        if (!MARK.equals(confirmedProps.optString("inventoryApp")) || !"root".equals(confirmedProps.optString("inventoryRole")))
            throw new IOException("drive_binding_unconfirmed");
        JSONObject after = transport.discover(subject);
        if (!pickedId.equals(after.optString("rootId")) ||
            !("found".equals(after.optString("status")) || "incomplete".equals(after.optString("status"))))
            throw new IOException("drive_binding_discovery_unconfirmed");
        transport.checkOwner(subject);
        return withPath(subject,new JSONObject().put("bound",true).put("name",verified.getString("name")).put("foldersReady","found".equals(after.optString("status"))),verified);
    }
    // Best-effort metadata only, under the already granted drive.file scope.
    // Never infer ancestor names or request broader access for display.
    private JSONObject withPath(String subject, JSONObject bound, JSONObject folder) {
        java.util.LinkedList<String> names = new java.util.LinkedList<>();
        boolean complete = false;
        try {
            names.add(folder.getString("name"));
            JSONObject driveRoot = transport.getFolder(subject,"root");
            String rootId = driveRoot.getString("id");
            if (!validId(rootId) || !MIME.equals(driveRoot.optString("mimeType")) ||
                !Boolean.FALSE.equals(driveRoot.opt("trashed")) ||
                !Boolean.TRUE.equals(driveRoot.opt("ownedByMe"))) throw new IOException("drive_path_unconfirmed");
            java.util.Set<String> visited = new java.util.HashSet<>();
            visited.add(folder.getString("id"));
            JSONObject current = folder;
            for (int depth=0; depth<6; depth++) {
                JSONArray parents=current.optJSONArray("parents");
                if (parents==null || parents.length()!=1) break;
                String parent=parents.optString(0);
                if (!validId(parent) || !visited.add(parent)) break;
                if (rootId.equals(parent)) { complete=true; break; }
                JSONObject next=transport.getFolder(subject,parent);
                if (!parent.equals(next.optString("id")) || !MIME.equals(next.optString("mimeType")) ||
                    !Boolean.FALSE.equals(next.opt("trashed")) || !Boolean.TRUE.equals(next.opt("ownedByMe"))) break;
                String name=next.getString("name");
                if (name.isEmpty() || name.length()>250) break;
                names.addFirst(name);
                current=next;
            }
            transport.checkOwner(subject);
        } catch(Exception ignored) { complete=false; }
        try {
            if (complete) names.addFirst("Meu Drive");
            if (!names.isEmpty()) bound.put("pathNames",new JSONArray(names)).put("pathComplete",complete);
        } catch(Exception ignored) {}
        return bound;
    }
    JSONObject restore(String subject) throws Exception {
        transport.checkOwner(subject);
        JSONObject found = transport.discover(subject);
        String status = found.optString("status");
        if ("not_found".equals(status)) return new JSONObject().put("bound",false).put("selectionRequired",true);
        if (!"found".equals(status) && !"incomplete".equals(status)) throw new IOException("drive_root_conflict");
        String id = found.getString("rootId");
        JSONObject folder = transport.getFolder(subject,id);
        JSONObject props = validateFolder(folder,id);
        if (!MARK.equals(props.optString("inventoryApp")) || !"root".equals(props.optString("inventoryRole")))
            throw new IOException("drive_binding_unconfirmed");
        transport.checkOwner(subject);
        return withPath(subject,new JSONObject().put("bound",true).put("name",folder.getString("name")).put("foldersReady","found".equals(status)),folder);
    }
}
