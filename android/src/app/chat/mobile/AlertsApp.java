package app.chat.mobile;

import android.app.Application;
import android.content.Context;
import android.content.SharedPreferences;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;

public class AlertsApp extends Application {
    static SharedPreferences prefs(Context c){ return c.getSharedPreferences("closed-alerts",MODE_PRIVATE); }
    @Override public void onCreate(){ super.onCreate(); initialize(this); }
    static synchronized boolean initialize(Context context) {
        SharedPreferences p=prefs(context);
        String appId=p.getString("appId",""),key=p.getString("apiKey","");
        if(!appId.matches("1:355141406495:android:[a-fA-F0-9]+") || key.isEmpty())return false;
        try {
            if(FirebaseApp.getApps(context).isEmpty()) FirebaseApp.initializeApp(context,new FirebaseOptions.Builder()
                .setProjectId("chatappv6-e9da9").setGcmSenderId("355141406495").setApplicationId(appId).setApiKey(key).build());
            return true;
        } catch(RuntimeException e){return false;}
    }
    static void request(MainActivity a,JSONObject p) {
        String requestId=p.optString("requestId");
        prefs(a).edit().putString("appId",p.optString("appId")).putString("apiKey",p.optString("apiKey")).apply();
        if(!initialize(a)) { a.emit(MainActivity.object("action","pushToken","requestId",requestId));return; }
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task->
            a.emit(MainActivity.object("action","pushToken","requestId",requestId,"token",task.isSuccessful()?task.getResult():"")));
    }
    static void clear(MainActivity a) {
        SharedPreferences p=prefs(a);
        p.edit().remove("deviceId").remove("secret").remove("code").apply();
        a.notifications().cancelAll();a.ringNotifications.clear();
        if(initialize(a)) FirebaseMessaging.getInstance().deleteToken();
    }
}
