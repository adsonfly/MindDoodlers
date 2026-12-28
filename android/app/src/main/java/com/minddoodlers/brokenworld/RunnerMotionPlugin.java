package com.minddoodlers.brokenworld;

import android.app.Activity;
import android.content.Context;
import android.content.pm.ActivityInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.view.Surface;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Scope orientation and gravity sampling to the running section of Level 4. */
@CapacitorPlugin(name = "RunnerMotion")
public class RunnerMotionPlugin extends Plugin implements SensorEventListener {
    private SensorManager manager;
    private boolean portrait;
    private boolean active;
    private boolean foreground = true;

    @Override
    public void load() {
        manager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            portrait = call.getBoolean("portrait", false);
            active = portrait && call.getBoolean("steer", false);
            applyMode();
            call.resolve();
        });
    }

    private void applyMode() {
        if (manager != null) manager.unregisterListener(this);
        if (!foreground) return;
        Activity activity = getActivity();
        int requested = portrait ? ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                                 : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
        if (activity.getRequestedOrientation() != requested) {
            activity.setRequestedOrientation(requested);
        }
        if (!active || manager == null) return;
        Sensor sensor = manager.getDefaultSensor(Sensor.TYPE_GRAVITY);
        if (sensor == null) sensor = manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (sensor != null) manager.registerListener(this, sensor, 33333);
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (!active || !foreground) return;
        float x = event.values[0], y = event.values[1];
        // Android sensors report in the device's natural display axes.
        switch (getActivity().getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90: x = -y; break;
            case Surface.ROTATION_180: x = -x; break;
            case Surface.ROTATION_270: x = y; break;
            default: break;
        }
        JSObject sample = new JSObject();
        sample.put("right", -x / SensorManager.GRAVITY_EARTH);
        notifyListeners("tilt", sample);
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override protected void handleOnPause() { foreground = false; applyMode(); }
    @Override protected void handleOnResume() { foreground = true; applyMode(); }
    @Override protected void handleOnDestroy() { foreground = false; applyMode(); }
}
