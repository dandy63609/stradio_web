# 014: Interruptible Download Modal, Mobile Bottom Sheet, and Blur Cap

- **Status**: DONE
- **Commit**: `ef55d85`
- **Severity**: HIGH
- **Category**: Interruptibility, Physicality & Performance
- **Estimated scope**: 1 file (`src/components/DownloadModal.jsx`), medium refactor

## Problem

`DownloadModal.jsx` has four animation and performance defects:

1. **Dead transition / instant hard cut (`src/components/DownloadModal.jsx:5, 18`)**:
   - `if (!isOpen) return null;` immediately mounts and unmounts the modal DOM, so `transition-all duration-300` on line 18 never executes. Opening and closing hard-cuts with zero spatial continuity.
2. **Stacked 40px blur (`src/components/DownloadModal.jsx:18, 22`)**:
   - The overlay uses `backdrop-blur-md` (`12px`) and the modal card stacks `backdrop-blur-2xl` (`40px`, 2x the 20px performance ceiling, expensive on mobile GPUs and Safari).
3. **Missing keyboard dismiss and close-button press feedback (`src/components/DownloadModal.jsx:26-33`)**:
   - Pressing `Escape` does not close the modal, and the close button has `transition-colors` with no `:active` press scale (`scale(0.97)`).
4. **No mobile sheet physics (`AGENTS.md:35`, `plans/011:51-52`)**:
   - On Android portrait (`< 640px`), the modal appears as a static centered box rather than a bottom-anchored sheet with 1:1 pointer drag-to-dismiss and velocity threshold.

Current code verbatim:

```jsx
/* src/components/DownloadModal.jsx:4-34 - current */
export default function DownloadModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const triggerDownload = () => {
    const link = document.createElement('a');
    link.href = '/stradio.apk';
    link.download = 'stradio-v0.1.0-alpha.apk';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#15151F]/40 backdrop-blur-md transition-all duration-300"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg p-6 sm:p-8 rounded-[28px] bg-[#F5F5F7]/95 backdrop-blur-2xl border border-[#BCBDB4]/50 text-[#15151F] shadow-[0_24px_64px_rgba(0,0,0,0.18)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full bg-black/5 hover:bg-black/10 text-[#15151F]/60 hover:text-[#15151F] transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>
```

## Target

- **Interruptible open & close lifecycle (no `if (!isOpen) return null` cutting exit short)**:
  - Track `shouldRender` + `isVisible` (`requestAnimationFrame` on open so CSS transitions interpolate from initial state to open state; unmount on `onTransitionEnd` or fallback timer when `isOpen` becomes `false`). Rapidly toggling open/close mid-animation retargets smoothly from the current visual frame instead of jumping to zero.
- **Asymmetric timing & platform-appropriate physics (composite-only `transform` + `opacity`)**:
  - **Overlay**: `transition: opacity` only (`220ms` open / `160ms` close, `var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))`), single `backdrop-blur-md` (`12px`, well under the 20px ceiling).
  - **Desktop (`>= 640px`)**: Centered modal (`transform-origin: center` is correct for modals). Enter: `opacity: 0, transform: scale(0.95) translate3d(0, 8px, 0)` -> `opacity: 1, transform: scale(1) translate3d(0, 0, 0)` in `250ms` `var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))`. Exit: `180ms` `var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))` back to `opacity: 0, scale(0.96)`.
  - **Mobile (`< 640px`)**: Bottom-anchored sheet (`items-end sm:items-center`, `rounded-t-[28px] sm:rounded-[28px]`, subtle top grab handle visible on `< 640px`). Enter/exit via `translate3d(0, 100%, 0)` <-> `translate3d(0, 0, 0)` using `var(--ease-drawer, cubic-bezier(0.32, 0.72, 0, 1))` (`280ms` open / `200ms` close).
  - **Mobile 1:1 Pointer Drag-to-Dismiss (zero React re-renders during drag)**:
    - On pointer down on the sheet grab handle / header (`< 640px`), track `startY` and `startTime` in refs.
    - On `pointermove`, write `sheetRef.current.style.transform = \`translate3d(0, ${offset}px, 0)\`` directly (never via `useState` or inherited CSS variables!). Apply rising rubber-band resistance for upward drags (`dy < 0 -> dy * 0.18`).
    - On `pointerup` / `pointercancel`: compute velocity `velocity = dy / Math.max(1, performance.now() - startTime)` (`px/ms`). Dismiss via `onClose()` if `dy > 110` OR (`dy > 24 && velocity > 0.11`). Otherwise clear inline transform so CSS `--ease-drawer` snaps smoothly back to `translate3d(0, 0, 0)`.
- **Card surface performance**: Remove `backdrop-blur-2xl` (40px blur) from the card; use solid `bg-[#F5F5F7]` (or `bg-[#F5F5F7]/98` without backdrop blur) over the single `backdrop-blur-md` overlay.
- **Accessibility & press feedback**:
  - Wire `window.addEventListener("keydown", ...)` to call `onClose()` on `Escape` when open, add `role="dialog" aria-modal="true" aria-labelledby="download-modal-title"`.
  - Add crisp press feedback on the close button: `transition-[transform,background-color,color] duration-150 active:scale-[0.97]`.
  - Under `@media (prefers-reduced-motion: reduce)`: drop `scale`/`translateY` transforms and keep a clean `150ms` opacity fade only.

## Repo conventions to follow

- Tokens live in `src/styles/tokens.css` (Plan `015` adds `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` and `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`). Always provide CSS `var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))` fallbacks so this plan works standalone even before Plan `015`.
- Keep `.stradio-gradient-pill` on the download button (`DownloadModal.jsx:61`), removing only the redundant `shadow-md hover:shadow-lg` classes that fight `.stradio-gradient-pill` and animate `box-shadow`.

## Steps

1. **Add interruptible visibility + Escape lifecycle in `src/components/DownloadModal.jsx`**:
   - Import `useState, useEffect, useRef` from `react`.
   - Maintain `const [shouldRender, setShouldRender] = useState(isOpen);` and `const [isVisible, setIsVisible] = useState(false);`.
   - When `isOpen` becomes `true`: set `shouldRender(true)` and schedule double-`requestAnimationFrame` (so the initial closed transform paints before transitioning) to set `isVisible(true)`. Cancel any pending unmount timer or rAF on cleanup so rapid close->open immediately retargets to open without unmounting.
   - When `isOpen` becomes `false`: set `isVisible(false)` and start a `220ms` fallback timeout to set `shouldRender(false)` (cleared immediately if `isOpen` turns `true` again or if `onTransitionEnd` fires on the sheet element for `opacity`/`transform`).
   - Add an `Escape` keydown listener active whenever `isOpen` is `true` that calls `onClose()`.
   - Return `null` only when `!shouldRender`.

2. **Add mobile pointer drag-to-dismiss via direct DOM ref in `src/components/DownloadModal.jsx`**:
   - Create `sheetRef = useRef(null)` and `dragRef = useRef({ active: false, startY: 0, startTime: 0, lastY: 0 })`.
   - Add a mobile-only grab handle pill at the top of the card (`<div className="sm:hidden flex justify-center pt-1 pb-3 -mt-2 touch-none cursor-grab active:cursor-grabbing" onPointerDown={handlePointerDown} ...><span className="w-10 h-1 rounded-full bg-[#BCBDB4]/80" /></div>`).
   - Implement `handlePointerDown`, `handlePointerMove`, `handlePointerUp`:
     - Only activate when `window.innerWidth < 640`.
     - Capture pointer (`e.currentTarget.setPointerCapture(e.pointerId)`), disable transition on `sheetRef.current.style.transition = "none"` during active drag, record `startY = e.clientY`, `startTime = performance.now()`.
     - On move: `rawDy = e.clientY - dragRef.current.startY`; `dy = rawDy < 0 ? rawDy * 0.18 : rawDy`; write `sheetRef.current.style.transform = \`translate3d(0, ${dy}px, 0)\`` directly.
     - On up/cancel: restore `sheetRef.current.style.transition = ""`, compute `velocity = rawDy / Math.max(1, performance.now() - dragRef.current.startTime)`. If `rawDy > 110 || (rawDy > 24 && velocity > 0.11)`, clear inline transform on next frame or keep dragging down and call `onClose()`; otherwise clear `sheetRef.current.style.transform = ""` so CSS `--ease-drawer` rebounds smoothly.

3. **Update backdrop, card surface, and close button classes in `src/components/DownloadModal.jsx`**:
   - Backdrop container:
     - `className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#15151F]/40 backdrop-blur-md transition-opacity motion-reduce:transition-opacity"`
     - `style={{ opacity: isVisible ? 1 : 0, transitionDuration: isVisible ? "220ms" : "160ms", transitionTimingFunction: "var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))" }}`
   - Modal card (`ref={sheetRef}`, `role="dialog"`, `aria-modal="true"`, `aria-labelledby="download-modal-title"`):
     - Remove `backdrop-blur-2xl` and replace `bg-[#F5F5F7]/95` with `bg-[#F5F5F7]`.
     - Responsive rounding & padding: `rounded-t-[28px] sm:rounded-[28px] p-6 sm:p-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-8`.
     - Transition `transform` and `opacity` only (`transition-[transform,opacity]`), using:
       - Closed state classes: `opacity-0 translate-y-full sm:translate-y-2 sm:scale-[0.95] motion-reduce:translate-y-0 motion-reduce:scale-100`
       - Open state classes: `opacity-100 translate-y-0 sm:scale-100`
       - Inline `transitionDuration` (`isVisible ? "250ms" : "180ms"` on desktop / `"280ms" : "200ms"` on mobile via class `duration-[280ms] sm:duration-[250ms]` when open and `duration-[200ms] sm:duration-[180ms]` when closed) and `transitionTimingFunction` (`var(--ease-drawer, cubic-bezier(0.32, 0.72, 0, 1))` on mobile, `var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))` on desktop, e.g. Tailwind `ease-[var(--ease-drawer,cubic-bezier(0.32,0.72,0,1))] sm:ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))]`).
   - Close button (`DownloadModal.jsx:29`):
     - Replace `transition-colors` with `transition-[transform,background-color,color] duration-150 ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] active:scale-[0.97]`.
   - Download button (`DownloadModal.jsx:61`):
     - Remove `shadow-md hover:shadow-lg` (keeps `.stradio-gradient-pill` shadow without animating `box-shadow`).
   - Add `id="download-modal-title"` to the STRADIO header element (`DownloadModal.jsx:44`).

## Boundaries

- Do NOT touch `src/App.jsx` modal open state (`isDownloadModalOpen`) or `triggerDownload` APK download logic.
- Do NOT alter the Android Sideloading Guide copy, steps, or icon structure.
- Do NOT add `framer-motion` or `vaul` dependencies.
- Do NOT add speculative `will-change` unless a real-device recording shows a 1px shift.
- If a step does not match the code you find (drift since commit `ef55d85`), STOP and report instead of improvising.

## Verification

- **Mechanical**:
  - `npm run lint` -> exits 0.
  - `npm run build` -> exits 0.
  - `npm run test:visual` -> all Playwright tests pass.
- **Performance & Feel check**:
  - Desktop (`>= 640px`): Click `Get the App` and `Download App`. In DevTools Animations panel at **10% speed**, confirm the modal scales from `0.95 -> 1` from center with a smooth fade (never from `scale(0)`), and exits faster (`180ms`) than it enters (`250ms`).
  - Rapidly click `Get the App`, click backdrop mid-entrance, and reopen -> confirm the modal retargets smoothly without jumping or getting stuck invisible.
  - Press `Escape` while open -> confirm modal animates closed cleanly.
  - Mobile (`< 640px`, real Android phone over Chrome Remote Debugging): confirm sheet slides up from the bottom edge, tracks finger 1:1 with zero React re-renders on `pointermove`, shows subtle upward rubber-band resistance, dismisses on a fast short downward flick (`velocity > 0.11 px/ms`), and rebounds cleanly on a slow partial drag.
  - Toggle `prefers-reduced-motion: reduce` in DevTools Rendering panel -> confirm modal fades cleanly with zero scaling or vertical sliding.
- **Done when**: Mechanical checks pass, blur stays <= 12px (no `backdrop-blur-2xl`), Escape closes cleanly, and both desktop modal and mobile drag sheet pass the slow-motion and real-device feel checks.
