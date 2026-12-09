package app.chat.mobile;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Map;

public class AlertsService extends FirebaseMessagingService {
    static JSONObject server(Context c,String action,JSONObject signal,String newToken) throws Exception {
        SharedPreferences p=AlertsApp.prefs(c);
        JSONObject body=MainActivity.object("action",action,"deviceId",p.getString("deviceId",""),"secret",p.getString("secret",""),"signal",signal,"token",newToken);
        HttpURLConnection conn=(HttpURLConnection)new URL("https://us-central1-chatappv6-e9da9.cloudfunctions.net/closedAlerts").openConnection();
        conn.setRequestMethod("POST");conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(3500);conn.setReadTimeout(3500);
        conn.setRequestProperty("Content-Type","application/json");conn.setDoOutput(true);
        try {
            try(OutputStream out=conn.getOutputStream()){out.write(body.toString().getBytes(StandardCharsets.UTF_8));}
            if(conn.getResponseCode()!=200)return new JSONObject();
            try(BufferedReader in=new BufferedReader(new InputStreamReader(conn.getInputStream(),StandardCharsets.UTF_8))){
                StringBuilder data=new StringBuilder();String line;while((line=in.readLine())!=null && data.length()<16000)data.append(line);return new JSONObject(data.toString());
            }
        } finally {conn.disconnect();}
    }
    @Override public void onNewToken(String token) {
        if(!AlertsApp.prefs(this).getString("deviceId","").isEmpty())try {server(this,"rotate",null,token);} catch(Exception ignored){}
    }
    @Override public void onMessageReceived(RemoteMessage message) {
        Map<String,String> data=message.getData();String deviceId=data.get("deviceId");
        SharedPreferences p=AlertsApp.prefs(this);
        if(deviceId==null || !deviceId.equals(p.getString("deviceId","")))return;
        NotificationManager manager=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
        String kind=data.get("kind"),event=data.get("eventId"),room=data.get("roomId");
        if(event==null || room==null || kind==null)return;
        int nid=MainActivity.notificationId("mention".equals(kind)?room+"/"+event:"ring:"+event);
        if("cancel".equals(kind)){manager.cancel(nid);return;}
        if(!manager.areNotificationsEnabled() || Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return;
        MainActivity active=MainActivity.current.get();
        if(active!=null && active.foreground && active.ready)return;
        try {
            JSONObject notice=server(this,"resolve",new JSONObject(data),null).optJSONObject("notice");
            if(notice==null || !deviceId.equals(p.getString("deviceId",""))){manager.cancel(nid);return;}
            long ttl=notice.getLong("expiresAt")-System.currentTimeMillis();if(ttl<=0)return;
            boolean ring=kind.equals("ring");
            JSONObject action=MainActivity.object("id",event,"messageKey",ring?"":event,"roomId",room,"deviceId",deviceId,"code",p.getString("code",""));
            Notification.Builder n=new Notification.Builder(this,ring?"rings":"messages").setSmallIcon(R.drawable.ic_notification)
                .setCategory(ring?Notification.CATEGORY_CALL:Notification.CATEGORY_MESSAGE).setContentTitle(notice.optString("title"))
                .setContentText(notice.optString(ring?"roomName":"body")).setOnlyAlertOnce(true).setAutoCancel(true)
                .setTimeoutAfter(ttl).setContentIntent(MainActivity.actionIntent(this,ring?"openRoom":"openMention",action,true));
            if(ring)n.addAction(new Notification.Action.Builder(null,"Answer",MainActivity.actionIntent(this,"answer",action,true)).build())
                .addAction(new Notification.Action.Builder(null,"Decline",MainActivity.actionIntent(this,"decline",action,true)).build());
            manager.notify(nid,n.build());
        } catch(Exception ignored){}
    }
}
