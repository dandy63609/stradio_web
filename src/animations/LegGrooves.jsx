import React, { useEffect, useRef, useState } from "react";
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

/**
 * Lines that follow his legs like the grooves of a record, with the sentence as the first one.
 * layout comes from mobileHeroLayout.js. The lines fade out before "the" and "Vibe."
 */
export default function LegGrooves({ layout }) {
  const textRef = useRef(null);
  const [length, setLength] = useState(0);
  const [still, setStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setStill(query.matches);
    // The length of one sentence, so the loop has no visible jump
    const measure = () => setLength(textRef.current?.getSubStringLength(0, PHRASE.length) ?? 0);
    measure();
    document.fonts?.ready.then(measure);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [layout]);

  const unit = 1000 / layout.dw;
  const x = (px) => (px - layout.dx) * unit;
  const y = (px) => (px - layout.dy) * unit;
  const under = y(layout.theBottom);
  const above = y(layout.vibeCap);
  const right = x(layout.width);
  const textSize = Math.max(GROOVE.TEXT_SIZE, GROOVE.TEXT_MIN * unit);

  return (
    <svg
      aria-hidden="true"
      className="absolute overflow-visible"
      style={{ left: layout.dx, top: layout.dy, width: layout.dw, height: layout.dh }}
      viewBox={`0 0 1000 ${GROOVE_HEIGHT}`}
      fill="none"
    >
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
        <path id="groove-type" d={TYPE_CURVE} />
      </defs>
      <g mask="url(#groove-ends)">
        <g mask="url(#groove-edge)" stroke="url(#groove-colour)" strokeWidth={GROOVE.LINE_WIDTH} strokeLinecap="round">
          {GROOVES.slice(0, GROOVE.LINES).map((d, i) => (
            <path
              key={d}
              d={d}
              className="leg-groove"
              opacity={GROOVE.LINE_STRENGTH * (1 - i / (GROOVE.LINES + 1.5))}
              style={{ animationDelay: `${i * 0.13}s` }}
            />
          ))}
        </g>
        <text
          ref={textRef}
          className="font-display"
          fill="#15151F"
          fontStyle="italic"
          fontWeight="700"
          fontSize={textSize}
          letterSpacing="0"
          style={{ whiteSpace: "pre" }}
        >
          <textPath href="#groove-type" startOffset={still ? 0 : -length}>
            {PHRASE.repeat(8)}
            {!still && length > 0 && (
              <animate attributeName="startOffset" from={-length} to="0" dur={`${GROOVE.TEXT_SECONDS}s`} repeatCount="indefinite" />
            )}
          </textPath>
        </text>
      </g>
    </svg>
  );
}
