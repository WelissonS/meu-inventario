package br.com.meuinventario.dev;

import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.text.InputType;
import android.widget.EditText;
import androidx.core.content.FileProvider;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name="InventoryUpdate")
public class InventoryUpdatePlugin extends Plugin {
    private final java.util.concurrent.ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean();
    private InventoryUpdateCredential credentials;
    private InventoryUpdateTransport.Candidate candidate;
    private volatile long downloaded,total;
    private volatile boolean ready;
    @Override public void load(){credentials=new InventoryUpdateCredential(getContext());}
    private boolean begin(PluginCall call){
        if(!busy.compareAndSet(false,true)){call.reject("Operação em andamento","busy");return false;}
        return true;
    }
    private void finish(PluginCall call,JSObject out){busy.set(false);call.resolve(out);}
    private void fail(PluginCall call,String code){busy.set(false);call.reject("Atualização não concluída. Inventário preservado.",code);}
    private void run(PluginCall call,Runnable job){try{worker.execute(job);}catch(Exception e){fail(call,"update_unavailable");}}
    @PluginMethod public void configure(PluginCall call){
        if(!begin(call))return;
        getActivity().runOnUiThread(()->{
            try{
                EditText input=new EditText(getActivity());
                input.setSingleLine(true);input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD);
                new AlertDialog.Builder(getActivity()).setTitle("Canal privado de atualizações")
                    .setMessage("Informe a credencial GitHub de leitura, restrita ao repositório de atualizações. Não use uma credencial de publicação.")
                    .setView(input).setNegativeButton("Cancelar",(d,w)->fail(call,"cancelled"))
                    .setOnCancelListener(d->fail(call,"cancelled"))
                    .setPositiveButton("Salvar",(d,w)->{
                        String token=input.getText().toString().trim();input.setText("");
                        run(call,()->{
                            try{
                                credentials.write(token);candidate=null;ready=false;
                                JSObject out=new JSObject();out.put("ok",true);finish(call,out);
                            }catch(Exception e){fail(call,"update_configuration_invalid");}
                        });
                    }).show();
            }catch(Exception e){fail(call,"update_configuration_unavailable");}
        });
    }
    @PluginMethod public void forget(PluginCall call){
        if(!begin(call))return;
        run(call,()->{try{credentials.clear();candidate=null;ready=false;InventoryUpdateVerifier.stagingFile(getContext()).delete();
            JSObject out=new JSObject();out.put("ok",true);finish(call,out);}catch(Exception e){fail(call,"update_configuration_unavailable");}});
    }
    @PluginMethod public void check(PluginCall call){
        if(!begin(call))return;
        run(call,()->{
            try{
                String token=credentials.read();
                JSObject out=new JSObject();out.put("ok",true);
                if(token==null){out.put("action","unconfigured");finish(call,out);return;}
                InventoryUpdateTransport.Candidate next=new InventoryUpdateTransport(token).latest();
                android.content.pm.PackageInfo info=getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),0);
                long installed=Build.VERSION.SDK_INT>=28?info.getLongVersionCode():info.versionCode;
                if(next.version<=installed){
                    candidate=null;ready=false;InventoryUpdateVerifier.stagingFile(getContext()).delete();
                    out.put("action","current");finish(call,out);return;
                }
                candidate=next;ready=false;
                try{InventoryUpdateVerifier.verify(getContext(),next.version,next.bytes,next.hash);ready=true;}catch(Exception ignored){}
                out.put("action",ready?"ready":"offer");out.put("versionName",next.name);
                out.put("versionCode",next.version);out.put("bytes",next.bytes);out.put("notes",next.notes);
                finish(call,out);
            }catch(Exception e){fail(call,"update_check_unconfirmed");}
        });
    }
    @PluginMethod public void download(PluginCall call){
        if(!begin(call))return;
        run(call,()->{
            try{
                InventoryUpdateTransport.Candidate next=candidate;
                if(next==null)throw new IllegalStateException();
                ready=false;downloaded=0;total=next.bytes;
                new InventoryUpdateTransport(credentials.read()).download(getContext(),next,(n,t)->{downloaded=n;total=t;});
                ready=true;JSObject out=new JSObject();out.put("ok",true);out.put("ready",true);finish(call,out);
            }catch(Exception e){fail(call,"update_download_unconfirmed");}
        });
    }
    @PluginMethod public void progress(PluginCall call){
        JSObject out=new JSObject();out.put("bytes",downloaded);out.put("total",total);out.put("ready",ready);call.resolve(out);
    }
    @PluginMethod public void install(PluginCall call){
        if(!begin(call))return;
        run(call,()->{
            try{
                InventoryUpdateTransport.Candidate next=candidate;
                if(!ready||next==null)throw new IllegalStateException();
                InventoryUpdateVerifier.verify(getContext(),next.version,next.bytes,next.hash);
                getActivity().runOnUiThread(()->{
                    try{
                        JSObject out=new JSObject();out.put("ok",true);
                        if(Build.VERSION.SDK_INT>=26&&!getContext().getPackageManager().canRequestPackageInstalls()){
                            Intent permission=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getContext().getPackageName()));
                            getActivity().startActivity(permission);out.put("action","permission_required");finish(call,out);return;
                        }
                        Uri uri=FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".inventoryupdate",
                            InventoryUpdateVerifier.stagingFile(getContext()));
                        Intent intent=new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri,"application/vnd.android.package-archive");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        getActivity().startActivity(intent);out.put("action","installer_opened");finish(call,out);
                    }catch(Exception e){fail(call,"update_installer_unavailable");}
                });
            }catch(Exception e){fail(call,"update_install_unconfirmed");}
        });
    }
}
