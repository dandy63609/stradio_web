import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

const GLOW = 26; // How far the halo reaches, in px

/** A pill of w x h with a soft halo round it, as a picture: solid inside, `strength` just outside, then fading */
function softPill(w, h, strength) {
  let shown = 0;
  const layers = Array.from({ length: GLOW }, (_, i) => {
    const out = GLOW - i;
    const target = strength * (1 - out / (GLOW + 1)) ** 2.3;
    const alpha = (target - shown) / (1 - shown); // on top of the layers before it
    shown = target;
    return `<rect x="${i}" y="${i}" width="${w + out * 2}" height="${h + out * 2}" rx="${h / 2 + out}" opacity="${alpha.toFixed(4)}"/>`;
  });
  layers.push(`<rect x="${GLOW}" y="${GLOW}" width="${w}" height="${h}" rx="${h / 2}"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + GLOW * 2}" height="${h + GLOW * 2}">${layers.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * The "Get the App" button's surface: a dark pill with two lights that turn behind it, so a thin line
 * and a soft halo travel round its edge. Styles: .beam in motion.css.
 * Put it first inside a `relative isolate` pill button that is `height` px high; the text comes after.
 * run(true / false) starts and pauses it. It also pauses while the button is off screen.
 *
 * Only `transform: rotate()` moves, on one element, so the GPU does it without any script per frame.
 */
const BeamPill = forwardRef(function BeamPill({ height, onDark = false }, ref) {
  const beamRef = useRef(null);
  const run = useRef(() => {});
  useImperativeHandle(ref, () => ({ run: (on) => run.current(on) }), []);

  useEffect(() => {
    const beam = beamRef.current;
    const halo = beam.querySelector(".beam-halo");
    let wanted = false;
    let onScreen = false;
    const update = () => {
      if (wanted) beam.dataset.awake = "";
      beam.toggleAttribute("data-turning", wanted && onScreen);
    };
    run.current = (on) => {
      if (on === wanted) return;
      wanted = on;
      update();
    };
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    });
    const size = new ResizeObserver(() => {
      if (beam.offsetWidth) halo.style.maskImage = softPill(beam.offsetWidth, beam.offsetHeight, onDark ? 0.55 : 0.66);
    });
    seen.observe(beam);
    size.observe(beam);
    return () => {
      run.current = () => {};
      seen.disconnect();
      size.disconnect();
    };
  }, [onDark]);

  return (
    <span ref={beamRef} aria-hidden="true" className={`beam ${onDark ? "beam-on-dark" : ""}`} style={{ "--h": `${height}px`, "--glow": `${GLOW}px` }}>
      <span className="beam-pool" />
      <span className="beam-halo">
        <span className="beam-lights" />
      </span>
      <span className="beam-face" />
    </span>
  );
});

export default BeamPill;
