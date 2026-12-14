package br.com.meuinventario.dev;

import android.app.Activity;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;

// User-initiated Android dictation. No background recording, inventory data,
// credentials, generated requests or automatic submission are sent by this plugin.
@CapacitorPlugin(name="InventoryDictation")
public final class InventoryDictationPlugin extends Plugin {
    private final AtomicBoolean pending=new AtomicBoolean();
    @PluginMethod public void dictate(PluginCall call){
        if(!pending.compareAndSet(false,true)){call.reject("Ditado em andamento.","busy");return;}
        getActivity().runOnUiThread(()->{
            try{
                Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"pt-BR");
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
                intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true);
                startActivityForResult(call,intent,"dictationResult");
            }catch(Exception e){pending.set(false);call.reject("Ditado indisponível neste aparelho.","dictation_unavailable");}
        });
    }
    @ActivityCallback private void dictationResult(PluginCall call,ActivityResult result){
        pending.set(false);
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null){call.reject("Ditado cancelado.","cancelled");return;}
        try{
            ArrayList<String> values=result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if(values==null||values.isEmpty()||values.get(0)==null||values.get(0).trim().isEmpty())throw new IllegalStateException();
            String text=values.get(0).trim();
            JSObject out=new JSObject();out.put("ok",true);out.put("text",text.substring(0,Math.min(600,text.length())));call.resolve(out);
        }catch(Exception e){call.reject("Nenhuma fala reconhecida.","dictation_empty");}
    }
}
