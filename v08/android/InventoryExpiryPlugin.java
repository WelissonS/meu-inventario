package br.com.meuinventario.dev;

import android.Manifest;
import android.os.Build;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name="InventoryExpiry",permissions={
    @Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class InventoryExpiryPlugin extends Plugin {
    private JSObject state(){
        JSObject out=new JSObject();out.put("ok",true);
        out.put("enabled",InventoryExpiryJob.enabled(getContext()));
        out.put("allowed",InventoryExpiryJob.allowed(getContext()));
        out.put("days",InventoryExpiryJob.prefs(getContext()).getInt("days",7));
        return out;
    }
    @PluginMethod public void status(PluginCall call){call.resolve(state());}
    @PluginMethod public void configure(PluginCall call){
        Boolean enable=call.getBoolean("enabled");Integer days=call.getInt("days");
        if(enable==null||days==null||(days!=7&&days!=30)){call.reject("Preferência inválida.");return;}
        if(!enable){
            if(!InventoryExpiryJob.prefs(getContext()).edit().putBoolean("enabled",false).commit()){call.reject("Preferência não confirmada.");return;}
            InventoryExpiryJob.stop(getContext());call.resolve(state());return;
        }
        if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){
            requestPermissionForAlias("notifications",call,"permissionResult");return;
        }
        enable(call);
    }
    @PermissionCallback private void permissionResult(PluginCall call){enable(call);}
    private void enable(PluginCall call){
        try{
            InventoryExpiryJob.channel(getContext());
            if(!InventoryExpiryJob.allowed(getContext())){call.reject("Permita notificações nas configurações do Android.","permission_denied");return;}
            if(!InventoryExpiryJob.schedule(getContext())){call.reject("Agendamento não confirmado.");return;}
            if(!InventoryExpiryJob.prefs(getContext()).edit().putBoolean("enabled",true).putInt("days",call.getInt("days",7)).commit()){
                InventoryExpiryJob.stop(getContext());call.reject("Preferência não confirmada.");return;
            }
            InventoryExpiryJob.checkSoon(getContext());call.resolve(state());
        }catch(Exception e){call.reject("Não foi possível ativar os lembretes.");}
    }
    @PluginMethod public void test(PluginCall call){
        if(!InventoryExpiryJob.enabled(getContext())||!InventoryExpiryJob.testNotice(getContext())){call.reject("Ative as notificações primeiro.");return;}
        call.resolve(state());
    }
    @PluginMethod public void checkSoon(PluginCall call){InventoryExpiryJob.checkSoon(getContext());call.resolve(state());}
}
