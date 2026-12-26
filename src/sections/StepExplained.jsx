import React, { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { DETECTOR, JOG_ENTRY_SPM, JOG_EXIT_HOLD_MS, JOG_EXIT_SPM, createStepDetector } from "../lib/stepDetector";
import { closePack, openPack, playKick, setTrack } from "../lib/packAudio";

// The four things that happen, top to bottom, on one shared timeline
const LANES = [
  { name: "Motion", text: "Your phone feels itself move and reads that 100 times a second. No watch needed.", height: [150, 184] },
  { name: "Step", text: "The dashed line follows your last second of movement. A peak above it is one step.", height: [58, 104] },
  { name: "Kick", text: "Each step plays the drum right away. Your feet set the tempo.", height: [58, 104] },
  { name: "Music", text: "From 130 steps a minute the band joins in. Stay under 120 for three seconds and it leaves.", height: [58, 104] },
];
const PACES = [
  { label: "Stand", spm: 0, colour: "#55545F" },
  { label: "Walk", spm: 108, colour: "#C8422A" },
  { label: "Jog", spm: 162, colour: "#5B45A8" },
];
const INK = "#15151F";
const CORAL = "#E8583F";
const VIOLET = "#5B45A8";

/** What an accelerometer in a pocket reads, in m/s2: gravity, plus a push for every step */
function createStride() {
  let phase = 0;
  let step = 0;
  let spm = 0;
  return (target) => {
    spm += (target - spm) * 0.018; // legs need a moment to change pace
    if (target === 0 && spm < 45) spm = 0;
    phase += spm / 60 / DETECTOR.RATE;
    if (phase >= 1) {
      phase -= 1;
      step += 1;
    }
    const push = spm ? 3.2 + Math.max(0, spm - 90) * 0.13 : 0;
    const foot = step % 2 ? 1 : 0.86;
    const bump = (at, wide) => Math.exp(-(((phase - at) / wide) ** 2));
    const noise = (Math.random() - 0.5) * (spm ? 0.9 : 0.3);
    return 9.81 + push * foot * (bump(0.32, 0.1) + 0.32 * bump(0.56, 0.07) - 0.55 * bump(0.86, 0.13)) + noise;
  };
}

function startSound() {
  window.dispatchEvent(new CustomEvent("stradio:step", { detail: { power: 1 } })); // the site's song stops
  openPack();
}

/**
 * Explains the app with the app's own step detector, running on made-up movement
 */
export default function StepExplained() {
  const canvasRef = useRef(null);
  const countRef = useRef(null);
  const [pace, setPace] = useState(1);
  const [sound, setSound] = useState(false);
  const [music, setMusic] = useState(false);
  const paceRef = useRef(1);
  const glassRef = useRef(null);
  const soundRef = useRef(false);

  const choose = (i) => {
    if (i === paceRef.current) return;
    paceRef.current = i;
    setPace(i);
    // The glass stretches a little on its way
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      glassRef.current.animate([{ transform: "scale(1)" }, { transform: "scale(1.09, .94)" }, { transform: "scale(1)" }], { duration: 280, easing: "ease-in-out" });
    }
  };
  const toggleSound = () => {
    const on = !sound;
    soundRef.current = on;
    setSound(on);
    if (on) {
      startSound();
    } else {
      closePack();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stride = createStride();
    const detect = createStepDetector();
    const samples = []; // { t, v, line, level }
    const steps = [];
    let clock = 0;      // ms of simulated time
    let level = 0;      // how loud the music is, 0..1
    let playing = false;
    let below = null;
    let raf = null;
    let last = 0;
    let visible = false;
    let size = { w: 0, h: 0, rows: [], seconds: 5, clear: 0 };

    const cadence = () => {
      const recent = steps.filter((t) => t > clock - 3000);
      if (recent.length < 2 || clock - recent[recent.length - 1] > 1400) return 0;
      return (60000 * (recent.length - 1)) / (recent[recent.length - 1] - recent[0]);
    };

    const advance = (silent) => {
      clock += 1000 / DETECTOR.RATE;
      const out = detect(clock, stride(PACES[paceRef.current].spm));
      const spm = cadence();
      if (out.step) {
        steps.push(clock);
        if (soundRef.current && !silent) playKick();
      }
      if (!playing && spm >= JOG_ENTRY_SPM) {
        playing = true;
        below = null;
      } else if (playing && spm < JOG_EXIT_SPM) {
        below ??= clock;
        if (clock - below >= JOG_EXIT_HOLD_MS) playing = false;
      } else {
        below = null;
      }
      level = Math.min(1, Math.max(0, level + (playing ? 1 : -1) / (0.8 * DETECTOR.RATE)));
      samples.push({ t: clock, v: out.smoothed, line: out.threshold, level });
      while (samples[0].t < clock - 7000) samples.shift();
      while (steps.length && steps[0] < clock - 7000) steps.shift();
    };

    const measure = () => {
      const w = canvas.clientWidth;
      const wide = window.matchMedia("(min-width: 1024px)").matches;
      let y = 0;
      const rows = LANES.map((lane) => {
        const h = lane.height[wide ? 1 : 0];
        y += h;
        return { y: y - h, h };
      });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(y * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size = { w, h: y, rows, seconds: wide ? 5 : 3.4, clear: wide ? 0 : 66 };
      paint();
    };

    const paint = () => {
      const { w, h, rows, seconds, clear } = size;
      if (!w || !samples.length) return;
      ctx.clearRect(0, 0, w, h);
      const right = w - 14;
      const x = (t) => right - ((clock - t) / 1000) * (right / seconds);
      const [motion, step, kick, band] = rows;
      const low = 4;
      const high = 24;
      const y = (v) => motion.y + 14 + (1 - (v - low) / (high - low)) * (motion.h - 26);
      const mid = (row) => row.y + row.h / 2;

      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(21,21,31,.1)";
      ctx.beginPath();
      rows.slice(1).forEach((row) => {
        ctx.moveTo(0, Math.round(row.y) + 0.5);
        ctx.lineTo(w, Math.round(row.y) + 0.5);
      });
      ctx.stroke();

      // Music: the band's level, as bars that belong to moments in time
      const gap = 46;
      for (let t = Math.floor(clock / gap) * gap; x(t) > -4; t -= gap) {
        const s = samples[samples.length - 1 - Math.round((clock - t) / 10)];
        if (!s) break;
        const beat = Math.abs(Math.sin(t * 0.0021) * Math.sin(t * 0.0137 + 1) + 0.35 * Math.sin(t * 0.031));
        const tall = 2 + s.level * (6 + beat * (band.h * 0.62 - 8));
        ctx.fillStyle = s.level > 0.02 ? VIOLET : "rgba(21,21,31,.22)";
        ctx.globalAlpha = s.level > 0.02 ? 0.35 + s.level * 0.65 : 1;
        ctx.fillRect(x(t), mid(band) - tall / 2, 3, tall);
      }
      ctx.globalAlpha = 1;

      // One step, all the way down
      steps.forEach((t) => {
        const px = x(t);
        if (px < -20) return;
        const age = (clock - t) / 1000;
        const peak = samples[samples.length - 1 - Math.round((clock - t) / 10) - 1];
        if (!peak) return;
        const flash = Math.max(0, 1 - age * 2.6);
        ctx.strokeStyle = `rgba(232,88,63,${0.22 + flash * 0.6})`;
        ctx.lineWidth = 1 + flash;
        ctx.beginPath();
        ctx.moveTo(px, y(peak.v));
        ctx.lineTo(px, mid(kick));
        ctx.stroke();
        ctx.fillStyle = CORAL;
        ctx.beginPath();
        ctx.arc(px, y(peak.v), 3.6 + flash * 2.4, 0, 7);
        ctx.fill();
        if (px < clear) return; // the lane names are there on phones
        const d = 7 + flash * 4; // a diamond, like the brand's
        ctx.beginPath();
        ctx.moveTo(px, mid(step) - d);
        ctx.lineTo(px + d * 0.62, mid(step));
        ctx.lineTo(px, mid(step) + d);
        ctx.lineTo(px - d * 0.62, mid(step));
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(px, mid(kick), 8 + flash * 7, 0, 7);
        ctx.fill();
      });

      ctx.strokeStyle = CORAL;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      samples.forEach((s, i) => (i ? ctx.lineTo(x(s.t), y(s.line)) : ctx.moveTo(x(s.t), y(s.line))));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.25;
      ctx.lineJoin = "round";
      ctx.beginPath();
      samples.forEach((s, i) => (i ? ctx.lineTo(x(s.t), y(s.v)) : ctx.moveTo(x(s.t), y(s.v))));
      ctx.stroke();
    };

    let shownSpm = -1;
    let shownMusic = false;
    const report = () => {
      const spm = Math.round(cadence());
      if (spm !== shownSpm) {
        shownSpm = spm;
        countRef.current.textContent = spm;
      }
      if (playing !== shownMusic) {
        shownMusic = playing;
        setMusic(playing);
      }
      setTrack(playing);
    };

    const frame = (now) => {
      raf = null;
      if (!visible) return;
      const due = Math.min(12, Math.round((now - last) / 10)); // after a pause: carry on, don't catch up
      if (due > 0) {
        last = Math.max(last + due * 10, now - 20);
        for (let i = 0; i < due; i++) advance(false);
        paint();
        report();
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (raf === null && visible && !reduced.matches) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    for (let i = 0; i < 700; i++) advance(true); // so it opens with a full timeline
    measure();
    report();
    const resize = new ResizeObserver(measure);
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        if (soundRef.current) startSound();
        start();
      } else if (soundRef.current) {
        closePack();
      }
    });
    seen.observe(canvas);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      visible = false;
      resize.disconnect();
      seen.disconnect();
      closePack();
    };
  }, []);

  return (
    <section data-own-sound style={{ opacity: "calc(1 - var(--leaving, 0))" }} className="hidden lg:block [--lanes:324px] lg:[--lanes:496px] relative z-[1] text-[#15151F] px-5 sm:px-10 pt-20 lg:pt-28 pb-24 lg:pb-36">
      <div className="max-w-[1160px] mx-auto">
        <h2 className="font-display font-black italic text-[clamp(38px,5.4vw,76px)] leading-[0.95] tracking-[-0.05em] text-balance">
          Inside one step.
        </h2>
        <p className="mt-4 max-w-[540px] text-pretty text-[16px] lg:text-[18px] leading-[1.5] text-[#15151F]/75">
          This is the app&rsquo;s own step detector, running in your browser on
          simulated movement. Change the pace and watch it follow.
        </p>

        <div className="mt-8 lg:mt-12 flex flex-wrap items-center gap-x-4 sm:gap-x-6 gap-y-4">
          {/* All three are equally wide, so the thumb only has to move by its own width */}
          <div role="group" aria-label="Pace" className="pace relative p-1 rounded-full bg-[#15151F]/7" style={{ "--pace": PACES[pace].colour }}>
            <div className="relative grid grid-cols-3">
              {PACES.map((p, i) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={pace === i}
                  onClick={() => choose(i)}
                  className="h-[44px] px-6 rounded-full text-[15px] font-semibold cursor-pointer text-[#15151F]/75 hover:text-[#15151F] transition-[transform,color] duration-160 ease-out active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5B45A8]"
                >
                  {p.label}
                </button>
              ))}
              {/* The thumb shows the same words in white, standing still while it slides over them */}
              <span aria-hidden="true" className="pace-thumb pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ transform: `translateX(${pace * 100}%)` }}>
                <span ref={glassRef} className="pace-glass absolute -inset-[3px] rounded-full overflow-hidden">
                  <span className="absolute inset-y-[3px] inset-x-[3px]">
                    <span className="pace-thumb absolute inset-y-0 left-0 w-[300%] grid grid-cols-3 text-white text-[15px] font-semibold" style={{ transform: `translateX(${(-pace * 100) / 3}%)` }}>
                      {PACES.map((p) => (
                        <span key={p.label} className="grid place-items-center">{p.label}</span>
                      ))}
                    </span>
                  </span>
                </span>
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-pressed={sound}
            onClick={toggleSound}
            className="h-[52px] px-4 sm:px-5 rounded-full border border-[#15151F]/25 aria-pressed:bg-[#5B45A8] aria-pressed:border-[#5B45A8] aria-pressed:text-white inline-flex items-center gap-2.5 text-[15px] font-semibold cursor-pointer transition-[transform,background-color,border-color,color] duration-160 ease-out active:scale-[0.97] hover:border-[#15151F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B45A8]"
          >
            {sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
            Sound
          </button>
          <p className="ml-auto flex items-baseline gap-2">
            <span ref={countRef} className="font-display font-black italic text-[40px] sm:text-[48px] lg:text-[60px] leading-none tracking-[-0.05em] tabular-nums">0</span>
            <span className="text-[14px] sm:text-[15px] text-[#15151F]/75 whitespace-nowrap">steps a minute</span>
          </p>
        </div>

        <div className="mt-6 lg:mt-8 lg:grid lg:grid-cols-[300px_1fr] lg:gap-x-10 border-t border-[#15151F]/10">
          <div className="relative lg:order-2 -mx-5 sm:mx-0">
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="Live timeline: movement on top, the steps found in it, the kick drum each step plays, and the music that joins at a jog"
              className="block w-full"
              style={{ height: `var(--lanes)` }}
            />
            {/* Lane names on phones, where the text is below */}
            <div aria-hidden="true" className="lg:hidden">
              {LANES.map((lane, i) => (
                <span
                  key={lane.name}
                  className="absolute left-5 sm:left-0 px-1.5 -ml-1.5 rounded bg-[#F5F5F7]/85 text-[13px] font-semibold"
                  style={{ top: LANES.slice(0, i).reduce((sum, l) => sum + l.height[0], 0) + 5 }}
                >
                  {lane.name}
                </span>
              ))}
            </div>
          </div>
          <ol className="mt-8 lg:mt-0 grid gap-5 lg:gap-0">
            {LANES.map((lane, i) => (
              <li
                key={lane.name}
                className={`lg:h-[var(--lane)] lg:flex lg:flex-col lg:justify-center lg:border-[#15151F]/10 ${i ? "lg:border-t" : ""}`}
                style={{ "--lane": `${lane.height[1]}px` }}
              >
                <h3 className="font-display font-bold text-[18px] tracking-[-0.02em]">{lane.name}</h3>
                <p className="mt-0.5 text-[15px] leading-[1.45] text-[#15151F]/75 max-w-[440px]">{lane.text}</p>
              </li>
            ))}
          </ol>
        </div>
        <p className="mt-6 text-[14px] text-[#15151F]/65" aria-live="polite">
          {music ? "The band is in." : pace === 0 ? "Standing still counts as zero steps." : "Only your kick, until you jog."}{" "}
          Sound pack: Breakbeat Fvnky by DDHANNi.
        </p>
      </div>
    </section>
  );
}
