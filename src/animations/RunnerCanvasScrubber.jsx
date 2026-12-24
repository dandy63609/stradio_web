import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

const TOTAL_FRAMES = 48;

// ===================================================================
// 📱 MOBILE CONTROLS (Screens < 1024px / Phone / Mobile View):
// ===================================================================
export const MOBILE_RUNNER_CONFIG = {
  // The last frame is worked out in mobileHeroLayout.js, together with the words around him.
  EDGE_MARGIN: 10,       // Smallest space between a shoe and the screen edge while running
  FIRST_FRAME_SIZE: 1.6, // Largest size at 0% scroll
  FIRST_FRAME_Y: 0,      // Pixels from top at 0% scroll
  LAST_FRAME_Y: -1,      // Vertical offset (negative moves up, positive moves down)
  HEIGHT_RATIO: 0.65,    // Canvas height fraction
  MAX_HEIGHT: null,
};

// ===================================================================
// 💻 DESKTOP CONTROLS (Screens >= 1024px / Standard 100% Zoom):
// ===================================================================
export const DESKTOP_RUNNER_CONFIG = {
  FIRST_FRAME_SIZE: 1.5, // Size at 0% scroll
  FIRST_FRAME_Y: 0,      // Pixels from top at 0% scroll
  LAST_FRAME_SIZE: 1.4,  // Runner size at end (100% scroll / SETTLED)
  GAP_TO_TEXT: 72,       // Space between the back shoe and the headline (bigger = runner further left)
  LAST_FRAME_Y: 0,       // Vertical offset
  HEIGHT_RATIO: 0.72,    // Canvas height fraction
  MAX_HEIGHT: 750,       // Max height clamp in pixels
};

// The exported frames are cropped just below the feet (1560px of the original 1920px),
// so sizes below still refer to the full-height original.
const FRAME_ASPECT = 1080 / 1920;
const FRAME_CROP = 1560 / 1920;
// Where the back shoe ends inside the last frame, as a fraction of frame width
const SHOE_RIGHT_EDGE = 0.81;
// The furthest the legs reach in any of the 48 frames, as fractions of frame width
const LEGS_LEFT = 0.07;
const LEGS_RIGHT = 0.855;
/**
 * Mobile: starts centred and as wide as the screen allows, then settles where the words need him
 */
function getMobileCoordinates(config, cw, ch, settled, easeVal) {
  const startW = Math.min(
    ch * config.HEIGHT_RATIO * FRAME_ASPECT * config.FIRST_FRAME_SIZE,
    (cw - config.EDGE_MARGIN * 2) / (LEGS_RIGHT - LEGS_LEFT)
  );
  const startX = (cw - startW * (LEGS_LEFT + LEGS_RIGHT)) / 2;
  const end = settled ?? { dx: startX, dw: startW };
  const mix = (a, b) => a + (b - a) * easeVal;
  const dw = mix(startW, end.dw);
  return {
    dx: mix(startX, end.dx),
    dy: mix(config.FIRST_FRAME_Y, config.LAST_FRAME_Y),
    dw,
    dh: (dw / FRAME_ASPECT) * FRAME_CROP,
  };
}

/**
 * Desktop: calculates frame position and size given the device config and ease progress
 */
function getFrameCoordinates(config, cw, ch, textLeft, easeVal) {
  const currentSize =
    (1 - easeVal) * config.FIRST_FRAME_SIZE + easeVal * config.LAST_FRAME_SIZE;
  const baseHeight = config.MAX_HEIGHT
    ? Math.min(ch * config.HEIGHT_RATIO, config.MAX_HEIGHT)
    : ch * config.HEIGHT_RATIO;
  const dh = baseHeight * currentSize;
  const dw = dh * FRAME_ASPECT;

  const dy = (1 - easeVal) * config.FIRST_FRAME_Y + easeVal * config.LAST_FRAME_Y;
  const startX = (cw - dw) / 2;
  // Desktop: dock the runner beside the headline at every screen width
  const endX =
    textLeft > 0
      ? textLeft - config.GAP_TO_TEXT - dh * FRAME_ASPECT * SHOE_RIGHT_EDGE
      : startX;
  const dx = (1 - easeVal) * startX + easeVal * endX;

  return { dx, dy, dw, dh: dh * FRAME_CROP };
}

/**
 * Desktop: where the last frame ends up, for the energy on his legs
 */
export function getDesktopPlace(cw, ch, textLeft) {
  return getFrameCoordinates(DESKTOP_RUNNER_CONFIG, cw, ch, textLeft, 1);
}

// Frames are loaded once per layout: phones get a lighter 600px set
const imageCaches = {};

export function getFrames(layoutMode) {
  if (!imageCaches[layoutMode]) {
    const folder = layoutMode === "mobile" ? "runner-frames/mobile" : "runner-frames";
    imageCaches[layoutMode] = Array.from({ length: TOTAL_FRAMES }, (_, i) => {
      const img = new Image();
      img.src = `/assets/${folder}/frame_${String(i + 1).padStart(2, "0")}.webp`;
      return img;
    });
  }
  return imageCaches[layoutMode];
}

/**
 * High-performance 120fps HTML5 Canvas Runner Frame Scrubber.
 * Preloads 48 WebP frames into memory and paints on-demand via an imperative
 * draw(frameP, easeVal) handle without running idle requestAnimationFrame loops
 * or triggering React re-renders during scroll.
 */
const RunnerCanvasScrubber = forwardRef(function RunnerCanvasScrubber(
  {
    initialProgress = 0,
    initialEase = 0,
    className = "",
    layoutMode = "desktop", // 'desktop' | 'mobile'
    textRef = null, // Desktop: the text column he docks beside
    mobileLayout = null, // Mobile: his final place, from fitMobileHero()
    style = {},
  },
  ref
) {
  const canvasRef = useRef(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1, textLeft: 0 });
  const latestStateRef = useRef({
    frameP: initialProgress,
    easeVal: initialEase,
  });
  const lastDrawnFrameRef = useRef(-1);
  const lastEaseRef = useRef(-1);
  const pendingRafRef = useRef(null);
  const shownRef = useRef(initialProgress * (TOTAL_FRAMES - 1)); // the frame on screen, may be between two
  const isCancelledRef = useRef(false);
  const drawFrameRef = useRef(null);
  const updateSizeRef = useRef(null);
  const mobileLayoutRef = useRef(mobileLayout);

  useEffect(() => {
    mobileLayoutRef.current = mobileLayout;
    updateSizeRef.current?.(); // repaint in the new place
  }, [mobileLayout]);

  useEffect(() => {
    isCancelledRef.current = false;
    const frames = getFrames(layoutMode);

    // Reset frame tracking on mount/layoutMode change so repaint always runs
    lastDrawnFrameRef.current = -1;
    lastEaseRef.current = -1;

    function drawFrame(frameIndex, easeVal = 0) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const img = frames[frameIndex - 1];
      if (!img || !img.complete) {
        if (img) {
          const handleLoad = () => {
            if (isCancelledRef.current) return;
            if (1 + Math.round(shownRef.current) === frameIndex) {
              drawFrameRef.current?.(frameIndex, latestStateRef.current.easeVal);
            }
          };
          img.addEventListener("load", handleLoad, { once: true });
        }
        return;
      }

      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

      const { width: cw, height: ch, dpr, textLeft } = sizeRef.current;
      if (cw <= 0 || ch <= 0) return;

      const targetW = Math.round(cw * dpr);
      const targetH = Math.round(ch * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.scale(dpr, dpr);

      const { dx, dy, dw, dh } =
        layoutMode === "mobile"
          ? getMobileCoordinates(MOBILE_RUNNER_CONFIG, cw, ch, mobileLayoutRef.current, easeVal)
          : getFrameCoordinates(DESKTOP_RUNNER_CONFIG, cw, ch, textLeft, easeVal);

      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      lastDrawnFrameRef.current = frameIndex;
      lastEaseRef.current = easeVal;
    }

    drawFrameRef.current = drawFrame;

    const paintLatest = () => {
      drawFrame(1 + Math.round(shownRef.current), latestStateRef.current.easeVal);
    };

    const updateSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const textLeft = textRef?.current?.getBoundingClientRect().left ?? 0;
      sizeRef.current = { width: rect.width, height: rect.height, dpr, textLeft };
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        lastDrawnFrameRef.current = -1;
        lastEaseRef.current = -1;
        paintLatest();
      }
    };

    updateSizeRef.current = updateSize;

    const canvasEl = canvasRef.current;
    let resizeObserver = null;
    if (canvasEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(canvasEl);
    }

    window.addEventListener("resize", updateSize);
    updateSize();
    document.fonts?.ready.then(() => {
      if (!isCancelledRef.current) updateSize(); // text widths change once the fonts arrive
    });

    return () => {
      isCancelledRef.current = true;
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", updateSize);
      if (pendingRafRef.current !== null) {
        cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = null;
      }
    };
  }, [layoutMode, textRef]);

  useImperativeHandle(
    ref,
    () => ({
      // Paints right away, so he stays in step with everything else that follows the scroll.
      // The stride is a loop, so when the target is far away (after a fast flick, or when page 2
      // hands him back mid-step) his legs run there the short way round instead of jumping.
      draw(frameP, easeVal = 0) {
        latestStateRef.current = { frameP: Math.max(0, Math.min(1, frameP)), easeVal };
        const loop = TOTAL_FRAMES - 1;
        const advance = () => {
          pendingRafRef.current = null;
          if (isCancelledRef.current) return;
          const { frameP: p, easeVal: ease } = latestStateRef.current;
          const target = p * loop;
          let gap = target - shownRef.current;
          if (Math.abs(gap) > loop / 2) gap -= Math.sign(gap) * loop;
          const far = Math.abs(gap) > 2.5;
          shownRef.current = far ? (((shownRef.current + gap * 0.4) % loop) + loop) % loop : target;
          const frame = 1 + Math.round(shownRef.current);
          if (
            frame !== lastDrawnFrameRef.current ||
            Math.abs(ease - lastEaseRef.current) > 0.0005
          ) {
            drawFrameRef.current?.(frame, ease);
          }
          if (far) pendingRafRef.current = requestAnimationFrame(advance);
        };
        if (pendingRafRef.current !== null) cancelAnimationFrame(pendingRafRef.current);
        advance();
      },
    }),
    []
  );

  return (
    <div
      className={`relative w-full h-full flex items-center justify-center overflow-hidden select-none pointer-events-none ${className}`}
      style={style}
    >
      {/* 120fps Hardware-Accelerated Canvas */}
      <canvas
        ref={canvasRef}
        id="runner-canvas"
        className="w-full h-full pointer-events-none select-none"
      />
    </div>
  );
});

export default RunnerCanvasScrubber;
