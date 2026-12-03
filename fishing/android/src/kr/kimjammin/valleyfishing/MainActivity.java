package kr.kimjammin.valleyfishing;

import android.app.Activity;
import android.os.Bundle;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

// 계곡 낚시: 웹 게임을 전체 화면 WebView로 띄우고, 게임패드(아케이드 스틱) 입력을 게임에 전달한다.
public class MainActivity extends Activity {
    private WebView web;
    private final Object lock = new Object();
    private final float[] axes = new float[2];
    private final boolean[] keyBtn = new boolean[17];
    private final boolean[] latch = new boolean[17];
    private final boolean[] hat = new boolean[4];
    private volatile boolean seen = false;

    // 자바스크립트에서 매 프레임 읽는다: "x,y|0100..."
    public class Pad {
        @JavascriptInterface
        public String state() {
            if (!seen) return "";
            StringBuilder sb = new StringBuilder(40);
            synchronized (lock) {
                sb.append(axes[0]).append(',').append(axes[1]).append('|');
                for (int i = 0; i < 17; i++) {
                    boolean on = keyBtn[i] || latch[i] || (i >= 12 && i <= 15 && hat[i - 12]);
                    latch[i] = false;
                    sb.append(on ? '1' : '0');
                }
            }
            return sb.toString();
        }
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Pad(), "AndroidPad");
        web.setBackgroundColor(0xff0c1613);
        web.setFocusable(true);
        setContentView(web);
        hideBars();
        web.loadUrl("file:///android_asset/index.html");
    }

    private void hideBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) hideBars();
    }

    @Override
    protected void onPause() { super.onPause(); web.onPause(); }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); hideBars(); }

    private static boolean fromPad(InputEvent e) {
        int s = e.getSource();
        return (s & InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD
                || (s & InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
                || (s & InputDevice.SOURCE_DPAD) == InputDevice.SOURCE_DPAD;
    }

    // 안드로이드 키 → 표준 게임패드 버튼 번호 (0~7 동작, 8 SELECT, 9 START, 12~15 방향)
    private static int map(int k) {
        switch (k) {
            case KeyEvent.KEYCODE_BUTTON_A: case KeyEvent.KEYCODE_DPAD_CENTER: return 0;
            case KeyEvent.KEYCODE_BUTTON_B: return 1;
            case KeyEvent.KEYCODE_BUTTON_X: case KeyEvent.KEYCODE_BUTTON_C: return 2;
            case KeyEvent.KEYCODE_BUTTON_Y: case KeyEvent.KEYCODE_BUTTON_Z: return 3;
            case KeyEvent.KEYCODE_BUTTON_L1: return 4;
            case KeyEvent.KEYCODE_BUTTON_R1: return 5;
            case KeyEvent.KEYCODE_BUTTON_L2: return 6;
            case KeyEvent.KEYCODE_BUTTON_R2: return 7;
            case KeyEvent.KEYCODE_BUTTON_SELECT: return 8;
            case KeyEvent.KEYCODE_BUTTON_START: return 9;
            case KeyEvent.KEYCODE_BUTTON_THUMBL: return 10;
            case KeyEvent.KEYCODE_BUTTON_THUMBR: return 11;
            case KeyEvent.KEYCODE_DPAD_UP: return 12;
            case KeyEvent.KEYCODE_DPAD_DOWN: return 13;
            case KeyEvent.KEYCODE_DPAD_LEFT: return 14;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return 15;
            case KeyEvent.KEYCODE_BUTTON_MODE: return 16;
        }
        if (k >= KeyEvent.KEYCODE_BUTTON_1 && k <= KeyEvent.KEYCODE_BUTTON_16) return (k - KeyEvent.KEYCODE_BUTTON_1) % 8;
        return -1;
    }

    private void setBtn(int i, boolean down) {
        synchronized (lock) {
            keyBtn[i] = down;
            if (down) latch[i] = true;
        }
        seen = true;
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean down = e.getAction() == KeyEvent.ACTION_DOWN;
        if (k == KeyEvent.KEYCODE_BACK) { // 뒤로 = START (일시정지 / 메뉴에서 뒤로)
            if (e.getRepeatCount() == 0) setBtn(9, down);
            return true;
        }
        int i = map(k);
        boolean dpad = k == KeyEvent.KEYCODE_DPAD_UP || k == KeyEvent.KEYCODE_DPAD_DOWN || k == KeyEvent.KEYCODE_DPAD_LEFT
                || k == KeyEvent.KEYCODE_DPAD_RIGHT || k == KeyEvent.KEYCODE_DPAD_CENTER;
        if (i >= 0 && (!dpad || fromPad(e))) {
            if (e.getRepeatCount() == 0 || !down) setBtn(i, down);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent e) {
        if (fromPad(e) && e.getAction() == MotionEvent.ACTION_MOVE) {
            synchronized (lock) {
                axes[0] = e.getAxisValue(MotionEvent.AXIS_X);
                axes[1] = e.getAxisValue(MotionEvent.AXIS_Y);
                float hx = e.getAxisValue(MotionEvent.AXIS_HAT_X), hy = e.getAxisValue(MotionEvent.AXIS_HAT_Y);
                hat[0] = hy < -0.5f; hat[1] = hy > 0.5f; hat[2] = hx < -0.5f; hat[3] = hx > 0.5f;
            }
            seen = true;
            return true;
        }
        return super.dispatchGenericMotionEvent(e);
    }
}
