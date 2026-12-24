// The app's own Breakbeat Fvnky pack: one kick per step, and the track without its kick.
// Nothing is downloaded until someone asks to hear it.
const KICK = "/audio/step-kick.mp3";
const TRACK = "/audio/breakbeat-loop.mp3";
const LOOP_START = 0.1;       // seconds into the file
const LOOP_LENGTH = 20.2105;  // a whole number of bars
const FADE = 0.8;             // same fade as the app

let ctx = null;
let master = null;
let trackGain = null;
let kick = null;
let loading = null;
let wantsTrack = false;
let missedKick = 0; // a step that came before the kick was ready

const load = (url) =>
  fetch(url)
    .then((r) => r.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data));

function fadeTrack() {
  if (!trackGain) return;
  const now = ctx.currentTime;
  trackGain.gain.cancelScheduledValues(now);
  trackGain.gain.setValueAtTime(trackGain.gain.value, now);
  trackGain.gain.linearRampToValueAtTime(wantsTrack ? 0.75 : 0, now + FADE);
}

/** Call from a click. */
export function openPack() {
  if (!ctx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    ctx = new AudioContextClass({ latencyHint: "interactive" });
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
  }
  ctx.resume();
  loading ??= Promise.all([
    load(KICK).then((buffer) => {
      kick = buffer;
      if (performance.now() - missedKick < 250) playKick();
    }),
    load(TRACK),
  ])
    .then(([, trackBuffer]) => {
      trackGain = ctx.createGain();
      trackGain.gain.value = 0;
      trackGain.connect(master);
      const source = ctx.createBufferSource();
      source.buffer = trackBuffer;
      source.loop = true;
      source.loopStart = LOOP_START;
      source.loopEnd = LOOP_START + LOOP_LENGTH;
      source.connect(trackGain);
      source.start(0, LOOP_START);
      fadeTrack();
    })
    .catch(() => {
      loading = null; // try again on the next click
    });
}

export function closePack() {
  ctx?.suspend();
}

/** Fetches the small kick (7 KB) early, so the first tap sounds right away */
export function warmKick() {
  if (!ctx) fetch(KICK).catch(() => {});
}

export function playKick() {
  if (!kick) {
    missedKick = performance.now();
    return;
  }
  const source = ctx.createBufferSource();
  source.buffer = kick;
  source.connect(master);
  source.start();
}

export function setTrack(on) {
  if (wantsTrack === on) return;
  wantsTrack = on;
  fadeTrack();
}
