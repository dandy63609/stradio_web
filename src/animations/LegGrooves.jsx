import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { clamp } from "../hooks/useScrollProgress";
import { GROOVE_HEIGHT, GROOVES, TYPE_CURVE } from "./grooveCurves";

// ===================================================================
// GROOVE CONTROLS (phones: the type and lines around his legs):
// ===================================================================
const GROOVE = {
  TEXT: "movement becomes music.",
  TEXT_SIZE: 38,      // 1000 = the width of the runner's frame
  TEXT_MIN: 13.5,     // Never smaller than this on the screen, in px
  TEXT_SECONDS: 14,   // Time for the sentence to travel its own length. Higher = calmer
  LINES: 10,          // How many lines (0 to 10)
  LINE_WIDTH: 3.2,
  LINE_STRENGTH: 0.9, // First line. They get lighter further away from him
};
const PHRASE = `${GROOVE.TEXT}\u00a0\u00a0 `;
const FRAME_MS = 30; // The sentence moves about 14 px a second, so 30 pictures a second are plenty
const MAX_DENSITY = 2; // Moving type this small does not get better above 2 pixels per px
const BEATS = [[0, 3], [3, 6], [6, 10]]; // Lines that beat together, from his leg outwards

/**
 * The sentence, written along the path on a canvas. Letters are drawn once and then only placed,
 * which costs far less than letting the browser lay out text on a path for every frame.
 * place: { x, y, w, h } the part of the drawing to show, in units. scale: device pixels per unit.
 * seen(x, y): how visible a letter is there, 0..1.
 */
function createWriter(canvas, { place, scale, textSize, seen }) {
  canvas.width = Math.round(place.w * scale);
  canvas.height = Math.round(place.h * scale);
  const ctx = canvas.getContext("2d");

  // The path as a table: where it is and which way it goes, for every unit of its length
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", TYPE_CURVE);
  const total = path.getTotalLength();
  const points = Array.from({ length: Math.floor(total) + 1 }, (_, i) => path.getPointAtLength(i));

  // Every letter once, a bit larger, so it stays sharp when it is turned
  const big = scale * 1.5;
  const cell = Math.ceil(textSize * 1.7 * big);
  const base = Math.round(cell * 0.68);
  const side = Math.round(cell * 0.25);
  const letters = [...new Set(PHRASE)].filter((c) => c.trim());
  const sheet = document.createElement("canvas");
  sheet.width = cell * letters.length;
  sheet.height = cell;
  const pen = sheet.getContext("2d");
  const font = `italic 700 ${textSize * big}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  pen.font = font;
  pen.fillStyle = "#15151F";
  letters.forEach((c, i) => pen.fillText(c, i * cell + side, base));
  const along = (n) => pen.measureText(PHRASE.slice(0, n)).width / big; // with kerning
  const length = along(PHRASE.length);
  const glyphs = [...PHRASE].flatMap((c, i) => {
    const start = along(i);
    return c.trim() ? [{ cell: letters.indexOf(c), start, half: (along(i + 1) - start) / 2 }] : [];
  });

  const size = cell / big;
  return {
    length,
    draw(offset) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let from = offset - length; from < total; from += length) {
        for (const g of glyphs) {
          const at = from + g.start + g.half;
          if (at < 1 || at >= total - 1) continue;
          const i = Math.floor(at);
          const p = points[i];
          const q = points[i + 1];
          const a = points[Math.max(0, i - 1)];
          const b = points[Math.min(points.length - 1, i + 2)];
          const turn = Math.hypot(b.x - a.x, b.y - a.y);
          const c = ((b.x - a.x) / turn) * scale;
          const s = ((b.y - a.y) / turn) * scale;
          const x = p.x + (q.x - p.x) * (at - i);
          const y = p.y + (q.y - p.y) * (at - i);
          const alpha = seen(x, y);
          if (alpha <= 0) continue;
          ctx.globalAlpha = alpha;
          ctx.setTransform(c, s, -s, c, (x - place.x) * scale, (y - place.y) * scale);
          ctx.drawImage(sheet, g.cell * cell, 0, cell, cell, -g.half - side / big, -base / big, size, size);
        }
      }
    },
  };
}

/**
 * Lines that follow his legs like the grooves of a record, with the sentence as the first one.
 * layout comes from mobileHeroLayout.js. The lines fade out before "the" and "Vibe."
 * run(true / false): move only while they can be seen.
 */
const LegGrooves = forwardRef(function LegGrooves({ layout }, ref) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const wanted = useRef(false);
  const update = useRef(() => {});
  useImperativeHandle(
    ref,
    () => ({
      run(on) {
        if (on === wanted.current) return;
        wanted.current = on;
        update.current();
      },
    }),
    []
  );

  const unit = 1000 / layout.dw;
  const x = (px) => (px - layout.dx) * unit;
  const y = (px) => (px - layout.dy) * unit;
  const under = y(layout.theBottom);
  const above = y(layout.vibeCap);
  const right = x(layout.width);
  const textSize = Math.max(GROOVE.TEXT_SIZE, GROOVE.TEXT_MIN * unit);
  // The part of the drawing with letters in it: TYPE_CURVE goes from x 345 to 854
  const top = Math.min(under, 773 - textSize);
  const place = { x: 345 - textSize, y: top, w: Math.min(right, 854 + textSize) - 345 + textSize, h: above - top };

  useEffect(() => {
    const canvas = canvasRef.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scale = Math.min(MAX_DENSITY, window.devicePixelRatio || 1) / unit;
    let writer = null;
    let raf = null;
    let last = 0;
    let offset = 0;
    let dead = false;

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      offset = (offset + ((now - last) / 1000 / GROOVE.TEXT_SECONDS) * writer.length) % writer.length;
      last = now;
      writer.draw(offset);
    };
    update.current = () => {
      const moving = wanted.current && writer !== null && !reduced.matches;
      boxRef.current?.toggleAttribute("data-moving", moving);
      if (moving && raf === null) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else if (!moving && raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    };
    // Between his legs, then behind the back one. The same fades as the lines (#groove-ends)
    const seen = (px, py) => {
            const out = clamp((above - 12 - py) / 93);
      return px < 560 ? out : Math.min(out, clamp((py - under) / 90));
    };
    const start = () => {
      if (dead) return;
      writer = createWriter(canvas, { place, scale, textSize, seen });
      writer.draw(offset);
      update.current();
    };
    const font = 'italic 700 20px "Inter"';
    document.fonts.load(font).then(start, start);
    const onMotion = () => update.current();
    reduced.addEventListener("change", onMotion);
    return () => {
      dead = true;
      if (raf !== null) cancelAnimationFrame(raf);
      update.current = () => {};
      reduced.removeEventListener("change", onMotion);
    };
    // Everything else follows from layout
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout]);

  const box = { viewBox: `0 0 1000 ${GROOVE_HEIGHT}`, fill: "none", className: "absolute inset-0 w-full h-full overflow-visible" };
  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="absolute"
      style={{ left: layout.dx, top: layout.dy, width: layout.dw, height: layout.dh }}
    >
      <svg {...box}>
        <defs>
        <linearGradient id="groove-colour" gradientUnits="userSpaceOnUse" x1="900" y1="450" x2="260" y2="1050">
          <stop stopColor="#5B45A8" />
          <stop offset="0.5" stopColor="#C73C71" />
          <stop offset="1" stopColor="#F0624A" />
        </linearGradient>
        <linearGradient id="groove-top" gradientUnits="userSpaceOnUse" x1="0" y1={under} x2="0" y2={under + 90}>
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <linearGradient id="groove-bottom" gradientUnits="userSpaceOnUse" x1="0" y1={above - 105} x2="0" y2={above - 12}>
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="groove-side" gradientUnits="userSpaceOnUse" x1={right - 150} y1="0" x2={right - 10} y2="0">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="groove-ends" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height={GROOVE_HEIGHT}>
          {/* Between his legs, then behind the back one */}
          <rect x="0" y="0" width="560" height={above - 105} fill="#fff" />
          <rect x="560" y={under} width="640" height={above - 105 - under} fill="url(#groove-top)" />
          <rect x="0" y={above - 105} width="1200" height="105" fill="url(#groove-bottom)" />
        </mask>
        <mask id="groove-edge" maskUnits="userSpaceOnUse" x="0" y="0" width="1200" height={GROOVE_HEIGHT}>
          <rect x="0" y="0" width="1200" height={GROOVE_HEIGHT} fill="url(#groove-side)" />
        </mask>
        </defs>
      </svg>
      {BEATS.map(([from, to]) => (
        <svg key={from} {...box} className={`${box.className} leg-groove`} style={{ animationDelay: `${((from + to - 1) / 2) * 0.13}s` }}>
          <g mask="url(#groove-ends)">
            <g mask="url(#groove-edge)" stroke="url(#groove-colour)" strokeWidth={GROOVE.LINE_WIDTH} strokeLinecap="round">
              {GROOVES.slice(from, Math.min(to, GROOVE.LINES)).map((d, i) => (
                <path key={d} d={d} opacity={GROOVE.LINE_STRENGTH * (1 - (from + i) / (GROOVE.LINES + 1.5))} />
              ))}
            </g>
          </g>
        </svg>
      ))}
      <canvas
        ref={canvasRef}
        className="absolute"
        style={{ left: place.x / unit, top: place.y / unit, width: place.w / unit, height: place.h / unit }}
      />
    </div>
  );
});

export default LegGrooves;
