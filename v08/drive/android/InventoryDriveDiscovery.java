package br.com.meuinventario.dev;

import java.io.IOException;
import java.util.HashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

// Staged native port of v08/drive/discovery.mjs. Not connected to the current
// APK. The future transport must recheck the owner's subject and scope before
// each list and return only metadata from the fixed Drive files.list endpoint.
final class InventoryDriveDiscovery {
    private static final String MIME = "application/vnd.google-apps.folder";
    private static final String MARK = "meu-inventario-v08";
    private static final String[] ROLES = {"info", "sync", "images", "backups", "assistant"};
    private static final String[] LABELS = {"Informações", "Sincronização", "Imagens", "Backups", "Assistente"};
    interface ReadOnlyTransport {
        void checkOwner(String subject) throws Exception;
        JSONObject listFolders(String subject, String role, String parentId, String pageToken) throws Exception;
    }
    private final ReadOnlyTransport transport;
    InventoryDriveDiscovery(ReadOnlyTransport transport) { this.transport = transport; }
    private static boolean id(String value) { return value != null && value.matches("[A-Za-z0-9_-]{1,200}"); }
    static String query(String role, String parent) throws IOException {
        if ("root".equals(role)) { if (parent != null) throw new IOException("root_parent_invalid"); }
        else {
            boolean known = false;
            for (String r : ROLES) if (r.equals(role)) known = true;
            if (!known || !id(parent)) throw new IOException("folder_role_invalid");
        }
        return "trashed = false and mimeType = '" + MIME + "' and appProperties has { key='inventoryApp' and value='" + MARK + "' } and appProperties has { key='inventoryRole' and value='" + role + "' }" +
            (parent == null ? "" : " and '" + parent + "' in parents");
    }
    private static boolean valid(JSONObject file, String role, String parent) {
        if (file == null || !id(file.optString("id", "")) || !MIME.equals(file.optString("mimeType")) ||
                !Boolean.FALSE.equals(file.opt("trashed")) || !Boolean.TRUE.equals(file.opt("ownedByMe"))) return false;
        JSONObject props = file.optJSONObject("appProperties");
        if (props == null || !MARK.equals(props.optString("inventoryApp")) || !role.equals(props.optString("inventoryRole"))) return false;
        if (parent == null) return true;
        JSONArray parents = file.optJSONArray("parents");
        if (parents == null) return false;
        for (int i=0; i<parents.length(); i++) if (parent.equals(parents.optString(i))) return true;
        return false;
    }
    private static final class Match {
        String folderId;
        boolean conflict;
    }
    private Match find(String subject, String role, String parent) throws Exception {
        query(role, parent);
        Set<String> ids = new HashSet<>(), tokens = new HashSet<>();
        Match match = new Match();
        String page = null;
        for (int i=0;i<20;i++) {
            transport.checkOwner(subject);
            JSONObject result = transport.listFolders(subject, role, parent, page);
            transport.checkOwner(subject);
            if (result == null || result.optBoolean("incompleteSearch", false)) throw new IOException("drive_listing_unconfirmed");
            JSONArray files = result.optJSONArray("files");
            if (files == null || files.length()>100) throw new IOException("drive_listing_unconfirmed");
            for (int j=0;j<files.length();j++) {
                JSONObject file = files.optJSONObject(j);
                if (!valid(file,role,parent)) throw new IOException("drive_folder_invalid");
                String current = file.getString("id");
                if (!ids.add(current)) throw new IOException("drive_listing_conflict");
                if (match.folderId == null) match.folderId = current;
                else match.conflict = true;
            }
            if (match.conflict) return match;
            Object next = result.opt("nextPageToken");
            if (next == null || next == JSONObject.NULL || "".equals(next)) return match;
            if (!(next instanceof String) || ((String)next).length()>4096 || !tokens.add((String)next)) throw new IOException("drive_page_unconfirmed");
            page = (String)next;
        }
        throw new IOException("drive_listing_limit");
    }
    JSONObject discover(String subject) throws Exception {
        if (subject == null || !subject.matches("[0-9]{1,255}")) throw new IOException("drive_identity_required");
        Match root = find(subject,"root",null);
        JSONObject result = new JSONObject().put("created",false);
        if (root.conflict) return result.put("status","root_conflict");
        if (root.folderId == null) return result.put("status","not_found").put("creationRequired",true);
        JSONObject folders = new JSONObject();
        Set<String> seen = new HashSet<>();
        seen.add(root.folderId);
        boolean complete = true;
        for (int i=0;i<ROLES.length;i++) {
            Match child = find(subject,ROLES[i],root.folderId);
            if (child.conflict || (child.folderId != null && !seen.add(child.folderId))) return result.put("status","child_conflict").put("role",ROLES[i]);
            if (child.folderId == null) complete = false;
            folders.put(ROLES[i],new JSONObject().put("label",LABELS[i]).put("id",child.folderId == null ? JSONObject.NULL : child.folderId));
        }
        transport.checkOwner(subject);
        return result.put("status",complete?"found":"incomplete").put("rootId",root.folderId).put("folders",folders);
    }
}
