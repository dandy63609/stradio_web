import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

const CANVAS_HEIGHT_CSS = 22;

const VERTEX_SHADER_SOURCE = `#version 300 es
out vec2 v_uv;

void main() {
  vec2 pos[4] = vec2[4](
    vec2(-1.0, -1.0),
    vec2( 1.0, -1.0),
    vec2(-1.0,  1.0),
    vec2( 1.0,  1.0)
  );
  vec2 p = pos[gl_VertexID];
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 fragColor;

uniform float u_time;
uniform vec2 u_res;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
  );
  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

const mat2 OCT_ROT = mat2(0.8, 0.6, -0.6, 0.8);

// 2-octave rotated fBm for smooth low-frequency upward domain warp
float fbm2(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  value += amp * (snoise(p) * 0.5 + 0.5);
  p = OCT_ROT * p * 2.02;
  amp *= 0.5;
  value += amp * (snoise(p) * 0.5 + 0.5);
  return value / 0.75;
}

// 4-octave rotated fBm for crisp, organic flame tongues
float fbm4(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * (snoise(p) * 0.5 + 0.5);
    p = OCT_ROT * p * 2.02;
    amp *= 0.5;
  }
  return value / 0.9375;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = u_time;

  // Stage 1: Upward-advecting 2-octave curl field
  vec2 q = vec2(
    fbm2(p * vec2(1.30, 2.05) - vec2(0.0, t * 1.45)),
    fbm2(p * vec2(1.30, 2.05) + vec2(5.2, 1.3) - vec2(0.0, t * 1.85))
  );

  // Stage 2: Vertical domain warp; horizontal curl strengthens with height (uv.y)
  vec2 warped = p * vec2(1.60, 2.0) + vec2(
    (q.x - 0.5) * (0.50 + uv.y * 0.95),
    -t * 2.15 + (q.y - 0.5) * 0.45
  );
  float n = fbm4(warped);

  // Smooth horizontal, top & subtle bottom anti-alias feathering (zero hard canvas edges)
  float edgeX = smoothstep(0.0, 0.10, uv.x) * smoothstep(1.0, 0.90, uv.x);
  float bottomFade = smoothstep(0.0, 0.07, uv.y);
  float topFade = smoothstep(1.0, 0.65, uv.y);

  // Sleek ~4px underline anchor along uv.y in [0.04, 0.24]
  float baseBar = bottomFade * (1.0 - smoothstep(0.14, 0.26, uv.y)) * edgeX;

  // Steeper vertical falloff so individual flame tongues separate into graceful pointed licks
  float flameField = (1.0 - uv.y * 1.52) + (n - 0.42) * 1.05;
  float heat = max(baseBar * 1.12, flameField * bottomFade * edgeX * topFade);

  // Detached rising micro-sparks pinched off cleanly in the upper zone
  float sparkNoise = snoise(
    p * vec2(5.4, 4.0) + vec2((q.x - 0.5) * 1.35, -t * 2.95)
  );
  float spark = smoothstep(0.81, 0.89, sparkNoise)
    * smoothstep(0.32, 0.54, uv.y)
    * smoothstep(0.96, 0.72, uv.y)
    * edgeX;

  // Crisp organic flame silhouette + velvety Legend-skin outer aura
  float flameAlpha = smoothstep(0.34, 0.47, heat);
  float auraAlpha = smoothstep(0.08, 0.38, heat) * 0.34;
  float alpha = clamp(max(flameAlpha, auraAlpha) + spark * 0.92, 0.0, 1.0);

  if (alpha < 0.004) {
    fragColor = vec4(0.0);
    return;
  }

  // High-contrast color ramp tuned for #F5F5F7 light Warm Studio background
  vec3 cPlum   = vec3(0.169, 0.078, 0.220); // #2B1438 deep plum anchor
  vec3 cPurple = vec3(0.525, 0.322, 0.643); // #8652A4 STRADIO deep purple
  vec3 cRose   = vec3(0.729, 0.380, 0.482); // #BA617B STRADIO rose
  vec3 cCoral  = vec3(0.871, 0.522, 0.478); // #DE857A STRADIO coral
  vec3 cIvory  = vec3(0.980, 0.973, 0.961); // #FAF8F5 incandescent core

  // Subtle horizontal brand-gradient warmth (coral-left to purple-right)
  float heatBiased = heat + (0.5 - uv.x) * 0.08 * flameAlpha;

  vec3 col = mix(cPlum, cPurple, smoothstep(0.06, 0.32, heatBiased));
  col = mix(col, cRose,   smoothstep(0.32, 0.55, heatBiased));
  col = mix(col, cCoral,  smoothstep(0.55, 0.78, heatBiased));

  // Thin incandescent warm-ivory core strictly along the hottest baseline
  float coreBand = smoothstep(0.82, 0.98, heat) * bottomFade * (1.0 - smoothstep(0.09, 0.22, uv.y));
  col = mix(col, cIvory, coreBand * 0.78);

  // High-contrast spark tint so detached embers read sharply on #F5F5F7
  vec3 sparkCol = mix(cRose, cCoral, clamp(1.0 - uv.x, 0.0, 1.0));
  col = mix(col, sparkCol, spark * 0.85);

  // Premultiplied alpha output for fringe-free compositing over #F5F5F7
  fragColor = vec4(col * alpha, alpha);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Zero-dependency WebGL2 procedural fire & Legend-skin aura bar positioned on
 * the horizontal accent line beneath "Run the Vibe." in DesktopSettledView.
 */
const LegendFlameBar = forwardRef(function LegendFlameBar(
  { enabled = true, initialVisible = false, className = "" },
  ref
) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const fallbackRef = useRef(null);
  const controlRef = useRef({
    heroVisible: initialVisible,
    syncRunState: null,
  });

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (e) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      setVisible(visible) {
        if (controlRef.current.heroVisible === visible) return;
        controlRef.current.heroVisible = visible;
        controlRef.current.syncRunState?.();
      },
    }),
    []
  );

  const shouldUseWebGL = enabled && !prefersReducedMotion;

  useEffect(() => {
    const control = controlRef.current;
    const fallbackEl = fallbackRef.current;
    if (fallbackEl) {
      fallbackEl.style.opacity = "1";
    }

    if (!shouldUseWebGL) {
      control.syncRunState = null;
      return undefined;
    }

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    let gl = null;
    let vs = null;
    let fs = null;
    let program = null;
    let uTimeLoc = null;
    let uResLoc = null;
    let webglFailed = false;
    let isDisposed = false;

    let inViewport = false;
    let rafId = null;
    let lastTimestamp = 0;
    let elapsed = 0;
    const size = { width: 0, height: CANVAS_HEIGHT_CSS, dpr: 1 };

    const updateCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(0, rect.width);
      size.width = cssW;
      size.height = CANVAS_HEIGHT_CSS;
      size.dpr = dpr;

      if (cssW <= 0) return;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(CANVAS_HEIGHT_CSS * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    const ensureWebGLInitialized = () => {
      if (gl || webglFailed || isDisposed) return Boolean(gl);

      const ctx = canvas.getContext("webgl2", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
      });

      if (!ctx) {
        webglFailed = true;
        return false;
      }

      const vertexShader = compileShader(
        ctx,
        ctx.VERTEX_SHADER,
        VERTEX_SHADER_SOURCE
      );
      const fragmentShader = compileShader(
        ctx,
        ctx.FRAGMENT_SHADER,
        FRAGMENT_SHADER_SOURCE
      );
      if (!vertexShader || !fragmentShader) {
        if (vertexShader) ctx.deleteShader(vertexShader);
        if (fragmentShader) ctx.deleteShader(fragmentShader);
        webglFailed = true;
        return false;
      }

      const prog = ctx.createProgram();
      if (!prog) {
        ctx.deleteShader(vertexShader);
        ctx.deleteShader(fragmentShader);
        webglFailed = true;
        return false;
      }

      ctx.attachShader(prog, vertexShader);
      ctx.attachShader(prog, fragmentShader);
      ctx.linkProgram(prog);

      if (!ctx.getProgramParameter(prog, ctx.LINK_STATUS)) {
        ctx.deleteProgram(prog);
        ctx.deleteShader(vertexShader);
        ctx.deleteShader(fragmentShader);
        webglFailed = true;
        return false;
      }

      gl = ctx;
      vs = vertexShader;
      fs = fragmentShader;
      program = prog;
      uTimeLoc = gl.getUniformLocation(program, "u_time");
      uResLoc = gl.getUniformLocation(program, "u_res");

      gl.useProgram(program);
      gl.clearColor(0, 0, 0, 0);
      updateCanvasSize();
      return true;
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTimestamp = 0;
    };

    const tick = (now) => {
      if (isDisposed || !gl || !program) {
        rafId = null;
        return;
      }

      if (lastTimestamp === 0) {
        lastTimestamp = now;
      }
      const dt = Math.min(0.05, Math.max(0, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsed += dt;

      if (size.width > 0 && canvas.width > 0 && canvas.height > 0) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(uTimeLoc, elapsed);
        gl.uniform2f(uResLoc, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        if (fallbackRef.current && fallbackRef.current.style.opacity !== "0") {
          fallbackRef.current.style.opacity = "0";
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const syncRunState = () => {
      if (isDisposed) return;
      const shouldRun = control.heroVisible && inViewport && !document.hidden;

      if (shouldRun) {
        if (!ensureWebGLInitialized()) return;
        updateCanvasSize();
        if (rafId === null) {
          lastTimestamp = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      } else {
        stopLoop();
      }
    };

    control.syncRunState = syncRunState;

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            updateCanvasSize();
          })
        : null;
    resizeObserver?.observe(container);

    const intersectionObserver =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              inViewport = Boolean(entry && entry.isIntersecting);
              syncRunState();
            },
            { threshold: 0.01 }
          )
        : null;

    if (intersectionObserver) {
      intersectionObserver.observe(container);
    } else {
      inViewport = true;
    }

    const handleVisibilityChange = () => syncRunState();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("resize", updateCanvasSize);

    // Trigger immediate check for /?scroll=1 settled mount
    syncRunState();

    return () => {
      isDisposed = true;
      control.syncRunState = null;
      stopLoop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("resize", updateCanvasSize);

      if (gl) {
        if (program) gl.deleteProgram(program);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
  }, [shouldUseWebGL]);

  return (
    <div
      ref={containerRef}
      className={`vibe-accent-bar relative w-[100px] xl:w-[140px] h-[3.5px] xl:h-[4.5px] mt-1.5 xl:mt-2 pointer-events-none select-none ${className}`}
      aria-hidden="true"
    >
      {/* Static high-contrast fallback bar (reduced motion, mobile, WebGL unavailable, or pre-first-frame) */}
      <div
        ref={fallbackRef}
        className="w-full h-full rounded-[4px] bg-gradient-to-r from-[#8652a4] via-[#ba617b] to-[#de857a]"
      />

      {/* Zero-dependency WebGL2 procedural fire & smooth Legend aura canvas */}
      {shouldUseWebGL && (
        <canvas
          ref={canvasRef}
          className="absolute -bottom-[2px] left-0 w-full h-[22px] pointer-events-none select-none"
        />
      )}
    </div>
  );
});

export default LegendFlameBar;
