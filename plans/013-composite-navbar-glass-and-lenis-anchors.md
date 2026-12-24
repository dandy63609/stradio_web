# 013: Composite-Only Navbar Glass Layer and Lenis Anchor Scrolling

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: HIGH
- **Category**: Performance & Interruptibility
- **Estimated scope**: 3 files (`src/hooks/useLenisScroll.js`, `src/App.jsx`, `src/components/Navbar.jsx`), small

## Problem

1. **Navbar glass island repaints blur and box-shadow mid-scroll (`src/components/Navbar.jsx:92-101`)**:
   - The floating glass island toggles `bg-transparent backdrop-blur-none border-transparent shadow-none` to `bg-[#F5F5F7]/80 backdrop-blur-md border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)]` using `transition-all duration-300`.
   - Cause: Animating `box-shadow` triggers paint + composite every frame, animating `backdrop-filter` forces continuous blur re-compositing right while the user is actively scrolling past `100vh`, and `transition-all` animates every changing property indiscriminately.

2. **Navbar anchor links fight Lenis smooth scroll (`src/components/Navbar.jsx:62-67`, `src/hooks/useLenisScroll.js:11-39`)**:
   - `App.jsx:15` initializes Lenis to own page scrolling, but `Navbar.jsx:65` calls native `el.scrollIntoView({ behavior: "smooth" })`.
   - Cause: Native smooth scrolling conflicts with Lenis's RAF scroll interpolation, causing choppy jumps and preventing smooth mid-scroll interruption when the user scrolls away during navigation.

Current code verbatim:

```jsx
/* src/components/Navbar.jsx:62-67 - current */
const scrollToSection = (id) => {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: "smooth" });
  }
};
```

```jsx
/* src/components/Navbar.jsx:92-107 - current */
<div
  className={`w-full max-w-[1100px] rounded-[18px] sm:rounded-[22px] overflow-hidden transition-all duration-300 pointer-events-auto ${
    hasGlass
      ? "bg-[#F5F5F7]/80 backdrop-blur-md border border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)]"
      : "bg-transparent backdrop-blur-none border border-transparent shadow-none"
  }`}
  style={{
    WebkitBackdropFilter: hasGlass ? "blur(14px)" : "none",
  }}
>
  {/* Top Gradient Hairline Accent (Appears together with the glass effect) */}
  <div
    className={`w-full h-[2px] bg-gradient-to-r from-[#de857a] via-[#ba617b] to-[#a273af] transition-opacity duration-300 ${
      hasGlass ? "opacity-100" : "opacity-0"
    }`}
  />
```

```jsx
/* src/App.jsx:14-16, 60 - current */
export default function App() {
  useLenisScroll();
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);
  /* ... */
  <Navbar onDownloadClick={handleDownloadClick} />
```

## Target

- **Composite-only Navbar glass transition**:
  - Give the outer navbar island container `relative w-full max-w-[1100px] rounded-[18px] sm:rounded-[22px] overflow-hidden pointer-events-auto` with NO `transition-all`.
  - Render a static, pointer-events-none glass surface layer (`aria-hidden="true"`) positioned `absolute inset-0 rounded-[inherit]` that ALWAYS holds the frosted styling (`bg-[#F5F5F7]/80 backdrop-blur-[14px] border border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)]` with `WebkitBackdropFilter: "blur(14px)"`), and toggle ONLY `opacity-100` vs `opacity-0` with `transition-opacity duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]` (or `var(--ease-out)` once Plan `015` is applied).
  - Keep the top hairline accent transitioning `opacity` only (`duration-200`, matching curve), and place inner content in a `relative z-10` wrapper above the glass background layer.
  - Note: Because `box-shadow` sits on the absolute inner glass layer inside `overflow-hidden`, keep `overflow-hidden` ONLY on an inner clip for the top hairline or remove `overflow-hidden` from the outer wrapper if the outer drop shadow should remain visible outside the rounded border. Specifically:
    - Outer wrapper: `relative w-full max-w-[1100px] rounded-[18px] sm:rounded-[22px] pointer-events-auto` (no `overflow-hidden`, so the soft shadow renders identically to before).
    - Glass backdrop layer: `pointer-events-none absolute inset-0 rounded-[inherit] bg-[#F5F5F7]/80 backdrop-blur-[14px] border border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-opacity duration-200` with `style={{ WebkitBackdropFilter: "blur(14px)", transitionTimingFunction: "var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))" }}`.
    - Hairline accent clip: `pointer-events-none absolute inset-x-0 top-0 h-[2px] rounded-t-[inherit] overflow-hidden` containing the gradient bar with `transition-opacity duration-200`.

- **Interruptible Lenis anchor scrolling**:
  - Pass `lenisRef` returned by `useLenisScroll()` from `App.jsx` into `<Navbar onDownloadClick={handleDownloadClick} lenisRef={lenisRef} />`.
  - In `Navbar.jsx`, update `scrollToSection(id)` and the logo `<a href="#top">` click handler to route through `lenisRef?.current?.scrollTo(el, { duration: 0.9, easing: (t) => 1 - Math.pow(1 - t, 3) })` when Lenis is active, falling back to `el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" })` when `lenisRef?.current` is null (e.g. under `prefers-reduced-motion: reduce` from Plan `016`).

## Repo conventions to follow

- `useLenisScroll()` in `src/hooks/useLenisScroll.js:38` already returns `lenisRef` (`const lenisRef = useRef(null)`).
- Navbar comment hints in `src/components/Navbar.jsx:89-91, 109-111` match `HOW_TO_ADJUST_UI.md` (`max-w-[1100px]`, `py-2 lg:py-2.5`, `GLASS_SCROLL_POINT = 1.0`). Preserve those classes and constants.

## Steps

1. **Wire `lenisRef` from `src/App.jsx` to `Navbar`**:
   - Change `useLenisScroll();` at `src/App.jsx:15` to `const lenisRef = useLenisScroll();`.
   - Pass `lenisRef={lenisRef}` to `<Navbar onDownloadClick={handleDownloadClick} lenisRef={lenisRef} />` at `src/App.jsx:60`.
   - Also in `src/App.jsx:47-55`, if `params.get("section") === "features"` runs and `lenisRef.current` exists, call `lenisRef.current.scrollTo(el, { immediate: true })` (keeping `el.scrollIntoView({ behavior: "auto" })` as fallback).

2. **Refactor Navbar glass layer to composite-only opacity in `src/components/Navbar.jsx`**:
   - Replace lines `92-108` with:

```jsx
<div className="relative w-full max-w-[1100px] rounded-[18px] sm:rounded-[22px] pointer-events-auto">
  {/* Static Frosted Glass Surface (Composite-Only Opacity Fade) */}
  <div
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[#F5F5F7]/80 backdrop-blur-[14px] border border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-opacity duration-200 ${
      hasGlass ? "opacity-100" : "opacity-0"
    }`}
    style={{
      WebkitBackdropFilter: "blur(14px)",
      transitionTimingFunction: "var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))",
    }}
  />

  {/* Top Gradient Hairline Accent (Appears together with the glass effect) */}
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 top-0 h-[2px] rounded-t-[inherit] overflow-hidden z-10"
  >
    <div
      className={`w-full h-full bg-gradient-to-r from-[#de857a] via-[#ba617b] to-[#a273af] transition-opacity duration-200 ${
        hasGlass ? "opacity-100" : "opacity-0"
      }`}
      style={{
        transitionTimingFunction: "var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))",
      }}
    />
  </div>

  {/* NAVBAR INNER CONTENT */}
  <div className="relative z-10 w-full px-4 sm:px-6 lg:px-7 py-2 lg:py-2.5 flex items-center justify-between">
```

3. **Route Navbar anchor links through Lenis in `src/components/Navbar.jsx`**:
   - Update signature `export default function Navbar({ onDownloadClick, lenisRef })`.
   - Replace `scrollToSection`:

```jsx
const scrollToSection = (id) => {
  const el = document.getElementById(id);
  if (!el) return;

  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (lenisRef?.current && !prefersReduced) {
    lenisRef.current.scrollTo(el, {
      duration: 0.9,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
  } else {
    el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" });
  }
};
```

   - On the logo `<a href="#top" ...>` (`Navbar.jsx:127-130`), add `onClick={(e) => { e.preventDefault(); scrollToSection("top"); }}` so tapping the logo also uses Lenis cleanly.

## Boundaries

- Do NOT modify `GLASS_SCROLL_POINT = 1.0`, navbar padding, font sizes, or `NAV_ITEMS` labels/targets.
- Do NOT touch `Navbar.jsx` button hover/press styles (covered in Plan `015`) or `headerRef` scroll logic (covered in Plan `012`).
- Do NOT add `will-change` unless real-device profiling shows a paint/handoff shift.
- Do NOT add new dependencies.
- If a step does not match the code you find (drift since commit `ef55d85`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0.
  - `npm run build` -> exits 0.
  - `npm run test:visual` -> all Playwright visual tests pass.
- **Performance & Feel check**:
  - Enable Chrome DevTools Rendering -> **Paint flashing**. Scroll back and forth across `100vh` (the `GLASS_SCROLL_POINT` boundary) -> confirm the navbar glass island fades smoothly via opacity with minimal/zero continuous repaint flashes during the 200ms transition.
  - Click `FEATURES` in the navbar, then immediately wheel/touch-scroll upward mid-flight -> confirm Lenis yields smoothly to user input with zero snap-back or scroll fighting.
  - Click `ABOUT` or the STRADIO logo from Section 2 -> confirm smooth return to top (`#top`).
  - Profile crossing `100vh` on a real mid-range Android device via Chrome Remote Debugging to confirm blur compositing stays inside the 8ms frame budget.
- **Done when**: Mechanical checks pass, `Navbar.jsx` has zero `transition-all` on the glass island, and anchor links scroll cleanly via Lenis and interrupt immediately on user scroll.
