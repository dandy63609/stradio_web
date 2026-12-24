# STRADIO Web (`stradio_web`) - Design & Animation Plans

- **Latest Animation Audit Commit**: `ef55d85`
- **Previous Design Spec Commit**: `5e0dd4d`
- **Standards**: `/improve-animations` + `/animation-performance` (8ms / 120Hz mobile budget) + `/apple-design` + `/animation-vocabulary`
- **Visual Source of Truth (`pen.dev`)**:
  - **Desktop**:
    - `LyCcg`: Scene 00 (`Scroll 0%`: Full-Bleed Runner + Floating Arrow Guide)
    - `K1IcsS`: Scene 01 (`Scroll 100%`: Making_web_version_868f5dae_2K.jpg Layout)
    - `BBXmn`: Scene 02 (Warm Studio Biometric Architecture Stage)
    - `IJUB2`: Desktop Frosted Glass APK Sheet
  - **Android Portrait**:
    - `z1TnS`: Scene 00 (`Scroll 0%`: Full-Bleed Runner + Floating Arrow Guide)
    - `rtj0W`: Scene 01 (`Scroll 100%`: Redesigning_page_UI_elements_bb4a02f5_2K.jpg Layout)
    - `A8hr3I`: Mobile Warm Studio Architecture Stage
    - `J6XwTY`: Mobile Draggable Bottom APK Sheet
  - **Spec Board**: `JfSaQ` (`STRADIO - Warm Studio Scrollytelling Architecture`)

---

## Animation Improvement Plans (`012` - `017`)

Supersedes earlier uncreated `001` and `002` placeholders with self-contained, performance-first execution plans audited at commit `ef55d85`.

| # | Plan | Severity | Category | Depends on | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **012** | [012-zero-rerender-scroll-refs-and-on-demand-canvas.md](./012-zero-rerender-scroll-refs-and-on-demand-canvas.md) - Zero-rerender scroll refs & single on-demand canvas scrubber | **HIGH** | Performance | None | `DONE` |
| **015** | [015-motion-tokens-composite-ctas-and-touch-hover.md](./015-motion-tokens-composite-ctas-and-touch-hover.md) - Motion tokens, composite-only CTA feedback, touch hover gating & purpose cleanup | **HIGH** | Performance, Easing & Accessibility | None | `DONE` |
| **013** | [013-composite-navbar-glass-and-lenis-anchors.md](./013-composite-navbar-glass-and-lenis-anchors.md) - Composite-only Navbar glass island & Lenis anchor scrolling | **HIGH** | Performance & Interruptibility | `012`, `015` | `DONE` |
| **014** | [014-interruptible-download-modal-and-sheet.md](./014-interruptible-download-modal-and-sheet.md) - Interruptible Download Modal, mobile swipe bottom sheet & blur cap | **HIGH** | Interruptibility, Physicality & Performance | `015` | `DONE` |
| **016** | [016-reduced-motion-and-offscreen-pause.md](./016-reduced-motion-and-offscreen-pause.md) - Reduced-motion support & offscreen keyframe pause | **MEDIUM** | Accessibility & Performance | `012`, `013`, `015` | `DONE` |
| **017** | [017-hero-stagger-section2-reveal-and-audio-pill.md](./017-hero-stagger-section2-reveal-and-audio-pill.md) - Staggered Hero cascade, Section 2 one-shot reveal & smooth audio pill swap | **LOW** | Cohesion & Polish | `012`, `015`, `016` | `DONE` |

### Recommended Execution Order

1. **`012`** (Biggest 120Hz mobile win: removes 60-120Hz React scroll commits, dual idle rAF loops, forced `getBoundingClientRect()` reads, and 300ms scroll-transition lag.)
2. **`015`** (Establishes shared `--ease-*` / `--duration-*` tokens in `tokens.css` + `@theme`, removes `transition-all` and `box-shadow` repaints, gates touch hover transforms, and cleans up static YC badge + mobile `animate-pulse`.)
3. **`013`** (Converts Navbar glass toggle to composite-only opacity and routes navbar anchors through Lenis.)
4. **`014`** (Upgrades `DownloadModal` with interruptible enter/exit, `Escape` key, <= 12px blur cap, and mobile velocity drag-to-dismiss sheet.)
5. **`016`** (Adds `prefers-reduced-motion: reduce` across CSS, Lenis, Hero, and Navbar, and pauses `.animate-float-indicator` once faded out.)
6. **`017`** (Optional craft pass: Hero 3-group cascade, Section 2 one-shot scroll reveal + SVG impulse trace, and steady-width Audio pill icon crossfade.)

> Note: `012` and `015` can run in parallel if desired, though `012` + `015` edit `HeroTransformationSection.jsx` and `Navbar.jsx` in different regions; running sequentially avoids merge conflicts.

---

## Historical / Architecture Plans

| # | Plan | Severity | Scope | Status |
| :--- | :--- | :--- | :--- | :--- |
| **011** | [011-apple-design-redesign-and-fluid-physics.md](./011-apple-design-redesign-and-fluid-physics.md) - Warm Studio Scrollytelling Redesign & Fluid Physics Spec | **HIGH** | Full Web UI & Motion | `READY IN PEN.DEV` |
