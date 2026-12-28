import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { InputState } from "../types";

interface MotionBridge {
  configure(mode: { portrait: boolean; steer: boolean }): Promise<void>;
  addListener(name: "tilt", listener: (s: { right: number }) => void): Promise<PluginListenerHandle>;
}
const bridge = registerPlugin<MotionBridge>("RunnerMotion");

export function setRunnerMode(portrait: boolean, steer: boolean) {
  const screenMode = () => {
    const orientation = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    orientation?.lock?.(portrait ? "portrait-primary" : "landscape").catch(() => undefined);
  };
  if (Capacitor.isPluginAvailable("RunnerMotion")) {
    void bridge.configure({ portrait, steer }).catch(screenMode);
  } else screenMode();
}

// Neutral is measured again on resume. Ignore the hand moving the phone into portrait.
export function watchTilt(input: InputState, sensitivity: number, ready: (ok: boolean) => void) {
  let count = 0, neutral = 0, filtered = 0, last = 0, alive = true;
  const start = performance.now();
  function sample(right: number) {
    const now = performance.now();
    if (!alive || !Number.isFinite(right) || now - start < 300) return;
    if (count < 6) {
      if (Math.abs(right) > .38) return;
      neutral += (right - neutral) / ++count;
      if (count === 6) { ready(true); input.runnerSteer = 0; }
    } else {
      const value = right - neutral;
      const target = Math.sign(value) * Math.min(1, Math.max(0, Math.abs(value) - .035) * sensitivity * 3.8);
      filtered += (target - filtered) * (1 - Math.exp(-(now - last) / 60));
      input.runnerSteer = filtered;
    }
    last = now;
  }
  const webMotion = (e: DeviceMotionEvent) => {
    const v = e.accelerationIncludingGravity;
    if (v && v.x !== null && v.y !== null) {
      const a = (screen.orientation?.angle || 0) * Math.PI / 180;
      sample((-v.x * Math.cos(a) + v.y * Math.sin(a)) / 9.81);
    }
  };
  const webOrientation = (e: DeviceOrientationEvent) => {
    if (performance.now() - last > 250 && e.gamma !== null) sample(Math.sin(e.gamma * Math.PI / 180));
  };
  const native = Capacitor.isPluginAvailable("RunnerMotion");
  const listener = native ? bridge.addListener("tilt", s => sample(s.right)) : null;
  if (!native) {
    window.addEventListener("devicemotion", webMotion);
    window.addEventListener("deviceorientation", webOrientation);
  }
  const monitor = window.setInterval(() => {
    if (count === 6 && performance.now() - last > 1000) {
      count = neutral = filtered = 0;
      input.runnerSteer = undefined;
      ready(false);
    }
  }, 500);
  return () => {
    alive = false;
    window.clearInterval(monitor);
    window.removeEventListener("devicemotion", webMotion);
    window.removeEventListener("deviceorientation", webOrientation);
    void listener?.then(h => h.remove()).catch(() => undefined);
    input.runnerSteer = undefined;
  };
}
