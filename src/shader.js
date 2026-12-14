/**
 * Full-screen interactive ASCII Ocean Wave renderer.
 *
 * Pipeline:
 *   1. WebGL 2-pass renderer:
 *      - Pass 1: 2D wave equation ping-pong FBO simulation using 16-bit fixed-point
 *        RGBA packing (RG = h_curr, BA = h_prev) — works on all WebGL1/mobile GPUs
 *        without OES_texture_float, with zero 8-bit quantization lock.
 *      - Directional dipole force along cursor velocity vector (waves continue
 *        propagating forward and decay naturally after pointer stops).
 *      - Radial Gaussian click splashes supporting rapid multi-click interference.
 *      - Pass 2: Procedural ocean swells + bilinear-decoded FBO wave field +
 *        normal-gradient crest lighting quantized into a procedural 1D glyph atlas.
 *   2. Automatic Canvas 2D fallback with a 16-packet ring buffer supporting the
 *      same radial click ripples and drifting directional cursor wakes.
 */

import { SITE_CONFIG, parseTintColor, applyAccentTokens } from './config.js';

export const CHARSETS = Object.freeze({
  ascii: ' .:-=+*#%@',
  blocks: ' ░▒▓█',
  braille: ' ⠀⠁⠃⠇⠏⠟⠿⡿⣿',
});

const MAX_2D_PACKETS = 16;
const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const MAX_SUBSTEPS = 3;

/**
 * Encodes a height value in [-1, 1] into two 8-bit unsigned integers [hi, lo]
 * such that 0.0 encodes to exact [128, 0] with 16-bit precision.
 * @param {number} h
 * @returns {[number, number]}
 */
export function encode16(h) {
  const safe = Number.isFinite(h) ? Math.max(-1, Math.min(1, h)) : 0;
  const val16 = Math.max(0, Math.min(65535, Math.floor(safe * 32767 + 32768.5)));
  const hi = Math.floor(val16 / 256);
  const lo = val16 - hi * 256;
  return [hi, lo];
}

/**
 * Decodes two 8-bit unsigned integers [hi, lo] back into [-1, 1].
 * @param {number} hi
 * @param {number} lo
 * @returns {number}
 */
export function decode16(hi, lo) {
  const val16 = hi * 256 + lo;
  return (val16 - 32768) / 32767;
}

/**
 * Pure wave packet simulation used by the Canvas 2D fallback (and unit tests).
 */
export function createWavePacketState() {
  return {
    packets: [],
    writeIndex: 0,
  };
}

/**
 * Inserts a radial click wave packet into the 16-slot ring buffer.
 */
export function addClickPacket(state, nx, ny, physics = SITE_CONFIG.wavePhysics) {
  const packet = {
    type: 'click',
    x: Number.isFinite(nx) ? nx : 0.5,
    y: Number.isFinite(ny) ? ny : 0.5,
    vx: 0,
    vy: 0,
    age: 0,
    maxAge: 3.0,
    speed: 0.34 + (physics.propagation || 0.22) * 0.55,
    amplitude: Math.min(2.0, Math.max(0.2, physics.clickForce ?? 1.35)),
    radius: Math.max(0.02, physics.clickRadius ?? 0.045),
  };
  if (state.packets.length < MAX_2D_PACKETS) {
    state.packets.push(packet);
  } else {
    state.packets[state.writeIndex] = packet;
    state.writeIndex = (state.writeIndex + 1) % MAX_2D_PACKETS;
  }
  return packet;
}

/**
 * Inserts a directional cursor-wake packet that continues moving along (vx, vy)
 * and decays naturally even after the cursor stops.
 */
export function addWakePacket(state, nx, ny, vx, vy, physics = SITE_CONFIG.wavePhysics) {
  const speed = Math.hypot(vx, vy);
  if (!Number.isFinite(speed) || speed < 0.0005) return null;
  const dirX = vx / speed;
  const dirY = vy / speed;
  const clampedSpeed = Math.min(0.65, Math.max(0.14, speed * 8.5));
  const strength = Math.min(1.0, speed * 22.0) * (physics.moveForce ?? 0.65);

  const packet = {
    type: 'wake',
    x: nx,
    y: ny,
    dirX,
    dirY,
    vx: dirX * clampedSpeed,
    vy: dirY * clampedSpeed,
    age: 0,
    maxAge: 2.6,
    amplitude: Math.min(1.4, Math.max(0.12, strength)),
    radius: 0.055,
  };

  if (state.packets.length < MAX_2D_PACKETS) {
    state.packets.push(packet);
  } else {
    state.packets[state.writeIndex] = packet;
    state.writeIndex = (state.writeIndex + 1) % MAX_2D_PACKETS;
  }
  return packet;
}

/**
 * Advances active 2D wave packets by `dt` seconds with exponential decay.
 */
export function stepWavePackets(state, dt, physics = SITE_CONFIG.wavePhysics) {
  const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), MAX_FRAME_DT) : 0;
  if (safeDt <= 0) return;
  const drag = Math.pow(Math.min(0.995, Math.max(0.94, physics.damping ?? 0.982)), safeDt * 60);

  for (let i = state.packets.length - 1; i >= 0; i--) {
    const p = state.packets[i];
    p.age += safeDt;
    if (p.type === 'wake') {
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vx *= drag;
      p.vy *= drag;
    }
    if (p.age >= p.maxAge) {
      state.packets.splice(i, 1);
      if (state.writeIndex >= state.packets.length) {
        state.writeIndex = 0;
      }
    }
  }
}

/**
 * Evaluates the combined wave height and crest energy at normalized (nx, ny).
 */
export function sampleWavePackets(state, nx, ny, aspect = 1.6) {
  let height = 0;
  let energy = 0;

  for (let i = 0; i < state.packets.length; i++) {
    const p = state.packets[i];
    const life = 1 - p.age / p.maxAge;
    if (life <= 0) continue;

    const dx = (nx - p.x) * aspect;
    const dy = ny - p.y;

    if (p.type === 'click') {
      const dist = Math.hypot(dx, dy);
      const waveRadius = p.radius + p.speed * p.age;
      const ringWidth = 0.042 + p.age * 0.028;
      const diff = dist - waveRadius;
      const env = Math.exp(-(diff * diff) / (2 * ringWidth * ringWidth));
      const osc = Math.cos((diff / Math.max(0.025, ringWidth)) * 2.4);
      const decay = life * life * Math.exp(-p.age * 0.72);
      const contrib = p.amplitude * env * osc * decay;
      height += contrib;
      energy += Math.abs(p.amplitude * env * decay);
    } else if (p.type === 'wake') {
      const along = dx * p.dirX + dy * p.dirY;
      const perp = -dx * p.dirY + dy * p.dirX;
      const spread = 1 + p.age * 1.15;
      const rx = 0.055 * spread;
      const ry = 0.085 * spread;
      // Asymmetric dipole: positive crest ahead (+along), lighter trough behind (-along)
      const frontDist2 = ((along - rx * 0.45) / rx) ** 2 + (perp / ry) ** 2;
      const backDist2 = ((along + rx * 0.65) / (rx * 1.2)) ** 2 + (perp / (ry * 1.1)) ** 2;
      const dipole = Math.exp(-frontDist2 * 1.8) - 0.55 * Math.exp(-backDist2 * 1.6);
      const decay = life * Math.exp(-p.age * 0.85);
      const contrib = p.amplitude * dipole * decay;
      height += contrib;
      energy += Math.abs(contrib);
    }
  }

  return {
    height: Math.max(-1, Math.min(1, height)),
    energy: Math.min(1.5, energy),
  };
}

// ============================================================================
// WebGL Shaders
// ============================================================================

const FULLSCREEN_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const SIM_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_prevState;
uniform vec2 u_texel;
uniform float u_aspect;
uniform float u_damping;
uniform float u_propagation;

uniform vec2 u_pointer;
uniform vec2 u_prevPointer;
uniform vec2 u_pointerVel;
uniform float u_moveForce;

uniform vec2 u_clickPos;
uniform float u_clickForce;
uniform float u_clickRadius;

float decode16(vec2 rg) {
  float val16 = floor(rg.x * 255.0 + 0.5) * 256.0 + floor(rg.y * 255.0 + 0.5);
  return (val16 - 32768.0) / 32767.0;
}

vec2 encode16(float h) {
  float clamped = clamp(h, -1.0, 1.0);
  float val16 = clamp(floor(clamped * 32767.0 + 32768.5), 0.0, 65535.0);
  float hi = floor(val16 / 256.0);
  float lo = val16 - hi * 256.0;
  return vec2(hi / 255.0, lo / 255.0);
}

float sampleCurr(vec2 uv) {
  return decode16(texture2D(u_prevState, clamp(uv, vec2(0.0), vec2(1.0))).rg);
}

void main() {
  vec4 center = texture2D(u_prevState, v_uv);
  float hCurr = decode16(center.rg);
  float hPrev = decode16(center.ba);

  // 9-point isotropic Laplacian for round click ripples and smooth wakes
  float hL  = sampleCurr(v_uv + vec2(-u_texel.x, 0.0));
  float hR  = sampleCurr(v_uv + vec2( u_texel.x, 0.0));
  float hD  = sampleCurr(v_uv + vec2(0.0, -u_texel.y));
  float hU  = sampleCurr(v_uv + vec2(0.0,  u_texel.y));

  float hDL = sampleCurr(v_uv + vec2(-u_texel.x, -u_texel.y));
  float hDR = sampleCurr(v_uv + vec2( u_texel.x, -u_texel.y));
  float hUL = sampleCurr(v_uv + vec2(-u_texel.x,  u_texel.y));
  float hUR = sampleCurr(v_uv + vec2( u_texel.x,  u_texel.y));

  float laplacian = 0.20 * (hL + hR + hD + hU) + 0.05 * (hDL + hDR + hUL + hUR) - hCurr;

  // Soft absorbing boundary sponge near screen edges
  vec2 edgeDist = min(v_uv, 1.0 - v_uv);
  float edgeMask = smoothstep(0.0, 0.045, min(edgeDist.x, edgeDist.y));
  float localDamping = mix(u_damping * 0.92, u_damping, edgeMask);

  float hNext = ((2.0 * hCurr - hPrev) + u_propagation * laplacian) * localDamping;

  // Directional wake dipole from cursor motion
  vec2 velAspect = vec2(u_pointerVel.x * u_aspect, u_pointerVel.y);
  float speed = length(velAspect);
  if (speed > 0.0004 && u_moveForce > 0.0) {
    vec2 dir = velAspect / speed;
    vec2 a = vec2(u_prevPointer.x * u_aspect, u_prevPointer.y);
    vec2 b = vec2(u_pointer.x * u_aspect, u_pointer.y);
    vec2 p = vec2(v_uv.x * u_aspect, v_uv.y);

    vec2 ab = b - a;
    float abLen2 = max(dot(ab, ab), 0.000001);
    float t = clamp(dot(p - a, ab) / abLen2, 0.0, 1.0);
    vec2 closest = a + ab * t;

    vec2 delta = p - closest;
    float along = dot(delta, dir);
    float perp = dot(delta, vec2(-dir.y, dir.x));

    float wakeRadius = 0.036;
    float frontShift = wakeRadius * 0.55;
    float backShift = wakeRadius * 0.65;

    float dFront2 = ((along - frontShift) * (along - frontShift) + perp * perp * 1.25) / (wakeRadius * wakeRadius);
    float dBack2  = ((along + backShift) * (along + backShift) + perp * perp * 1.10) / (wakeRadius * wakeRadius * 1.35);

    float dipole = exp(-dFront2 * 1.9) - 0.58 * exp(-dBack2 * 1.6);
    float forceMag = clamp(speed * 20.0, 0.0, 1.0) * u_moveForce * 0.58;
    hNext += dipole * forceMag;
  }

  // Radial Gaussian click impulse
  if (u_clickForce > 0.001) {
    vec2 dClick = (v_uv - u_clickPos) * vec2(u_aspect, 1.0);
    float r = max(u_clickRadius, 0.014);
    float dist2 = dot(dClick, dClick);
    float splash = exp(-dist2 / (2.0 * r * r));
    hNext += splash * u_clickForce * 0.78;
  }

  // Smooth soft-clip to prevent overflow or NaN on repeated rapid clicks
  hNext = clamp(hNext / (1.0 + abs(hNext) * 0.22), -0.98, 0.98);

  gl_FragColor = vec4(encode16(hNext), encode16(hCurr));
}
`;

const COMPOSITE_FRAG = `
precision highp float;

varying vec2 v_uv;

uniform sampler2D u_waveTex;
uniform sampler2D u_atlasTex;
uniform vec2 u_simSize;
uniform vec2 u_gridSize;
uniform float u_glyphCount;
uniform float u_time;
uniform float u_aspect;
uniform float u_scrollFade;
uniform vec3 u_accent;

float decode16(vec2 rg) {
  float val16 = floor(rg.x * 255.0 + 0.5) * 256.0 + floor(rg.y * 255.0 + 0.5);
  return (val16 - 32768.0) / 32767.0;
}

// Manual bilinear decode for 16-bit packed NEAREST simulation texture
float sampleWaveHeight(vec2 uv) {
  vec2 pos = clamp(uv, vec2(0.0), vec2(1.0)) * u_simSize - 0.5;
  vec2 base = floor(pos);
  vec2 f = clamp(pos - base, vec2(0.0), vec2(1.0));
  vec2 inv = 1.0 / u_simSize;

  float h00 = decode16(texture2D(u_waveTex, clamp((base + vec2(0.5, 0.5)) * inv, vec2(0.0), vec2(1.0))).rg);
  float h10 = decode16(texture2D(u_waveTex, clamp((base + vec2(1.5, 0.5)) * inv, vec2(0.0), vec2(1.0))).rg);
  float h01 = decode16(texture2D(u_waveTex, clamp((base + vec2(0.5, 1.5)) * inv, vec2(0.0), vec2(1.0))).rg);
  float h11 = decode16(texture2D(u_waveTex, clamp((base + vec2(1.5, 1.5)) * inv, vec2(0.0), vec2(1.0))).rg);

  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}

// Layered procedural dark ocean waves with subtle ridge sharpening
float oceanField(vec2 uv, float t) {
  vec2 p = vec2(uv.x * u_aspect, uv.y);

  float w1 = sin(p.x * 2.9 + p.y * 2.0 - t * 0.62);
  float w2 = sin(p.x * 5.3 - p.y * 4.1 + t * 0.48 + w1 * 0.48);
  float w3 = sin(p.x * 9.2 + p.y * 7.1 - t * 0.85 + w2 * 0.35);
  float w4 = cos(p.x * 2.2 - p.y * 6.0 - t * 0.34);

  float ridge1 = pow(1.0 - abs(w1), 2.0);
  float ridge2 = pow(1.0 - abs(w2), 2.3);
  float swell = 0.5 + 0.5 * (w1 * 0.40 + w2 * 0.30 + w3 * 0.16 + w4 * 0.14);

  return clamp(swell * 0.68 + ridge1 * 0.28 + ridge2 * 0.22 - 0.10, 0.0, 1.0);
}

void main() {
  vec2 cellCoord = floor(v_uv * u_gridSize);
  vec2 cellUv = (cellCoord + 0.5) / u_gridSize;
  vec2 inCell = fract(v_uv * u_gridSize);

  // Flip Y inside cell for top-down glyph atlas coordinates
  vec2 localGlyphUv = vec2(inCell.x, 1.0 - inCell.y);

  float baseOcean = oceanField(cellUv, u_time);

  // Dynamic FBO wave height + gradient for crest illumination
  vec2 eps = 1.5 / u_simSize;
  float hC = sampleWaveHeight(cellUv);
  float hX = sampleWaveHeight(cellUv + vec2(eps.x, 0.0));
  float hY = sampleWaveHeight(cellUv + vec2(0.0, eps.y));
  vec2 grad = vec2(hX - hC, hY - hC) * 6.4;
  float slope = clamp(length(grad), 0.0, 1.0);

  // Combine nocturnal ocean swells + reactive ripples
  float reactiveEnergy = clamp(abs(hC) * 1.45 + slope * 0.95, 0.0, 1.25);
  float waveBoost = clamp(hC * 1.10 + slope * 0.88, -0.35, 1.20);
  float rawIntensity = clamp(baseOcean * 0.78 + waveBoost * 0.82, 0.0, 1.0);

  // Gentle vertical horizon shading
  float horizon = 0.85 + 0.15 * sin(cellUv.y * 3.14159);
  float intensity = clamp(rawIntensity * horizon, 0.0, 1.0);

  // Map intensity to discrete glyph slot
  float glyphIndex = floor(clamp(intensity * (u_glyphCount - 0.001), 0.0, u_glyphCount - 1.0));
  float atlasX = (glyphIndex + clamp(localGlyphUv.x, 0.05, 0.95)) / u_glyphCount;
  float atlasY = clamp(localGlyphUv.y, 0.05, 0.95);
  float glyphAlpha = texture2D(u_atlasTex, vec2(atlasX, atlasY)).a;

  // Color palette: obsidian ground (#050506), cool slate swells, tinted crests
  vec3 groundCol = vec3(0.0196, 0.0196, 0.0235);
  vec3 deepCol   = vec3(0.16, 0.18, 0.24);
  vec3 midCol    = vec3(0.46, 0.50, 0.58);

  float crestMix = smoothstep(0.50, 0.82, intensity) * 0.82 + smoothstep(0.06, 0.42, reactiveEnergy) * 0.92;
  crestMix = clamp(crestMix, 0.0, 1.0);

  vec3 charCol = mix(deepCol, midCol, smoothstep(0.12, 0.58, intensity));
  charCol = mix(charCol, u_accent, crestMix * 0.92);

  // Apply figure-ground fade (0.92 in hero -> 0.30 in projects)
  float visibility = u_scrollFade * (0.48 + 0.52 * intensity);
  vec3 finalCol = mix(groundCol, charCol, glyphAlpha * clamp(visibility, 0.0, 1.0));

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ============================================================================
// Renderer Factory
// ============================================================================

function buildGlyphAtlasCanvas(glyphs) {
  const tileW = 24;
  const tileH = 32;
  const atlas = document.createElement('canvas');
  atlas.width = Math.max(1, glyphs.length) * tileW;
  atlas.height = tileH;
  const ctx = atlas.getContext('2d');
  if (!ctx) return atlas;

  ctx.clearRect(0, 0, atlas.width, atlas.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

  for (let i = 0; i < glyphs.length; i++) {
    ctx.fillText(glyphs[i], i * tileW + tileW * 0.5, tileH * 0.52);
  }
  return atlas;
}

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

function linkProgram(gl, vertSrc, fragSrc) {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  if (!vert || !frag) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }
  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);
  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function detectSoftwareWebGL(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa offscreen/i.test(renderer)) {
        return true;
      }
    }
  } catch {
    // Ignore extension query failures
  }
  return false;
}

/**
 * Initializes the full-screen ASCII wave shader (WebGL with automatic Canvas 2D fallback).
 *
 * @param {HTMLCanvasElement} canvas
 * @param {{ onStats?: (stats: { mode: string, cols: number, rows: number, fps: number }) => void, force2D?: boolean }} [options]
 */
export function createAsciiWaveRenderer(canvas, options = {}) {
  const onStats = typeof options.onStats === 'function' ? options.onStats : null;
  const force2D = Boolean(options.force2D);

  const physics = {
    damping: Math.min(0.995, Math.max(0.95, SITE_CONFIG.wavePhysics?.damping ?? 0.982)),
    propagation: Math.min(0.42, Math.max(0.04, SITE_CONFIG.wavePhysics?.propagation ?? 0.22)),
    moveForce: Math.max(0, SITE_CONFIG.wavePhysics?.moveForce ?? 0.65),
    clickForce: Math.max(0, SITE_CONFIG.wavePhysics?.clickForce ?? 1.35),
    clickRadius: Math.max(0.015, SITE_CONFIG.wavePhysics?.clickRadius ?? 0.045),
  };

  let charsetName = Object.prototype.hasOwnProperty.call(CHARSETS, SITE_CONFIG.charset)
    ? SITE_CONFIG.charset
    : 'ascii';
  let glyphs = Array.from(CHARSETS[charsetName]);
  let tint = applyAccentTokens(SITE_CONFIG.tint);

  let wavesConfigEnabled = Boolean(SITE_CONFIG.animateWaves);
  const reducedMotionQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
  let prefersReducedMotion = Boolean(reducedMotionQuery?.matches);

  let cssWidth = Math.max(320, window.innerWidth || 1280);
  let cssHeight = Math.max(240, window.innerHeight || 720);
  let cols = 120;
  let rows = 48;
  let scrollFade = 0.92;
  let targetScrollFade = 0.92;

  let simTime = 0;
  let accumulator = 0;
  let lastFrameMs = 0;
  let rafId = 0;
  let isDestroyed = false;
  let isHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

  // FPS sampling
  let fpsFrames = 0;
  let fpsLastReport = performance.now();
  let currentFps = 60;

  // Pending pointer / click impulses
  let hasPointer = false;
  let lastPointerX = 0.5;
  let lastPointerY = 0.5;
  let pendingMove = null; // { prevX, prevY, x, y, vx, vy }
  const clickQueue = [];

  // Canvas 2D fallback packet state
  const packetState = createWavePacketState();

  // Backend mode state
  let mode = '2D';
  let isSoftwareGl = false;
  let gl = null;
  let ctx2d = null;

  // WebGL resources
  let simProg = null;
  let compProg = null;
  let quadBuffer = null;
  let atlasTex = null;
  let simWidth = 160;
  let simHeight = 100;
  let fbos = [];
  let fboIndex = 0;
  let simLocs = null;
  let compLocs = null;

  function isAnimating() {
    return wavesConfigEnabled && !prefersReducedMotion && !isHidden && !isDestroyed;
  }

  function updateGridDimensions() {
    const cellW = cssWidth < 640 ? 9 : 10;
    const cellH = cssWidth < 640 ? 15 : 16;
    cols = Math.max(28, Math.floor(cssWidth / cellW));
    rows = Math.max(18, Math.floor(cssHeight / cellH));
  }

  function computeScrollFade() {
    const heroH = Math.max(320, window.innerHeight || 720);
    const y = window.scrollY || window.pageYOffset || 0;
    const progress = Math.max(0, Math.min(1, y / (heroH * 0.85)));
    // Hero = 0.92, smoothly fades down to 0.30 in projects catalog
    return 0.92 - progress * (0.92 - 0.30);
  }

  function emitStats(force = false) {
    if (!onStats) return;
    if (force) {
      onStats({ mode, cols, rows, fps: isAnimating() ? currentFps : 0 });
    }
  }

  // --------------------------------------------------------------------------
  // WebGL Setup & Resource Management
  // --------------------------------------------------------------------------

  function deleteFbos() {
    if (!gl) return;
    for (const item of fbos) {
      if (item.fbo) gl.deleteFramebuffer(item.fbo);
      if (item.tex) gl.deleteTexture(item.tex);
    }
    fbos = [];
  }

  function createPingPongFbos() {
    deleteFbos();
    const aspect = cssWidth / Math.max(1, cssHeight);
    const baseHeight = isSoftwareGl ? 64 : 104;
    simHeight = baseHeight;
    simWidth = Math.max(64, Math.min(isSoftwareGl ? 128 : 208, Math.round(baseHeight * aspect)));

    for (let i = 0; i < 2; i++) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, simWidth, simHeight, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(tex);
        deleteFbos();
        return false;
      }

      // Clear both 16-bit channels to exact 0.0 -> hi=128/255, lo=0
      gl.viewport(0, 0, simWidth, simHeight);
      gl.clearColor(128 / 255, 0, 128 / 255, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      fbos.push({ fbo, tex });
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    fboIndex = 0;
    return true;
  }

  function uploadGlyphAtlas() {
    if (!gl) return;
    const atlasCanvas = buildGlyphAtlasCanvas(glyphs);
    if (!atlasTex) {
      atlasTex = gl.createTexture();
    }
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  function initWebGL() {
    if (force2D) return false;
    try {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance',
      }) || canvas.getContext('experimental-webgl');

      if (!gl) return false;
      isSoftwareGl = detectSoftwareWebGL(gl);

      simProg = linkProgram(gl, FULLSCREEN_VERT, SIM_FRAG);
      compProg = linkProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);
      if (!simProg || !compProg) {
        cleanupWebGL();
        return false;
      }

      quadBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );

      simLocs = {
        pos: gl.getAttribLocation(simProg, 'a_pos'),
        prevState: gl.getUniformLocation(simProg, 'u_prevState'),
        texel: gl.getUniformLocation(simProg, 'u_texel'),
        aspect: gl.getUniformLocation(simProg, 'u_aspect'),
        damping: gl.getUniformLocation(simProg, 'u_damping'),
        propagation: gl.getUniformLocation(simProg, 'u_propagation'),
        pointer: gl.getUniformLocation(simProg, 'u_pointer'),
        prevPointer: gl.getUniformLocation(simProg, 'u_prevPointer'),
        pointerVel: gl.getUniformLocation(simProg, 'u_pointerVel'),
        moveForce: gl.getUniformLocation(simProg, 'u_moveForce'),
        clickPos: gl.getUniformLocation(simProg, 'u_clickPos'),
        clickForce: gl.getUniformLocation(simProg, 'u_clickForce'),
        clickRadius: gl.getUniformLocation(simProg, 'u_clickRadius'),
      };

      compLocs = {
        pos: gl.getAttribLocation(compProg, 'a_pos'),
        waveTex: gl.getUniformLocation(compProg, 'u_waveTex'),
        atlasTex: gl.getUniformLocation(compProg, 'u_atlasTex'),
        simSize: gl.getUniformLocation(compProg, 'u_simSize'),
        gridSize: gl.getUniformLocation(compProg, 'u_gridSize'),
        glyphCount: gl.getUniformLocation(compProg, 'u_glyphCount'),
        time: gl.getUniformLocation(compProg, 'u_time'),
        aspect: gl.getUniformLocation(compProg, 'u_aspect'),
        scrollFade: gl.getUniformLocation(compProg, 'u_scrollFade'),
        accent: gl.getUniformLocation(compProg, 'u_accent'),
      };

      if (!createPingPongFbos()) {
        cleanupWebGL();
        return false;
      }

      uploadGlyphAtlas();
      mode = 'WEBGL';
      return true;
    } catch {
      cleanupWebGL();
      return false;
    }
  }

  function cleanupWebGL() {
    if (!gl) return;
    deleteFbos();
    if (atlasTex) {
      gl.deleteTexture(atlasTex);
      atlasTex = null;
    }
    if (quadBuffer) {
      gl.deleteBuffer(quadBuffer);
      quadBuffer = null;
    }
    if (simProg) {
      gl.deleteProgram(simProg);
      simProg = null;
    }
    if (compProg) {
      gl.deleteProgram(compProg);
      compProg = null;
    }
    gl = null;
  }

  function init2D() {
    ctx2d = canvas.getContext('2d', { alpha: false });
    mode = '2D';
  }

  // --------------------------------------------------------------------------
  // Rendering Passes
  // --------------------------------------------------------------------------

  function stepWebGLSimulation() {
    if (!gl || fbos.length < 2) return;
    const readObj = fbos[fboIndex];
    const writeObj = fbos[1 - fboIndex];

    const move = pendingMove;
    pendingMove = null;
    const click = clickQueue.length > 0 ? clickQueue.shift() : null;

    gl.bindFramebuffer(gl.FRAMEBUFFER, writeObj.fbo);
    gl.viewport(0, 0, simWidth, simHeight);
    gl.useProgram(simProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(simLocs.pos);
    gl.vertexAttribPointer(simLocs.pos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, readObj.tex);
    gl.uniform1i(simLocs.prevState, 0);

    gl.uniform2f(simLocs.texel, 1 / simWidth, 1 / simHeight);
    gl.uniform1f(simLocs.aspect, cssWidth / Math.max(1, cssHeight));
    gl.uniform1f(simLocs.damping, physics.damping);
    gl.uniform1f(simLocs.propagation, physics.propagation);

    if (move) {
      gl.uniform2f(simLocs.pointer, move.x, move.y);
      gl.uniform2f(simLocs.prevPointer, move.prevX, move.prevY);
      gl.uniform2f(simLocs.pointerVel, move.vx, move.vy);
      gl.uniform1f(simLocs.moveForce, physics.moveForce);
    } else {
      gl.uniform2f(simLocs.pointer, -10, -10);
      gl.uniform2f(simLocs.prevPointer, -10, -10);
      gl.uniform2f(simLocs.pointerVel, 0, 0);
      gl.uniform1f(simLocs.moveForce, 0);
    }

    if (click) {
      gl.uniform2f(simLocs.clickPos, click.x, click.y);
      gl.uniform1f(simLocs.clickForce, physics.clickForce);
      gl.uniform1f(simLocs.clickRadius, physics.clickRadius);
    } else {
      gl.uniform2f(simLocs.clickPos, -10, -10);
      gl.uniform1f(simLocs.clickForce, 0);
      gl.uniform1f(simLocs.clickRadius, physics.clickRadius);
    }

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    fboIndex = 1 - fboIndex;
  }

  function renderWebGLComposite() {
    if (!gl || fbos.length < 2) return;
    const currentObj = fbos[fboIndex];

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(compProg);

    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.enableVertexAttribArray(compLocs.pos);
    gl.vertexAttribPointer(compLocs.pos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, currentObj.tex);
    gl.uniform1i(compLocs.waveTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlasTex);
    gl.uniform1i(compLocs.atlasTex, 1);

    gl.uniform2f(compLocs.simSize, simWidth, simHeight);
    gl.uniform2f(compLocs.gridSize, cols, rows);
    gl.uniform1f(compLocs.glyphCount, glyphs.length);
    gl.uniform1f(compLocs.time, simTime);
    gl.uniform1f(compLocs.aspect, cssWidth / Math.max(1, cssHeight));
    gl.uniform1f(compLocs.scrollFade, scrollFade);
    gl.uniform3f(compLocs.accent, tint.norm[0], tint.norm[1], tint.norm[2]);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function render2DFrame() {
    if (!ctx2d) return;
    const w = canvas.width;
    const h = canvas.height;
    const aspect = cssWidth / Math.max(1, cssHeight);

    ctx2d.fillStyle = '#050506';
    ctx2d.fillRect(0, 0, w, h);

    const cellW = w / cols;
    const cellH = h / rows;
    const fontSize = Math.max(10, Math.floor(cellH * 0.86));
    ctx2d.font = `600 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx2d.textAlign = 'center';
    ctx2d.textBaseline = 'middle';

    const [ar, ag, ab] = tint.rgb;
    const glyphMax = glyphs.length - 1;

    for (let r = 0; r < rows; r++) {
      const ny = (r + 0.5) / rows;
      const py = ny;
      const horizon = 0.82 + 0.18 * Math.sin(ny * Math.PI);
      const drawY = (r + 0.5) * cellH;

      for (let c = 0; c < cols; c++) {
        const nx = (c + 0.5) / cols;
        const px = nx * aspect;

        const w1 = Math.sin(px * 3.1 + py * 2.2 - simTime * 0.62);
        const w2 = Math.sin(px * 5.7 - py * 4.4 + simTime * 0.48 + w1 * 0.45);
        const w3 = Math.sin(px * 9.8 + py * 7.6 - simTime * 0.85 + w2 * 0.35);
        const ridge1 = Math.pow(1 - Math.abs(w1), 2.1);
        const swell = 0.5 + 0.5 * (w1 * 0.45 + w2 * 0.35 + w3 * 0.2);
        const baseOcean = Math.max(0, Math.min(1, swell * 0.65 + ridge1 * 0.28));

        const pkt = sampleWavePackets(packetState, nx, ny, aspect);
        const raw = Math.max(0, Math.min(1, baseOcean * 0.78 + (pkt.height * 1.05 + pkt.energy * 0.75) * 0.82));
        const intensity = Math.max(0, Math.min(1, raw * horizon));

        const idx = Math.min(glyphMax, Math.max(0, Math.floor(intensity * glyphs.length)));
        if (idx === 0) continue;

        const crest = Math.max(0, Math.min(1,
          Math.max(0, (intensity - 0.50) / 0.32) * 0.82 + Math.min(1, pkt.energy * 1.15) * 0.92,
        ));
        const alpha = Math.max(0.08, Math.min(1, scrollFade * (0.48 + 0.52 * intensity)));

        const baseR = 42 + intensity * 76;
        const baseG = 46 + intensity * 82;
        const baseB = 60 + intensity * 92;
        const rr = Math.round(baseR + (ar - baseR) * crest * 0.92);
        const gg = Math.round(baseG + (ag - baseG) * crest * 0.92);
        const bb = Math.round(baseB + (ab - baseB) * crest * 0.92);

        ctx2d.fillStyle = `rgba(${rr},${gg},${bb},${alpha.toFixed(3)})`;
        ctx2d.fillText(glyphs[idx], (c + 0.5) * cellW, drawY);
      }
    }
  }

  function renderSingleFrame() {
    scrollFade = computeScrollFade();
    targetScrollFade = scrollFade;
    if (mode === 'WEBGL') {
      renderWebGLComposite();
    } else {
      render2DFrame();
    }
  }

  // --------------------------------------------------------------------------
  // Animation Loop & Events
  // --------------------------------------------------------------------------

  function tick(now) {
    rafId = 0;
    if (isDestroyed || !isAnimating()) return;

    if (!lastFrameMs) lastFrameMs = now;
    const rawDt = (now - lastFrameMs) / 1000;

    // Pace software WebGL at ~30fps so headless Chromium remains responsive
    if (mode === 'WEBGL' && isSoftwareGl && rawDt < 0.032) {
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);

    targetScrollFade = computeScrollFade();
    scrollFade += (targetScrollFade - scrollFade) * Math.min(1, dt * 10);

    simTime += dt;
    accumulator += dt;

    let steps = 0;
    while (accumulator >= FIXED_DT && steps < MAX_SUBSTEPS) {
      if (mode === 'WEBGL') {
        stepWebGLSimulation();
      } else {
        if (pendingMove) {
          addWakePacket(
            packetState,
            pendingMove.x,
            1 - pendingMove.y,
            pendingMove.vx,
            -pendingMove.vy,
            physics,
          );
          pendingMove = null;
        }
        while (clickQueue.length > 0) {
          const clk = clickQueue.shift();
          addClickPacket(packetState, clk.x, 1 - clk.y, physics);
        }
        stepWavePackets(packetState, FIXED_DT, physics);
      }
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === MAX_SUBSTEPS) {
      accumulator = 0;
    }

    if (mode === 'WEBGL') {
      renderWebGLComposite();
    } else {
      render2DFrame();
    }

    fpsFrames++;
    if (now - fpsLastReport >= 500) {
      currentFps = Math.max(1, Math.round((fpsFrames * 1000) / (now - fpsLastReport)));
      fpsFrames = 0;
      fpsLastReport = now;
      emitStats(true);
    }

    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (isDestroyed) return;
    if (!isAnimating()) {
      renderSingleFrame();
      emitStats(true);
      return;
    }
    if (!rafId) {
      lastFrameMs = performance.now();
      accumulator = 0;
      fpsFrames = 0;
      fpsLastReport = lastFrameMs;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function stopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function handleResize() {
    if (isDestroyed) return;
    cssWidth = Math.max(320, window.innerWidth || 1280);
    cssHeight = Math.max(240, window.innerHeight || 720);
    const dpr = mode === 'WEBGL' && !isSoftwareGl
      ? Math.min(window.devicePixelRatio || 1, 2)
      : 1;

    canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    updateGridDimensions();

    if (mode === 'WEBGL' && gl) {
      if (!createPingPongFbos()) {
        cleanupWebGL();
        init2D();
      }
    }

    renderSingleFrame();
    emitStats(true);
  }

  function handlePointerMove(e) {
    if (isDestroyed || !cssWidth || !cssHeight) return;
    const nx = Math.max(0, Math.min(1, e.clientX / cssWidth));
    const ny = Math.max(0, Math.min(1, 1 - e.clientY / cssHeight));

    if (!hasPointer) {
      hasPointer = true;
      lastPointerX = nx;
      lastPointerY = ny;
      return;
    }

    const vx = nx - lastPointerX;
    const vy = ny - lastPointerY;
    if (Math.hypot(vx, vy) > 0.0008) {
      pendingMove = {
        prevX: lastPointerX,
        prevY: lastPointerY,
        x: nx,
        y: ny,
        vx,
        vy,
      };
      lastPointerX = nx;
      lastPointerY = ny;
    }
  }

  function handlePointerDown(e) {
    if (isDestroyed || !cssWidth || !cssHeight) return;
    // Never block or prevent default on UI controls — ripples radiate underneath!
    const nx = Math.max(0, Math.min(1, e.clientX / cssWidth));
    const ny = Math.max(0, Math.min(1, 1 - e.clientY / cssHeight));
    triggerClickWave(nx, 1 - ny);
  }

  function handleVisibilityChange() {
    isHidden = Boolean(document.hidden);
    if (isHidden) {
      stopLoop();
    } else {
      lastFrameMs = performance.now();
      accumulator = 0;
      startLoop();
    }
  }

  function handleScroll() {
    targetScrollFade = computeScrollFade();
    if (!isAnimating()) {
      scrollFade = targetScrollFade;
      renderSingleFrame();
    }
  }

  function handleReducedMotionChange(e) {
    prefersReducedMotion = Boolean(e.matches);
    if (prefersReducedMotion) {
      stopLoop();
      renderSingleFrame();
      emitStats(true);
    } else {
      startLoop();
    }
  }

  // --------------------------------------------------------------------------
  // Public Control API
  // --------------------------------------------------------------------------

  function setTint(value) {
    tint = applyAccentTokens(value);
    if (!isAnimating()) renderSingleFrame();
    return tint;
  }

  function setCharset(name) {
    const key = String(name || '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(CHARSETS, key)) return charsetName;
    charsetName = key;
    glyphs = Array.from(CHARSETS[key]);
    if (mode === 'WEBGL' && gl) {
      uploadGlyphAtlas();
    }
    if (!isAnimating()) renderSingleFrame();
    return charsetName;
  }

  function setWaves(enabled) {
    wavesConfigEnabled = Boolean(enabled);
    if (isAnimating()) {
      startLoop();
    } else {
      stopLoop();
      renderSingleFrame();
      emitStats(true);
    }
    return wavesConfigEnabled;
  }

  /**
   * Triggers a radial click ripple at normalized viewport coords (nx in [0..1] left->right,
   * ny in [0..1] top->bottom).
   */
  function triggerClickWave(nx = 0.5, ny = 0.5) {
    const safeX = Number.isFinite(nx) ? Math.max(0, Math.min(1, nx)) : 0.5;
    const safeY = Number.isFinite(ny) ? Math.max(0, Math.min(1, ny)) : 0.5;
    const glY = 1 - safeY;
    if (clickQueue.length < 4) {
      clickQueue.push({ x: safeX, y: glY });
    }
    if (!isAnimating()) {
      if (mode === 'WEBGL') {
        stepWebGLSimulation();
      } else {
        addClickPacket(packetState, safeX, safeY, physics);
      }
      renderSingleFrame();
    }
  }

  /**
   * Triggers a directional wake impulse from (x0, y0) to (x1, y1) in top-down normalized coords.
   */
  function triggerWake(x0, y0, x1, y1) {
    const glY0 = 1 - y0;
    const glY1 = 1 - y1;
    pendingMove = {
      prevX: x0,
      prevY: glY0,
      x: x1,
      y: glY1,
      vx: x1 - x0,
      vy: glY1 - glY0,
    };
    if (!isAnimating()) {
      if (mode === 'WEBGL') {
        stepWebGLSimulation();
      } else {
        addWakePacket(packetState, x1, y1, x1 - x0, y1 - y0, physics);
      }
      renderSingleFrame();
    }
  }

  function destroy() {
    if (isDestroyed) return;
    isDestroyed = true;
    stopLoop();
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('pointerdown', handlePointerDown);
    window.removeEventListener('scroll', handleScroll);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    if (reducedMotionQuery) {
      if (typeof reducedMotionQuery.removeEventListener === 'function') {
        reducedMotionQuery.removeEventListener('change', handleReducedMotionChange);
      } else if (typeof reducedMotionQuery.removeListener === 'function') {
        reducedMotionQuery.removeListener(handleReducedMotionChange);
      }
    }
    cleanupWebGL();
  }

  // Initialize backend
  if (!initWebGL()) {
    init2D();
  }

  handleResize();

  window.addEventListener('resize', handleResize, { passive: true });
  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('pointerdown', handlePointerDown, { passive: true });
  window.addEventListener('scroll', handleScroll, { passive: true });
  document.addEventListener('visibilitychange', handleVisibilityChange);

  if (reducedMotionQuery) {
    if (typeof reducedMotionQuery.addEventListener === 'function') {
      reducedMotionQuery.addEventListener('change', handleReducedMotionChange);
    } else if (typeof reducedMotionQuery.addListener === 'function') {
      reducedMotionQuery.addListener(handleReducedMotionChange);
    }
  }

  startLoop();

  const api = {
    setTint,
    setCharset,
    setWaves,
    triggerClickWave,
    triggerWake,
    getMode: () => mode,
    getState: () => ({
      mode,
      cols,
      rows,
      fps: currentFps,
      animating: isAnimating(),
      paused: !rafId,
      scrollFade: Number(scrollFade.toFixed(3)),
      charset: charsetName,
      tintHex: tint.hex,
      activePackets: packetState.packets.length,
    }),
    destroy,
  };

  if (typeof window !== 'undefined') {
    window.FILISPEEN_SHADER = api;
  }

  return api;
}
