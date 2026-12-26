import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import RunnerCanvasScrubber, { MOBILE_RUNNER_CONFIG, getDesktopPlace } from "../animations/RunnerCanvasScrubber";
import LegEnergy from "../animations/LegEnergy";
import LegGrooves from "../animations/LegGrooves";
import { bottomSpace, fitMobileHero, measureWords, placeAroundLegs } from "../animations/mobileHeroLayout";
import NotBackedByYC from "../components/NotBackedByYC";
import GlowEdge from "../components/GlowEdge";
import RunDemo from "./RunDemo";
import { clamp, rangeProgress } from "../hooks/useScrollProgress";

gsap.registerPlugin(ScrollTrigger);

/**
 * Tracks Tailwind's `lg` breakpoint (min-width: 1024px) so only one canvas mounts
 */
function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia("(min-width: 1024px)").matches;
  });

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const handleChange = (e) => setIsDesktop(e.matches);
    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  return isDesktop;
}

// The stage stays pinned while the page scrolls this far, in screens:
//   0 -> 1          first page (runner scrubs, words arrive)
//   1 -> 1.15       first page rests
//   1.15 -> 1.8     he and the words fade, the phone comes in
//   1.8 -> 4.5      section 2: one run, in three parts
const BRIDGE_START = 1.15;
const BRIDGE_LENGTH = 0.65;
const DEMO_LENGTH = 2.7;
const STAGE_SCREENS = BRIDGE_START + BRIDGE_LENGTH + DEMO_LENGTH;

/**
 * Desktop: where he stands in the last frame, for the energy on his legs
 */
function useDesktopPlace(textRef, enabled) {
  const [place, setPlace] = useState(null);
  useLayoutEffect(() => {
    if (!enabled) return undefined;
    const update = () => {
      const stage = textRef.current?.closest("[data-stage]");
      if (!stage) return;
      setPlace(getDesktopPlace(stage.clientWidth, window.innerHeight, textRef.current.getBoundingClientRect().left));
    };
    update();
    document.fonts?.ready.then(update);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [textRef, enabled]);
  return place;
}

/**
 * Works out the phone layout again whenever the screen or the font changes
 */
function useMobileHeroLayout(viewRef, enabled) {
  const [layout, setLayout] = useState(null);

  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!enabled || !view) return undefined;
    let active = true;
    const update = () => {
      if (!active || !view.clientWidth) return;
      const family = getComputedStyle(view).getPropertyValue("--font-display") || "Inter, sans-serif";
      const { clientWidth, clientHeight } = view;
      const bottom = clientHeight - bottomSpace(clientWidth, clientHeight);
      const words = measureWords(family);
      const page1 = fitMobileHero(clientWidth, bottom, words);
      setLayout({ ...placeAroundLegs(clientWidth, bottom, page1, words, clientHeight - 92), dy: MOBILE_RUNNER_CONFIG.LAST_FRAME_Y });
    };
    update();
    document.fonts?.ready.then(update);
    const observer = new ResizeObserver(update);
    observer.observe(view);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [viewRef, enabled]);

  return layout;
}

export default function HeroTransformationSection({ onDownloadClick }) {
  const containerRef = useRef(null);
  const indicatorRef = useRef(null);
  const chevronRef = useRef(null);
  const desktopViewRef = useRef(null);
  const mobileViewRef = useRef(null);
  const desktopGroupARef = useRef(null);
  const desktopGroupBRef = useRef(null);
  const mobileGroupBRef = useRef(null);
  const mobileGroupCRef = useRef(null);
  const scrubberRef = useRef(null);
  const desktopTextRef = useRef(null);
  const mobileWordsRef = useRef(null);
  const runnerRef = useRef(null);
  const energyRef = useRef(null);
  const demoRef = useRef(null);
  const applyRef = useRef(null);
  const desktopGlowRef = useRef(null);
  const mobileGlowRef = useRef(null);
  const glowedRef = useRef(false);
  const reducedMotionRef = useRef(
    typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  const isDesktop = useIsDesktop();
  const mobileLayout = useMobileHeroLayout(mobileViewRef, !isDesktop);
  const desktopPlace = useDesktopPlace(desktopTextRef, isDesktop);

  const isInitialSettled =
    typeof window !== "undefined" &&
    (new URLSearchParams(window.location.search).get("scroll") === "1" ||
      new URLSearchParams(window.location.search).get("scene") === "1");

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotionRef.current = mq.matches;
    let currentProgress = isInitialSettled ? 1 : 0;

    const applyGroupStyle = (el, t, yOffset, reduce) => {
      if (!el) return;
      el.style.opacity = String(t);
      el.style.transform = reduce
        ? "translate3d(0, 0, 0)"
        : `translate3d(0, ${(1 - t) * yOffset}px, 0)`;
    };

    // travel: how many screens the pinned stage has been scrolled
    const applyHeroProgress = (travel) => {
      currentProgress = travel;
      const p = Math.min(1, travel);
      const q = clamp((travel - BRIDGE_START) / BRIDGE_LENGTH);
      const reduce = reducedMotionRef.current;

      // Frame scrubber completes all 48 frames smoothly across scroll
      const frameP = Math.min(1, Math.max(0, p / 0.85));

      // Runner movement: starts at 15% scroll, smoothly glides into settled spot by 75% scroll
      const rProg = Math.min(1, Math.max(0, (p - 0.15) / 0.6));
      const rEase = rProg * rProg * (3 - 2 * rProg);

      // Phase computations:
      // 0% -> 15%: Chevron indicator guides user and fades out smoothly
      const indicatorOpacity = Math.max(0, 1 - p / 0.15);

      // UI reveal progress (starts at 50% scroll, settles by 80%)
      const uiProgress = rangeProgress(p, 0.5, 0.8, false);
      const tA = rangeProgress(p, 0.5, 0.72, false);
      const tB = rangeProgress(p, 0.55, 0.76, false);
      const tC = rangeProgress(p, 0.6, 0.8, false);
      const isSettled = p >= 0.8;
      if (isSettled && q === 0 && !glowedRef.current) {
        // The button has just arrived: one round of light. The hidden one of the two does nothing.
        glowedRef.current = true;
        desktopGlowRef.current?.lap();
        mobileGlowRef.current?.lap();
      }
      const leaving = 1 - clamp(q / 0.35); // the first page makes room for the phone

      demoRef.current?.draw(q, clamp((travel - BRIDGE_START - BRIDGE_LENGTH) / DEMO_LENGTH) * 3);
      if (q <= 0.03) scrubberRef.current?.draw(frameP, rEase); // after that he runs by himself
      // The energy needs him to stand exactly in the last frame
      energyRef.current?.draw(p >= 0.86 ? 1 - clamp(q / 0.03) : 0);
      // He fades with the words, before the phone comes in
      if (runnerRef.current) {
        const here = 1 - clamp((q - 0.03) / 0.19);
        runnerRef.current.style.opacity = String(here);
        runnerRef.current.style.visibility = here > 0 ? "visible" : "hidden";
      }

      if (indicatorRef.current) {
        indicatorRef.current.style.opacity = String(indicatorOpacity);
        indicatorRef.current.style.transform = reduce
          ? "translate3d(0, 0, 0)"
          : `translate3d(0, ${(1 - indicatorOpacity) * 20}px, 0)`;
      }

      if (chevronRef.current) {
        chevronRef.current.style.animationPlayState =
          indicatorOpacity > 0.01 && !reduce ? "running" : "paused";
      }

      if (desktopViewRef.current) {
        desktopViewRef.current.style.opacity = uiProgress > 0 ? "1" : "0";
        desktopViewRef.current.style.transform = "none";
        desktopViewRef.current.style.pointerEvents = isSettled && q < 0.2 ? "auto" : "none";
        desktopViewRef.current.style.visibility = leaving > 0 ? "visible" : "hidden";
      }

      applyGroupStyle(desktopGroupARef.current, tA * leaving, 18, reduce);
      applyGroupStyle(desktopGroupBRef.current, tB * leaving, 18, reduce);

      if (mobileViewRef.current) {
        mobileViewRef.current.style.opacity = uiProgress > 0 ? "1" : "0";
        mobileViewRef.current.style.transform = "none";
        mobileViewRef.current.style.pointerEvents = isSettled && q < 0.2 ? "auto" : "none";
      }

      if (mobileWordsRef.current) {
        const words = rangeProgress(p, 0.62, 0.84, false) * leaving;
        mobileWordsRef.current.style.visibility = words > 0 ? "visible" : "hidden";
        applyGroupStyle(mobileWordsRef.current, words, 14, reduce);
      }
      applyGroupStyle(mobileGroupBRef.current, tC * leaving, 18, reduce);
      applyGroupStyle(mobileGroupCRef.current, tC * leaving, 0, reduce);
    };

    const handleMotionChange = (e) => {
      reducedMotionRef.current = e.matches;
      applyHeroProgress(currentProgress);
    };

    mq.addEventListener("change", handleMotionChange);
    applyRef.current = () => applyHeroProgress(currentProgress);
    applyHeroProgress(currentProgress);

    const trigger = ScrollTrigger.create({
      trigger: container,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.1,
      onUpdate: (self) => {
        if (isInitialSettled && window.scrollY === 0 && self.progress === 0) {
          return;
        }
        applyHeroProgress(self.progress * STAGE_SCREENS);
      },
    });

    return () => {
      mq.removeEventListener("change", handleMotionChange);
      trigger.kill();
    };
  }, [isInitialSettled]);

  // Hand the current scroll position to whatever has just mounted or moved
  useEffect(() => {
    applyRef.current?.();
  }, [isDesktop, mobileLayout, desktopPlace]);

  const initialIndicatorOpacity = isInitialSettled ? 0 : 1;
  const initialUiProgress = isInitialSettled ? 1 : 0;

  return (
    <section
      id="top"
      ref={containerRef}
      className="relative w-full select-none"
      style={{ height: `${(STAGE_SCREENS + 1) * 100}vh` }}
    >
      {/* Menu link target: the scroll position where section 2 is ready */}
      <div id="features" className="absolute left-0" style={{ top: `${(BRIDGE_START + BRIDGE_LENGTH + 0.1) * 100}vh` }} />

      {/* Pinned stage. It is as tall as the screen with the address bar hidden (lvh), so nothing shows
          under it on phones; everything readable is placed within the smaller height (svh) */}
      <div data-stage className="sticky top-0 left-0 w-full h-[100lvh] overflow-hidden">
        {/* FIRST FRAME (Scroll 0%): Minimalist Scroll Indicator */}
        <ScrollIndicator
          indicatorRef={indicatorRef}
          chevronRef={chevronRef}
          initialOpacity={initialIndicatorOpacity}
        />

        {/* RUNNER LAYER: 120fps Canvas Scrubber (48 Frames WebP) */}
        <div ref={runnerRef} className="absolute inset-x-0 top-0 h-[100svh] z-10 pointer-events-none">
          <RunnerCanvasScrubber
            ref={scrubberRef}
            initialProgress={isInitialSettled ? 1 : 0}
            initialEase={isInitialSettled ? 1 : 0}
            layoutMode={isDesktop ? "desktop" : "mobile"}
            textRef={isDesktop ? desktopTextRef : null}
            mobileLayout={mobileLayout}
            className="w-full h-full"
          />
          <LegEnergy
            ref={energyRef}
            place={isDesktop ? desktopPlace : mobileLayout}
            layoutMode={isDesktop ? "desktop" : "mobile"}
          />
        </div>

        {/* SECTION 2: same stage, same runner */}
        <RunDemo ref={demoRef} isDesktop={isDesktop} scrubberRef={scrubberRef} />

        {/* LAST FRAME: DESKTOP SETTLED UI */}
        <DesktopSettledView
          viewRef={desktopViewRef}
          groupARef={desktopGroupARef}
          groupBRef={desktopGroupBRef}
          glowRef={desktopGlowRef}
          textRef={desktopTextRef}
          initialUiProgress={initialUiProgress}
          initialIsSettled={isInitialSettled}
          onDownloadClick={onDownloadClick}
        />

        {/* LAST FRAME: MOBILE WORDS (behind the runner) */}
        <MobileWords
          wordsRef={mobileWordsRef}
          layout={mobileLayout}
          initialIsSettled={isInitialSettled}
        />

        {/* LAST FRAME: MOBILE SETTLED UI */}
        <MobileSettledView
          viewRef={mobileViewRef}
          layout={mobileLayout}
          groupBRef={mobileGroupBRef}
          groupCRef={mobileGroupCRef}
          glowRef={mobileGlowRef}
          initialUiProgress={initialUiProgress}
          initialIsSettled={isInitialSettled}
          onDownloadClick={onDownloadClick}
        />
      </div>
    </section>
  );
}

/**
 * Floating scroll prompt shown at 0% scroll
 */
function ScrollIndicator({ indicatorRef, chevronRef, initialOpacity }) {
  return (
    <div
      ref={indicatorRef}
      className="absolute inset-x-0 top-[calc(100svh-90px)] z-40 flex flex-col items-center gap-2 pointer-events-none"
      style={{
        opacity: initialOpacity,
        transform: `translate3d(0, ${(1 - initialOpacity) * 20}px, 0)`,
      }}
    >
      <span className="font-sans font-semibold text-[11px] sm:text-[12px] tracking-[0.2em] text-[#15151F]/60 uppercase">
        Scroll to explore
      </span>
      <div ref={chevronRef} className="animate-float-indicator">
        <svg
          className="w-5 h-5 text-[#15151F]/70"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
    </div>
  );
}

/**
 * Desktop Settled UI View (Screens >= 1024px)
 * One centred container, one text column. The runner docks itself to the left of
 * that column (see GAP_TO_TEXT in RunnerCanvasScrubber.jsx).
 */
function DesktopSettledView({
  viewRef,
  groupARef,
  groupBRef,
  glowRef,
  textRef,
  initialUiProgress,
  initialIsSettled,
  onDownloadClick,
}) {
  const groupStyle = (offset) => ({
    opacity: initialUiProgress,
    transform: `translate3d(0, ${(1 - initialUiProgress) * offset}px, 0)`,
  });

  return (
    <div
      ref={viewRef}
      className="hidden lg:block absolute inset-x-0 top-0 h-[100svh] z-[3] pointer-events-none"
      style={{
        opacity: initialUiProgress > 0 ? 1 : 0,
        pointerEvents: initialIsSettled ? "auto" : "none",
      }}
    >
      {/* max-w-[1240px] = total width of runner + text. pt-[72px] clears the navbar. */}
      <div className="w-full max-w-[1240px] h-full mx-auto px-10 pt-[72px] flex items-center">
        {/* w-[50%] = text column width. Smaller moves the text (and runner) right. */}
        <div ref={textRef} className="ml-auto w-[50%] flex flex-col">
          {/* Group A: Headline */}
          <div ref={groupARef} style={groupStyle(18)}>
            <div className="relative z-10 mb-3.5">
              <NotBackedByYC desktop />
            </div>
            {/* Headline size follows the screen: min 64px, max 116px */}
            <h1
              className="font-display font-black italic text-[#15151F] leading-[0.9] tracking-[-0.05em]"
              style={{ fontSize: "clamp(64px, min(7.6vw, 13.5vh), 116px)" }}
            >
              Run the
              <br />
              Vibe.
            </h1>
          </div>

          {/* Group B: Tagline + Description + CTA */}
          <div
            ref={groupBRef}
            className="flex flex-col items-start mt-[clamp(18px,3.4vh,34px)]"
            style={groupStyle(18)}
          >
            <p className="font-display italic text-[#171918] text-[22px] xl:text-[26px] tracking-[-0.03em] leading-tight">
              Movement becomes music.
            </p>
            <p className="mt-3 text-[#171918]/80 text-[16px] xl:text-[17px] leading-[1.5] max-w-[440px]">
              STRADIO is an Android app that plays a beat for every step you
              run.
            </p>
            <button
              type="button"
              onClick={() => onDownloadClick("hero_desktop_cta")}
              className="group relative mt-6 h-[52px] px-7 inline-flex items-center gap-3 rounded-full bg-[#15151F] text-[#F5F5F7] font-semibold text-[16px] shadow-md cursor-pointer transition-transform duration-150 ease-out hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8652A4]"
            >
              Get the App
              <img
                src="/assets/images/figma/figma_arrow.svg"
                alt=""
                className="w-4 h-3.5 object-contain transition-transform duration-150 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-1"
              />
              <GlowEdge ref={glowRef} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Mobile words that fill the runner's outline (Screens < 1024px).
 * Sizes and places come from mobileHeroLayout.js.
 */
function MobileWords({ wordsRef, layout, initialIsSettled }) {
  return (
    <div
      ref={wordsRef}
      className="lg:hidden absolute inset-x-0 top-0 h-[100svh] z-[3] pointer-events-none text-[#15151F]"
      style={{ visibility: initialIsSettled ? "visible" : "hidden" }}
    >
      {layout && (
        <>
          <h1 aria-label="Run the Vibe." className="font-display font-black italic tracking-[-0.05em] leading-[0.8]">
            {/* "Run" + "the" beside his shorts */}
            <span aria-hidden="true" className="absolute right-4 top-[74px] block text-right whitespace-nowrap">
              <span className="block" style={{ fontSize: layout.run }}>Run</span>
              <span className="block" style={{ fontSize: layout.the }}>the</span>
            </span>
            {/* "Vibe." stands beside his front shoe */}
            <span
              aria-hidden="true"
              className="absolute right-4 -mr-[0.07em] block whitespace-nowrap"
              style={{ top: layout.vibeTop, fontSize: layout.vibe }}
            >
              Vibe.
            </span>
          </h1>

          {/* The sentence and the lines follow the outline of his legs */}
          <p className="sr-only">Movement becomes music.</p>
          <LegGrooves layout={layout} />
        </>
      )}
    </div>
  );
}

const TAGLINE = "The Android app that plays a beat for every step you run.";

/**
 * Mobile Settled UI View (Screens < 1024px)
 */
function MobileSettledView({
  viewRef,
  layout,
  groupBRef,
  groupCRef,
  glowRef,
  initialUiProgress,
  initialIsSettled,
  onDownloadClick,
}) {
  const groupStyle = (offset) => ({
    opacity: initialUiProgress,
    transform: `translate3d(0, ${(1 - initialUiProgress) * offset}px, 0)`,
  });

  return (
    <div
      ref={viewRef}
      className="lg:hidden absolute inset-x-0 top-0 h-[100svh] z-30 pointer-events-none"
      style={{
        opacity: initialUiProgress > 0 ? 1 : 0,
        transform: "none",
        pointerEvents: initialIsSettled ? "auto" : "none",
      }}
    >
      {/* Group B: fills the space between his feet and the "not backed by YC" pill */}
      <div ref={groupBRef} className="absolute inset-0" style={groupStyle(18)}>
        {/* Short phones: the line sits under "Vibe.", beside his shoe */}
        {layout?.tagline && (
          <p
            className="absolute right-4 text-balance text-[15px] min-[380px]:text-[16px] sm:text-[22px] leading-[1.3] text-[#15151F]/80"
            style={{ top: layout.tagline.top, left: layout.tagline.left }}
          >
            {TAGLINE}
          </p>
        )}
        <div
          className="absolute inset-x-4 bottom-[92px] flex flex-col items-center justify-evenly"
          style={{ top: layout?.tagline?.bottom ?? (layout?.wordsBottom ?? 0) + 14 }}
        >
          {!layout?.tagline && (
            <p className="max-w-[330px] sm:max-w-[460px] text-center text-balance text-[17px] sm:text-[22px] leading-[1.35] text-[#15151F]/80">
              {TAGLINE}
            </p>
          )}
          <button
            type="button"
            onClick={() => onDownloadClick("hero_mobile_cta")}
            className="relative w-full max-w-[460px] bg-gradient-to-r from-[#59417e] via-[#26232e] to-[#db806d] p-[2px] rounded-[40px] active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer shadow-md pointer-events-auto"
          >
            <span className="bg-[#0b0c0c] text-white h-[54px] px-6 rounded-[40px] flex items-center justify-center gap-2.5 font-sans font-semibold text-[17px]">
              Get the App
              <img
                src="/assets/images/figma/figma_arrow.svg"
                alt=""
                className="w-3.5 h-3 object-contain"
              />
            </span>
            <GlowEdge ref={glowRef} />
          </button>
        </div>
      </div>

      {/* Group C */}
      <div ref={groupCRef} className="absolute inset-x-0 bottom-0" style={groupStyle(0)}>
        <div className="absolute inset-x-0 bottom-[62px] flex justify-center">
          <NotBackedByYC />
        </div>
      </div>
    </div>
  );
}
