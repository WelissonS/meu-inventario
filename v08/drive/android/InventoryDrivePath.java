package br.com.meuinventario.dev;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedList;
import java.util.List;
import java.util.Set;

// Pure metadata traversal. No writes, token access or permission requests.
final class InventoryDrivePath {
    private static final String MIME = "application/vnd.google-apps.folder";
    static final class Folder {
        final String id, name, mime;
        final boolean active, owned;
        final List<String> parents;
        Folder(String id, String name, String mime, boolean active, boolean owned, List<String> parents) {
            this.id=id; this.name=name; this.mime=mime; this.active=active; this.owned=owned; this.parents=parents;
        }
    }
    interface Reader {
        void checkOwner() throws Exception;
        Folder get(String id) throws Exception;
    }
    static final class Path {
        final List<String> names;
        final boolean complete;
        Path(List<String> names, boolean complete) {
            this.names=Collections.unmodifiableList(new ArrayList<>(names)); this.complete=complete;
        }
    }
    private static boolean validId(String id) { return id!=null && id.matches("[A-Za-z0-9_-]{1,200}"); }
    private static boolean valid(Folder f) {
        return f!=null && validId(f.id) && MIME.equals(f.mime) && f.active && f.owned &&
            f.name!=null && !f.name.trim().isEmpty() && f.name.length()<=250;
    }
    static Path resolve(Folder selected, Reader reader) throws Exception {
        reader.checkOwner();
        LinkedList<String> names=new LinkedList<>();
        if(!valid(selected)) throw new IOException("drive_path_folder_invalid");
        names.add(selected.name);
        // The alias may be inaccessible with drive.file. Do not let that discard
        // accessible ancestors, and never claim "Meu Drive" without proof.
        String rootId=null;
        try {
            Folder root=reader.get("root");
            if(valid(root)) rootId=root.id;
        } catch(Exception ignored) { /* metadata unavailable, not a grant */ }
        reader.checkOwner();
        if(selected.id.equals(rootId)) {
            reader.checkOwner();
            return new Path(Collections.singletonList("Meu Drive"),true);
        }
        Set<String> visited=new HashSet<>();
        visited.add(selected.id);
        Folder current=selected;
        boolean complete=false;
        for(int depth=0;depth<6;depth++) {
            if(current.parents==null || current.parents.size()!=1) break;
            String parent=current.parents.get(0);
            if(!validId(parent) || !visited.add(parent)) break;
            if(parent.equals(rootId)) {complete=true;break;}
            Folder next;
            try {next=reader.get(parent);} catch(Exception ignored) {break;}
            if(!valid(next) || !parent.equals(next.id)) break;
            names.addFirst(next.name);
            current=next;
        }
        // If the owner/session changed, do not return metadata from the prior account.
        reader.checkOwner();
        if(complete) names.addFirst("Meu Drive");
        return new Path(names,complete);
    }
}
