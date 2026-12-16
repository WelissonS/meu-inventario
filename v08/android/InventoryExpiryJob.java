package br.com.meuinventario.dev;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.app.job.JobParameters;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.HashSet;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

// Local-only, inexact daily reminders. Never mutates inventory or contacts a server.
public class InventoryExpiryJob extends JobService {
    private static final int JOB=8041, IMMEDIATE=8042, NOTICE=8043, TEST=8044;
    private static final String CHANNEL="inventory_expiry_v1";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences("inventory_expiry_v1",Context.MODE_PRIVATE);}
    static boolean allowed(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        if(n==null||!n.areNotificationsEnabled())return false;
        if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)return false;
        if(Build.VERSION.SDK_INT>=26){NotificationChannel channel=n.getNotificationChannel(CHANNEL);if(channel!=null&&channel.getImportance()==NotificationManager.IMPORTANCE_NONE)return false;}
        return true;
    }
    static boolean enabled(Context c){return prefs(c).getBoolean("enabled",false);}
    static void channel(Context c){
        if(Build.VERSION.SDK_INT>=26){
            NotificationChannel ch=new NotificationChannel(CHANNEL,"Vencimentos do inventário",NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Lembretes locais de produtos próximos do vencimento ou vencidos.");
            ch.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }
    static boolean scheduled(Context c){
        JobScheduler scheduler=c.getSystemService(JobScheduler.class);
        if(scheduler==null)return false;
        JobInfo pending=scheduler.getPendingJob(JOB);
        return pending!=null && pending.isPeriodic() && pending.isPersisted()
            && new ComponentName(c,InventoryExpiryJob.class).equals(pending.getService());
    }
    // Recover a missing persisted job when the app resumes. Do not reset an
    // existing periodic schedule, request permissions, or enable reminders.
    static synchronized boolean reconcile(Context c){
        if(!enabled(c)||!allowed(c))return false;
        try{return scheduled(c)||schedule(c);}catch(Exception ignored){return false;}
    }
    static boolean schedule(Context c){
        JobScheduler scheduler=c.getSystemService(JobScheduler.class);
        if(scheduler==null)return false;
        ComponentName service=new ComponentName(c,InventoryExpiryJob.class);
        JobInfo periodic=new JobInfo.Builder(JOB,service).setPeriodic(24*60*60*1000L).setPersisted(true).build();
        return scheduler.schedule(periodic)==JobScheduler.RESULT_SUCCESS;
    }
    static void checkSoon(Context c){
        JobScheduler scheduler=c.getSystemService(JobScheduler.class);
        if(scheduler==null||!enabled(c)||!allowed(c))return;
        reconcile(c);
        for(JobInfo pending:scheduler.getAllPendingJobs())if(pending.getId()==IMMEDIATE)return;
        scheduler.schedule(new JobInfo.Builder(IMMEDIATE,new ComponentName(c,InventoryExpiryJob.class)).setMinimumLatency(1000).setOverrideDeadline(60000).build());
    }
    static void stop(Context c){
        JobScheduler scheduler=c.getSystemService(JobScheduler.class);
        if(scheduler!=null){scheduler.cancel(JOB);scheduler.cancel(IMMEDIATE);}
        NotificationManager n=c.getSystemService(NotificationManager.class);
        if(n!=null){n.cancel(NOTICE);n.cancel(TEST);}
    }
    private static Calendar day(){
        Calendar c=Calendar.getInstance();c.set(Calendar.HOUR_OF_DAY,0);c.set(Calendar.MINUTE,0);c.set(Calendar.SECOND,0);c.set(Calendar.MILLISECOND,0);return c;
    }
    // Month-only expiry is the last day of that month, as in the inventory.
    static Calendar parse(String value){
        if(value==null||!value.matches("[0-9]{4}-(0[1-9]|1[0-2])(-[0-9]{2})?"))return null;
        try{
            int y=Integer.parseInt(value.substring(0,4)),m=Integer.parseInt(value.substring(5,7))-1;
            if(y<1)return null;
            Calendar c=new GregorianCalendar();c.clear();c.setLenient(false);c.set(y,m,1,0,0,0);
            c.set(Calendar.DAY_OF_MONTH,value.length()==7?c.getActualMaximum(Calendar.DAY_OF_MONTH):Integer.parseInt(value.substring(8)));
            c.getTimeInMillis();return c;
        }catch(Exception e){return null;}
    }
    static int[] count(String raw,Calendar today,int days)throws Exception{
        Calendar limit=(Calendar)today.clone();limit.add(Calendar.DAY_OF_MONTH,days);
        JSONArray items=new JSONObject(raw).getJSONArray("items");
        HashSet<String> expired=new HashSet<>(),soon=new HashSet<>();
        for(int i=0;i<items.length();i++){
            JSONObject row=items.getJSONObject(i);String status=row.optString("status");
            if(!"Estoque".equals(status)&&!"Em uso".equals(status)&&!"Para doação".equals(status)&&!"Para descarte".equals(status))continue;
            Calendar a=parse(row.optString("expiry")),b=parse(row.optString("afterOpening"));
            Calendar due=a==null?b:b==null?a:a.before(b)?a:b;
            if(due==null)continue;
            String id=row.getString("productId");
            if(due.before(today))expired.add(id);else if(!due.after(limit))soon.add(id);
        }
        soon.removeAll(expired);
        return new int[]{expired.size(),soon.size()};
    }
    private static boolean notify(Context c,int id,String title,String body){
        channel(c);
        Intent launch=c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if(launch==null||!allowed(c))return false;
        PendingIntent open=PendingIntent.getActivity(c,0,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,CHANNEL):new Notification.Builder(c);
        b.setSmallIcon(R.drawable.inventory_notice).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setOnlyAlertOnce(true);
        if(Build.VERSION.SDK_INT<26)b.setDefaults(Notification.DEFAULT_SOUND);
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        if(manager==null||!allowed(c))return false;
        manager.notify(id,b.build());return true;
    }
    static synchronized boolean testNotice(Context c){
        if(!allowed(c))return false;
        try{return notify(c,TEST,"Meu Inventário · teste","Notificação de teste. Nenhum produto foi alterado.");}
        catch(Exception e){return false;}
    }
    private static synchronized void check(Context c)throws Exception{
        if(!enabled(c)||!allowed(c)||!c.getSharedPreferences("inventory_local_mode_v08",Context.MODE_PRIVATE).getBoolean("sqlite_primary",false)
            ||!c.getDatabasePath(InventoryLocalStore.DB_NAME).isFile())return;
        Calendar today=day();
        String date=String.format(Locale.ROOT,"%04d-%02d-%02d",today.get(Calendar.YEAR),today.get(Calendar.MONTH)+1,today.get(Calendar.DAY_OF_MONTH));
        if(date.equals(prefs(c).getString("lastNotice","")))return;
        int days=prefs(c).getInt("days",7)==30?30:7;
        int[] counts;
        try(InventoryLocalStore store=new InventoryLocalStore(c)){
            InventoryLocalStore.Snapshot s=store.read();if(s==null)return;
            counts=count(s.raw,today,days);
        }
        if(counts[0]+counts[1]==0||!enabled(c)||!allowed(c)||Thread.currentThread().isInterrupted()
            ||days!=(prefs(c).getInt("days",7)==30?30:7))return;
        String body=counts[0]+" produto(s) vencido(s) · "+counts[1]+" a vencer em até "+days+" dias. Consulte a aba Alertas.";
        // Record delivery only after the system accepted the notification.
        // The stable notification ID replaces an existing notice on retry.
        if(notify(c,NOTICE,"Vencimentos do inventário",body))
            prefs(c).edit().putString("lastNotice",date).commit();
    }
    private final java.util.concurrent.ExecutorService worker=java.util.concurrent.Executors.newSingleThreadExecutor();
    private final java.util.concurrent.ConcurrentHashMap<Integer,java.util.concurrent.Future<?>> jobs=new java.util.concurrent.ConcurrentHashMap<>();
    @Override public boolean onStartJob(JobParameters params){
        int id=params.getJobId();
        jobs.put(id,worker.submit(()->{
            boolean retry=false;try{check(getApplicationContext());}catch(Exception e){retry=true;}
            final boolean again=retry;
            new Handler(Looper.getMainLooper()).post(()->{if(jobs.remove(id)!=null)jobFinished(params,again);});
        }));return true;
    }
    @Override public boolean onStopJob(JobParameters params){
        java.util.concurrent.Future<?> job=jobs.remove(params.getJobId());if(job!=null)job.cancel(true);
        return enabled(this);
    }
    @Override public void onDestroy(){worker.shutdownNow();jobs.clear();super.onDestroy();}
}
