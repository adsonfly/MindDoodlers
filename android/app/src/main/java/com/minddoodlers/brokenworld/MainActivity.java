package com.minddoodlers.brokenworld;

import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RunnerMotionPlugin.class);
        super.onCreate(savedInstanceState);
        applyImmersiveWindowSafely();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBarsSafely();
        }
    }

    private void applyImmersiveWindowSafely() {
        try {
            EdgeToEdge.enable(this);
        } catch (Throwable ignored) {
            // Fall back gracefully on OEM Android builds where EdgeToEdge conflicts with SplashScreen theme.
        }
        try {
            Window window = getWindow();
            if (window != null) {
                WindowCompat.setDecorFitsSystemWindows(window, false);
                // Match the game background on older WebViews that reserve cutout padding.
                window.getDecorView().setBackgroundColor(0xff0d1322);
                if (getBridge() != null && getBridge().getWebView() != null) {
                    View web = getBridge().getWebView();
                    if (web.getParent() instanceof View) {
                        ((View) web.getParent()).setBackgroundColor(0xff0d1322);
                    }
                }
            }
        } catch (Throwable ignored) {
        }
        hideSystemBarsSafely();
    }

    private void hideSystemBarsSafely() {
        try {
            Window window = getWindow();
            if (window == null) return;
            View decorView = window.getDecorView();
            if (decorView == null) return;
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
            if (controller != null) {
                controller.hide(WindowInsetsCompat.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } catch (Throwable ignored) {
        }
    }
}
