import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { easeInOut } from "../lib/ease";

const LAP_MS = 1200;
const FADE_S = 0.3;
// From the long violet tail to the short white core. All lengths are % of the way round.
const TAIL = [[124, 92, 240], [176, 107, 214], [255, 118, 95], [255, 201, 188], [255, 255, 255]];
const LINES = 20;
const colourAt = (t) => {
  const at = t * (TAIL.length - 1);
  const i = Math.min(TAIL.length - 2, Math.floor(at));
  return `rgb(${TAIL[i].map((v, c) => Math.round(v + (TAIL[i + 1][c] - v) * (at - i))).join(" ")})`;
};
const CRISP = Array.from({ length: LINES }, (_, i) => {
  const t = i / (LINES - 1);
  return { length: 2 + 34 * (1 - t) ** 1.5, colour: colourAt(t), alpha: 0.16 + 0.6 * t * t };
});
const SOFT = [
  { length: 26, colour: colourAt(0), alpha: 0.35 },
  { length: 16, colour: colourAt(0.35), alpha: 0.45 },
  { length: 8, colour: colourAt(0.5), alpha: 0.7 },
];

/** How far round a pill the point nearest to (x, y) is, 0..100, clockwise from the top left */
function placeOnEdge(x, y, w, h) {
  const r = h / 2;
  const flat = w - h;
  const arc = Math.PI * r;
  let s;
  if (x > w - r) s = flat + r * (Math.atan2(y - r, x - (w - r)) + Math.PI / 2);
  else if (x < r) s = 2 * flat + arc + r * ((Math.atan2(y - r, x - r) + Math.PI * 1.5) % (Math.PI * 2));
  else s = y < r ? x - r : flat + arc + (w - r - x);
  return (s / (2 * flat + 2 * arc)) * 100;
}

/**
 * A light on the edge of a pill button. Put it inside the button, which has to be `relative`.
 * lap(): one round, then it goes out. With a mouse on the button the light follows the mouse.
 * inset: distance from the button's edge in px. Negative is outside.
 */
const GlowEdge = forwardRef(function GlowEdge({ inset = 1 }, ref) {
  const svgRef = useRef(null);
  const lap = useRef(() => {});
  useImperativeHandle(ref, () => ({ lap: () => lap.current() }), []);

  useEffect(() => {
    const svg = svgRef.current;
    const button = svg.parentElement;
    const lines = [...svg.querySelectorAll("rect")];
    const parts = [...SOFT, ...CRISP];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = null;
    let last = 0;
    let started = null; // when the lap began
    let hover = false;
    let head = 0;
    let aim = 0;
    let power = 0;
    let centred = 0;    // 0: a tail behind the light, 1: the same on both sides

    const fit = () => {
      const w = button.offsetWidth - inset * 2;
      const h = button.offsetHeight - inset * 2;
      lines.forEach((el) => {
        el.setAttribute("width", w);
        el.setAttribute("height", h);
        el.setAttribute("rx", h / 2);
      });
    };
    const paint = (grow) => {
      svg.style.opacity = power;
      lines.forEach((el, i) => {
        const length = parts[i].length * grow * (1 - centred * 0.35);
        el.style.strokeDasharray = `${length} ${100 - length}`;
        el.style.strokeDashoffset = length * (1 - centred / 2) - head;
      });
    };
    const frame = (now) => {
      raf = null;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let grow = 1;
      if (started !== null) {
        const t = (now - started) / LAP_MS;
        head = easeInOut(t) * 100;
        grow = Math.min(1, t * 3);
        if (t >= 1) started = null;
      } else if (hover) {
        head += ((((aim - head) % 100) + 150) % 100 - 50) * (1 - Math.exp(-dt * 12));
        centred += (1 - centred) * (1 - Math.exp(-dt * 10));
      }
      const on = started !== null || hover;
      power = Math.min(1, Math.max(0, power + ((on ? 2 : -1) * dt) / FADE_S));
      paint(grow);
      if (on || power > 0) wake();
    };
    const wake = () => {
      raf ??= requestAnimationFrame(frame);
    };
    const begin = () => {
      if (raf !== null) return;
      last = performance.now();
      fit();
      wake();
    };
    lap.current = () => {
      if (reduced.matches || hover || !button.offsetWidth) return;
      begin();
      centred = 0;
      started = performance.now();
    };

    const follow = (e) => {
      if (e.pointerType !== "mouse" || reduced.matches) return;
      const box = button.getBoundingClientRect();
      aim = placeOnEdge(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
      if (!hover) {
        hover = true;
        if (power === 0) {
          head = aim;
          centred = 1;
        }
        begin();
      }
    };
    const leave = () => (hover = false);
    button.addEventListener("pointermove", follow);
    button.addEventListener("pointerleave", leave);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      raf = -1; // a late lap() does nothing
      button.removeEventListener("pointermove", follow);
      button.removeEventListener("pointerleave", leave);
    };
  }, [inset]);

  const line = ({ colour, alpha }, i) => <rect key={i} x={inset} y={inset} pathLength="100" stroke={colour} strokeOpacity={alpha} />;
  return (
    <svg ref={svgRef} aria-hidden="true" fill="none" className="pointer-events-none absolute left-0 top-0 w-full h-full overflow-visible" style={{ opacity: 0 }}>
      <g strokeWidth="7" style={{ filter: "blur(6px)" }}>{SOFT.map(line)}</g>
      <g strokeWidth="1.75">{CRISP.map(line)}</g>
    </svg>
  );
});

export default GlowEdge;
