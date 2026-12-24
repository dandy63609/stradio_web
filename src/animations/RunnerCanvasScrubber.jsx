import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

const TOTAL_FRAMES = 48;

// ===================================================================
// 📱 MOBILE CONTROLS (Screens < 1024px / Phone / Mobile View):
// ===================================================================
export const MOBILE_RUNNER_CONFIG = {
  FIRST_FRAME_SIZE: 1.6, // Size at 0% scroll
  FIRST_FRAME_Y: 0,      // Pixels from top at 0% scroll
  LAST_FRAME_SIZE: 1.3,  // Runner size at end (100% scroll / SETTLED)
  LAST_FRAME_X: -55,     // Horizontal offset (negative moves left, positive moves right)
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
  LAST_FRAME_X: 290,     // Horizontal offset
  LAST_FRAME_Y: 0,       // Vertical offset
  HEIGHT_RATIO: 0.72,    // Canvas height fraction
  MAX_HEIGHT: 750,       // Max height clamp in pixels
};

/**
 * Calculates frame position and size given the device config and ease progress
 */
function getFrameCoordinates(config, cw, ch, imgAspect, easeVal) {
  const currentSize =
    (1 - easeVal) * config.FIRST_FRAME_SIZE + easeVal * config.LAST_FRAME_SIZE;
  const baseHeight = config.MAX_HEIGHT
    ? Math.min(ch * config.HEIGHT_RATIO, config.MAX_HEIGHT)
    : ch * config.HEIGHT_RATIO;
  const dh = baseHeight * currentSize;
  const dw = dh * imgAspect;

  const dy = (1 - easeVal) * config.FIRST_FRAME_Y + easeVal * config.LAST_FRAME_Y;
  const startX = (cw - dw) / 2;
  const endX = config.LAST_FRAME_X;
  const dx = (1 - easeVal) * startX + easeVal * endX;

  return { dx, dy, dw, dh };
}

// Global image cache: preloaded once so images stay in memory across fast refresh and device resizing
const globalImageCache = new Array(TOTAL_FRAMES);
let globalImagesPreloaded = false;

function preloadGlobalImages() {
  if (globalImagesPreloaded || typeof window === "undefined") return;
  globalImagesPreloaded = true;
  for (let i = 1; i <= TOTAL_FRAMES; i++) {
    const img = new Image();
    const padNum = String(i).padStart(2, "0");
    img.src = `/assets/runner-frames/frame_${padNum}.webp`;
    globalImageCache[i - 1] = img;
  }
}

if (typeof window !== "undefined") {
  preloadGlobalImages();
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
    style = {},
  },
  ref
) {
  const canvasRef = useRef(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const latestStateRef = useRef({
    frameP: initialProgress,
    easeVal: initialEase,
  });
  const lastDrawnFrameRef = useRef(-1);
  const lastEaseRef = useRef(-1);
  const pendingRafRef = useRef(null);
  const isCancelledRef = useRef(false);
  const drawFrameRef = useRef(null);

  useEffect(() => {
    isCancelledRef.current = false;
    preloadGlobalImages();

    // Reset frame tracking on mount/layoutMode change so repaint always runs
    lastDrawnFrameRef.current = -1;
    lastEaseRef.current = -1;

    function drawFrame(frameIndex, easeVal = 0) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const img = globalImageCache[frameIndex - 1];
      if (!img || !img.complete) {
        if (img) {
          const handleLoad = () => {
            if (isCancelledRef.current) return;
            const { frameP: latestP, easeVal: latestEase } =
              latestStateRef.current;
            const clamped = Math.max(0, Math.min(1, latestP));
            const latestFrame = 1 + Math.round(clamped * (TOTAL_FRAMES - 1));
            if (latestFrame === frameIndex) {
              drawFrameRef.current?.(latestFrame, latestEase);
            }
          };
          img.addEventListener("load", handleLoad, { once: true });
        }
        return;
      }

      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

      const { width: cw, height: ch, dpr } = sizeRef.current;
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

      const imgAspect = img.naturalWidth / img.naturalHeight;
      const config =
        layoutMode === "mobile" ? MOBILE_RUNNER_CONFIG : DESKTOP_RUNNER_CONFIG;
      const { dx, dy, dw, dh } = getFrameCoordinates(
        config,
        cw,
        ch,
        imgAspect,
        easeVal
      );

      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      lastDrawnFrameRef.current = frameIndex;
      lastEaseRef.current = easeVal;
    }

    drawFrameRef.current = drawFrame;

    const paintLatest = () => {
      const { frameP, easeVal } = latestStateRef.current;
      const clamped = Math.max(0, Math.min(1, frameP));
      const targetFrame = 1 + Math.round(clamped * (TOTAL_FRAMES - 1));
      drawFrame(targetFrame, easeVal);
    };

    const updateSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { width: rect.width, height: rect.height, dpr };
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
        lastDrawnFrameRef.current = -1;
        lastEaseRef.current = -1;
        paintLatest();
      }
    };

    const canvasEl = canvasRef.current;
    let resizeObserver = null;
    if (canvasEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(canvasEl);
    }

    window.addEventListener("resize", updateSize);
    updateSize();

    return () => {
      isCancelledRef.current = true;
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener("resize", updateSize);
      if (pendingRafRef.current !== null) {
        cancelAnimationFrame(pendingRafRef.current);
        pendingRafRef.current = null;
      }
    };
  }, [layoutMode]);

  useImperativeHandle(
    ref,
    () => ({
      draw(frameP, easeVal = 0) {
        const clamped = Math.max(0, Math.min(1, frameP));
        latestStateRef.current = { frameP: clamped, easeVal };

        const targetFrame = 1 + Math.round(clamped * (TOTAL_FRAMES - 1));
        if (
          targetFrame === lastDrawnFrameRef.current &&
          Math.abs(easeVal - lastEaseRef.current) <= 0.001
        ) {
          return;
        }

        if (pendingRafRef.current !== null) return;

        pendingRafRef.current = requestAnimationFrame(() => {
          pendingRafRef.current = null;
          if (isCancelledRef.current) return;
          const { frameP: latestP, easeVal: latestEase } =
            latestStateRef.current;
          const latestFrame = 1 + Math.round(latestP * (TOTAL_FRAMES - 1));
          if (
            latestFrame === lastDrawnFrameRef.current &&
            Math.abs(latestEase - lastEaseRef.current) <= 0.001
          ) {
            return;
          }
          drawFrameRef.current?.(latestFrame, latestEase);
        });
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
