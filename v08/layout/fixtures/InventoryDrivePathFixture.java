package br.com.meuinventario.dev;
import java.util.*;
import java.io.IOException;
public class InventoryDrivePathFixture {
 static final String MIME="application/vnd.google-apps.folder";
 static InventoryDrivePath.Folder f(String id,String name,String... parents){return new InventoryDrivePath.Folder(id,name,MIME,true,true,Arrays.asList(parents));}
 static class Reader implements InventoryDrivePath.Reader{
  Map<String,InventoryDrivePath.Folder> folders=new HashMap<>();
  boolean revoked=false,revokeDuringRead=false;int reads=0;
  public void checkOwner() throws Exception{if(revoked)throw new IOException("owner changed");}
  public InventoryDrivePath.Folder get(String id)throws Exception{
   reads++;if(revokeDuringRead&&!"root".equals(id))revoked=true;
   if(!folders.containsKey(id))throw new IOException("unavailable");
   return folders.get(id);
  }
 }
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 static void expect(InventoryDrivePath.Path p,boolean complete,String... names){check(p.complete==complete);check(p.names.equals(Arrays.asList(names)));}
 public static void main(String[] args)throws Exception{
  var selected=f("inv","Inventário","parent");
  var r=new Reader();r.folders.put("parent",f("parent","Projetos","actualRoot"));r.folders.put("root",f("actualRoot","root"));
  expect(InventoryDrivePath.resolve(selected,r),true,"Meu Drive","Projetos","Inventário");
  expect(InventoryDrivePath.resolve(f("actualRoot","root"),r),true,"Meu Drive");
  r.folders.remove("root");expect(InventoryDrivePath.resolve(selected,r),false,"Projetos","Inventário");
  r.folders.put("actualRoot",f("actualRoot","Raiz não confirmada"));expect(InventoryDrivePath.resolve(selected,r),false,"Raiz não confirmada","Projetos","Inventário");
  r.folders.put("parent",f("parent","Projetos","inv"));expect(InventoryDrivePath.resolve(selected,r),false,"Projetos","Inventário");
  r.folders.put("parent",f("wrong","Errado"));expect(InventoryDrivePath.resolve(selected,r),false,"Inventário");
  r.folders.put("parent",new InventoryDrivePath.Folder("parent","Privado",MIME,true,false,List.of()));expect(InventoryDrivePath.resolve(selected,r),false,"Inventário");
  r.folders.put("parent",new InventoryDrivePath.Folder("parent","Excluído",MIME,false,true,List.of()));expect(InventoryDrivePath.resolve(selected,r),false,"Inventário");
  r.folders.put("parent",f("parent","Projetos","a","b"));expect(InventoryDrivePath.resolve(selected,r),false,"Projetos","Inventário");
  r.folders.clear();for(int i=0;i<10;i++)r.folders.put("p"+i,f("p"+i,"P"+i,"p"+(i+1)));r.reads=0;
  expect(InventoryDrivePath.resolve(f("inv","Inventário","p0"),r),false,"P5","P4","P3","P2","P1","P0","Inventário");check(r.reads==7);
  r.revokeDuringRead=true;boolean rejected=false;try{InventoryDrivePath.resolve(f("inv","Inventário","p0"),r);}catch(IOException e){rejected=true;}check(rejected);
 }
}
