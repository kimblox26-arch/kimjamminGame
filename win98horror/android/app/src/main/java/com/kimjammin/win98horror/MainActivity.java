package com.kimjammin.win98horror;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
  // 앱이 꺼진 뒤 캡쳐 사진을 갤러리로 띄울지
  static final boolean OPEN_CAPTURE_AFTER_EXIT = true;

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

  class Bridge {
    // 점프스케어 화면(PNG)을 갤러리의 Pictures/Windows98 폴더에 저장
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
      } catch (Exception e) {
        return "error: " + e;
      }
    }

    // 게임 속 인터넷 익스플로러에서 사이트 열기 (기본 브라우저)
    @JavascriptInterface
    public void openUrl(String url) {
      runOnUiThread(() -> {
        try {
          Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
          i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
          startActivity(i);
        } catch (Exception ignored) { }
      });
    }

    // 앱을 진짜로 종료 (최근 앱 목록에서도 제거)
    @JavascriptInterface
    public void quit() {
      runOnUiThread(() -> {
        if (OPEN_CAPTURE_AFTER_EXIT && lastShot != null) {
          try {
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(lastShot, "image/png");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
          } catch (Exception ignored) { }
        }
        finishAndRemoveTask();
        new Handler(Looper.getMainLooper()).postDelayed(() -> System.exit(0), 400);
      });
    }
  }
}
