package com.kimjammin.win98horror;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
  // 앱이 꺼진 뒤 캡쳐 사진을 갤러리로 띄울지
  static final boolean OPEN_CAPTURE_AFTER_EXIT = true;
  static final int REQ_PERM = 101, REQ_FILE = 102;

  WebView web;
  Uri lastShot;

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

  void jsEval(String js) { runOnUiThread(() -> { try { web.evaluateJavascript(js, null); } catch (Exception ignored) {} }); }

  String mediaPerm() { return Build.VERSION.SDK_INT >= 33 ? Manifest.permission.READ_MEDIA_IMAGES : Manifest.permission.READ_EXTERNAL_STORAGE; }
  boolean granted() { return checkSelfPermission(mediaPerm()) == PackageManager.PERMISSION_GRANTED; }

  // 사진 읽기 권한 결과 -> JS 로 전달
  @Override
  public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
    super.onRequestPermissionsResult(req, perms, res);
    if (req == REQ_PERM) {
      boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
      jsEval("window.dispatchEvent(new CustomEvent('kdperm',{detail:" + ok + "}))");
    }
  }

  // 사용자가 고른 파일(SAF) 읽어서 JS 로 전달 (읽기 전용)
  @Override
  protected void onActivityResult(int req, int result, Intent data) {
    super.onActivityResult(req, result, data);
    if (req != REQ_FILE) return;
    JSONObject o = new JSONObject();
    try {
      if (result != RESULT_OK || data == null || data.getData() == null) { jsEval("window.dispatchEvent(new CustomEvent('kdfile',{detail:null}))"); return; }
      Uri u = data.getData();
      String name = "파일", mime = getContentResolver().getType(u);
      try (Cursor c = getContentResolver().query(u, null, null, null, null)) {
        if (c != null && c.moveToFirst()) { int i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (i >= 0) name = c.getString(i); }
      }
      o.put("name", name); o.put("mime", mime == null ? "" : mime);
      if (mime != null && mime.startsWith("text")) {
        StringBuilder sb = new StringBuilder();
        try (InputStream in = getContentResolver().openInputStream(u)) {
          byte[] buf = new byte[4096]; int n, total = 0;
          while ((n = in.read(buf)) > 0 && total < 60000) { sb.append(new String(buf, 0, n, "UTF-8")); total += n; }
        }
        o.put("text", sb.toString());
      } else if (mime != null && mime.startsWith("image")) {
        o.put("image", readUri(u, 720));
      }
      jsEval("window.dispatchEvent(new CustomEvent('kdfile',{detail:" + o.toString() + "}))");
    } catch (Exception e) {
      jsEval("window.dispatchEvent(new CustomEvent('kdfile',{detail:null}))");
    }
  }

  // uri 의 이미지를 maxW 로 줄여 data URL(base64 JPEG) 로
  String readUri(Uri u, int maxW) {
    try {
      BitmapFactory.Options bo = new BitmapFactory.Options(); bo.inJustDecodeBounds = true;
      try (InputStream in = getContentResolver().openInputStream(u)) { BitmapFactory.decodeStream(in, null, bo); }
      int sample = 1; while (bo.outWidth / sample > maxW * 2) sample *= 2;
      BitmapFactory.Options o2 = new BitmapFactory.Options(); o2.inSampleSize = sample;
      Bitmap bm; try (InputStream in = getContentResolver().openInputStream(u)) { bm = BitmapFactory.decodeStream(in, null, o2); }
      if (bm == null) return "";
      if (bm.getWidth() > maxW) { int h = bm.getHeight() * maxW / bm.getWidth(); bm = Bitmap.createScaledBitmap(bm, maxW, Math.max(1, h), true); }
      ByteArrayOutputStream bos = new ByteArrayOutputStream();
      bm.compress(Bitmap.CompressFormat.JPEG, 72, bos);
      return "data:image/jpeg;base64," + Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
    } catch (Throwable t) { return ""; }
  }

  class Bridge {
    @JavascriptInterface
    public String saveImage(String dataUrl, String name) {
      try {
        byte[] png = Base64.decode(dataUrl.substring(dataUrl.indexOf(',') + 1), Base64.DEFAULT);
        if (Build.VERSION.SDK_INT >= 29) {
          ContentValues v = new ContentValues();
          v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
          v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
          v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Windows98");
          Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
          try (OutputStream o = getContentResolver().openOutputStream(uri)) { o.write(png); }
          lastShot = uri;
          return uri.toString();
        }
        File dir = new File(getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Windows98");
        dir.mkdirs();
        File f = new File(dir, name);
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(png); }
        return f.getAbsolutePath();
      } catch (Exception e) { return "error: " + e; }
    }

    @JavascriptInterface
    public void openUrl(String url) {
      runOnUiThread(() -> { try { Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception ignored) {} });
    }

    /* ===== 실제 폰 사진 가져오기 (읽기 전용, 권한 필요) ===== */
    @JavascriptInterface
    public boolean hasPhotoPermission() { return granted(); }

    @JavascriptInterface
    public void requestPhotoPermission() { runOnUiThread(() -> { if (granted()) jsEval("window.dispatchEvent(new CustomEvent('kdperm',{detail:true}))"); else requestPermissions(new String[]{ mediaPerm() }, REQ_PERM); }); }

    // 사진 목록(최근순) JSON: [{uri,name,date}]
    @JavascriptInterface
    public String listPhotos(int limit) {
      JSONArray arr = new JSONArray();
      if (!granted()) return "[]";
      String[] cols = { MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_TAKEN, MediaStore.Images.Media.DATE_ADDED };
      SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.KOREA);
      try (Cursor c = getContentResolver().query(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cols, null, null, MediaStore.Images.Media.DATE_ADDED + " DESC")) {
        int n = 0;
        while (c != null && c.moveToNext() && n < limit) {
          long id = c.getLong(0);
          String name = c.getString(1);
          long taken = c.getLong(2), added = c.getLong(3);
          long ms = taken > 0 ? taken : added * 1000L;
          JSONObject o = new JSONObject();
          o.put("uri", Uri.withAppendedPath(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, String.valueOf(id)).toString());
          o.put("name", name == null ? ("IMG_" + id + ".jpg") : name);
          o.put("date", fmt.format(new Date(ms)));
          arr.put(o); n++;
        }
      } catch (Exception ignored) {}
      return arr.toString();
    }

    // 한 장을 data URL 로 (썸네일/뷰어)
    @JavascriptInterface
    public String readPhoto(String uri, int maxW) { if (!granted()) return ""; try { return readUri(Uri.parse(uri), maxW); } catch (Exception e) { return ""; } }

    // 파일 1개 열기 (SAF 선택창) - 읽기 전용
    @JavascriptInterface
    public void pickFile() {
      runOnUiThread(() -> { try { Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("*/*"); startActivityForResult(i, REQ_FILE); } catch (Exception ignored) {} });
    }

    @JavascriptInterface
    public void quit() {
      runOnUiThread(() -> {
        if (OPEN_CAPTURE_AFTER_EXIT && lastShot != null) {
          try { Intent i = new Intent(Intent.ACTION_VIEW); i.setDataAndType(lastShot, "image/png"); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK); startActivity(i); } catch (Exception ignored) {}
        }
        finishAndRemoveTask();
        new Handler(Looper.getMainLooper()).postDelayed(() -> System.exit(0), 400);
      });
    }
  }
}
