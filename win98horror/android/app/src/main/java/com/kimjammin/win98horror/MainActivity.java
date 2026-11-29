package com.kimjammin.win98horror;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
  static final boolean OPEN_CAPTURE_AFTER_EXIT = true;
  static final int REQ_PERM = 101, REQ_FILES = 102;

  WebView web;
  Uri lastShot;
  // 게임 안의 인터넷 익스플로러(앱을 나가지 않고 사이트 보기)
  FrameLayout browserOverlay;
  WebView browserWeb;
  EditText browserAddr;

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setAllowFileAccessFromFileURLs(true);
    s.setTextZoom(100);
    web.setWebViewClient(new WebViewClient());
    web.addJavascriptInterface(new Bridge(), "AndroidGame");
    setContentView(web);
    hideSystemUI();
    web.loadUrl("file:///android_asset/index.html");
  }

  @Override
  public void onWindowFocusChanged(boolean hasFocus) {
    super.onWindowFocusChanged(hasFocus);
    if (hasFocus) hideSystemUI();
  }

  @SuppressWarnings("deprecation")
  void hideSystemUI() {
    web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
  }

  @Override
  public void onBackPressed() {
    if (browserOverlay != null) { if (browserWeb != null && browserWeb.canGoBack()) browserWeb.goBack(); else closeBrowser(); return; }
    super.onBackPressed();
  }

  void jsEval(String js) { runOnUiThread(() -> { try { web.evaluateJavascript(js, null); } catch (Exception ignored) {} }); }
  int dp(int v) { return (int) (v * getResources().getDisplayMetrics().density); }

  /* ============ 게임 속 인터넷 익스플로러 (앱을 나가지 않음) ============ */
  Button winBtn(String t) { Button b = new Button(this); b.setText(t); b.setTextSize(13); b.setAllCaps(false); b.setMinWidth(0); b.setMinimumWidth(0); b.setPadding(dp(8), dp(2), dp(8), dp(2)); return b; }
  String normUrl(String u) {
    u = u.trim();
    if (u.matches("(?i)^https?://.*")) return u;
    if (u.matches("^[\\w-]+(\\.[\\w-]+)+([/?#].*)?$")) return "https://" + u;
    try { return "https://www.google.com/search?q=" + URLEncoder.encode(u, "UTF-8"); } catch (Exception e) { return "https://www.google.com"; }
  }
  void openBrowser(String url) {
    if (browserOverlay != null) { browserWeb.loadUrl(url); browserAddr.setText(url); return; }
    LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setBackgroundColor(0xFF000000);
    // 제목 표시줄 (Windows 98 네이비)
    LinearLayout title = new LinearLayout(this); title.setBackgroundColor(0xFF000080); title.setPadding(dp(8), dp(5), dp(4), dp(5)); title.setGravity(Gravity.CENTER_VERTICAL);
    TextView tt = new TextView(this); tt.setText("Internet Explorer"); tt.setTextColor(0xFFFFFFFF); tt.setTextSize(14); tt.setTypeface(null, Typeface.BOLD);
    tt.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
    Button close = winBtn("✕"); close.setOnClickListener(v -> closeBrowser());
    title.addView(tt); title.addView(close);
    // 도구 모음 (회색)
    LinearLayout tb = new LinearLayout(this); tb.setBackgroundColor(0xFFC0C0C0); tb.setPadding(dp(3), dp(3), dp(3), dp(3)); tb.setGravity(Gravity.CENTER_VERTICAL);
    Button back = winBtn("◀"); back.setOnClickListener(v -> { if (browserWeb.canGoBack()) browserWeb.goBack(); });
    Button fwd = winBtn("▶"); fwd.setOnClickListener(v -> { if (browserWeb.canGoForward()) browserWeb.goForward(); });
    Button rel = winBtn("⟳"); rel.setOnClickListener(v -> browserWeb.reload());
    browserAddr = new EditText(this); browserAddr.setSingleLine(true); browserAddr.setText(url); browserAddr.setTextSize(13);
    browserAddr.setBackgroundColor(0xFFFFFFFF); browserAddr.setPadding(dp(6), dp(5), dp(6), dp(5)); browserAddr.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
    LinearLayout.LayoutParams lpA = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f); lpA.setMargins(dp(3), 0, dp(3), 0); browserAddr.setLayoutParams(lpA);
    browserAddr.setOnEditorActionListener((v, a, e) -> { browserWeb.loadUrl(normUrl(browserAddr.getText().toString())); return true; });
    Button goB = winBtn("이동"); goB.setOnClickListener(v -> browserWeb.loadUrl(normUrl(browserAddr.getText().toString())));
    tb.addView(back); tb.addView(fwd); tb.addView(rel); tb.addView(browserAddr); tb.addView(goB);
    // 웹뷰
    browserWeb = new WebView(this);
    WebSettings ws = browserWeb.getSettings();
    ws.setJavaScriptEnabled(true); ws.setDomStorageEnabled(true); ws.setMediaPlaybackRequiresUserGesture(false);
    ws.setUseWideViewPort(true); ws.setLoadWithOverviewMode(true); ws.setBuiltInZoomControls(true); ws.setDisplayZoomControls(false);
    browserWeb.setWebViewClient(new WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest req) {
        String u = req.getUrl().toString();
        if (u.startsWith("http://") || u.startsWith("https://")) return false; // 앱 안에서 로드
        return true; // intent:// 등은 막아서 다른 앱이 안 열리게
      }
      @Override public void onPageStarted(WebView w, String u, Bitmap f) { if (browserAddr != null) browserAddr.setText(u); }
    });
    browserWeb.setWebChromeClient(new WebChromeClient());
    browserWeb.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
    col.addView(title); col.addView(tb); col.addView(browserWeb);
    browserOverlay = new FrameLayout(this); browserOverlay.setBackgroundColor(0xFF000000);
    browserOverlay.addView(col, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    addContentView(browserOverlay, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    browserWeb.loadUrl(url);
  }
  void closeBrowser() {
    if (browserOverlay == null) return;
    try { ((ViewGroup) browserOverlay.getParent()).removeView(browserOverlay); } catch (Exception ignored) {}
    try { browserWeb.destroy(); } catch (Exception ignored) {}
    browserOverlay = null; browserWeb = null; browserAddr = null; hideSystemUI();
  }

  /* ============ 권한 / 파일 결과 ============ */
  String mediaPerm() { return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE; }
  boolean granted() { return checkSelfPermission(mediaPerm()) == PackageManager.PERMISSION_GRANTED; }

  @Override
  public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
    super.onRequestPermissionsResult(req, perms, res);
    if (req == REQ_PERM) jsEval("window.dispatchEvent(new CustomEvent('kdperm',{detail:" + (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) + "}))");
  }

  // 사용자가 고른 파일들(여러 개) 메타데이터를 JS 로
  @Override
  protected void onActivityResult(int req, int result, Intent data) {
    super.onActivityResult(req, result, data);
    if (req != REQ_FILES) return;
    JSONArray arr = new JSONArray();
    try {
      if (result == RESULT_OK && data != null) {
        ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) arr.put(fileMeta(clip.getItemAt(i).getUri()));
        else if (data.getData() != null) arr.put(fileMeta(data.getData()));
      }
    } catch (Exception ignored) {}
    jsEval("window.dispatchEvent(new CustomEvent('kdfiles',{detail:" + arr.toString() + "}))");
  }
  JSONObject fileMeta(Uri u) {
    JSONObject o = new JSONObject();
    try {
      String name = "파일", mime = getContentResolver().getType(u);
      try (Cursor c = getContentResolver().query(u, null, null, null, null)) { if (c != null && c.moveToFirst()) { int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (i >= 0) name = c.getString(i); } }
      o.put("name", name); o.put("uri", u.toString()); o.put("mime", mime == null ? "" : mime);
    } catch (Exception ignored) {}
    return o;
  }

  String readUri(Uri u, int maxW) {
    try {
      BitmapFactory.Options bo = new BitmapFactory.Options(); bo.inJustDecodeBounds = true;
      try (InputStream in = getContentResolver().openInputStream(u)) { BitmapFactory.decodeStream(in, null, bo); }
      int sample = 1; while (bo.outWidth / sample > maxW * 2) sample *= 2;
      BitmapFactory.Options o2 = new BitmapFactory.Options(); o2.inSampleSize = sample;
      Bitmap bm; try (InputStream in = getContentResolver().openInputStream(u)) { bm = BitmapFactory.decodeStream(in, null, o2); }
      if (bm == null) return "";
      if (bm.getWidth() > maxW) bm = Bitmap.createScaledBitmap(bm, maxW, Math.max(1, bm.getHeight() * maxW / bm.getWidth()), true);
      ByteArrayOutputStream bos = new ByteArrayOutputStream(); bm.compress(Bitmap.CompressFormat.JPEG, 72, bos);
      return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
    } catch (Throwable t) { return ""; }
  }
  String readTextUri(Uri u) {
    StringBuilder sb = new StringBuilder();
    try (InputStream in = getContentResolver().openInputStream(u)) {
      byte[] buf = new byte[4096]; int n, total = 0;
      while ((n = in.read(buf)) > 0 && total < 60000) { sb.append(new String(buf, 0, n, "UTF-8")); total += n; }
    } catch (Exception e) { return ""; }
    return sb.toString();
  }

  class Bridge {
    @JavascriptInterface
    public String saveImage(String dataUrl, String name) {
      try {
        byte[] png = Base64.decode(dataUrl.substring(dataUrl.indexOf(',') + 1), Base64.DEFAULT);
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.Images.Media.DISPLAY_NAME, name); v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
          v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Windows98");
          Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
          try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(png); }
          lastShot = uri; return uri.toString();
        }
        File dir = new File(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Windows98"); dir.mkdirs();
        File f = new File(dir, name); try (FileOutputStream o = new FileOutputStream(f)) { o.write(png); }
        return f.getAbsolutePath();
      } catch (Exception e) { return "error: " + e; }
    }

    // (예전 방식 - 기본 브라우저) 거의 안 씀
    @JavascriptInterface
    public void openUrl(String url) { runOnUiThread(() -> { try { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception ignored) {} }); }

    // 게임 안에서 사이트 열기
    @JavascriptInterface
    public void browse(String url) { runOnUiThread(() -> openBrowser(url)); }

    @JavascriptInterface
    public boolean hasPhotoPermission() { return granted(); }
    @JavascriptInterface
    public void requestPhotoPermission() { runOnUiThread(() -> { if (granted()) jsEval("window.dispatchEvent(new CustomEvent('kdperm',{detail:true}))"); else requestPermissions(new String[]{ mediaPerm() }, REQ_PERM); }); }

    @JavascriptInterface
    public String listPhotos(int limit) {
      JSONArray arr = new JSONArray(); if (!granted()) return "[]";
      String[] cols = { MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_TAKEN, MediaStore.Images.Media.DATE_ADDED };
      SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.KOREA);
      try (Cursor c = getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC")) {
        int n = 0;
        while (c != null && c.moveToNext() && n < limit) {
          long id = c.getLong(0); String name = c.getString(1); long taken = c.getLong(2), added = c.getLong(3);
          long ms = taken > 0 ? taken : added * 1000L;
          JSONObject o = new JSONObject();
          o.put("uri", Uri.withAppendedPath(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, String.valueOf(id)).toString());
          o.put("name", name == null ? ("IMG_" + id + ".jpg") : name); o.put("date", fmt.format(new Date(ms)));
          arr.put(o); n++;
        }
      } catch (Exception ignored) {}
      return arr.toString();
    }
    @JavascriptInterface
    public String readPhoto(String uri, int maxW) { if (!granted() && uri.contains("media")) return ""; try { return readUri(Uri.parse(uri), maxW); } catch (Exception e) { return ""; } }
    @JavascriptInterface
    public String readText(String uri) { try { return readTextUri(Uri.parse(uri)); } catch (Exception e) { return ""; } }

    // 파일 여러 개 가져오기 (읽기 전용)
    @JavascriptInterface
    public void pickFiles() {
      runOnUiThread(() -> { try { Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("*/*"); i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true); startActivityForResult(i, REQ_FILES); } catch (Exception ignored) {} });
    }

    @JavascriptInterface
    public void quit() {
      runOnUiThread(() -> {
        if (OPEN_CAPTURE_AFTER_EXIT && lastShot != null) { try { Intent i = new Intent(Intent.ACTION_VIEW); i.setDataAndType(lastShot, "image/png"); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception ignored) {} }
        finishAndRemoveTask(); new Handler(Looper.getMainLooper()).postDelayed(() -> System.exit(0), 400);
      });
    }
  }
}
