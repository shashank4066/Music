package io.github.shashank4066.music;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import java.io.*;
import java.util.ArrayList;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String ROOT = "https://music.invalid/";
    private static final String HOST = "music.invalid";
    private WebView player;
    private ValueCallback<Uri[]> result;

    // Only web assets are read from a verified APK. Android code and permissions
    // remain those of the installed package, even when CI test signing keys change.
    private static final String UPDATES = "https://raw.githubusercontent.com/shashank4066/Music/main/downloads/";
    private volatile int activeBuild;
    private int bundledBuild;
    private boolean checking;

    private byte[] download(String name, int limit) throws IOException {
        javax.net.ssl.HttpsURLConnection c = (javax.net.ssl.HttpsURLConnection)new java.net.URL(UPDATES+name).openConnection();
        c.setConnectTimeout(12000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        try (InputStream in=c.getInputStream(); ByteArrayOutputStream out=new ByteArrayOutputStream()) {
            byte[] buf=new byte[8192];
            int n;
            while ((n=in.read(buf))!=-1) {
                if (out.size()+n>limit) throw new IOException("Update too large");
                out.write(buf,0,n);
            }
            return out.toByteArray();
        } finally { c.disconnect(); }
    }

    private File bundle(int build) { return new File(getFilesDir(),"player-"+build+".zip"); }
    private InputStream asset(String path) throws IOException {
        int build=activeBuild;
        if (build<=bundledBuild) return getAssets().open(path);
        final java.util.zip.ZipFile zip=new java.util.zip.ZipFile(bundle(build));
        java.util.zip.ZipEntry entry=zip.getEntry("assets/"+path);
        if (entry==null) { zip.close(); throw new FileNotFoundException(path); }
        return new FilterInputStream(zip.getInputStream(entry)) {
            @Override public void close() throws IOException { try { super.close(); } finally { zip.close(); } }
        };
    }
    private void notice(String text) {
        android.widget.Toast.makeText(this,text,android.widget.Toast.LENGTH_LONG).show();
    }
    private void checkUpdate(boolean manual) {
        if (checking) { if (manual) notice("Checking for updates…"); return; }
        checking=true;
        new Thread(() -> {
            try {
                org.json.JSONObject info=new org.json.JSONObject(new String(download("update.json",8192),"UTF-8"));
                int build=info.getInt("build");
                String hash=info.getJSONObject("hashes").getString("Music-Android.apk");
                runOnUiThread(() -> {
                    checking=false;
                    if (isFinishing() || isDestroyed()) return;
                    if (build<=activeBuild) { if (manual) notice("Lofi Music is up to date"); return; }
                    new android.app.AlertDialog.Builder(this).setTitle("Player update available")
                        .setMessage("Update to player build "+build+" and restart playback? Your library stays on this device.")
                        .setNegativeButton("Later",null).setPositiveButton("Update and restart",(d,w)->applyUpdate(build,hash)).show();
                });
            } catch (Exception e) {
                runOnUiThread(() -> { checking=false; if(manual) notice("Could not check for updates. Try again when online."); });
            }
        }).start();
    }
    private void applyUpdate(int build,String expected) {
        checking=true;
        notice("Downloading player update…");
        new Thread(() -> {
            File target=bundle(build);
            try {
                byte[] apk=download("Music-Android.apk",16000000);
                StringBuilder hash=new StringBuilder();
                for(byte b:java.security.MessageDigest.getInstance("SHA-256").digest(apk)) hash.append(String.format(Locale.ROOT,"%02x",b&255));
                if (!expected.equals(hash.toString())) throw new IOException("Verification failed");
                try(FileOutputStream out=new FileOutputStream(target)) { out.write(apk); out.getFD().sync(); }
                try(java.util.zip.ZipFile zip=new java.util.zip.ZipFile(target)) {
                    for(String file:new String[]{"index.html","style.css","app.js","catalog.js","youtube.js","icons.js","itunes.js"})
                        if(zip.getEntry("assets/"+file)==null) throw new IOException("Incomplete player");
                }
                runOnUiThread(() -> {
                    checking=false;
                    if (isFinishing() || isDestroyed()) return;
                    int old=activeBuild;
                    activeBuild=build;
                    getPreferences(MODE_PRIVATE).edit().putInt("playerBuild",build).apply();
                    player.clearCache(true);
                    player.reload();
                    if(old>bundledBuild) bundle(old).delete();
                });
            } catch(Exception e) {
                target.delete();
                runOnUiThread(() -> { checking=false; notice("Update failed. Your current version is still installed."); });
            }
        }).start();
    }


    private static boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost());
    }

    private void openExternal(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) { }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        try { bundledBuild=getPackageManager().getPackageInfo(getPackageName(),0).versionCode; }
        catch (android.content.pm.PackageManager.NameNotFoundException ignored) { bundledBuild=3; }
        int stored=getPreferences(MODE_PRIVATE).getInt("playerBuild",0);
        activeBuild=stored>bundledBuild && bundle(stored).isFile() ? stored : bundledBuild;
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
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        // YouTube's official embedded player and the public search mirrors treat the "; wv"
        // WebView marker as an unsupported browser, so present the standard mobile user agent.
        String ua = settings.getUserAgentString();
        if (ua != null) settings.setUserAgentString(ua.replace("; wv", ""));
        player.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (isLocal(uri) && "/check-update".equals(uri.getPath()) && req.isForMainFrame()) {
                    checkUpdate(true); return true;
                }
                if (isLocal(uri)) return false;
                if (!req.isForMainFrame()) return false;
                // Links that leave the app (YouTube and so on) open in the browser.
                if ("https".equals(uri.getScheme())) openExternal(uri);
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                String scheme = uri.getScheme();
                if ("blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)) return null;
                if (isLocal(uri)) {
                    String path = uri.getPath();
                    if (path == null || !path.matches("/[a-zA-Z0-9.-]+") || path.contains("..")) return blocked();
                    try {
                        String mime = mimeFor(path);
                        return new WebResourceResponse(mime, (mime.startsWith("text") || mime.contains("json")) ? "UTF-8" : null, asset(path.substring(1)));
                    } catch (IOException e) { return blocked(); }
                }
                // Everything else goes straight to the network: the official embedded player,
                // cover art and the public search mirrors. Cleartext
                // HTTP is disabled in the manifest and the page's CSP limits what it may request.
                return null;
            }
            private String mimeFor(String path) {
                String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
                switch (ext) {
                    case "js": return "text/javascript";
                    case "html": return "text/html";
                    case "css": return "text/css";
                    case "webp": return "image/webp";
                    case "png": return "image/png";
                    case "woff2": return "font/woff2";
                    case "mp3": return "audio/mpeg";
                    case "webmanifest": return "application/manifest+json";
                    default: return "text/plain";
                }
            }
            private WebResourceResponse blocked() {
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Blocked", null, new ByteArrayInputStream(new byte[0]));
            }
        });
        player.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (result != null) result.onReceiveValue(null);
                result = cb;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType("audio/*");
                pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(pick, 9); }
                catch (ActivityNotFoundException e) { result.onReceiveValue(null); result = null; }
                return true;
            }
        });
        player.loadUrl(ROOT + "index.html");
    }

    @Override protected void onActivityResult(int code, int status, Intent data) {
        super.onActivityResult(code, status, data);
        if (code != 9 || result == null) return;
        ArrayList<Uri> files = new ArrayList<>();
        if (status == RESULT_OK && data != null) {
            ClipData clips = data.getClipData();
            if (clips != null) for (int i = 0; i < clips.getItemCount(); i++) files.add(clips.getItemAt(i).getUri());
            else if (data.getData() != null) files.add(data.getData());
        }
        files.removeIf(uri -> uri == null || !"content".equals(uri.getScheme()));
        result.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        result = null;
    }

    @Override public void onBackPressed() {
        player.evaluateJavascript("(function(){var e=document.querySelector('dialog[open]');if(e){e.close();return true;}var b=document.querySelector('#expanded:not([hidden]) [data-do=closefull],#panel:not([hidden]) [data-do=closepanel]');if(b){b.click();return true;}return false;})()", closed -> {
            if (!"true".equals(closed)) { if (player.canGoBack()) player.goBack(); else moveTaskToBack(true); }
        });
    }

    @Override protected void onDestroy() { player.destroy(); super.onDestroy(); }
}
