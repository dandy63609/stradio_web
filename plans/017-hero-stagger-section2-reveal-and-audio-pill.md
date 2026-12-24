# 017: Staggered Hero Cascade, Section 2 One-Shot Reveal, and Smooth Audio Pill Swap

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: LOW
- **Category**: Cohesion & Polish, Missed Opportunities
- **Estimated scope**: 3 files (`src/sections/HeroTransformationSection.jsx`, `src/sections/MusicSensorSection.jsx`, `src/components/AudioVibePlayer.jsx`), medium

## Problem

Three craft and continuity seams remain once core performance and modal physics are fixed:

1. **Monolithic Hero reveal (`src/sections/HeroTransformationSection.jsx:180-335, 380-536`)**:
   - Every Hero element (eyebrow badge, `Run the Vibe.` headline, tagline, description, `Get the App` CTA, and 3 benefit pillars / 3 mobile cards) moves together as a single slab. `design-plans/02-apple-design-redesign-architecture.md:38` specifies a `40ms` staggered cascade so the eye reads headline -> CTA -> benefits in order.

2. **Static Section 2 after a kinetic Hero (`src/sections/MusicSensorSection.jsx:22-224`)**:
   - Unpinning from a 48-frame scrub lands on a completely motionless Section 2 (`Engineered for Your Stride`). The two architecture cards (`DualLayerAudioCard`, `SensorAlgorithmCard`) and the stride impulse SVG curve (`MusicSensorSection.jsx:199-219`) appear flat with zero spatial entry or one-shot draw-in.

3. **Audio pill width jump and hard icon swap (`src/components/AudioVibePlayer.jsx:83-130`)**:
   - Toggling the 165 BPM track changes label text (`Tap for Vibe · 165 BPM` <-> `STRADIO Vibe · 165 BPM`, and `VIBE` <-> `165 BPM` on mobile) and swaps `VolumeX` / `Volume2` instantaneously, causing the fixed bottom-right pill to snap horizontally under the user's pointer or thumb.

Current code verbatim:

```jsx
/* src/sections/HeroTransformationSection.jsx:195-246 (Desktop pitch block inside one slab) - current */
<div className="ml-auto w-[52%] max-w-[480px] xl:max-w-[560px] flex flex-col gap-2 xl:gap-3.5">
  {/* Eyebrow Pill: "not backed by YC" */}
  ...
  {/* Headline Lockup: "Run the" / "Vibe." with Gradient Underline */}
  ...
  {/* Tagline */}
  ...
  {/* Description */}
  ...
  {/* Get the App CTA Pill */}
  ...
</div>
```

```jsx
/* src/sections/MusicSensorSection.jsx:33-36, 199-219 - current */
<div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8">
  <DualLayerAudioCard />
  <SensorAlgorithmCard />
</div>
/* ... */
<path
  d="M 0 70 C 60 70, 80 115, 110 40 C 130 -10, 160 70, 200 70 C 230 70, 240 115, 255 36 C 270 -12, 300 70, 350 70 C 380 70, 395 115, 405 38 C 420 -8, 450 70, 500 70 C 530 70, 540 115, 550 36 C 565 -12, 580 70, 600 70"
  stroke="#DE857A"
  strokeWidth="2.5"
  strokeLinecap="round"
/>
```

```jsx
/* src/components/AudioVibePlayer.jsx:95-102 - current */
<span className="font-sans font-semibold text-[10px] sm:text-[11px] tracking-[0.02em] leading-none text-[#15151F]">
  {isPlaying ? 'STRADIO Vibe · 165 BPM' : 'Tap for Vibe · 165 BPM'}
</span>
{isPlaying ? (
  <Volume2 size={12} className="text-[#BA617B]" />
) : (
  <VolumeX size={12} className="text-[#8652A4]" />
)}
```

## Target

1. **Non-blocking, scroll-linked Hero cascade (zero React re-renders, zero inherited CSS variables, exact `/?scroll=1` parity)**:
   - Divide the `0.50 -> 0.80` Hero reveal window into 3 overlapping staggered sub-windows driven directly via element refs inside `applyHeroProgress(p)` (from Plan `012`):
     - Group A (Headline + eyebrow badge): `rangeProgress(p, 0.50, 0.72, false)` -> `opacity`, `translate3d(0, (1 - tA) * 18px, 0)`.
     - Group B (Tagline + description + CTA): `rangeProgress(p, 0.55, 0.76, false)` -> `opacity`, `translate3d(0, (1 - tB) * 18px, 0)`.
     - Group C (Bottom 3 benefit pillars / 3 mobile cards + footer): `rangeProgress(p, 0.60, 0.80, false)` -> `opacity`, `translate3d(0, (1 - tC) * 16px, 0)`.
   - Notice: at `p = 0`, all groups are `opacity: 0`; at `p >= 0.80` (including `/?scroll=1`), all three groups reach exact `opacity: 1` and `translate3d(0, 0, 0)`, preserving 100% pixel parity with `hero-settled-100pct.png`!
   - Under `prefers-reduced-motion: reduce`, set `translate3d(0, 0, 0)` on all three groups and animate `opacity` only.
   - Keep `desktopViewRef` (`hidden lg:flex absolute inset-0`) updating `opacity: uiProgress` and `pointerEvents: isSettled ? "auto" : "none"` so `e2e/hero-visual.spec.js:13-15` still sees `opacity: 0` at 0% scroll.

2. **Section 2 one-shot scroll reveal & stride impulse stroke draw-in (no endless loops)**:
   - Use a single `IntersectionObserver` (`threshold: 0.18`) on the Section 2 `<section id="features">` that flips `hasEntered = true` ONCE and immediately calls `observer.disconnect()`. If `prefers-reduced-motion: reduce` is active on mount, initialize `hasEntered = true` immediately so content renders with zero delay.
   - Reveal order (CSS transitions on `transform` + `opacity` ONLY, `280ms var(--ease-out)`):
     - `SectionHeader`: `delay: 0ms`, `translate3d(0, 14px, 0) -> 0`, `opacity: 0 -> 1`.
     - `DualLayerAudioCard`: `delay: 50ms`, `translate3d(0, 16px, 0) -> 0`, `opacity: 0 -> 1`.
     - `SensorAlgorithmCard`: `delay: 100ms`, `translate3d(0, 16px, 0) -> 0`, `opacity: 0 -> 1`.
   - One-shot SVG stride impulse trace inside `SensorAlgorithmCard`:
     - Add `pathLength="1"` on the impulse `<path>` (`MusicSensorSection.jsx:199`) with `strokeDasharray="1"` and transition `strokeDashoffset` from `1` to `0` (`550ms var(--ease-out)` with `180ms` delay) when `hasEntered` flips `true`.
     - Fade in the 4 `STEP_PEAKS` `<g>` markers with `opacity` (`200ms var(--ease-out)`, staggered `280ms`, `340ms`, `400ms`, `460ms`).
     - Under `prefers-reduced-motion: reduce`, render `strokeDashoffset="0"` and peak `opacity="1"` immediately with zero movement.

3. **Stabilized AudioVibePlayer pill width and icon crossfade**:
   - Give `DesktopAudioButton` a fixed minimum width (`min-w-[196px] justify-between`) and `MobileAudioButton` a fixed minimum width (`min-w-[88px] justify-between`) so toggling label copy never shifts the pill width horizontally.
   - Render both `<Volume2>` and `<VolumeX>` stacked inside a `relative w-[13px] h-[13px] shrink-0` span, crossfading via `transition-[transform,opacity] duration-150 ease-out` (`opacity-100 scale-100` when active vs `opacity-0 scale-75` when inactive).

## Repo conventions to follow

- `src/hooks/useScrollProgress.js` ALREADY exports `rangeProgress(p, start, end, smooth = true)`! Import and use `rangeProgress` in `HeroTransformationSection.jsx` instead of duplicating clamp math.
- Motion tokens `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` live in `src/styles/tokens.css` (from Plan `015`).

## Steps

1. **Add 3-group staggered cascade in `src/sections/HeroTransformationSection.jsx`**:
   - Import `{ rangeProgress }` from `"../hooks/useScrollProgress"`.
   - Pass refs for the 3 visual groups into `DesktopSettledView` (`desktopGroupARef`, `desktopGroupBRef`, `desktopGroupCRef`) and `MobileSettledView` (`mobileGroupARef`, `mobileGroupBRef`, `mobileGroupCRef`).
   - Wrap:
     - Desktop Group A: YC badge + Headline lockup (`HeroTransformationSection.jsx:196-216`).
     - Desktop Group B: Tagline + Description + `Get the App` CTA (`HeroTransformationSection.jsx:218-245`).
     - Desktop Group C: Bottom row wrapper (`HeroTransformationSection.jsx:250-332`).
     - Mobile Group A: Headline + Tagline (`HeroTransformationSection.jsx:402-411`).
     - Mobile Group B: Description box + `Get the App` button (`HeroTransformationSection.jsx:413-439`).
     - Mobile Group C: Bottom cards + YC badge + Mobile footer (`HeroTransformationSection.jsx:444-534`).
   - Important: Do NOT alter layout flex/margin/transform properties on the inner elements (e.g. keep `style={{ transform: "translateX(400px) translateY(0px)" }}` on line 259 and `style={{ transform: "translateY(-50px)" }}` on line 448 untouched on their inner divs; apply the stagger `opacity` and `translate3d` ONLY on the outer group wrappers!).
   - Inside `applyHeroProgress(p)`:
     - Keep `desktopViewRef` / `mobileViewRef` setting `opacity: String(uiProgress > 0 ? 1 : 0)` (or `String(uiProgress)` on outer while letting inner groups stagger, noting that `uiProgress = 0` at `p = 0` guarantees Playwright `toHaveCSS('opacity', '0')` passes, and at `p = 1` both outer and inner groups are `opacity: 1, translate3d(0, 0, 0)`!).
     - Better and cleaner: keep `desktopViewRef.style.opacity = uiProgress > 0 ? "1" : "0"` (with `transform = "none"`) and drive per-group `opacity` (`tA`, `tB`, `tC`) and `transform` (`translate3d(0, (1 - t) * 18px, 0)`, or `0` when `reducedMotionRef.current` is true) directly on Group A, B, and C refs.

2. **Add one-shot scroll reveal and SVG impulse trace in `src/sections/MusicSensorSection.jsx`**:
   - Import `{ useEffect, useRef, useState }` from `"react"`.
   - In `MusicSensorSection`:
     - Initialize `hasEntered` to `true` if `window.matchMedia("(prefers-reduced-motion: reduce)").matches`, else `false`.
     - Observe `sectionRef` with `IntersectionObserver({ threshold: 0.18 })`; on `entry.isIntersecting`, set `hasEntered(true)` and `observer.disconnect()`.
   - Apply composite-only `transition-[transform,opacity] duration-[280ms] ease-out motion-reduce:transition-none` with `opacity-100 translate-y-0` when `hasEntered` else `opacity-0 translate-y-4 motion-reduce:translate-y-0` to `SectionHeader` (`delay-0`), `DualLayerAudioCard` (`delay-[50ms]`), and `SensorAlgorithmCard` (`delay-[100ms]`).
   - Pass `hasEntered` into `SensorAlgorithmCard`:
     - On the stride impulse `<path>` (`MusicSensorSection.jsx:199`), add `pathLength={1}` and inline style:
       ```jsx
       style={{
         strokeDasharray: 1,
         strokeDashoffset: hasEntered ? 0 : 1,
         transition: "stroke-dashoffset 550ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)) 180ms",
       }}
       ```
     - On each `STEP_PEAKS` `<g>` (`MusicSensorSection.jsx:208`), add inline style:
       ```jsx
       style={{
         opacity: hasEntered ? 1 : 0,
         transition: `opacity 200ms var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1)) ${280 + idx * 60}ms`,
       }}
       ```
     - Under `prefers-reduced-motion: reduce`, `hasEntered` is already `true` on initial render so the curve and markers appear immediately without animation.

3. **Stabilize pill width and crossfade icons in `src/components/AudioVibePlayer.jsx`**:
   - Add `min-w-[196px] justify-between` to `DesktopAudioButton` (`AudioVibePlayer.jsx:88`) and `min-w-[88px] justify-between` to `MobileAudioButton` (`AudioVibePlayer.jsx:113`).
   - Replace the conditional icon ternary in both buttons with a shared `AudioStateIcon` helper:
     ```jsx
     function AudioStateIcon({ isPlaying, size }) {
       return (
         <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
           <Volume2
             size={size}
             aria-hidden="true"
             className={`absolute inset-0 text-[#BA617B] transition-[transform,opacity] duration-150 ease-out ${
               isPlaying ? "opacity-100 scale-100" : "opacity-0 scale-75"
             }`}
           />
           <VolumeX
             size={size}
             aria-hidden="true"
             className={`absolute inset-0 text-[#8652A4] transition-[transform,opacity] duration-150 ease-out ${
               isPlaying ? "opacity-0 scale-75" : "opacity-100 scale-100"
             }`}
           />
         </span>
       );
     }
     ```

## Boundaries

- Requires Plans `012`, `015`, and `016` to be applied first.
- Do NOT add any looping/infinite animations in `MusicSensorSection.jsx` (one-shot only).
- Do NOT modify any `HOW_TO_ADJUST_UI.md` coordinate props (`translateX(400px)`, `translateY(-50px)`, `w-[150px]`, etc.).
- Do NOT add new dependencies.
- If a step does not match the code you find (drift since commit `ef55d85` + Plans `012`/`015`/`016`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0.
  - `npm run build` -> exits 0.
  - `npm run test:visual` -> all Playwright tests pass with **zero snapshot diff** on `hero-initial-0pct.png` and `hero-settled-100pct.png`.
- **Performance & Feel check**:
  - Scroll slowly from 50% to 80% of the Hero -> confirm headline leads, followed cleanly by tagline/CTA, then the 3 pillars/cards, with zero React re-renders in Profiler and zero interaction blocking once settled.
  - Scroll into Section 2 (`Engineered for Your Stride`) -> confirm header and both cards rise smoothly (`50ms` stagger), the coral stride impulse curve draws left-to-right once, and the 4 footstrike peak circles appear in sequence; scrolling up and back down does NOT replay/flicker the animation.
  - Click the Audio Vibe pill repeatedly on desktop and mobile -> confirm the pill width stays completely steady under the pointer/thumb and the `Volume2`/`VolumeX` icons crossfade cleanly in `150ms`.
  - Toggle `prefers-reduced-motion: reduce` -> confirm Hero groups fade without shifting vertically and Section 2 + SVG waveform appear immediately without motion.
- **Done when**: Mechanical checks pass, Playwright snapshots remain green, and all three polish seams pass slow-motion and reduced-motion feel checks.
