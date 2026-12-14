package br.com.meuinventario.dev;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicBoolean;

// Explicit, foreground-only user actions. No clipboard polling or automatic message submission.
@CapacitorPlugin(name="InventoryInput")
public class InventoryInputPlugin extends Plugin {
    private final AtomicBoolean speaking = new AtomicBoolean(false);
    @PluginMethod public void pasteText(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                if (!getActivity().hasWindowFocus()) throw new IllegalStateException();
                ClipboardManager manager=(ClipboardManager)getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                ClipData clip=manager==null?null:manager.getPrimaryClip();
                CharSequence value=clip==null||clip.getItemCount()==0?null:clip.getItemAt(0).getText();
                String text=value==null?"":value.toString();
                if(text.length()>16000) throw new IllegalArgumentException();
                JSObject result=new JSObject();result.put("text",text);call.resolve(result);
            } catch(Exception e) {call.reject("Não foi possível ler o texto copiado.","clipboard_unavailable");}
        });
    }
    @PluginMethod public void dictate(PluginCall call) {
        if(!speaking.compareAndSet(false,true)){call.reject("Ditado em andamento.","busy");return;}
        getActivity().runOnUiThread(() -> {
            try {
                if(!getActivity().hasWindowFocus())throw new IllegalStateException();
                Intent intent=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"pt-BR");
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
                intent.putExtra(RecognizerIntent.EXTRA_PROMPT,"Fale sua mensagem");
                startActivityForResult(call,intent,"dictationResult");
            } catch(Exception e){speaking.set(false);call.reject("Ditado do Android indisponível.","speech_unavailable");}
        });
    }
    @ActivityCallback private void dictationResult(PluginCall call, ActivityResult result) {
        speaking.set(false);
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK){call.reject("Ditado cancelado.","cancelled");return;}
        Intent data=result.getData();
        ArrayList<String> results=data==null?null:data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        String text=results==null||results.isEmpty()||results.get(0)==null?"":results.get(0).trim();
        if(text.isEmpty()){call.reject("Nenhuma fala reconhecida.","speech_empty");return;}
        JSObject out=new JSObject();out.put("text",text.substring(0,Math.min(600,text.length())));call.resolve(out);
    }
}
