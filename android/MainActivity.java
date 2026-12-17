package io.github.shashank4066.music;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import android.graphics.Color;
import java.io.*;
import java.util.ArrayList;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String ROOT = "https://music.invalid/";
    private WebView player;
    private ValueCallback<Uri[]> result;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        player = new WebView(this);
        setContentView(player);
        player.setBackgroundColor(Color.BLACK);
        if (Build.VERSION.SDK_INT >= 35) {
            player.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bar = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                v.setPadding(bar.left, bar.top, bar.right, bar.bottom);
                return insets;
            });
        }
        WebSettings settings = player.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        player.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !req.getUrl().toString().startsWith(ROOT);
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if ("blob".equals(uri.getScheme()) || "data".equals(uri.getScheme())) return null;
                if (!uri.toString().startsWith(ROOT)) return blocked();
                String path = uri.getPath();
                if (path == null || !path.matches("/[a-zA-Z0-9.-]+") || path.contains("..")) return blocked();
                try {
                    String mime = "text/plain";
                    String ext = path.substring(path.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
                    switch (ext) {
                      case "js": mime="text/javascript";break;
                      case "html": mime="text/html";break;
                      case "css": mime="text/css";break;
                      case "webp": mime="image/webp";break;
                      case "png": mime="image/png";break;
                      case "woff2": mime="font/woff2";break;
                      case "mp3": mime="audio/mpeg";break;
                      case "webmanifest": mime="application/manifest+json";break;
                    }
                    return new WebResourceResponse(mime, mime.startsWith("text") ? "UTF-8" : null, getAssets().open(path.substring(1)));
                } catch (IOException e) { return blocked(); }
            }
            private WebResourceResponse blocked() {
                return new WebResourceResponse("text/plain","UTF-8",403,"Blocked",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        player.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (result != null) result.onReceiveValue(null);
                result=cb;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("audio/*");
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
                try { startActivityForResult(pick,9); }
                catch (android.content.ActivityNotFoundException e) { result.onReceiveValue(null);result=null; }
                return true;
            }
        });
        player.loadUrl(ROOT+"index.html");
    }
    @Override protected void onActivityResult(int code,int status,Intent data) {
        super.onActivityResult(code,status,data);
        if (code!=9 || result==null) return;
        ArrayList<Uri> files=new ArrayList<>();
        if(status==RESULT_OK && data!=null){
            ClipData clips=data.getClipData();
            if(clips!=null) for(int i=0;i<clips.getItemCount();i++) files.add(clips.getItemAt(i).getUri());
            else if(data.getData()!=null) files.add(data.getData());
        }
        files.removeIf(uri -> uri==null || !"content".equals(uri.getScheme()));
        result.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));
        result=null;
    }
    @Override public void onBackPressed(){
        player.evaluateJavascript("(function(){var e=document.querySelector('dialog[open]');if(e){e.close();return true;}var b=document.querySelector('#expanded:not([hidden]) [data-do=closefull],#panel:not([hidden]) [data-do=closepanel]');if(b){b.click();return true;}return false;})()", closed->{
            if(!"true".equals(closed)){if(player.canGoBack())player.goBack();else moveTaskToBack(true);}
        });
    }
    @Override protected void onDestroy(){player.destroy();super.onDestroy();}
}
