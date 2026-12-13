package br.com.meuinventario.dev;

import android.content.Context;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.charset.CodingErrorAction;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import org.json.JSONArray;
import org.json.JSONObject;

// Native local storage, independent of Google login and network.
// Preserve the entire schemaVersion:1 document, including unknown fields.
// No automatic import, replacement, empty initialization or destructive upgrade.
final class InventoryLocalStore extends SQLiteOpenHelper implements AutoCloseable {
    static final String DB_NAME="inventory-v08-trial.sqlite";
    static final int MAX_BYTES=32*1024*1024;
    static final int CHUNK=128*1024;
    private static final HashSet<String> STATUS=new HashSet<>(Arrays.asList(
        "Estoque","Em uso","Para doação","Para descarte","Finalizado","Doado","Descartado"));
    InventoryLocalStore(Context context){this(context,DB_NAME);}
    // Only native code may choose a diagnostic database name.
    InventoryLocalStore(Context context,String name){
        super(context.getApplicationContext(),name,null,1,db->{
            // Do not use Android's default corruption handler, which may delete files.
            throw new android.database.sqlite.SQLiteDatabaseCorruptException("inventory_corrupt_review_required");
        });
        if(!DB_NAME.equals(name)&&!name.matches("inventory-v08-diagnostic-[a-f0-9-]{36}\\.sqlite"))
            throw new IllegalArgumentException("inventory_database_name_invalid");
    }
    @Override public void onConfigure(SQLiteDatabase db){
        super.onConfigure(db);
        db.setForeignKeyConstraintsEnabled(true);
    }
    @Override public void onCreate(SQLiteDatabase db){
        db.execSQL("CREATE TABLE inventory_meta (slot INTEGER PRIMARY KEY CHECK(slot=1), revision INTEGER NOT NULL CHECK(revision>=1), byte_count INTEGER NOT NULL CHECK(byte_count BETWEEN 1 AND 33554432), chunk_count INTEGER NOT NULL CHECK(chunk_count BETWEEN 1 AND 256), sha256 TEXT NOT NULL CHECK(length(sha256)=64), updated_at INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE inventory_chunks (slot INTEGER NOT NULL CHECK(slot=1), part INTEGER NOT NULL CHECK(part BETWEEN 0 AND 255), payload BLOB NOT NULL CHECK(length(payload) BETWEEN 1 AND 131072), PRIMARY KEY(slot,part), FOREIGN KEY(slot) REFERENCES inventory_meta(slot) ON DELETE CASCADE)");
    }
    @Override public void onUpgrade(SQLiteDatabase db,int oldVersion,int newVersion){
        throw new IllegalStateException("inventory_upgrade_requires_review");
    }
    @Override public void onDowngrade(SQLiteDatabase db,int oldVersion,int newVersion){
        throw new IllegalStateException("inventory_downgrade_requires_review");
    }
    static final class Snapshot {
        final long revision;
        final String raw, sha256;
        final int bytes, itemCount;
        Snapshot(long revision,String raw,String hash,int bytes,int itemCount){
            this.revision=revision;this.raw=raw;this.sha256=hash;this.bytes=bytes;this.itemCount=itemCount;
        }
    }
    private static boolean text(Object value){return value instanceof String&&!((String)value).trim().isEmpty();}
    private static boolean expiry(Object value){
        if(value==null||value==JSONObject.NULL||"".equals(value))return true;
        if(!(value instanceof String))return false;
        String s=(String)value;
        if(!s.matches("[0-9]{4}-(0[1-9]|1[0-2])(-[0-9]{2})?"))return false;
        if(s.length()==7)return true;
        int y=Integer.parseInt(s.substring(0,4)),m=Integer.parseInt(s.substring(5,7)),d=Integer.parseInt(s.substring(8));
        int[] days={31,(y%4==0&&(y%100!=0||y%400==0))?29:28,31,30,31,30,31,31,30,31,30,31};
        return d>=1&&d<=days[m-1];
    }
    static int validate(String raw) throws Exception{
        if(raw==null||raw.length()==0||raw.length()>MAX_BYTES)throw new IOException("inventory_size_invalid");
        org.json.JSONTokener tokenizer=new org.json.JSONTokener(raw);
        Object parsed=tokenizer.nextValue();
        if(!(parsed instanceof JSONObject)||tokenizer.nextClean()!=0)throw new IOException("inventory_structure_invalid");
        JSONObject document=(JSONObject)parsed;
        Object version=document.opt("schemaVersion");
        JSONArray items=document.optJSONArray("items");
        if(!(version instanceof Number)||((Number)version).doubleValue()!=1||items==null)throw new IOException("inventory_schema_invalid");
        HashSet<String> ids=new HashSet<>();
        for(int i=0;i<items.length();i++){
            JSONObject item=items.optJSONObject(i);
            if(item==null||!text(item.opt("id"))||!text(item.opt("productId"))||!text(item.opt("name")))
                throw new IOException("inventory_item_invalid");
            Object qty=item.opt("quantity");
            if(!(qty instanceof Number))throw new IOException("inventory_quantity_invalid");
            double n=((Number)qty).doubleValue();
            if(!Double.isFinite(n)||n<1||n>9007199254740991d||Math.floor(n)!=n||
                !STATUS.contains(item.optString("status",""))||!expiry(item.opt("expiry"))||
                !ids.add(item.getString("id")))throw new IOException("inventory_item_invalid");
        }
        if((document.has("settings")&&document.optJSONObject("settings")==null)||
           (document.has("generalNotes")&&document.optJSONArray("generalNotes")==null)||
           (document.has("shopping")&&document.optJSONArray("shopping")==null))
            throw new IOException("inventory_structure_invalid");
        return items.length();
    }
    private static byte[] encode(String raw) throws Exception{
        ByteBuffer buffer=StandardCharsets.UTF_8.newEncoder()
            .onMalformedInput(CodingErrorAction.REPORT).onUnmappableCharacter(CodingErrorAction.REPORT)
            .encode(java.nio.CharBuffer.wrap(raw));
        if(buffer.remaining()<1||buffer.remaining()>MAX_BYTES)throw new IOException("inventory_size_invalid");
        byte[] bytes=new byte[buffer.remaining()];buffer.get(bytes);return bytes;
    }
    private static String hash(byte[] bytes) throws Exception{
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder out=new StringBuilder(64);
        for(byte b:digest)out.append(Character.forDigit((b>>>4)&15,16)).append(Character.forDigit(b&15,16));
        return out.toString();
    }
    private Snapshot readInTransaction(SQLiteDatabase db) throws Exception{
        long rev;int size,parts;String expected;
        try(Cursor c=db.rawQuery("SELECT revision,byte_count,chunk_count,sha256 FROM inventory_meta WHERE slot=1",null)){
            if(!c.moveToFirst()){
                try(Cursor orphans=db.rawQuery("SELECT COUNT(*) FROM inventory_chunks",null)){
                    if(!orphans.moveToFirst()||orphans.getLong(0)!=0)throw new IOException("inventory_integrity_failed");
                }
                return null;
            }
            rev=c.getLong(0);size=c.getInt(1);parts=c.getInt(2);expected=c.getString(3);
        }
        if(rev<1||size<1||size>MAX_BYTES||parts!=(size+CHUNK-1)/CHUNK||expected==null||!expected.matches("[a-f0-9]{64}"))
            throw new IOException("inventory_integrity_failed");
        ByteArrayOutputStream data=new ByteArrayOutputStream(size);
        try(Cursor c=db.rawQuery("SELECT part,payload FROM inventory_chunks WHERE slot=1 ORDER BY part",null)){
            int part=0;
            while(c.moveToNext()){
                byte[] bytes=c.getBlob(1);
                if(part>=parts||c.getInt(0)!=part||bytes==null||bytes.length!=Math.min(CHUNK,size-part*CHUNK))
                    throw new IOException("inventory_integrity_failed");
                data.write(bytes);part++;
            }
            if(part!=parts||data.size()!=size)throw new IOException("inventory_integrity_failed");
        }
        byte[] bytes=data.toByteArray();
        if(!hash(bytes).equals(expected))throw new IOException("inventory_integrity_failed");
        String raw=StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
            .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
        return new Snapshot(rev,raw,expected,size,validate(raw));
    }
    synchronized Snapshot read() throws Exception{
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{Snapshot s=readInTransaction(db);db.setTransactionSuccessful();return s;}
        finally{db.endTransaction();}
    }
    // expectedRevision=0 is an explicit initialization, not an overwrite.
    // Every other save must supply the revision and hash it actually read.
    synchronized Snapshot commit(String raw,long expectedRevision,String expectedHash) throws Exception{
        int items=validate(raw);byte[] bytes=encode(raw);String digest=hash(bytes);
        SQLiteDatabase db=getWritableDatabase();db.beginTransaction();
        try{
            Snapshot current=readInTransaction(db);
            if(current==null){
                if(expectedRevision!=0||expectedHash!=null)throw new IOException("inventory_conflict");
            }else{
                if(expectedRevision!=current.revision||!current.sha256.equals(expectedHash))
                    throw new IOException("inventory_conflict");
                if(current.raw.equals(raw)){db.setTransactionSuccessful();return current;}
            }
            if(expectedRevision<0||expectedRevision>=9007199254740991L)throw new IOException("inventory_revision_invalid");
            long revision=expectedRevision+1;
            int parts=(bytes.length+CHUNK-1)/CHUNK;
            if(current!=null&&db.delete("inventory_meta","slot=1",null)!=1)throw new IOException("inventory_write_unconfirmed");
            ContentValues meta=new ContentValues();meta.put("slot",1);meta.put("revision",revision);
            meta.put("byte_count",bytes.length);meta.put("chunk_count",parts);meta.put("sha256",digest);meta.put("updated_at",System.currentTimeMillis());
            db.insertOrThrow("inventory_meta",null,meta);
            for(int part=0;part<parts;part++){
                ContentValues row=new ContentValues();row.put("slot",1);row.put("part",part);
                row.put("payload",Arrays.copyOfRange(bytes,part*CHUNK,Math.min(bytes.length,(part+1)*CHUNK)));
                db.insertOrThrow("inventory_chunks",null,row);
            }
            Snapshot saved=readInTransaction(db);
            if(saved==null||saved.revision!=revision||!digest.equals(saved.sha256)||!raw.equals(saved.raw)||saved.itemCount!=items)
                throw new IOException("inventory_write_unconfirmed");
            db.setTransactionSuccessful();return saved;
        }finally{db.endTransaction();}
    }
}
