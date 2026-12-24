import React, { useEffect, useRef } from "react";
import { visitorRun } from "../lib/visitorRun";

const ROWS = 15;
const COLS = 60;
const HERO = 9; // the coral line

const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v) => Math.min(1, Math.max(0, v));

/** The app's sample run: easy start, one strong push, easy finish */
const SAMPLE = Array.from({ length: COLS + 1 }, (_, i) => {
  const x = i / COLS;
  return 0.1 + 0.9 * Math.exp(-(((x - 0.6) / 0.13) ** 2)) + 0.34 * Math.exp(-(((x - 0.36) / 0.1) ** 2)) + 0.16 * Math.exp(-(((x - 0.82) / 0.07) ** 2));
});

/** The visitor's own steps, slow to fast, spread over the same width */
function profile() {
  const { paces } = visitorRun;
  if (paces.length < 8) return SAMPLE;
  const low = Math.min(...paces) - 12;
  const high = Math.max(...paces);
  return SAMPLE.map((_, i) => {
    const x = i / COLS;
    const at = clamp((x - 0.12) / 0.76) * (paces.length - 1);
    const from = Math.max(0, Math.floor(at - 2));
    const near = paces.slice(from, Math.ceil(at + 3));
    const mean = near.reduce((sum, v) => sum + v, 0) / near.length;
    const edge = smooth(clamp(x / 0.22)) * smooth(clamp((1 - x) / 0.22));
    return 0.08 + edge * (0.25 + 0.75 * ((mean - low) / Math.max(20, high - low)));
  });
}

/**
 * The Topo Shard chart from the app, as wide as the page. It rises while you scroll to it and
 * leans towards a finger or mouse.
 * riseRef.current: 0 flat .. 1 full height
 */
export default function StepMountain({ riseRef, className = "" }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let target = profile();
    let shape = target.slice();
    let w = 0;
    let h = 0;
    let raf = null;
    let visible = false;
    let touch = { x: 0.5, on: 0, want: 0 };

    const measure = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint(performance.now());
    };

    const paint = (now) => {
      ctx.clearRect(0, 0, w, h);
      const t = reduced.matches ? 0 : now / 1000;
      const rise = reduced.matches ? 1 : riseRef.current;
      const tall = Math.min(h * 0.56, h * 0.66 + (HERO / (ROWS - 1)) * h * 0.31 - 112); // stays clear of the menu
      const fade = (rgb, a) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        [[0, 0], [0.14, a], [0.86, a], [1, 0]].forEach(([at, alpha]) => g.addColorStop(at, `rgba(${rgb},${alpha})`));
        return g;
      };
      for (let i = 0; i < ROWS; i++) {
        const f = i / (ROWS - 1);
        const base = h * 0.66 + f * h * 0.31;
        const strong = Math.exp(-(((i - HERO) / 4.6) ** 2));
        ctx.beginPath();
        let peak = { x: 0, y: h };
        for (let k = 0; k <= COLS; k++) {
          const x = k / COLS;
          const shift = Math.round((i - HERO) * 0.7);
          const v = shape[Math.min(COLS, Math.max(0, k + shift))];
          const life = 0.035 * Math.sin(k * 0.55 + i * 1.7 + t * 1.3) + 0.025 * Math.sin(k * 0.23 - i + t * 0.8);
          const lean = touch.on * 0.42 * Math.exp(-(((x - touch.x) / 0.1) ** 2));
          const up = (v * (0.22 + 0.78 * strong) + lean * (0.3 + strong) + life * (0.4 + v)) * tall * rise;
          const px = x * w;
          const py = base - up;
          if (py < peak.y) peak = { x: px, y: py };
          ctx[k ? "lineTo" : "moveTo"](px, py);
        }
        // Each line hides what is behind it
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        const hero = i === HERO;
        ctx.beginPath();
        for (let k = 0; k <= COLS; k++) {
          const x = k / COLS;
          const shift = Math.round((i - HERO) * 0.7);
          const v = shape[Math.min(COLS, Math.max(0, k + shift))];
          const life = 0.035 * Math.sin(k * 0.55 + i * 1.7 + t * 1.3) + 0.025 * Math.sin(k * 0.23 - i + t * 0.8);
          const lean = touch.on * 0.42 * Math.exp(-(((x - touch.x) / 0.1) ** 2));
          const up = (v * (0.22 + 0.78 * strong) + lean * (0.3 + strong) + life * (0.4 + v)) * tall * rise;
          ctx[k ? "lineTo" : "moveTo"](x * w, base - up);
        }
        ctx.lineJoin = "round";
        ctx.strokeStyle = hero ? fade("255,118,95", 1) : fade(i < HERO ? "169,149,219" : "214,205,236", 0.2 + strong * 0.5);
        ctx.lineWidth = hero ? 2.6 : 1.2;
        ctx.stroke();
        if (hero && rise > 0.5) {
          ctx.fillStyle = "#15151F";
          ctx.strokeStyle = "#FF765F";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(peak.x, peak.y, 5, 0, 7);
          ctx.fill();
          ctx.stroke();
        }
      }
    };

    const frame = (now) => {
      raf = null;
      if (!visible) return;
      for (let i = 0; i <= COLS; i++) shape[i] += (target[i] - shape[i]) * 0.08;
      touch.on += (touch.want - touch.on) * 0.1;
      paint(now);
      raf = requestAnimationFrame(frame);
    };
    const move = (e) => {
      const box = canvas.getBoundingClientRect();
      touch.x = (e.clientX - box.left) / box.width;
      touch.want = 1;
    };
    const leave = () => (touch.want = 0);
    const update = () => {
      target = profile();
      if (reduced.matches) shape = target.slice();
    };

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) return;
      update();
      if (reduced.matches) paint(0);
      else if (raf === null) raf = requestAnimationFrame(frame);
    });
    seen.observe(canvas);
    const area = canvas.parentElement;
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerdown", move);
    ["pointerup", "pointercancel", "pointerleave"].forEach((n) => area.addEventListener(n, leave));
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = null;
      visible = false;
      resize.disconnect();
      seen.disconnect();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerdown", move);
      ["pointerup", "pointercancel", "pointerleave"].forEach((n) => area.removeEventListener(n, leave));
    };
  }, [riseRef]);
  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
