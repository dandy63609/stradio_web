import { DETECTOR, createStepDetector } from "./stepDetector";

// Feeds the phone's own motion sensor into the app's step detector.
// Browsers give about 60 readings a second and the detector expects 100, so the gaps are filled in.
const GAP = 1000 / DETECTOR.RATE;

/** iPhones ask first, and only after a press */
export const mustAskForMotion = () => typeof window.DeviceMotionEvent?.requestPermission === "function";

/** Android has the same question built in, but usually already answers yes */
export async function motionIsAllowed() {
  if (!mustAskForMotion()) return true;
  try {
    return (await navigator.permissions.query({ name: "accelerometer" })).state === "granted";
  } catch {
    return false;
  }
}

export async function askForMotion() {
  try {
    return (await window.DeviceMotionEvent.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

export function listenForSteps(onStep) {
  const detect = createStepDetector();
  let last = null; // { t, v }
  let next = 0;
  const onMotion = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null) return;
    const t = performance.now();
    const v = Math.hypot(a.x, a.y, a.z);
    if (!last || t - last.t > 250) {
      last = { t, v };
      next = t;
      return;
    }
    while (next <= t) {
      const mix = (next - last.t) / (t - last.t || 1);
      if (detect(next, last.v + (v - last.v) * Math.max(0, mix)).step) onStep();
      next += GAP;
    }
    last = { t, v };
  };
  window.addEventListener("devicemotion", onMotion);
  return () => window.removeEventListener("devicemotion", onMotion);
}
