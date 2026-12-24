# 016: Reduced-Motion Support and Offscreen Keyframe Pause

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: MEDIUM
- **Category**: Accessibility & Performance
- **Estimated scope**: 4 files (`src/styles/tokens.css`, `src/hooks/useLenisScroll.js`, `src/sections/HeroTransformationSection.jsx`, `src/components/Navbar.jsx`), small

## Problem

1. **Zero `prefers-reduced-motion: reduce` support across CSS and JS**:
   - `src/styles/tokens.css:27-40` runs `.animate-float-indicator` (`translate3d(0, 8px, 0)` on a 2s infinite loop) with no reduced-motion override.
   - `src/hooks/useLenisScroll.js:14-36` initializes Lenis inertial smooth scrolling (`duration: 1.15`) unconditionally, even when the user requested reduced motion (inertial scroll hijacking triggers vestibular discomfort).
   - `src/sections/HeroTransformationSection.jsx:136, 186, 386` and `src/components/Navbar.jsx:85` apply `translate3d` vertical travel on scroll reveals even under reduced motion.

2. **Invisible offscreen keyframe runs forever (`src/sections/HeroTransformationSection.jsx:130-156`)**:
   - Once the user scrolls past 15% of the hero, `ScrollIndicator` reaches `opacity: 0`, yet `.animate-float-indicator` (`tokens.css:38-40`) keeps ticking infinitely on the compositor while invisible.

Current code verbatim:

```css
/* src/styles/tokens.css:27-40 - current */
@keyframes floatIndicator {
  0%, 100% {
    transform: translate3d(0, 0, 0);
    opacity: 0.85;
  }
  50% {
    transform: translate3d(0, 8px, 0);
    opacity: 0.35;
  }
}

.animate-float-indicator {
  animation: floatIndicator 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}
```

```js
/* src/hooks/useLenisScroll.js:11-39 - current */
export function useLenisScroll() {
  const lenisRef = useRef(null);

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tickerCallback = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tickerCallback);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  return lenisRef;
}
```

## Target

- **Reduced motion drops movement, preserves gentle opacity/color feedback (never nukes all feedback)**:
  - In `src/styles/tokens.css`:
    ```css
    @media (prefers-reduced-motion: reduce) {
      .animate-float-indicator {
        animation: none;
        opacity: 0.75;
      }

      .stradio-gradient-pill:hover,
      .stradio-gradient-pill:active {
        transform: none;
      }
    }
    ```
  - In `src/hooks/useLenisScroll.js`:
    - Check `window.matchMedia('(prefers-reduced-motion: reduce)')`.
    - When `matches === true`, do NOT instantiate Lenis (`lenisRef.current = null`); rely on native browser scroll so there is zero inertial hijacking.
    - Subscribe to the `MediaQueryList` `"change"` event so toggling reduced motion live in DevTools or OS settings tears down or initializes Lenis cleanly without a page reload.
  - In `src/sections/HeroTransformationSection.jsx` (building on Plan `012`'s ref-driven `applyHeroProgress`):
    - Track `prefersReducedMotionRef` via `window.matchMedia("(prefers-reduced-motion: reduce)")` (listening to `"change"`).
    - When `prefersReducedMotionRef.current` is `true`: keep `opacity` fades on `indicatorRef`, `desktopViewRef`, and `mobileViewRef`, but pin their `transform` to `"translate3d(0, 0, 0)"` (zero vertical sliding).
    - Pause the chevron keyframe animation whenever `indicatorOpacity <= 0.01`: add a `chevronRef` to the `.animate-float-indicator` div and set `chevronRef.current.style.animationPlayState = indicatorOpacity > 0.01 ? "running" : "paused"`.
  - In `src/components/Navbar.jsx` (building on Plan `012`'s `headerRef`):
    - Track `prefersReducedMotion` via `window.matchMedia("(prefers-reduced-motion: reduce)")`.
    - When active, pin `headerRef.current.style.transform = "translate3d(0, 0, 0)"` while keeping the `opacity` reveal intact.

## Repo conventions to follow

- Global keyframes and media queries belong in `src/styles/tokens.css` (exemplar: `@keyframes floatIndicator` at `src/styles/tokens.css:27-40`).
- `useLenisScroll` lives in `src/hooks/useLenisScroll.js` and returns `lenisRef` consumed by `src/App.jsx` and `src/components/Navbar.jsx` (Plan `013`).

## Steps

1. **Add `@media (prefers-reduced-motion: reduce)` block to `src/styles/tokens.css`**:
   - Append after `.animate-float-indicator` (`src/styles/tokens.css:40`):
     ```css
     @media (prefers-reduced-motion: reduce) {
       .animate-float-indicator {
         animation: none;
         opacity: 0.75;
       }

       .stradio-gradient-pill:hover,
       .stradio-gradient-pill:active {
         transform: none;
       }
     }
     ```
   - Also keep `transition-opacity` and `transition-colors` functional under reduced motion (do NOT add a blanket `* { transition-duration: 0.01ms !important; }` rule that kills all opacity/color feedback).

2. **Guard Lenis initialization with `prefers-reduced-motion` in `src/hooks/useLenisScroll.js`**:
   - Replace `useEffect` body with a helper `setupLenis()` / `teardownLenis()` controlled by `const mq = window.matchMedia('(prefers-reduced-motion: reduce)')`:
     - If `!mq.matches`, instantiate `Lenis`, bind `lenis.on('scroll', ScrollTrigger.update)`, and attach the `gsap.ticker` callback.
     - If `mq.matches`, call `teardownLenis()` so `lenisRef.current` stays `null` and native scrolling runs with `ScrollTrigger.refresh()`.
     - Listen to `mq.addEventListener('change', handleChange)` and clean up both the listener and any active Lenis instance on unmount.

3. **Pause hidden `.animate-float-indicator` and drop positional travel under reduced motion in `src/sections/HeroTransformationSection.jsx`**:
   - Attach `chevronRef` to `<div ref={chevronRef} className="animate-float-indicator">`.
   - Maintain a `reducedMotionRef` synced with `window.matchMedia("(prefers-reduced-motion: reduce)")` (`"change"` listener).
   - Inside `applyHeroProgress(p)`:
     - Compute `const reduce = reducedMotionRef.current;`.
     - For `indicatorRef`: keep `style.opacity = String(indicatorOpacity)`; set `style.transform = reduce ? "translate3d(0, 0, 0)" : \`translate3d(0, ${(1 - indicatorOpacity) * 20}px, 0)\``.
     - For `chevronRef`: set `style.animationPlayState = indicatorOpacity > 0.01 && !reduce ? "running" : "paused"`.
     - For `desktopViewRef`: keep `style.opacity = String(uiProgress)`; set `style.transform = reduce ? "translate3d(0, 0, 0)" : \`translate3d(0, ${(1 - uiProgress) * 24}px, 0)\``.
     - For `mobileViewRef`: keep `style.opacity = String(uiProgress)`; set `style.transform = reduce ? "translate3d(0, 0, 0)" : \`translate3d(0, ${(1 - uiProgress) * 20}px, 0)\``.

4. **Drop vertical navbar slide under reduced motion in `src/components/Navbar.jsx`**:
   - Inside `useEffect`, read `const mq = window.matchMedia("(prefers-reduced-motion: reduce)")`.
   - In `handleScroll`, set `headerRef.current.style.transform = mq.matches ? "translate3d(0, 0, 0)" : \`translate3d(0, ${(1 - op) * -20}px, 0)\`` while preserving `opacity` and `pointerEvents`. Re-run `handleScroll` on `mq` `"change"`.

## Boundaries

- Requires Plan `012` to be applied first (relies on `applyHeroProgress` and `headerRef` DOM refs).
- Do NOT disable `RunnerCanvasScrubber` frame drawing completely under reduced motion unless explicitly requested; users still need to see the settled runner at 100% scroll.
- Do NOT wipe out opacity or color hover transitions globally under reduced motion.
- Do NOT add new dependencies.
- If a step does not match the code you find (drift since commit `ef55d85` + Plan `012`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0.
  - `npm run build` -> exits 0.
  - `npm run test:visual` -> all Playwright tests pass (default reduced-motion = off).
- **Accessibility & Performance check**:
  - Open DevTools Rendering panel -> emulate `prefers-reduced-motion: reduce`.
  - Reload at `/` -> confirm the scroll chevron sits still (no vertical bounce), scrolling uses crisp native wheel/touch physics (no Lenis momentum), and Hero UI + Navbar appear via clean opacity crossfades without sliding vertically.
  - Toggle `prefers-reduced-motion` back to `no-preference` without reloading -> confirm Lenis smooth scroll and subtle chevron float resume cleanly.
  - With `no-preference`, scroll past 20% of the hero and inspect `.animate-float-indicator` in DevTools Elements -> Computed styles -> confirm `animation-play-state: paused` so zero compositor work happens offscreen.
- **Done when**: Mechanical checks pass, reduced-motion drops positional motion + Lenis while preserving opacity feedback, and the hidden scroll indicator pauses at `opacity: 0`.
