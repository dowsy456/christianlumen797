package app.chat.mobile;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.WebResourceResponse;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.UUID;

/** Intent URI grants are held by the activity. Expose only opaque, short-lived image handles to its app. */
final class ShareInbox {
    final MainActivity host;
    private String id = "", text = "";
    private final ArrayList<Uri> photos = new ArrayList<>();
    private boolean overflow;
    ShareInbox(MainActivity host) { this.host=host; }

    synchronized boolean receive(Intent intent) {
        if (intent==null || !(Intent.ACTION_SEND.equals(intent.getAction()) || Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction()))) return false;
        String type=intent.getType();
        if (type==null || !(type.startsWith("image/") || type.equals("text/plain"))) return false;
        clear();
        CharSequence extra=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        text=extra==null?"":extra.toString();
        LinkedHashSet<Uri> inputs=new LinkedHashSet<>();
        if (type.startsWith("image/")) {
            if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                ArrayList<?> values=intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                if (values!=null) for(Object item:values) if(item instanceof Uri) inputs.add((Uri)item);
            } else {
                Object item=intent.getParcelableExtra(Intent.EXTRA_STREAM);
                if(item instanceof Uri) inputs.add((Uri)item);
            }
            ClipData clip=intent.getClipData();
            if(clip!=null) for(int i=0;i<clip.getItemCount();i++) inputs.add(clip.getItemAt(i).getUri());
        }
        for(Uri uri:inputs) if(uri!=null && ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) {
            String mime;
            try { mime=host.getContentResolver().getType(uri); } catch(RuntimeException e) { continue; }
            if(mime==null || !mime.startsWith("image/")) continue;
            if(photos.size()==12) { overflow=true; break; }
            photos.add(uri);
        }
        intent.setAction(Intent.ACTION_MAIN);
        if(text.isEmpty() && photos.isEmpty()) return false;
        id=UUID.randomUUID().toString();
        if(host.ready) announce();
        return true;
    }
    synchronized void restore(Bundle state) {
        if(state==null || !state.containsKey("pendingShareId")) return;
        id=state.getString("pendingShareId","");text=state.getString("pendingShareText","");
        ArrayList<String> saved=state.getStringArrayList("pendingShareUris");
        if(saved!=null) for(String value:saved) photos.add(Uri.parse(value));
        overflow=state.getBoolean("pendingShareOverflow");
    }
    synchronized void save(Bundle state) {
        if(id.isEmpty()) return;
        state.putString("pendingShareId",id);state.putString("pendingShareText",text);state.putBoolean("pendingShareOverflow",overflow);
        ArrayList<String> values=new ArrayList<>();for(Uri uri:photos) values.add(uri.toString());state.putStringArrayList("pendingShareUris",values);
    }
    synchronized void acknowledge(String value) { if(id.equals(value)) clear(); }
    synchronized void clear() { id="";text="";photos.clear();overflow=false; }
    synchronized void announce() {
        if(id.isEmpty()) return;
        JSONArray files=new JSONArray();
        for(int i=0;i<photos.size();i++) {
            Uri uri=photos.get(i);String name="Photo", mime="image/*";long bytes=-1;
            try(Cursor cursor=host.getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE},null,null,null)) {
                if(cursor!=null && cursor.moveToFirst()) { name=cursor.getString(0);if(!cursor.isNull(1))bytes=cursor.getLong(1); }
                mime=host.getContentResolver().getType(uri);
            } catch(RuntimeException ignored) {}
            files.put(MainActivity.object("name",name,"size",bytes,"type",mime,"url","/share/"+id+"/"+i));
        }
        host.emit(MainActivity.object("action","incomingShare","id",id,"text",text,"files",files,"overflow",overflow));
    }
    synchronized WebResourceResponse open(String path) {
        String prefix="/share/"+id+"/";
        if(id.isEmpty() || !path.startsWith(prefix)) return null;
        try {
            int i=Integer.parseInt(path.substring(prefix.length()));Uri uri=photos.get(i);
            InputStream stream=host.getContentResolver().openInputStream(uri);
            if(stream==null) return null;
            return new WebResourceResponse(host.getContentResolver().getType(uri),null,200,"OK",
                java.util.Collections.singletonMap("Cache-Control","no-store"),stream);
        } catch(Exception ignored) {return null;}
    }
}
