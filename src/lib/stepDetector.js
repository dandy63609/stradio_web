// The STRADIO app's step detector (stradio_app/lib/algorithms/step_detector.dart, variant A1),
// line for line in JavaScript. Keep the two the same: page 2 says this is the app's own code.
export const DETECTOR = {
  RATE: 100,             // samples per second
  SMOOTHING: 7,          // samples in the moving average
  WINDOW_MS: 1000,       // the threshold follows this much movement
  MIN_INTERVAL_MS: 260,  // two steps can't be closer than this
  MIN_SPREAD: 2.2,       // m/s2: less movement than this is standing still
  MIN_PROMINENCE: 0.45,  // m/s2: how far a peak must rise above the line
};
// How the app brings the music in (audio_engine_service.dart)
export const JOG_ENTRY_SPM = 130;
export const JOG_EXIT_SPM = 120;
export const JOG_EXIT_HOLD_MS = 3000;

export function createStepDetector() {
  const raw = [];
  let rawSum = 0;
  const window = [];
  let s2 = null;
  let s1 = null;
  let threshold1 = null;
  let time1 = null;
  let margin1 = 0;
  let still1 = true;
  let armed = true;
  let lastStep = null;

  return function addSample(ms, magnitude) {
    raw.push(magnitude);
    rawSum += magnitude;
    if (raw.length > DETECTOR.SMOOTHING) rawSum -= raw.shift();
    const smoothed = rawSum / raw.length;

    // Was the previous sample a peak above the line?
    let step = false;
    if (s1 !== null && s2 !== null && threshold1 !== null) {
      const isPeak = s1 >= s2 && s1 > smoothed && s1 > threshold1 + margin1;
      const apart = lastStep === null || time1 - lastStep >= DETECTOR.MIN_INTERVAL_MS;
      if (isPeak && !still1 && armed && apart) {
        step = true;
        lastStep = time1;
        armed = false;
      }
    }

    // The line sits halfway between the highest and lowest value of the last second
    window.push([ms, smoothed]);
    while (window[0][0] < ms - DETECTOR.WINDOW_MS) window.shift();
    let min = Infinity;
    let max = -Infinity;
    for (const [, v] of window) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const spread = max - min;
    const still = spread < DETECTOR.MIN_SPREAD;
    const threshold = (max + min) / 2 + (still ? (DETECTOR.MIN_SPREAD - spread) * 0.5 : 0);
    const margin = Math.max(DETECTOR.MIN_PROMINENCE, spread * 0.12);
    if (smoothed < threshold - margin) armed = true;

    s2 = s1;
    s1 = smoothed;
    threshold1 = threshold;
    margin1 = margin;
    time1 = ms;
    still1 = still;
    return { smoothed, threshold, still, step };
  };
}
