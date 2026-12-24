import React, { useEffect, useRef, useState } from "react";

const WAVE_SRC = "/assets/images/custom_design_footer.webp";

const VERTEX = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1);
  v_uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_wave;
uniform vec2 u_scale;      // makes the picture cover the canvas
uniform float u_time;
uniform float u_beat;      // jumps to 1 on every step, then fades
uniform vec2 u_pointer;    // 0..1, x = -1 when the pointer is away
void main() {
  float t = u_time;
  float x = v_uv.x * u_scale.x;
  float near = u_pointer.x < 0.0 ? 0.0 : exp(-pow((v_uv.x - u_pointer.x) * 5.0, 2.0));
  float swell = sin(x * 5.0 - t * 0.75) * 0.030
              + sin(x * 11.0 + t * 1.10) * 0.012
              + sin(x * 21.0 - t * 4.0) * 0.016 * u_beat;
  swell -= near * 0.075;
  float depth = 0.45 + 0.55 * v_uv.y;               // lower ribbons move more
  vec2 uv = vec2((v_uv.x - 0.5) * u_scale.x + 0.5, (v_uv.y - 1.0) * u_scale.y + 0.94);
  uv.y -= 0.03 + swell * depth - 0.03 * u_beat;
  uv.x += sin(v_uv.y * 7.0 + t * 0.6) * 0.008;
  vec4 c = texture(u_wave, clamp(uv, 0.002, 0.998));
  if (uv.y < 0.0) c = vec4(0.0);
  c.rgb *= 1.0 + 0.16 * u_beat + 0.10 * near;       // premultiplied, so brighten only
  fragColor = min(c, vec4(c.a));
}`;

/**
 * The brand's canyon wave, alive: it rolls slowly, lifts toward the pointer and
 * jumps on every step tapped on the page. Falls back to the still picture.
 */
export default function LivingWave({ className = "" }) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return undefined;

    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
    gl.useProgram(program);
    const at = (name) => gl.getUniformLocation(program, name);
    const u = { scale: at("u_scale"), time: at("u_time"), beat: at("u_beat"), pointer: at("u_pointer") };

    let raf = null;
    let ready = false;
    let onScreen = false;
    let beat = 0;
    let disposed = false;
    const pointer = { x: -1, y: 0, tx: -1 };
    const image = new Image();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(root.clientWidth * dpr);
      canvas.height = Math.round(root.clientHeight * dpr);
      if (!ready) return;
      const box = root.clientWidth / root.clientHeight;
      const pic = image.naturalWidth / image.naturalHeight;
      gl.uniform2f(u.scale, Math.min(1, box / pic), Math.min(1, pic / box));
    };
    const tick = (now) => {
      beat *= 0.93;
      if (pointer.tx < 0) pointer.x = -1;
      else pointer.x = pointer.x < 0 ? pointer.tx : pointer.x + (pointer.tx - pointer.x) * 0.08;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(u.time, now / 1000);
      gl.uniform1f(u.beat, beat);
      gl.uniform2f(u.pointer, pointer.x, pointer.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      const run = ready && onScreen && !document.hidden;
      if (run && raf === null) raf = requestAnimationFrame(tick);
      if (!run && raf !== null) {
        cancelAnimationFrame(raf);
        raf = null;
      }
    };

    image.onload = () => {
      if (disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true;
      resize();
      setIsLive(true);
      sync();
    };
    image.src = WAVE_SRC;

    const onStep = (e) => { beat = Math.max(beat, e.detail.power); };
    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      const box = root.getBoundingClientRect();
      pointer.tx = e.clientY > box.top - 120 ? (e.clientX - box.left) / box.width : -1;
    };
    window.addEventListener("stradio:step", onStep);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", sync);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(root);
    const viewObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    viewObserver.observe(root);

    return () => {
      disposed = true;
      if (raf !== null) cancelAnimationFrame(raf);
      window.removeEventListener("stradio:step", onStep);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", sync);
      resizeObserver.disconnect();
      viewObserver.disconnect();
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <div ref={rootRef} aria-hidden="true" className={`pointer-events-none select-none ${className}`}>
      {!isLive && (
        <img src={WAVE_SRC} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover object-bottom" />
      )}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
