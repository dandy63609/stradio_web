import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { clamp } from "../hooks/useScrollProgress";

// One run, told by the app's own screens. Scrolling is the run.
const STEPS = [
  {
    title: "Pick a sound.",
    lines: "Pick a\nsound.", // how the title breaks on desktop
    text: "From breakbeat to squeaky shoes. No account, no setup. Swipe and go.",
  },
  {
    title: "Run. You are the drummer.",
    lines: "Run.\nYou are\nthe drummer.",
    text: "Every step plays the kick. Pick up the pace and the band joins in. It keeps going with the screen locked.",
  },
  {
    title: "Share how it felt.",
    lines: "Share how\nit felt.",
    text: "Your cadence, distance and pace, on a card made for your story.",
  },
];
// The run on the share card
const RUN = { seconds: 32 * 60 + 40, km: 5.42, steps: 5096 };
const WALK_SPM = 108;
const RUN_SPM = 164;
const SCREEN = { w: 390, h: 844 }; // the app screens are drawn at this size
const BEZEL = 0.026;               // phone frame, as a fraction of its width

const ease = (t) => t * t * (3 - 2 * t);
const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function wavePath(amp, freq, phase, y) {
  let d = "";
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    d += `${i ? "L" : "M"}${(t * 360).toFixed(1)} ${(y + Math.sin(t * Math.PI * 2 * freq + phase) * amp * Math.sin(t * Math.PI)).toFixed(1)}`;
  }
  return d;
}

/** Fits the phone in the space left by the words */
function usePhoneWidth(viewRef, isDesktop) {
  const [width, setWidth] = useState(280);
  useLayoutEffect(() => {
    const view = viewRef.current;
    const update = () => {
      const { clientWidth: w, clientHeight: h } = view;
      const tall = SCREEN.h / SCREEN.w;
      setWidth(
        Math.round(
          isDesktop
            ? Math.min(350, (h - 72 - 84) / tall)
            : Math.min(340, w * 0.72, (h - 84 - 176) / tall)
        )
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(view);
    return () => observer.disconnect();
  }, [viewRef, isDesktop]);
  return width;
}

/**
 * Section 2. It shares the first page's stage: the runner fades out with the words and the phone
 * takes the middle, showing what the app does with every step.
 * draw(q, s): q = 0..1 arriving, s = 0..3 which part of the run.
 */
const RunDemo = forwardRef(function RunDemo({ isDesktop, scrubberRef }, ref) {
  const viewRef = useRef(null);
  const phoneRef = useRef(null);
  const screenRefs = useRef([]);
  const copyRefs = useRef([]);
  const sideRefs = useRef([]); // desktop: the text on the other side of the phone
  const barRefs = useRef([]);
  const progressRef = useRef(null);
  const knobRef = useRef(null);
  const live = useRef({});
  const state = useRef({ q: 0, s: 0, spm: WALK_SPM, steps: 0, shown: 0, energy: 0, phase: 0, last: 0, raf: null, wake: null });
  const width = usePhoneWidth(viewRef, isDesktop);

  useImperativeHandle(
    ref,
    () => ({
      draw(q, s) {
        const st = state.current;
        const view = viewRef.current;
        if ((q > 0.5) !== (st.q > 0.5)) {
          window.dispatchEvent(new CustomEvent("stradio:lab", { detail: { open: q > 0.5 } }));
        }
        st.q = q;
        st.s = s;
        view.style.visibility = q > 0.06 ? "visible" : "hidden";
        const rise = ease(clamp((q - 0.09) / 0.81));
        phoneRef.current.style.transform = `translate3d(0, ${(1 - rise) * 100}vh, 0) rotate(${(1 - rise) * 7}deg)`;

        // The thumb swipes at the end of part 1, then the next screen slides in
        const swipe = ease(clamp((s - 0.5) / 0.38));
        if (knobRef.current) knobRef.current.style.transform = `translateX(${swipe * 274}px)`;
        [0, clamp((s - 0.9) / 0.14), clamp((s - 1.93) / 0.14)].forEach((t, i) => {
          if (!i) return;
          const el = screenRefs.current[i];
          el.style.transform = `translate3d(0, ${(1 - ease(t)) * 100}%, 0)`;
          el.style.visibility = t > 0 ? "visible" : "hidden";
        });
        // One part at a time
        STEPS.forEach((_, i) => {
          const near = clamp(1 - (Math.abs(s - (i + 0.5)) - 0.38) / 0.12);
          const shown = i === 0 && s < 0.5 ? 1 : i === 2 && s > 2.5 ? 1 : near;
          const opacity = String(shown * clamp((q - 0.84) / 0.16));
          const shift = `translateY(${(1 - shown) * (s > i + 0.5 ? -14 : 14)}px)`;
          [copyRefs.current[i], sideRefs.current[i]].forEach((el) => {
            if (!el) return;
            el.style.opacity = opacity;
            if (isDesktop) el.style.transform = shift;
          });
        });
        barRefs.current.forEach((el, i) => {
          if (el) el.style.transform = `scaleX(${clamp(s - i)})`;
        });
        if (progressRef.current) progressRef.current.style.opacity = String(clamp((q - 0.8) / 0.2));

        // Part 2: the scroll runs the 32 minutes
        const t = clamp((s - 1.05) / 0.85);
        st.spm = WALK_SPM + (RUN_SPM - WALK_SPM) * ease(clamp((s - 0.95) / 0.35));
        const { time, km, count, pace } = live.current;
        if (time) {
          time.textContent = `LIVE • ${clock(t * RUN.seconds)}`;
          km.textContent = (t * RUN.km).toFixed(2);
          count.textContent = Math.round(t * RUN.steps).toLocaleString("en-US");
          pace.textContent = t > 0.02 ? "6:02" : "–";
        }
        if (q > 0.03) st.wake?.();
      },
    }),
    [isDesktop]
  );

  useEffect(() => {
    const st = state.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const frame = (now) => {
      st.raf = null;
      if (st.q <= 0.03 || !visible) return; // page 1 moves his legs from here
      const dt = Math.min(0.05, (now - (st.last || now)) / 1000);
      st.last = now;
      const before = Math.floor(st.steps);
      if (!reduced.matches) st.steps += (dt * st.spm) / 60;
      // One step is half of the 48-frame stride
      if (st.q < 0.25) scrubberRef.current?.draw((st.steps % 2) / 2, 1); // he is gone after that

      if (st.s > 0.85 && st.s < 2.1) {
        if (Math.floor(st.steps) !== before) st.energy = 1;
        st.energy *= Math.exp(-dt * 3.6);
        st.phase += dt * (1 + st.energy * 9);
        const l = live.current;
        l.spm.textContent = Math.round(st.spm);
        l.coral.setAttribute("d", wavePath(1.6 + st.energy * 34, 2.2, st.phase, 90));
        l.violet.setAttribute("d", wavePath(1.2 + st.energy * 26, 1.8, -st.phase * 0.85 + 1.4, 92));
        l.coral.style.opacity = 0.35 + st.energy * 0.65;
        l.violet.style.opacity = 0.28 + st.energy * 0.62;
        l.node.style.transform = `scale(${1 + st.energy * 0.6})`;
        l.ripple.style.transform = `scale(${0.6 + (1 - st.energy) * 2.4})`;
        l.ripple.style.opacity = st.energy * 0.8;
      }
      st.wake();
    };
    st.wake = () => {
      if (st.raf === null && visible) st.raf = requestAnimationFrame(frame);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      st.last = 0;
      if (visible && st.q > 0.03) st.wake();
    });
    observer.observe(viewRef.current.parentElement);
    return () => {
      if (st.raf !== null) cancelAnimationFrame(st.raf);
      st.raf = null;
      st.wake = null;
      observer.disconnect();
    };
  }, [scrubberRef]);

  const scale = (width * (1 - BEZEL * 2)) / SCREEN.w;
  const phone = (
    <div
      ref={phoneRef}
      className="relative shrink-0 bg-[#15151F] shadow-[0_0_0_1px_rgba(169,149,219,.35),0_40px_80px_-28px_rgba(21,21,31,0.45)] will-change-transform"
      style={{ width, padding: width * BEZEL, borderRadius: width * 0.15, transform: "translate3d(0, 105vh, 0)" }}
    >
      <div className="relative overflow-hidden bg-[#F5F0E8]" style={{ height: SCREEN.h * scale, borderRadius: width * 0.127 }}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: SCREEN.w, height: SCREEN.h, transform: `scale(${scale})` }}>
          <Screen src="start" alt="STRADIO before a run: the Breakbeat Fvnky sound pack, a cadence reading, and Swipe to start" refs={screenRefs} i={0}>
            <span ref={knobRef} className="absolute left-[36px] top-[763px] w-[44px] h-[44px] rounded-full bg-[#4A4956] border border-white/25 grid place-items-center text-[#F5F0E8]">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>
            </span>
          </Screen>
          <Screen src="live" alt="STRADIO during a run: live steps per minute, distance, pace and steps" refs={screenRefs} i={1}>
            <LiveRun live={live} />
          </Screen>
          <Screen src="share" alt="STRADIO after a run: the Topo Shard share card with 156 steps per minute, 5.42 km, 32:40 and 6:02 per km" refs={screenRefs} i={2} />
        </div>
        {/* Camera */}
        <span className="absolute left-1/2 -translate-x-1/2 rounded-full bg-[#0c0c12]" style={{ width: width * 0.036, height: width * 0.036, top: width * 0.032 }} />
      </div>
    </div>
  );

  return (
    <div ref={viewRef} className="absolute inset-x-0 top-0 h-[100svh] z-20 pointer-events-none text-[color:var(--ink)]" style={{ visibility: "hidden" }}>
      {isDesktop ? (
        <div className="h-full pt-[72px] flex flex-col items-center justify-center">
          <h2 className="sr-only">How a run with STRADIO goes</h2>
          {/* Title | phone | text. The two sides are equally wide, so the phone is exactly in the middle */}
          <div className="w-full max-w-[1400px] px-10 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-[clamp(32px,5vw,84px)]">
            <div className="grid grid-cols-[minmax(0,1fr)] justify-items-end text-right">
              {STEPS.map((step, i) => (
                <h3
                  key={step.title}
                  ref={(el) => (copyRefs.current[i] = el)}
                  className="[grid-area:1/1] self-center font-display font-black italic text-[clamp(38px,4.5vw,68px)] leading-[0.94] tracking-[-0.05em] whitespace-pre"
                  style={{ opacity: 0 }}
                >
                  {step.lines}
                </h3>
              ))}
            </div>
            {phone}
            <div className="grid grid-cols-[minmax(0,1fr)] justify-items-start">
              {STEPS.map((step, i) => (
                <p
                  key={step.title}
                  ref={(el) => (sideRefs.current[i] = el)}
                  className="[grid-area:1/1] self-center max-w-[310px] text-[17px] xl:text-[19px] leading-[1.5] text-pretty"
                  style={{ opacity: 0 }}
                >
                  {step.text}
                </p>
              ))}
            </div>
          </div>
          <Progress progressRef={progressRef} barRefs={barRefs} className="mt-7" />
        </div>
      ) : (
        <div className="h-full pt-[76px] pb-3 flex flex-col items-center justify-center">
          {phone}
          <h2 className="sr-only">How a run with STRADIO goes</h2>
          <Progress progressRef={progressRef} barRefs={barRefs} className="mt-5" />
          {/* As tall as the longest text, so the phone and the words sit in the middle together */}
          <ol className="relative w-full h-[118px] sm:h-[104px]">
            {STEPS.map((step, i) => (
              <li key={step.title} ref={(el) => (copyRefs.current[i] = el)} className="absolute inset-x-0 top-3.5 px-7 text-center" style={{ opacity: 0 }}>
                <h3 className="font-display font-bold text-[21px] sm:text-[26px] leading-[1.15] tracking-[-0.03em]">{step.title}</h3>
                <p className="mt-1.5 mx-auto max-w-[330px] sm:max-w-[420px] text-[14.5px] sm:text-[17px] leading-[1.42] opacity-75">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
});

function Progress({ progressRef, barRefs, className }) {
  return (
    <div ref={progressRef} className={`flex gap-1.5 w-[132px] ${className}`} aria-hidden="true" style={{ opacity: 0 }}>
      {STEPS.map((step, i) => (
        <span key={step.title} className="flex-1 h-[3px] rounded-full bg-current/15 overflow-hidden">
          <span ref={(el) => (barRefs.current[i] = el)} className="block h-full bg-current origin-left" style={{ transform: "scaleX(0)" }} />
        </span>
      ))}
    </div>
  );
}

function Screen({ src, alt, refs, i, children }) {
  return (
    <div ref={(el) => (refs.current[i] = el)} className="absolute inset-0 overflow-hidden" style={i ? { visibility: "hidden" } : undefined}>
      <img src={`/assets/images/app/${src}.webp`} alt={alt} width={SCREEN.w} height={SCREEN.h} decoding="async" className="block w-full h-full" />
      {children}
    </div>
  );
}

/** The parts of the app's run screen that move. Positions are the app's own, in its 390 x 844 px */
function LiveRun({ live }) {
  const set = (name) => (el) => {
    live.current[name] = el;
  };
  const value = "absolute top-[674px] leading-[39px] font-sora font-semibold text-[26px] tracking-[-0.65px]";
  return (
    <div aria-hidden="true" className="absolute inset-0 text-[#191923]">
      <span ref={set("time")} className="absolute left-[211px] top-[60px] leading-[16px] text-[10.5px] font-semibold tracking-[0.5px] whitespace-nowrap tabular-nums">LIVE • 00:00</span>
      <p className="absolute inset-x-0 top-[96px] flex justify-center items-baseline gap-2">
        <span ref={set("spm")} className="font-sora font-medium text-[72px] leading-[72px] tracking-[-3.6px]">{WALK_SPM}</span>
        <span className="font-semibold text-[15px] tracking-[0.75px] text-[#625D72]">SPM</span>
      </p>
      <svg className="absolute left-[15px] top-[317px] w-[360px] h-[190px] overflow-visible" viewBox="0 0 360 180" fill="none">
        <defs>
          <linearGradient id="run-coral"><stop stopColor="#FF765F" stopOpacity=".05" /><stop offset=".35" stopColor="#FC745D" stopOpacity=".55" /><stop offset=".65" stopColor="#B53D28" stopOpacity=".9" /><stop offset="1" stopColor="#FF765F" stopOpacity=".1" /></linearGradient>
          <linearGradient id="run-violet"><stop stopColor="#46509E" stopOpacity=".05" /><stop offset=".4" stopColor="#46509E" stopOpacity=".8" /><stop offset=".7" stopColor="#8C79BD" stopOpacity=".55" /><stop offset="1" stopColor="#D0BCFF" stopOpacity=".1" /></linearGradient>
        </defs>
        <path ref={set("violet")} d="M0 90H360" stroke="url(#run-violet)" strokeWidth="2.2" strokeLinecap="round" />
        <path ref={set("coral")} d="M0 90H360" stroke="url(#run-coral)" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {/* On top of the wave, so it doesn't cross the text */}
      <span className="absolute left-[67px] top-[404px] leading-[16px] bg-[#F5F0E8] text-[9.5px] font-medium text-[#625D72]">270°</span>
      <span className="absolute right-[67px] top-[404px] leading-[16px] bg-[#F5F0E8] text-[9.5px] font-medium text-[#625D72]">90°</span>
      <span ref={set("ripple")} className="absolute left-[179px] top-[396px] w-[32px] h-[32px] rounded-full border-2 border-[#FC745D]/70" style={{ opacity: 0 }} />
      <span ref={set("node")} className="absolute left-[190px] top-[407px] w-[10px] h-[10px] rounded-full bg-[#FC745D] shadow-[0_0_8px_rgba(252,116,93,0.45)]" />
      <span className="absolute left-1/2 -translate-x-1/2 top-[608px] h-[24px] px-3 rounded-full bg-[#FAF7F2]/85 border border-[#DFD9CE] flex items-center gap-1.5 text-[9.5px] font-medium tracking-[0.5px] text-[#625D72] whitespace-nowrap">
        <i className="w-1.5 h-1.5 rounded-full bg-[#FC745D]" /> ACTIVE • BREAKBEAT FVNKY
      </span>
      <span ref={set("km")} className={`${value} right-[290px]`}>0.00</span>
      <span ref={set("pace")} className={`${value} right-[178px]`}>–</span>
      <span ref={set("count")} className={`${value} left-[258px] w-[100px] text-center`}>0</span>
    </div>
  );
}

export default RunDemo;
