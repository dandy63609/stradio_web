import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

const LAP_S = 2.6;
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
 * A light that keeps running round the edge of a pill button. Put it inside the button, which has
 * to be `relative`. run(true / false) starts and stops it. It rests while the button is off screen.
 * With a mouse on the button the light follows the mouse, and goes on from there afterwards.
 * inset: distance from the button's edge in px. Negative is outside.
 */
const GlowEdge = forwardRef(function GlowEdge({ inset = 1 }, ref) {
  const lightRef = useRef(null);
  const run = useRef(() => {});
  useImperativeHandle(ref, () => ({ run: (on) => run.current(on) }), []);

  useEffect(() => {
    const light = lightRef.current;
    const button = light.parentElement;
    const lines = [...light.querySelectorAll("rect")];
    const parts = [...SOFT, ...CRISP];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = null;
    let last = 0;
    let wanted = false;
    let onScreen = false;
    let hover = false;
    let head = 0;
    let aim = 0;
    let power = 0;
    let centred = 0;    // 0: a tail behind the light, 1: the same on both sides
    let shaped = null;  // the `centred` that the dashes were last cut for

    const fit = () => {
      const w = button.offsetWidth - inset * 2;
      const h = button.offsetHeight - inset * 2;
      if (w <= 0 || h <= 0) return;
      lines.forEach((el) => {
        el.setAttribute("width", w);
        el.setAttribute("height", h);
        el.setAttribute("rx", h / 2);
      });
    };
    const paint = () => {
      if (centred !== shaped) {
        shaped = centred;
        lines.forEach((el, i) => {
          const length = parts[i].length * (1 - centred * 0.35);
          const start = 50 - length * (1 - centred / 2);
          el.style.strokeDasharray = `0 ${start} ${length} ${100 - start - length}`;
        });
      }
      light.style.opacity = power;
      light.style.strokeDashoffset = 50 - head; // every line takes this one from the light
    };
    const frame = (now) => {
      raf = null;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const on = (wanted || hover) && onScreen && !reduced.matches;
      if (hover) head += ((((aim - head) % 100) + 150) % 100 - 50) * (1 - Math.exp(-dt * 12));
      else head = (head + (dt / LAP_S) * 100) % 100;
      centred += ((hover ? 1 : 0) - centred) * (1 - Math.exp(-dt * 10));
      if (Math.abs(centred - (hover ? 1 : 0)) < 0.004) centred = hover ? 1 : 0;
      power = Math.min(1, Math.max(0, power + ((on ? 1 : -1) * dt) / FADE_S));
      paint();
      if (on || power > 0) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (raf !== null || !onScreen || !(wanted || hover) || reduced.matches) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    run.current = (on) => {
      if (on === wanted) return;
      wanted = on;
      if (power === 0) head = 0;
      wake();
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
        wake();
      }
    };
    const leave = () => (hover = false);
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      wake();
    });
    const size = new ResizeObserver(fit);
    seen.observe(button);
    size.observe(button);
    reduced.addEventListener("change", wake);
    button.addEventListener("pointermove", follow);
    button.addEventListener("pointerleave", leave);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      run.current = () => {};
      seen.disconnect();
      size.disconnect();
      reduced.removeEventListener("change", wake);
      button.removeEventListener("pointermove", follow);
      button.removeEventListener("pointerleave", leave);
    };
  }, [inset]);

  const line = ({ colour, alpha }, i) => <rect key={i} x={16 + inset} y={16 + inset} pathLength="100" stroke={colour} strokeOpacity={alpha} />;
  // The blur is on a whole svg, and the svg is 16px bigger than the button on every side:
  // Safari ignores a blur on a part of an svg, and cuts it off where the drawing ends. The clear
  // path makes the drawing as big as the svg.
  const svg = "absolute -left-4 -top-4 w-[calc(100%+32px)] h-[calc(100%+32px)]";
  return (
    <span ref={lightRef} aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ opacity: 0 }}>
      <svg fill="none" strokeWidth="7" className={svg} style={{ filter: "blur(6px)" }}>
        <path d="M0 0h9999v999H0z" fill="transparent" />
        {SOFT.map(line)}
      </svg>
      <svg fill="none" strokeWidth="1.75" className={svg}>{CRISP.map(line)}</svg>
    </span>
  );
});

export default GlowEdge;
