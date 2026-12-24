# 012: Zero-Rerender Scroll Refs and On-Demand Canvas Scrubber

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: HIGH
- **Category**: Performance
- **Estimated scope**: 3 files (`src/animations/RunnerCanvasScrubber.jsx`, `src/sections/HeroTransformationSection.jsx`, `src/components/Navbar.jsx`), medium refactor

## Problem

Three compounding frame-budget bottlenecks fire during Hero scrolling, breaking the **8ms (120Hz mobile)** frame budget:

1. **60-120Hz React state re-renders during scroll**:
   - `HeroTransformationSection.jsx:17-43` calls `setScrollProgress(p)` inside GSAP's `ScrollTrigger.onUpdate` on every scroll frame, re-rendering `HeroTransformationSection`, `ScrollIndicator`, both `RunnerCanvasScrubber` wrappers, `DesktopSettledView`, and `MobileSettledView`.
   - `Navbar.jsx:40-46` calls `setNavOpacity(op)` inside a `window.scroll` listener on every scroll tick, re-rendering the entire navbar tree.

2. **CSS `transition-all duration-300` fighting scroll-driven inline transforms**:
   - `HeroTransformationSection.jsx:133, 183, 383` and `Navbar.jsx:82` apply `transition-all duration-300` / `transition-opacity duration-300` to wrappers whose `opacity` and `transform` are written every frame from scroll progress. Every scroll tick restarts a 300ms CSS transition from the previous frame, creating rubbery chasing lag on top of Lenis inertia + GSAP `scrub: 0.1`, while `transition-all` exposes unintended properties to transition.

3. **Dual infinite `requestAnimationFrame` loops + forced synchronous layout reads on every drawn canvas frame**:
   - `HeroTransformationSection.jsx:90-107` mounts BOTH Desktop (`hidden lg:block`) and Mobile (`lg:hidden`) `<RunnerCanvasScrubber />` instances simultaneously.
   - `RunnerCanvasScrubber.jsx:186-206` starts an infinite `requestAnimationFrame(tick)` polling loop inside each mounted instance that never stops when idle or scrolled into Section 2.
   - `RunnerCanvasScrubber.jsx:112` calls `canvas.getBoundingClientRect()` inside `drawFrame()` on every scrubbed frame, forcing a synchronous layout read inside the draw hot path.

Current code verbatim:

```jsx
/* src/sections/HeroTransformationSection.jsx:25-43 - current */
const trigger = ScrollTrigger.create({
  trigger: container,
  start: "top top",
  end: "bottom bottom",
  scrub: 0.1,
  onUpdate: (self) => {
    const p = self.progress;
    // Frame scrubber completes all 48 frames smoothly across scroll
    const frameP = Math.min(1, Math.max(0, p / 0.85));
    scrollProgressRef.current = frameP;

    // Runner movement: starts at 15% scroll, smoothly glides into settled spot by 75% scroll
    const rProg = Math.min(1, Math.max(0, (p - 0.15) / 0.6));
    const rEase = rProg * rProg * (3 - 2 * rProg);
    runnerEaseRef.current = rEase;

    setScrollProgress(p);
  },
});
```

```jsx
/* src/sections/HeroTransformationSection.jsx:89-107 - current */
{/* Desktop Runner */}
<div className="hidden lg:block absolute inset-0 z-10 pointer-events-none">
  <RunnerCanvasScrubber
    progressRef={scrollProgressRef}
    runnerEaseRef={runnerEaseRef}
    layoutMode="desktop"
    className="w-full h-full"
  />
</div>

{/* Mobile Runner */}
<div className="lg:hidden absolute inset-0 z-10 pointer-events-none">
  <RunnerCanvasScrubber
    progressRef={scrollProgressRef}
    runnerEaseRef={runnerEaseRef}
    layoutMode="mobile"
    className="w-full h-full"
  />
</div>
```

```jsx
/* src/sections/HeroTransformationSection.jsx:133-137, 183-188, 383-388 - current */
className="absolute bottom-8 sm:bottom-12 z-40 flex flex-col items-center gap-2 pointer-events-none transition-opacity duration-300"
/* ... */
className="hidden lg:flex absolute inset-0 z-30 flex-col justify-between p-6 xl:p-10 pointer-events-none transition-all duration-300 ease-out"
/* ... */
className="lg:hidden absolute inset-0 z-30 flex flex-col justify-between p-4 sm:p-6 pointer-events-none transition-all duration-300 ease-out"
```

```jsx
/* src/animations/RunnerCanvasScrubber.jsx:112-125, 186-206 - current */
const rect = canvas.getBoundingClientRect();
const cw = rect.width;
const ch = rect.height;
if (cw <= 0 || ch <= 0) return;
/* ... */
let rafId;
const tick = () => {
  if (progressRef && progressRef.current !== undefined) {
    const p = Math.max(0, Math.min(1, progressRef.current));
    const targetFrame = 1 + Math.round(p * (TOTAL_FRAMES - 1));
    const easeVal =
      runnerEaseRef && runnerEaseRef.current !== undefined
        ? runnerEaseRef.current
        : 0;

    if (
      targetFrame !== lastDrawnFrameRef.current ||
      Math.abs(easeVal - lastEaseRef.current) > 0.001
    ) {
      drawFrame(targetFrame, easeVal);
    }
  }
  rafId = requestAnimationFrame(tick);
};
```

```jsx
/* src/components/Navbar.jsx:35-46, 80-88 - current */
const handleScroll = () => {
  const y = window.scrollY || document.documentElement.scrollTop;
  const vh = window.innerHeight || 800;

  // 1. Navbar text & buttons visibility
  const op = Math.min(1, Math.max(0, (y - 100) / 200));
  setNavOpacity(op);

  // 2. Glassmorphism: only activate AFTER the last frame (scrolling past hero)
  const isAfterLastFrame = y >= vh * glassScrollPoint;
  setHasGlass(isAfterLastFrame);
};
/* ... */
<header
  className="fixed top-3 sm:top-4 left-0 right-0 z-50 px-3 sm:px-6 lg:px-8 transition-all duration-300 ease-out flex justify-center pointer-events-none"
  style={{
    opacity: navOpacity,
    transform: `translate3d(0, ${(1 - navOpacity) * -20}px, 0)`,
    pointerEvents: isInteractive ? "auto" : "none",
  }}
>
```

## Target

- **Zero React state updates per scroll frame**:
  - `HeroTransformationSection` writes `opacity`, `transform`, and `pointerEvents` directly to DOM element refs (`indicatorRef`, `desktopViewRef`, `mobileViewRef`) inside `ScrollTrigger.onUpdate`.
  - `Navbar` writes `opacity`, `transform`, and `pointerEvents` directly to `headerRef.current.style` inside `handleScroll`, keeping React `useState` ONLY for the discrete `hasGlass` boolean (which changes at most once per threshold crossing).
  - Never write an inherited CSS custom property (e.g. `--scroll-p`) on a parent container to drive child transforms; always set `el.style.transform` and `el.style.opacity` directly on the moving node to avoid descendant style recalculation.
- **No CSS transitions on scroll-scrubbed wrappers**: Remove `transition-all duration-300 ease-out` and `transition-opacity duration-300` from `ScrollIndicator`, `DesktopSettledView`, `MobileSettledView`, and `Navbar` `<header>`.
- **Single responsive `RunnerCanvasScrubber` with on-demand painting**:
  - Mount ONE `RunnerCanvasScrubber` whose `layoutMode` tracks `window.matchMedia("(min-width: 1024px)")`.
  - Expose an imperative `draw(frameProgress, easeVal)` handle via `forwardRef` + `useImperativeHandle` (or `ref` prop in React 19), called directly from `ScrollTrigger.onUpdate` and on resize/mount. Zero idle `requestAnimationFrame` loops when not scrolling.
  - Cache `{ width, height, dpr }` in a `sizeRef` updated exclusively by `ResizeObserver` and `window.resize`, eliminating `getBoundingClientRect()` from `drawFrame()`.
- **Do NOT add speculative `will-change: transform`** anywhere in this plan (only add if a real-device recording later reveals a 1px layer-handoff shift).
- **Preserve visual snapshot contract**:
  - At `/` (`scroll = 0%`): `indicatorRef` has `opacity: 1`, `desktopViewRef` & `mobileViewRef` have `opacity: 0`, runner paints frame `1` (`easeVal = 0`).
  - At `/?scroll=1` or `/?scene=1`: `indicatorRef` has `opacity: 0`, `desktopViewRef` & `mobileViewRef` have `opacity: 1`, `transform: translate3d(0, 0px, 0)`, `pointerEvents: "auto"`, runner paints frame `48` (`easeVal = 1`).
  - Keep `Navbar`'s exact `y = 0` behavior on `/?scroll=1` untouched (do not alter when `Navbar` becomes visible on `/?scroll=1` unless snapshots are intentionally updated).

## Repo conventions to follow

- React 19 functional components (`src/sections/`, `src/components/`, `src/animations/`), plain `.jsx` (no TypeScript).
- `MOBILE_RUNNER_CONFIG` and `DESKTOP_RUNNER_CONFIG` exports at top of `src/animations/RunnerCanvasScrubber.jsx` MUST keep their exact names, keys, and numeric values (referenced by `HOW_TO_ADJUST_UI.md`).
- Playwright selector in `e2e/hero-visual.spec.js:13` queries `page.locator('.hidden.lg\\:flex.absolute.inset-0')` and asserts `toHaveCSS('opacity', '0')`, and `e2e/hero-visual.spec.js:9` queries `page.locator('canvas:visible')` with `id="runner-canvas"`. Keep those exact classes and `id="runner-canvas"`.

## Steps

1. **Refactor `src/animations/RunnerCanvasScrubber.jsx` to on-demand painting with cached dimensions**:
   - Keep `TOTAL_FRAMES = 48`, `MOBILE_RUNNER_CONFIG`, `DESKTOP_RUNNER_CONFIG`, `getFrameCoordinates`, and `preloadGlobalImages` intact.
   - Accept `ref` (React 19 supports `ref` as a prop, or wrap in `React.forwardRef`) plus `{ initialProgress = 0, initialEase = 0, layoutMode = "desktop", className = "", style = {} }`.
   - Store cached canvas CSS dimensions in `sizeRef = useRef({ width: 0, height: 0 })` and current values in `latestStateRef = useRef({ frameP: initialProgress, easeVal: initialEase })`.
   - Attach a `ResizeObserver` on `canvasRef.current` (plus `window.addEventListener("resize", updateSize)` for DPR changes) that reads `canvas.getBoundingClientRect()`, updates `sizeRef.current`, resizes `canvas.width` / `canvas.height` using `dpr = Math.min(window.devicePixelRatio || 1, 2)`, resets `lastDrawnFrameRef.current = -1`, and repaints the latest `(frameP, easeVal)`.
   - Inside `drawFrame(frameIndex, easeVal)`: read `cw = sizeRef.current.width`, `ch = sizeRef.current.height` (never call `getBoundingClientRect()` inside `drawFrame`). If `img` is not yet `complete`, attach a one-time `addEventListener("load", ..., { once: true })` (instead of overwriting `img.onload = ...`) that redraws the latest requested frame if still current and not cancelled.
   - Remove the infinite `requestAnimationFrame(tick)` loop completely.
   - Expose `useImperativeHandle(ref, () => ({ draw(frameP, easeVal) { ... } }), [layoutMode])` where `draw` clamps `frameP` to `[0, 1]`, computes `targetFrame = 1 + Math.round(clamped * (TOTAL_FRAMES - 1))`, skips if `targetFrame === lastDrawnFrameRef.current && Math.abs(easeVal - lastEaseRef.current) <= 0.001`, and schedules at most ONE coalesced `requestAnimationFrame` if multiple `draw` calls occur within the same frame (cancelling/resetting the pending ID after paint so 0 rAFs run when idle).
   - On mount and whenever `layoutMode` changes, paint the current `latestStateRef.current` immediately.

2. **Mount one responsive `RunnerCanvasScrubber` and drive Hero DOM via refs in `src/sections/HeroTransformationSection.jsx`**:
   - Add a small `useIsDesktop()` hook using `window.matchMedia("(min-width: 1024px)")` (listening to `"change"`) returning `true`/`false` so only ONE `<RunnerCanvasScrubber ref={scrubberRef} layoutMode={isDesktop ? "desktop" : "mobile"} ... />` renders inside `<div className="absolute inset-0 z-10 pointer-events-none">`.
   - Replace `const [scrollProgress, setScrollProgress] = useState(...)` with zero per-frame React state:
     - Create `indicatorRef`, `desktopViewRef`, `mobileViewRef`, and `scrubberRef`.
     - Write a helper `applyHeroProgress(p)` that computes:
       - `frameP = Math.min(1, Math.max(0, p / 0.85))`
       - `rProg = Math.min(1, Math.max(0, (p - 0.15) / 0.6))`
       - `rEase = rProg * rProg * (3 - 2 * rProg)`
       - `indicatorOpacity = Math.max(0, 1 - p / 0.15)`
       - `uiProgress = Math.min(1, Math.max(0, (p - 0.5) / 0.3))`
       - `isSettled = p >= 0.8`
     - Inside `applyHeroProgress(p)`:
       - Call `scrubberRef.current?.draw(frameP, rEase)`.
       - Directly update `indicatorRef.current.style.opacity = String(indicatorOpacity)` and `indicatorRef.current.style.transform = \`translate3d(0, ${(1 - indicatorOpacity) * 20}px, 0)\``.
       - Directly update `desktopViewRef.current`:
         - `style.opacity = String(uiProgress)`
         - `style.transform = \`translate3d(0, ${(1 - uiProgress) * 24}px, 0)\``
         - `style.pointerEvents = isSettled ? "auto" : "none"`
       - Directly update `mobileViewRef.current`:
         - `style.opacity = String(uiProgress)`
         - `style.transform = \`translate3d(0, ${(1 - uiProgress) * 20}px, 0)\``
         - `style.pointerEvents = isSettled ? "auto" : "none"`
     - Call `applyHeroProgress(isInitialSettled ? 1 : 0)` immediately inside `useEffect` on mount (and set matching initial inline `style` on first render so SSR/first paint has zero flash before hydration/effect).
     - Inside `ScrollTrigger.create({ ... onUpdate: (self) => applyHeroProgress(self.progress) })`, guard against `isInitialSettled` overriding `/?scroll=1` if `window.scrollY === 0` (note: in current code, `ScrollTrigger.create` only fires `onUpdate` when scroll changes; verify `/?scroll=1` remains at `p = 1` on initial load without scrolling).
   - Remove `transition-opacity duration-300` from `ScrollIndicator` (`HeroTransformationSection.jsx:133`).
   - Remove `transition-all duration-300 ease-out` from `DesktopSettledView` (`HeroTransformationSection.jsx:183`) and `MobileSettledView` (`HeroTransformationSection.jsx:383`). Keep `.hidden.lg:flex.absolute.inset-0` intact on `DesktopSettledView` for Playwright!

3. **Eliminate per-frame React state and CSS transition contention in `src/components/Navbar.jsx`**:
   - Replace `navOpacity` React state with a `headerRef = useRef(null)`.
   - Keep `const [hasGlass, setHasGlass] = useState(false);` (discrete boolean toggle; compare previous ref before calling `setHasGlass` or rely on React's `Object.is` bail-out).
   - Inside `useEffect`'s `handleScroll`:
     - Compute `op = Math.min(1, Math.max(0, (y - 100) / 200))`.
     - If `headerRef.current` exists, set:
       - `headerRef.current.style.opacity = String(op)`
       - `headerRef.current.style.transform = \`translate3d(0, ${(1 - op) * -20}px, 0)\``
       - `headerRef.current.style.pointerEvents = op > 0.5 ? "auto" : "none"`
     - Compute `isAfterLastFrame = y >= vh * glassScrollPoint` and update `setHasGlass(isAfterLastFrame)`.
   - On `<header ref={headerRef} ...>`, remove `transition-all duration-300 ease-out` from `className` and keep initial `style={{ opacity: 0, transform: "translate3d(0, -20px, 0)", pointerEvents: "none" }}`.

## Boundaries

- Do NOT modify `MOBILE_RUNNER_CONFIG` or `DESKTOP_RUNNER_CONFIG` numeric values or runner stride math (`p / 0.85`, `(p - 0.15) / 0.6`, `(p - 0.5) / 0.3`).
- Do NOT alter the Navbar glass island (`Navbar.jsx:93-101`) or button classes in this plan (handled by Plans `013` and `015`).
- Do NOT change any copy, layout spacing, or visual coordinates in `DesktopSettledView` or `MobileSettledView`.
- Do NOT add new npm dependencies.
- If a step does not match the code you find (drift since commit `ef55d85`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0 with zero errors.
  - `npm run build` -> exits 0 cleanly.
  - `npm run test:visual` -> all 3 tests in `e2e/hero-visual.spec.js` pass on both desktop and mobile projects (zero snapshot drift on `hero-initial-0pct.png` and `hero-settled-100pct.png`).
- **Performance & Feel check**:
  - Open React DevTools Profiler and scroll slowly from 0% to 100% of the hero and into Section 2 -> confirm **0 React commits** in `HeroTransformationSection` during scroll and at most **1 React commit** in `Navbar` (when crossing `GLASS_SCROLL_POINT`).
  - Open Chrome DevTools Performance panel, leave the page completely idle at 0% scroll and at Section 2 for 3 seconds -> confirm **zero `requestAnimationFrame` activity** while stationary.
  - Record a continuous hero scroll in DevTools Performance panel -> confirm zero `getBoundingClientRect` / forced layout warnings inside `drawFrame`, and frame times stay under 8ms.
  - Scroll rapidly up and down through 50%-80% -> confirm Hero UI and Navbar track scroll 1:1 with no rubbery 300ms trailing lag.
  - Profile on a real mid-range Android phone via Chrome Remote Debugging (120Hz/90Hz screen) and verify smooth stride scrubbing without dropped frames.
- **Done when**: Mechanical checks pass, React Profiler shows zero per-frame scroll commits, idle rAF count is 0, and real-device scroll feels locked 1:1.
