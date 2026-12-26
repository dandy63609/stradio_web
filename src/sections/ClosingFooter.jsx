import React, { useEffect, useRef, useState } from "react";
import StepMountain from "../animations/StepMountain";
import { setNight } from "../lib/night";
import { visitorRun } from "../lib/visitorRun";
import BeamPill from "../components/BeamPill";
import RollingNumber from "../components/RollingNumber";

const CREDITS = [
  { role: "Music", name: "Dhani", href: "https://www.instagram.com/ddhann.wav/" },
  { role: "Code", name: "dandy63609", href: "https://github.com/dandy63609" },
  { name: "Yogs4R", href: "https://github.com/Yogs4R" },
];
const clamp = (v) => Math.min(1, Math.max(0, v));

/**
 * Last page. The lights go down while it arrives, so there is no edge above it, and the app's
 * Topo Shard mountain rises: the sample run, or the steps the visitor just made.
 */
export default function ClosingFooter({ onDownloadClick }) {
  const footerRef = useRef(null);
  const riseRef = useRef(0);
  const [run, setRun] = useState(null);
  const [drawn, setDrawn] = useState(false);
  const beamRef = useRef(null);
  const beamTimer = useRef(null);

  // The light draws the mountain, the numbers roll with it, then the lights of the button wake up
  const onDraw = () => {
    setDrawn(true);
    clearTimeout(beamTimer.current);
    beamTimer.current = setTimeout(() => beamRef.current?.run(true), 1050);
  };
  useEffect(() => () => clearTimeout(beamTimer.current), []);

  useEffect(() => {
    const footer = footerRef.current;
    let queued = false;
    const update = () => {
      queued = false;
      const { top } = footer.getBoundingClientRect();
      const seen = 1 - top / window.innerHeight; // 0: about to come in, 1: fills the screen
      const night = clamp((seen - 0.12) / 0.45);
      setNight("end", night * night * (3 - 2 * night));
      document.documentElement.style.setProperty("--leaving", clamp((seen - 0.06) / 0.36).toFixed(3));
      const rise = clamp((seen - 0.3) / 0.65);
      riseRef.current = 1 - (1 - rise) ** 3;
      if (seen > 0 && visitorRun.best) setRun((r) => (r?.steps === visitorRun.steps ? r : { ...visitorRun }));
    };
    const onScroll = () => {
      if (!queued) requestAnimationFrame(update);
      queued = true;
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      setNight("end", 0);
    };
  }, []);

  return (
    <footer
      ref={footerRef}
      id="team"
      className="relative z-[1] overflow-hidden text-white h-[100svh] min-h-[560px] flex flex-col"
      style={{ opacity: "var(--night, 0)" }}
    >
      <div className="relative flex-1 min-h-0 touch-pan-y">
        <StepMountain riseRef={riseRef} onDraw={onDraw} className="absolute inset-0 w-full h-full" />
      </div>

      <div className="relative w-full max-w-[1240px] mx-auto px-5 sm:px-10 pb-6 lg:pb-10">
        {run && (
          <p className={`mb-3 text-[16px] font-medium text-[#FF8E6E] transition-opacity duration-300 ${drawn ? "" : "opacity-0"}`}>
            Your <RollingNumber value={run.steps} play={drawn} /> steps, up to <RollingNumber value={run.best} play={drawn} /> a minute.
          </p>
        )}
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-10">
          <h2 className="font-display font-black italic text-[clamp(44px,14.6vw,104px)] lg:text-[clamp(72px,8vw,120px)] leading-[0.9] tracking-[-0.05em]">
            Next run,
            <br />
            bring the
            <br className="lg:hidden" /> band.
          </h2>
          <button
            type="button"
            onClick={() => onDownloadClick("footer_cta")}
            className="relative isolate mt-6 lg:mt-0 w-full sm:w-[210px] shrink-0 h-[58px] rounded-full text-white font-semibold text-[17px] cursor-pointer transition-transform duration-150 ease-out hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#FF8E6E]"
          >
            <BeamPill ref={beamRef} height={58} onDark />
            Get the App
          </button>
        </div>
        <p className="mt-4 lg:mt-8 flex flex-wrap items-center gap-x-4 text-[14px] text-white/65">
          {CREDITS.map((c) => (
            <a key={c.name} href={c.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-[44px] gap-1.5 hover:text-white">
              {c.role} <span className="font-semibold text-white">{c.name}</span>
            </a>
          ))}
        </p>
      </div>
    </footer>
  );
}
