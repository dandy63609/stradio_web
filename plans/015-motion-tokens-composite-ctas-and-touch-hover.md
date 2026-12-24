# 015: Motion Tokens, Composite-Only CTA Feedback, Touch Hover Gating, and Purpose Cleanup

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: HIGH
- **Category**: Performance, Easing & Duration, Accessibility, Purpose & Frequency
- **Estimated scope**: 6 files (`src/styles/tokens.css`, `src/index.css`, `src/components/Navbar.jsx`, `src/sections/HeroTransformationSection.jsx`, `src/components/AudioVibePlayer.jsx`, `src/sections/MusicSensorSection.jsx`), medium

## Problem

Four related issues degrade tap feel, GPU performance, and visual honesty across interactive controls:

1. **No shared easing or duration tokens (`src/styles/tokens.css:1-25`, `src/index.css:45`)**:
   - `tokens.css` defines colors and typography but zero `--ease-*` or `--duration-*` tokens.
   - `src/index.css:45` hardcodes `cubic-bezier(0.22, 1, 0.36, 1)` while Tailwind utilities fall back to Tailwind v4's weak built-in `--ease-out: cubic-bezier(0, 0, 0.2, 1)` and `--default-transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1)`.
   - Button press durations run `200ms-300ms` (exceeding the `100-160ms` button press budget) with inconsistent press scales (`scale-95` in 6 places vs `scale-[0.98]` in 3 places).

2. **`transition-all` and animated `box-shadow` repaints (`src/index.css:45-50`, `Navbar.jsx:163`, `HeroTransformationSection.jsx:234`, `AudioVibePlayer.jsx:88, 113`, `MusicSensorSection.jsx:242, 268, 287`)**:
   - Cause: `transition-all` animates unintended properties off-GPU, and transitioning `box-shadow` (`shadow-sm -> hover:shadow-md`, `shadow-md -> hover:shadow-xl`, `.stradio-gradient-pill:hover` shadow swap) triggers paint + composite on every frame.

3. **Ungated hover transforms on touch devices (verified in compiled `dist/` CSS)**:
   - `src/index.css:48-51` (`.stradio-gradient-pill:hover`, the primary Android APK CTA) sits completely outside `@media (hover: hover) and (pointer: fine)`.
   - Tailwind v4's `group-hover:scale-105` (`Navbar.jsx:136`) and `group-hover:translate-x-*` (`HeroTransformationSection.jsx:242`, `MusicSensorSection.jsx:252, 279, 298`) compile outside `@media (hover: hover)`, causing sticky hover shifts after touch taps.
   - `HeroTransformationSection.jsx:426` puts `hover:scale-105` on a mobile-only CTA inside `MobileSettledView`.

4. **Purpose defects (`HeroTransformationSection.jsx:197, 514`, `AudioVibePlayer.jsx:117`)**:
   - The non-interactive `"not backed by YC"` `<div>` badge has `transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]`, falsely signaling clickability.
   - `MobileAudioButton` (`AudioVibePlayer.jsx:117`) runs an endless `animate-pulse` loop on its status dot while `DesktopAudioButton` (`AudioVibePlayer.jsx:92`) stays calm.

Current code verbatim:

```css
/* src/index.css:40-55 - current */
/* Official Brand Gradient Accent Pill */
.stradio-gradient-pill {
  background: linear-gradient(90deg, #DE857A 0%, #8652A4 100%);
  color: #FAF8F5;
  box-shadow: 0 8px 24px -4px rgba(222, 133, 122, 0.35);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;
}

.stradio-gradient-pill:hover {
  transform: translateY(-1px) scale(1.02);
  box-shadow: 0 12px 28px -4px rgba(222, 133, 122, 0.45);
}

.stradio-gradient-pill:active {
  transform: translateY(0) scale(0.98);
}
```

```jsx
/* src/components/Navbar.jsx:136, 163 - current */
className="w-[28px] h-[36px] sm:w-[32px] sm:h-[40px] lg:w-[28px] lg:h-[36px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.12)] transition-transform duration-300 group-hover:scale-105"
/* ... */
className="h-[30px] sm:h-[35px] lg:h-[34px] px-3.5 sm:px-3 lg:px-5 rounded-[100px] bg-[#15151F] text-[#F5F5F7] border-[1.5px] border-[#c2959d]/80 text-[10px] sm:text-[14px] lg:text-[12px] font-sans font-semibold tracking-[0.01em] transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer shadow-sm hover:shadow-md"
```

```jsx
/* src/sections/HeroTransformationSection.jsx:197, 234, 242, 426, 514 - current */
<div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/90 ring-1 ring-black/[0.04] shadow-[0_2px_10px_-2px_rgba(21,21,31,0.06)] select-none w-fit transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]">
/* ... */
className="group inline-flex items-center gap-2.5 bg-[#15151F] text-[#F5F5F7] rounded-[100px] px-5 xl:px-6 py-2 xl:py-2.5 border border-[#15151F] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shadow-md hover:shadow-xl pointer-events-auto"
/* ... */
className="w-3.5 h-3 object-contain transition-transform duration-200 group-hover:translate-x-1"
/* ... */
className="bg-gradient-to-r from-[#59417e] via-[#26232e] to-[#db806d] p-[2px] rounded-[40px] hover:scale-105 active:scale-95 transition-transform duration-200 cursor-pointer shadow-md"
/* ... */
<div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 backdrop-blur-md border border-white/90 ring-1 ring-black/[0.04] shadow-[0_2px_8px_-1px_rgba(21,21,31,0.06)] select-none transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]">
```

```jsx
/* src/components/AudioVibePlayer.jsx:88, 91, 113, 117 - current */
className="group flex items-center gap-2 h-[30px] sm:h-[36px] px-3 sm:px-4 rounded-full cursor-pointer transition-all duration-300 backdrop-blur-md shadow-md border border-[#BCBDB4]/50 select-none active:scale-95 bg-[#F5F5F7]/90 text-[#15151F] hover:bg-white"
/* ... */
isPlaying ? 'bg-[#BA617B] scale-110' : 'bg-[#BCBDB4]'
/* ... */
className="flex items-center gap-1.5 h-[30px] px-2.5 rounded-full cursor-pointer transition-all duration-300 backdrop-blur-md shadow-lg border border-[#BCBDB4]/60 active:scale-95 bg-[#F5F5F7]/95 text-[#15151F]"
/* ... */
isPlaying ? 'bg-[#BA617B] animate-pulse scale-110' : 'bg-[#BCBDB4]'
```

```jsx
/* src/sections/MusicSensorSection.jsx:242, 252, 268, 279, 287, 298 - current */
className="group inline-flex items-center gap-2 bg-[#15151F] text-white px-3.5 py-1.5 rounded-full font-sans font-medium text-[12px] sm:text-[13px] hover:scale-105 active:scale-95 transition-all duration-200 shadow-sm border border-white/10 hover:border-[#BA617B]/60"
/* ... */
className="text-[10px] text-white/60 group-hover:text-white transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
```

## Target

- **Shared motion tokens in `src/styles/tokens.css` (and exposed in `src/index.css` `@theme`)**:

```css
/* src/styles/tokens.css */
:root {
  /* Motion Tokens */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --duration-press: 150ms;
  --duration-ui: 200ms;
}
```

- **`.stradio-gradient-pill` in `src/index.css`**: Composite-only `transform` transition (no `box-shadow` animation), hover gated by `@media (hover: hover) and (pointer: fine)`, crisp `150ms` `var(--ease-out)` press at `scale(0.97)`:

```css
.stradio-gradient-pill {
  background: linear-gradient(90deg, #DE857A 0%, #8652A4 100%);
  color: #FAF8F5;
  box-shadow: 0 8px 24px -4px rgba(222, 133, 122, 0.35);
  transition: transform var(--duration-press) var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .stradio-gradient-pill:hover {
    transform: translateY(-1px) scale(1.02);
  }
}

.stradio-gradient-pill:active {
  transform: translateY(0) scale(0.97);
}
```

- **Uniform, composite-only interactive controls across components**:
  - Zero `transition-all` anywhere in `src/`.
  - Zero animated `box-shadow` hover swaps (`hover:shadow-md`, `hover:shadow-xl` removed; keep resting `shadow-sm` / `shadow-md` static).
  - Standardize press feedback across all CTA pills and audio buttons to `duration-150 ease-out active:scale-[0.97]` (`150ms` `cubic-bezier(0.23, 1, 0.32, 1)`).
  - Standardize fine-pointer hover scale to `hover:scale-[1.03]` (subtle, cohesive) and gate all `group-hover:` transforms inside `@media (hover: hover) and (pointer: fine)` using a Tailwind v4 `@custom-variant pointer-hover` or `[@media(hover:hover)_and_(pointer:fine)]:`.
  - Remove hover/active transform motion from the static `"not backed by YC"` badge (`HeroTransformationSection.jsx:197, 514`).
  - Remove `animate-pulse` from `MobileAudioButton` dot (`AudioVibePlayer.jsx:117`).

## Repo conventions to follow

- Tailwind CSS v4 is configured directly in `src/index.css` via `@import "tailwindcss";` and `@theme { ... }` (exemplar: `src/index.css:4-20`). Do not edit the unused legacy `tailwind.config.js`.
- Global CSS tokens live in `src/styles/tokens.css` (imported by `src/index.css:2`).

## Steps

1. **Add motion tokens to `src/styles/tokens.css`**:
   - Inside `:root` (after `--font-sora` at line 24), add:
     ```css
     /* Motion Tokens */
     --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
     --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
     --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
     --duration-press: 150ms;
     --duration-ui: 200ms;
     ```

2. **Bridge tokens into Tailwind v4 `@theme` and fix `.stradio-gradient-pill` in `src/index.css`**:
   - Inside `@theme` (`src/index.css:4-20`), add:
     ```css
     --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
     --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
     --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
     ```
   - Replace `.stradio-gradient-pill` (`src/index.css:41-55`) with the exact target CSS above (no `box-shadow` transition, `@media (hover: hover) and (pointer: fine)` around `:hover`, `scale(0.97)` on `:active`).

3. **Update `src/components/Navbar.jsx` logo and Download button**:
   - Line `136` (logo `<img>`): replace `transition-transform duration-300 group-hover:scale-105` with `transition-transform duration-150 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105`.
   - Line `163` (`Download App` `<button>`): replace `transition-all duration-200 hover:scale-[1.03] active:scale-[0.98] cursor-pointer shadow-sm hover:shadow-md` with `transition-transform duration-150 ease-out hover:scale-[1.03] active:scale-[0.97] cursor-pointer shadow-sm`.

4. **Update `src/sections/HeroTransformationSection.jsx` CTAs and YC badges**:
   - Line `197` (Desktop YC badge): remove `transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]`.
   - Line `514` (Mobile YC badge): remove `transition-transform duration-200 hover:scale-[1.02] active:scale-[0.98]`.
   - Line `234` (Desktop `Get the App` button): replace `hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer shadow-md hover:shadow-xl` with `hover:scale-[1.03] active:scale-[0.97] transition-transform duration-150 ease-out cursor-pointer shadow-md`.
   - Line `242` (Desktop arrow `<img>`): replace `transition-transform duration-200 group-hover:translate-x-1` with `transition-transform duration-150 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-1`.
   - Line `426` (Mobile `Get the App` button): replace `hover:scale-105 active:scale-95 transition-transform duration-200` with `active:scale-[0.97] transition-transform duration-150 ease-out`.

5. **Update `src/components/AudioVibePlayer.jsx` buttons and mobile status dot**:
   - Line `88` (`DesktopAudioButton`): replace `transition-all duration-300` with `transition-[transform,background-color] duration-150 ease-out`, and replace `active:scale-95` with `active:scale-[0.97]`.
   - Line `91` (`DesktopAudioButton` dot): replace `transition-transform duration-300` with `transition-[transform,background-color] duration-150 ease-out`.
   - Line `113` (`MobileAudioButton`): replace `transition-all duration-300` with `transition-transform duration-150 ease-out`, and replace `active:scale-95` with `active:scale-[0.97]`.
   - Line `116-118` (`MobileAudioButton` dot): replace `transition-transform` with `transition-[transform,background-color] duration-150 ease-out`, and remove `animate-pulse` so it reads `isPlaying ? 'bg-[#BA617B] scale-110' : 'bg-[#BCBDB4]'`.

6. **Update `src/sections/MusicSensorSection.jsx` footer attribution links**:
   - Lines `242`, `268`, `287`: replace `hover:scale-105 active:scale-95 transition-all duration-200` with `hover:scale-[1.03] active:scale-[0.97] transition-[transform,border-color] duration-150 ease-out`.
   - Lines `252`, `279`, `298` (`↗` arrows): replace `transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5` with `transition-[transform,color] duration-150 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover:-translate-y-0.5`.

## Boundaries

- Do NOT modify scroll-driven transforms in `HeroTransformationSection.jsx` or `Navbar.jsx` (handled by Plan `012`).
- Do NOT edit `tailwind.config.js` or touch any layout/font-size/spacing tokens.
- Do NOT add new dependencies.
- If a step does not match the code you find (drift since commit `ef55d85`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0.
  - `npm run build` -> exits 0; grep `dist/assets/*.css` and confirm `transition-all` is absent, `.stradio-gradient-pill:hover` is wrapped inside `@media (hover:hover) and (pointer:fine)`, and `--ease-out:cubic-bezier(.23,1,.32,1)` is emitted.
  - `npm run test:visual` -> all Playwright visual tests pass.
- **Performance & Feel check**:
  - Enable Chrome DevTools Rendering -> **Paint flashing**. Hover and press every CTA (`Download App`, `Get the App`, `Download STRADIO APK`, audio pill, footer links) -> confirm zero shadow repaint flashes on button press/hover.
  - Press and hold each button, then release -> confirm fast, crisp `150ms` tactile depression (`scale(0.97)`) across every button.
  - Hover and click the `"not backed by YC"` badge -> confirm it stays completely still (no false button affordance).
  - On a real touch Android phone (or DevTools touch emulation), tap `Download STRADIO APK`, `Get the App`, and footer links -> confirm no sticky hover lift or stuck arrow offset remains after lifting your finger, and confirm the mobile audio pill dot does not pulse endlessly.
- **Done when**: Mechanical checks pass, compiled CSS confirms zero `transition-all` and properly gated hover rules, and all buttons share the 150ms `var(--ease-out)` tactile feel.
