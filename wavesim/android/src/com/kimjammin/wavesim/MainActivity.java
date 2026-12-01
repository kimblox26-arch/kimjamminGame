package com.kimjammin.wavesim;

import android.app.Activity;
import android.os.Bundle;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 파도 시뮬레이터: 앱 안의 웹 게임(assets/www)을 전체 화면 WebView로 실행 */
public class MainActivity extends Activity {
    private WebView web;

    /** 자바스크립트에서 AndroidApp.exit() 로 앱 종료 */
    public static class Bridge {
        private final Activity act;
        Bridge(Activity a) { act = a; }
        @JavascriptInterface
        public void exit() {
            act.runOnUiThread(new Runnable() { public void run() { act.finish(); } });
        }
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0D2236);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        try {
            WebSettings.class.getMethod("setMediaPlaybackRequiresUserGesture", boolean.class).invoke(s, false);
        } catch (Throwable t) { /* 오래된 기기 */ }
        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(this), "AndroidApp");
        setContentView(web);
        immersive();
        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void immersive() {
        // LAYOUT_STABLE | LAYOUT_HIDE_NAVIGATION | LAYOUT_FULLSCREEN | HIDE_NAVIGATION | FULLSCREEN | IMMERSIVE_STICKY
        web.setSystemUiVisibility(0x0100 | 0x0200 | 0x0400 | 0x0002 | 0x0004 | 0x1000);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); web.pauseTimers(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); }

    @Override
    public void onBackPressed() {
        web.loadUrl("javascript:window.onAndroidBack&&window.onAndroidBack()");
    }
}
