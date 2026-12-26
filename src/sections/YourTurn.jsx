import React, { useEffect, useRef, useState } from "react";
import { JOG_ENTRY_SPM, JOG_EXIT_HOLD_MS, JOG_EXIT_SPM } from "../lib/stepDetector";
import { closePack, openPack, playKick, setTrack, warmKick } from "../lib/packAudio";
import { askForMotion, listenForSteps, motionIsAllowed } from "../lib/phoneSteps";
import { getNight, setNight } from "../lib/night";
import { addStep } from "../lib/visitorRun";
import Swap from "../components/Swap";

const FULL = 200;     // steps a minute for one full turn of the dial
const MARKS = 100;
const RINGS = 13;     // contour lines around the dial
const CORAL = [255, 118, 95];
const VIOLET = [169, 149, 219];
const INK = [21, 21, 31];
const LIGHT = [245, 245, 247];
// The number stands on white, so its coral and violet are deeper
const DEEP_CORAL = [224, 78, 54];
const DEEP_VIOLET = [91, 69, 168];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

const SAY = {
  start: "Tap the beat.",
  more: "Keep going. Or run on the spot.",
  slow: "That's your kick. Go faster.",
  band: "The band is in.",
  gone: "They left. Bring them back.",
};

/**
 * Phones and tablets: the visitor is the runner. A tap or a real step plays the app's kick, and the
 * app's own rules bring the music in: from 130 steps a minute, out after 3 seconds under 120.
 */
export default function YourTurn() {
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const padRef = useRef(null);
  const countRef = useRef(null);
  const step = useRef(() => {});
  const wake = useRef(() => {});
  const [say, setSay] = useState("start");
  const [started, setStarted] = useState(false);
  const [askMotion, setAskMotion] = useState(false);
  const stopMotion = useRef(null);

  const hearSteps = () => {
    stopMotion.current ??= listenForSteps(() => step.current("motion"));
  };

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    const pad = padRef.current;
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const steps = [];     // times of the last steps
    const waves = [];     // rings of movement that leave the dial
    let size = null;
    let playing = false;
    let everPlayed = false;
    let below = null;
    let level = 0;        // how much the band is in, 0..1
    let shown = 0;        // the number on the dial, eased
    let lastTap = -1e4;
    let armed = false;    // sound may play
    let visible = false;
    let raf = null;
    let last = 0;
    let written = "";
    let said = "start";

    const cadence = (now) => {
      const recent = steps.filter((t) => t > now - 3000);
      if (recent.length < 4 || now - recent[recent.length - 1] > 1400) return 0;
      return (60000 * (recent.length - 1)) / (recent[recent.length - 1] - recent[0]);
    };

    step.current = (from) => {
      const now = performance.now();
      if (from === "tap") {
        lastTap = now;
        if (!armed) {
          armed = true;
          setStarted(true);
          motionIsAllowed().then((yes) => (yes ? hearSteps() : setAskMotion(true)));
        }
        window.dispatchEvent(new CustomEvent("stradio:step", { detail: { power: 1 } })); // the site's song stops
        openPack();
        navigator.vibrate?.(10);
      } else if (!armed || !visible || now - lastTap < 1200) {
        return; // tapping also shakes the phone
      }
      steps.push(now);
      while (steps[0] < now - 6000) steps.shift();
      playKick();
      waves.push(now);
      if (waves.length > 9) waves.shift();
      addStep(Math.round(cadence(now)));
      pad.animate?.([{ transform: "scale(.955)" }, { transform: "scale(1)" }], { duration: 260, easing: "cubic-bezier(.2,1.6,.4,1)" });
      wake.current();
    };

    const measure = () => {
      const w = section.clientWidth;
      const h = section.clientHeight;
      if (!w) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = section.getBoundingClientRect();
      const p = pad.getBoundingClientRect();
      const middle = (el) => {
        const b = el.getBoundingClientRect();
        return b.top - s.top + b.height / 2;
      };
      size = { title: middle(section.querySelector("h2")), status: middle(section.querySelector("[aria-live]")), w, h, x: p.left - s.left + p.width / 2, y: p.top - s.top + p.height / 2, r: pad.offsetWidth / 2 };
      paint(performance.now());
    };

    const paint = (now) => {
      if (!size) return;
      const { w, h, x, y, r } = size;
      const night = getNight();
      const line = mix(INK, LIGHT, night);
      ctx.clearRect(0, 0, w, h);
      const calm = reduced.matches;

      // Contour lines: a step travels out through them like a stone in water
      const reach = Math.hypot(w, h) * 0.62;
      const gap = (reach - r * 1.2) / RINGS;
      for (let i = 0; i < RINGS; i++) {
        const base = r * 1.2 + i * gap;
        let hit = 0;
        if (!calm) {
          for (const born of waves) {
            const age = (now - born) / 1000;
            if (age > 2.2) continue;
            const front = r + age * reach * 0.75;
            hit += Math.exp(-(((base - front) / (gap * 1.5)) ** 2)) * Math.exp(-age * 1.1);
          }
        }
        hit = Math.min(1.4, hit);
        const far = i / (RINGS - 1);
        const t = calm ? 0 : now / 1000;
        const wobble = 3 + far * 26 + level * 10;
        ctx.beginPath();
        for (let k = 0; k <= 96; k++) {
          const a = (k / 96) * Math.PI * 2;
          const bend =
            Math.sin(a * 3 + i * 0.35 + t * 0.35) * 0.55 +
            Math.sin(a * 5 - i * 0.5 - t * 0.28) * 0.3 +
            Math.sin(a * 2 - i * 0.22 + t * 0.2) * 0.45;
          const rr = base + bend * wobble + hit * (9 + level * 12);
          ctx[k ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        ctx.closePath();
        const colour = mix(line, mix(CORAL, VIOLET, far), clamp(hit * 1.6 + level * 0.85));
        ctx.strokeStyle = rgba(colour, clamp(0.13 * (1 - far * 0.55) + hit * 0.75 + level * 0.32 * (1 - far * 0.4)));
        ctx.lineWidth = 1 + Math.min(1, hit) * 1.4;
        ctx.stroke();
      }

      // Keep the lines away from the words
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      for (const [cy, rx, ry] of [[size.title, w * 0.44, 46], [size.status, w * 0.4, 34]]) {
        ctx.save();
        ctx.translate(x, cy);
        ctx.scale(rx, ry);
        const hole = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        hole.addColorStop(0, "rgba(0,0,0,.95)");
        hole.addColorStop(0.6, "rgba(0,0,0,.8)");
        hole.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hole;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      ctx.restore();

      // The band lights the stage, brighter on every step
      if (level > 0) {
        const beat = calm || !waves.length ? 0 : Math.exp(-(now - waves[waves.length - 1]) / 260);
        const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, Math.max(w, h) * 0.75);
        const power = level * (0.34 + beat * 0.2);
        glow.addColorStop(0, rgba(CORAL, power));
        glow.addColorStop(0.35, `rgba(150,92,200,${power * 0.75})`);
        glow.addColorStop(1, "rgba(80,60,170,0)");
        ctx.save();
        ctx.globalCompositeOperation = "destination-over"; // behind the lines
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // The app's dial: marks light up as you speed up, and rise around your speed
      const gate = JOG_ENTRY_SPM / FULL;
      const lit = shown / FULL;
      const tone = mix(CORAL, VIOLET, clamp((shown - 90) / 60));
      const here = clamp((shown - 20) / 40);
      if (here > 0) {
        const a = lit * Math.PI * 2 - Math.PI / 2;
        const hx = x + Math.cos(a) * (r - 8);
        const hy = y + Math.sin(a) * (r - 8);
        const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 34);
        glow.addColorStop(0, rgba(tone, 0.5 * here));
        glow.addColorStop(1, rgba(tone, 0));
        ctx.fillStyle = glow;
        ctx.fillRect(hx - 34, hy - 34, 68, 68);
      }
      for (let i = 0; i < MARKS; i++) {
        const f = i / MARKS;
        const a = f * Math.PI * 2 - Math.PI / 2;
        const isGate = Math.abs(f - gate) < 0.5 / MARKS;
        const on = lit > 0 && f <= lit;
        let away = Math.abs(i - lit * MARKS);
        away = Math.min(away, MARKS - away);
        const near = here * Math.exp(-((away / 3.2) ** 2));
        const up = calm ? 0 : near;
        const long = (isGate ? 22 : i % 10 === 0 ? 13 : 8) + up * (isGate ? 2 : 10);
        ctx.strokeStyle = isGate
          ? rgba(mix(CORAL, LIGHT, level * 0.4), 1)
          : on
          ? rgba(f > gate ? VIOLET : CORAL, 1)
          : rgba(mix(line, tone, near), (i % 10 === 0 ? 0.5 : 0.22) + near * 0.5);
        ctx.lineWidth = isGate ? 3 : (on ? 2.4 : 1.3) + up * 0.8;
        ctx.lineCap = "round";
        const outer = r - 6 + (isGate ? 6 : up * 5);
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * outer, y + Math.sin(a) * outer);
        ctx.lineTo(x + Math.cos(a) * (outer - long), y + Math.sin(a) * (outer - long));
        ctx.stroke();
      }
    };

    const frame = (now) => {
      raf = null;
      if (!visible) return;
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      const spm = cadence(now);

      if (!playing && spm >= JOG_ENTRY_SPM) {
        playing = true;
        everPlayed = true;
        below = null;
        navigator.vibrate?.([18, 50, 30]);
      } else if (playing && spm < JOG_EXIT_SPM) {
        below ??= now;
        if (now - below >= JOG_EXIT_HOLD_MS) playing = false;
      } else {
        below = null;
      }
      setTrack(playing);
      level = clamp(level + ((playing ? 1 : -1) * dt) / 0.9);
      shown += (spm - shown) * (1 - Math.exp(-dt * 7));
      if (shown < 1) shown = 0;

      const text = shown > 40 ? String(Math.round(shown)) : armed ? "–" : "Tap";
      if (text !== written) {
        written = text;
        countRef.current.textContent = text;
      }
      countRef.current.style.color = rgba(
        shown < 90 ? mix(INK, DEEP_CORAL, clamp((shown - 40) / 20)) : mix(DEEP_CORAL, DEEP_VIOLET, clamp((shown - 90) / 60)),
        1
      );
      const next = playing ? "band" : everPlayed ? "gone" : steps.length > 5 && spm > 0 ? "slow" : armed ? "more" : "start";
      if (next !== said) {
        said = next;
        setSay(next);
      }
      paint(now);
      const busy = playing || level > 0 || shown > 0 || (waves.length && now - waves[waves.length - 1] < 2300);
      if (busy || !reduced.matches) wake.current();
    };
    wake.current = () => {
      if (raf === null && visible) raf = requestAnimationFrame(frame);
    };

    // The lights go down while this page scrolls in, and stay down until the end
    let queued = false;
    const dim = () => {
      queued = false;
      const { top, height } = section.getBoundingClientRect();
      const t = height ? clamp((0.82 - top / window.innerHeight) / 0.52) : 0; // 0 on desktop, where it is hidden
      setNight("turn", t * t * (3 - 2 * t));
    };
    const onScroll = () => {
      if (!queued) requestAnimationFrame(dim);
      queued = true;
    };
    dim();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(section);
    document.fonts?.ready.then(measure);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      last = 0;
      if (visible) {
        warmKick();
        wake.current();
      } else {
        playing = false;
        level = 0;
        setTrack(false);
        if (armed) closePack();
      }
    });
    seen.observe(section);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
      visible = false;
      resize.disconnect();
      seen.disconnect();
      stopMotion.current?.();
      stopMotion.current = null;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      setNight("turn", 0);
      closePack();
    };
  }, []);

  const asking = askMotion && (say === "more" || say === "gone");
  return (
    <section
      ref={sectionRef}
      data-own-sound
      aria-labelledby="your-turn"
      className="lg:hidden relative z-[1] h-[100svh] min-h-[540px] overflow-hidden text-[color:var(--ink)] flex flex-col items-center px-5 pt-[92px] pb-7"
      style={{ opacity: "calc(1 - var(--leaving, 0))" }}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 w-full h-full" />
      <h2 id="your-turn" className="relative font-display font-black italic text-[clamp(46px,15.5vw,104px)] leading-[0.9] tracking-[-0.05em]">
        Your turn.
      </h2>

      <div className="relative flex-1 w-full grid place-items-center">
        <button
          ref={padRef}
          type="button"
          aria-label="Play a step"
          onPointerDown={(e) => {
            if (e.button === 0) step.current("tap");
          }}
          onClick={openPack} // touch screens only allow sound once the finger lifts
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat) step.current("tap");
          }}
          className="relative w-[min(76vw,46svh)] aspect-square rounded-full cursor-pointer select-none touch-pan-y [-webkit-tap-highlight-color:transparent] outline-offset-8 focus-visible:outline-3 focus-visible:outline-[#8652A4]"
        >
          <span
            className="absolute inset-[15%] rounded-full grid place-content-center text-center text-[#15151F] shadow-[0_18px_40px_-14px_rgba(70,80,158,.45),inset_0_2px_3px_#fff,inset_0_0_0_1px_rgba(21,21,31,.1)]"
            style={{ background: "radial-gradient(circle at 34% 24%, #fff, #FAF8F6 55%, #ECE6EF)" }}
          >
            <span ref={countRef} className="block font-display font-black italic text-[min(19vw,11.5svh)] leading-[0.95] tracking-[-0.06em] tabular-nums pr-[0.06em]">Tap</span>
            <span className={`block mt-1 text-[13px] font-medium text-[#15151F]/70 transition-opacity duration-300 ${started ? "" : "opacity-0"}`}>steps a minute</span>
          </span>
          {/* Where the band joins */}
          <span aria-hidden="true" className="absolute text-[14px] font-bold tabular-nums -translate-x-full" style={{ left: "6%", top: "81%" }}>
            {JOG_ENTRY_SPM}
          </span>
        </button>
      </div>

      <p aria-live="polite" className="relative min-h-[52px] flex items-center text-center text-[19px] font-semibold tracking-[-0.02em]">
        <Swap as="span" id={asking ? "ask" : say}>
          {asking ? (
            <button
              type="button"
              onClick={async () => {
                setAskMotion(false);
                if (await askForMotion()) hearSteps();
              }}
              className="h-[48px] px-6 rounded-full border border-current/30 cursor-pointer"
            >
              Use my real steps
            </button>
          ) : (
            SAY[say]
          )}
        </Swap>
      </p>
    </section>
  );
}
