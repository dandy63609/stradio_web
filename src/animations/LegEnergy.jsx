import React, { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { getFrames } from "./RunnerCanvasScrubber";

// ===================================================================
// LEG ENERGY CONTROLS (the effect on his legs in the last frame):
// ===================================================================
const ENERGY = {
  STRENGTH: 1.0,       // Overall strength (0 = none)
  RISE: 0.25,          // How high it climbs off the shoes, as a fraction of the runner's width
  FROM: 0.4,           // Where it starts on his body (0 = waist, 1 = ground). Lower number = higher up
  SPEED: 1.0,
  IGNITE_SECONDS: 0.9, // How long it takes to run up his legs when he lands
  MAX_DPR: 2,
};

// The part of the runner's frame this canvas covers, as fractions of its width and height
const BOX = { x0: -0.06, x1: 1.0, y0: 0.28, y1: 1.0 };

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
out vec4 color;
uniform sampler2D u_body;  // his outline
uniform sampler2D u_soft;  // blurred a little: rim light, and where the energy comes from
uniform sampler2D u_halo;  // blurred a lot
uniform vec2 u_size;       // canvas size, in runner widths
uniform float u_time;
uniform float u_ignite;    // 0 .. 1, climbs from the ground
uniform float u_since;     // seconds since he landed
uniform float u_level;

const vec3 CORAL  = vec3(1.000, 0.463, 0.373);
const vec3 ROSE   = vec3(0.840, 0.270, 0.470);
const vec3 VIOLET = vec3(0.480, 0.260, 0.800);
const vec3 LIGHT  = vec3(1.0, 0.90, 0.84);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.58 + noise(p * 2.1 + 7.1) * 0.28 + noise(p * 4.3 + 3.7) * 0.14; }
vec3 brand(float x) {
  x = clamp(x, 0.0, 1.0);
  return x < 0.5 ? mix(CORAL, ROSE, x * 2.0) : mix(ROSE, VIOLET, x * 2.0 - 1.0);
}
void over(inout vec4 acc, vec3 c, float a) {
  a = clamp(a, 0.0, 1.0);
  acc = vec4(c * a, a) + acc * (1.0 - a);
}
// How much of the effect belongs at this height: none on his shorts, all of it on his shoes
float legs(float y) { return smoothstep(LEG_FROM, LEG_FULL, y); }

void main() {
  vec2 q = v_uv * u_size;
  float body = texture(u_body, v_uv).a;
  float soft = texture(u_soft, v_uv).a;
  float halo = texture(u_halo, v_uv).a;
  float tint = (q.x / u_size.x - 0.12) * 1.25;
  vec4 acc = vec4(0.0);

  // It lights up from the ground
  float climb = mix(1.25, -0.25, u_ignite);
  float lit = smoothstep(climb, climb + 0.22, v_uv.y);
  float edge = exp(-pow((v_uv.y - climb - 0.1) * 11.0, 2.0)) * step(u_ignite, 0.995);

  // 1. Glow around the lower legs
  over(acc, brand(tint), halo * 0.34 * legs(v_uv.y) * lit);

  // 2. Tongues of energy streaming up and back, away from where he is heading
  float energy = 0.0;
  float grain = hash(gl_FragCoord.xy);
  for (int i = 0; i < 14; i++) {
    float d = (float(i) + grain) / 14.0;
    float sway = (noise(vec2(q.x * 9.0, q.y * 6.0 + u_time * 1.6 + d * 2.0)) - 0.5) * 0.09 * d;
    vec2 from = v_uv + vec2(sway - d * 0.055, d * RISE) / u_size;
    energy = max(energy, texture(u_soft, from).a * legs(from.y) * pow(1.0 - d, 1.4));
  }
  float tongues = smoothstep(0.34, 0.74, fbm(vec2((q.x + q.y * 0.28) * 17.0, q.y * 4.2 + u_time * 1.9)));
  over(acc, mix(brand(tint + 0.1), VIOLET, 0.12), energy * (0.14 + 1.05 * tongues) * lit);

  // 3. A few diamond sparks
  for (int i = 0; i < 9; i++) {
    float id = float(i);
    float life = u_time * (0.26 + hash(vec2(id, 3.0)) * 0.2) + hash(vec2(id, 1.0));
    float age = fract(life), seed = id + floor(life) * 17.0;
    bool front = hash(vec2(seed, 2.0)) < 0.5;
    vec2 c = front
      ? vec2(0.10 + hash(vec2(seed, 4.0)) * 0.26, 0.90 - hash(vec2(seed, 5.0)) * 0.22)
      : vec2(0.62 + hash(vec2(seed, 4.0)) * 0.24, 0.52 - hash(vec2(seed, 5.0)) * 0.20);
    c = vec2(c.x * u_size.x, c.y * u_size.y) + vec2(age * 0.03 + sin(age * 5.0 + id) * 0.012, -age * 0.2);
    float r = (0.005 + hash(vec2(seed, 6.0)) * 0.008) * sin(age * 3.14159);
    float d = abs(q.x - c.x) * 1.6 + abs(q.y - c.y);
    over(acc, brand(c.x / u_size.x), smoothstep(r + 0.003, r - 0.002, d) * step(0.001, r) * lit);
  }

  // He stands in front of all that
  acc *= 1.0 - body;

  // 4. Light on the edges of his legs, moving like the energy behind them
  float rim = body * smoothstep(0.97, 0.50, soft) * legs(v_uv.y);
  float flow = 0.45 + 0.55 * smoothstep(0.3, 0.7, fbm(q * vec2(9.0, 5.0) + vec2(0.0, u_time * 1.5)));
  over(acc, mix(brand(tint), LIGHT, 0.30), rim * flow * 0.95 * lit);
  over(acc, LIGHT, body * edge * legs(v_uv.y) * 0.45);

  // 5. The ground answers once, when he lands
  vec2 g = (q - vec2(FOOT_X, FOOT_Y) ) * vec2(1.0, 5.2);
  float ring = length(g);
  float wide = 0.05 + u_since * 0.42;
  over(acc, brand(0.2), exp(-pow((ring - wide) * 34.0, 2.0)) * exp(-u_since * 3.4) * 0.8 * (1.0 - body));

  vec2 e = min(v_uv, 1.0 - v_uv) * u_size;
  color = acc * u_level * smoothstep(0.0, 0.05, e.x) * smoothstep(0.0, 0.04, e.y);
}`;

function createProgram(gl) {
  const at = (y) => ((y - BOX.y0) / (BOX.y1 - BOX.y0)).toFixed(4);
  const height = 1560 / 1080; // frame height for a width of 1
  const source = FRAGMENT.replaceAll("LEG_FROM", at(ENERGY.FROM))
    .replaceAll("LEG_FULL", at(ENERGY.FROM + 0.26))
    .replaceAll("RISE", ENERGY.RISE.toFixed(4))
    .replaceAll("FOOT_X", (0.19 - BOX.x0).toFixed(4))
    .replaceAll("FOOT_Y", ((0.905 - BOX.y0) * height).toFixed(4));
  const program = gl.createProgram();
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

/** His outline in the last frame, without the soft shadow on the ground. blur in px */
function outline(image, place, width, height, scale, blur) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(
    image, -BOX.x0 * place.dw * scale, -BOX.y0 * place.dh * scale, place.dw * scale, place.dh * scale
  );
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 3; i < pixels.data.length; i += 4) {
    const at = (i - 3) / 4;
    const x = BOX.x0 + ((at % canvas.width) / canvas.width) * (BOX.x1 - BOX.x0);
    const y = BOX.y0 + (Math.floor(at / canvas.width) / canvas.height) * (BOX.y1 - BOX.y0);
    // Anything below this slanted line is the ground under his front shoe
    const ground = x < 0.45 && y > 0.882 - (x - 0.094) * 0.141;
    pixels.data[i] = ground ? 0 : Math.min(255, Math.max(0, (pixels.data[i] - 150) * 3));
  }
  ctx.putImageData(pixels, 0, 0);
  if (!blur) return canvas;
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const o = out.getContext("2d");
  o.shadowColor = "#000";
  o.shadowBlur = blur * scale * 2;
  o.shadowOffsetX = canvas.width + 200;
  o.drawImage(canvas, -canvas.width - 200, 0);
  return out;
}

/**
 * Legend-skin energy on the runner's lower legs, once he stands in the last frame.
 * place: his final position in px { dx, dy, dw, dh }.
 * draw(level): 0 = off. It catches fire when level first rises, and sleeps when it is 0.
 */
const LegEnergy = forwardRef(function LegEnergy({ place, layoutMode }, ref) {
  const canvasRef = useRef(null);
  const state = useRef({ level: 0, wake: null, start: 0 });

  useImperativeHandle(
    ref,
    () => ({
      draw(level) {
        const s = state.current;
        if (level === s.level) return;
        if (s.level === 0) s.start = performance.now();
        s.level = level;
        canvasRef.current.style.visibility = level > 0 ? "visible" : "hidden";
        s.wake?.();
      },
    }),
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!place) return undefined;
    const s = state.current;
    const image = getFrames(layoutMode)[47];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const width = (BOX.x1 - BOX.x0) * place.dw;
    const height = (BOX.y1 - BOX.y0) * place.dh;
    let gl = null;
    let program = null;
    let uniforms = null;
    let textures = [];
    let raf = null;
    let dead = false;

    const setup = () => {
      gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: "low-power" });
      program = gl && createProgram(gl);
      if (!program) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, ENERGY.MAX_DPR);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      const at = (name) => gl.getUniformLocation(program, name);
      uniforms = { time: at("u_time"), ignite: at("u_ignite"), since: at("u_since"), level: at("u_level") };
      gl.uniform2f(at("u_size"), width / place.dw, height / place.dw);
      textures = [["u_body", dpr, 0], ["u_soft", dpr / 2, place.dw * 0.009], ["u_halo", dpr / 4, place.dw * 0.045]].map(
        ([name, scale, blur], i) => {
          const texture = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          for (const key of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, key, gl.CLAMP_TO_EDGE);
          for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, outline(image, place, width, height, scale, blur));
          gl.uniform1i(at(name), i);
          return texture;
        }
      );
      return true;
    };

    const frame = (now) => {
      raf = null;
      if (dead || s.level <= 0 || document.hidden) return;
      if (!uniforms) {
        if (!image.complete || !image.naturalWidth) {
          image.addEventListener("load", () => s.wake?.(), { once: true });
          return;
        }
        if (!setup()) {
          dead = true;
          return;
        }
        s.start = now;
      }
      const since = (now - s.start) / 1000;
      const still = reduced.matches;
      gl.uniform1f(uniforms.time, still ? 4 : (now / 1000 % 600) * ENERGY.SPEED);
      gl.uniform1f(uniforms.ignite, still ? 1 : Math.min(1, since / ENERGY.IGNITE_SECONDS));
      gl.uniform1f(uniforms.since, still ? 9 : since);
      gl.uniform1f(uniforms.level, s.level * ENERGY.STRENGTH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!still) s.wake();
    };
    s.wake = () => {
      if (raf === null && !dead) raf = requestAnimationFrame(frame);
    };
    const onVisible = () => s.wake();
    const onLost = (e) => {
      e.preventDefault();
      uniforms = null;
    };
    document.addEventListener("visibilitychange", onVisible);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onVisible);
    s.wake();
    return () => {
      dead = true;
      s.wake = null;
      if (raf !== null) cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onVisible);
      if (gl && program) {
        textures.forEach((t) => gl.deleteTexture(t));
        gl.deleteProgram(program);
      }
    };
  }, [place, layoutMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="leg-energy absolute"
      style={{
        visibility: "hidden",
        left: place ? place.dx + BOX.x0 * place.dw : 0,
        top: place ? place.dy + BOX.y0 * place.dh : 0,
        width: place ? (BOX.x1 - BOX.x0) * place.dw : 0,
        height: place ? (BOX.y1 - BOX.y0) * place.dh : 0,
      }}
    />
  );
});

export default LegEnergy;
