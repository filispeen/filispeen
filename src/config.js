/**
 * Global configuration and color/contrast utilities for filispeen.github.io.
 *
 * Customize `SITE_CONFIG` directly to adjust the ASCII wave shader, color tint,
 * language defaults, and wave physics without adding clutter to the UI.
 *
 * Supported `tint` formats:
 *   - Named presets (desaturated 10-15% for dark-mode comfort):
 *       'amber' | 'green' | 'cyan'
 *   - Hex strings (3 or 6 digits, with or without leading '#'):
 *       '#d99b44', 'd99b44', '#f50', 'f50'
 *   - CSS rgb()/rgba() strings:
 *       'rgb(255, 80, 120)', 'rgba(86, 184, 204, 0.9)', 'rgb(100% 50% 0%)'
 *   - Comma- or space-separated RGB strings:
 *       '255, 85, 0', '0.2, 0.8, 1.0'
 *   - Numeric arrays (0..255 integers or 0..1 normalized floats):
 *       [255, 85, 0], [1.0, 0.33, 0.0]
 */

export const TINT_PRESETS = Object.freeze({
  amber: Object.freeze([217, 155, 68]),  // #d99b44 — warm desaturated amber
  green: Object.freeze([88, 196, 132]),  // #58c484 — soft phosphor sage
  cyan: Object.freeze([86, 184, 204]),   // #56b8cc — deep-sea muted cyan
});

export const SITE_CONFIG = {
  charset: 'ascii',        // 'ascii' | 'blocks' | 'braille'
  tint: '#6939bd',           // 'amber' | 'green' | 'cyan' | '#rrggbb' | '#rgb' | 'rgb(r,g,b)' | 'r, g, b' | [r, g, b]
  animateWaves: true,      // true | false
  showStats: true,         // true | false (WEBGL // cols×rows // FPS in header)
  defaultLang: 'en',       // 'en' | 'uk'
  wavePhysics: {
    damping: 0.982,        // natural wave decay per step (0.95..0.995)
    propagation: 0.22,     // wave front propagation speed
    moveForce: 0.65,       // directional wake strength from cursor velocity
    clickForce: 1.35,      // radial splash amplitude on pointerdown
    clickRadius: 0.045,    // initial splash radius in normalized UV coords
  },
};

const DARK_FG = '#050506';
const DARK_FG_RGB = [5, 5, 6];
const LIGHT_FG = '#f4f4f6';
const LIGHT_FG_RGB = [244, 244, 246];

function clampByte(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHexByte(n) {
  return clampByte(n).toString(16).padStart(2, '0');
}

function buildTintResult(rgb) {
  const r = clampByte(rgb[0]);
  const g = clampByte(rgb[1]);
  const b = clampByte(rgb[2]);
  return {
    rgb: [r, g, b],
    norm: [r / 255, g / 255, b / 255],
    hex: `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`,
    css: `rgb(${r}, ${g}, ${b})`,
  };
}

function parseNumericTriplet(values) {
  if (!Array.isArray(values) || values.length < 3) return null;
  const nums = values.slice(0, 3).map((v) => {
    if (typeof v === 'number') return v;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      if (!trimmed) return Number.NaN;
      if (trimmed.endsWith('%')) {
        const pct = Number(trimmed.slice(0, -1));
        return Number.isFinite(pct) ? (pct / 100) * 255 : Number.NaN;
      }
      return Number(trimmed);
    }
    return Number.NaN;
  });

  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;

  // Interpret [0..1] arrays/strings as normalized channels unless any channel > 1
  const allNormalized = nums.every((n) => n >= 0 && n <= 1);
  if (allNormalized) {
    return nums.map((n) => clampByte(n * 255));
  }

  if (nums.some((n) => n > 255)) {
    return nums.map((n) => clampByte(n));
  }

  return nums.map((n) => clampByte(n));
}

/**
 * Parses a named preset, hex string, rgb()/rgba() string, numeric string,
 * or 3-element array (0..255 or 0..1 normalized) into a normalized color object.
 * Falls back safely to the `amber` preset on invalid inputs.
 *
 * @param {unknown} value
 * @returns {{ rgb: [number, number, number], norm: [number, number, number], hex: string, css: string }}
 */
export function parseTintColor(value) {
  const fallback = () => buildTintResult(TINT_PRESETS.amber);

  if (Array.isArray(value)) {
    const parsed = parseNumericTriplet(value);
    return parsed ? buildTintResult(parsed) : fallback();
  }

  if (typeof value !== 'string') {
    return fallback();
  }

  const raw = value.trim();
  if (!raw) return fallback();

  const lower = raw.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(TINT_PRESETS, lower)) {
    return buildTintResult(TINT_PRESETS[lower]);
  }

  // Hex format: #rgb, rgb, #rrggbb, rrggbb
  const hexMatch = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return buildTintResult([r, g, b]);
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return buildTintResult([r, g, b]);
  }

  // CSS rgb(...) / rgba(...)
  const rgbFuncMatch = /^rgba?\(\s*([^)]+)\s*\)$/i.exec(raw);
  if (rgbFuncMatch) {
    const body = rgbFuncMatch[1].replace(/\s*\/\s*[\d.]+%?\s*$/, '');
    const parts = body.includes(',')
      ? body.split(',').map((s) => s.trim())
      : body.split(/\s+/).filter(Boolean);
    if (parts.length >= 3) {
      const parsed = parseNumericTriplet(parts.slice(0, 3));
      if (parsed) return buildTintResult(parsed);
    }
    return fallback();
  }

  // Plain comma- or whitespace-separated triplet: "255, 85, 0" or "0.2 0.8 1.0"
  const listParts = raw.includes(',')
    ? raw.split(',').map((s) => s.trim())
    : raw.split(/\s+/).filter(Boolean);
  if (listParts.length === 3) {
    const parsed = parseNumericTriplet(listParts);
    if (parsed) return buildTintResult(parsed);
  }

  return fallback();
}

/**
 * Computes WCAG 2.1 relative luminance in [0, 1] for an sRGB triplet [0..255].
 *
 * @param {[number, number, number]} rgb
 * @returns {number}
 */
export function relativeLuminance(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return 0;
  const linearize = (channel) => {
    const c = clampByte(channel) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const r = linearize(rgb[0]);
  const g = linearize(rgb[1]);
  const b = linearize(rgb[2]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.1 contrast ratio between two sRGB triplets.
 *
 * @param {[number, number, number]} rgbA
 * @param {[number, number, number]} rgbB
 * @returns {number}
 */
export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks high-contrast foreground text color (`#050506` or `#f4f4f6`)
 * for any accent RGB background using WCAG 2.1 relative luminance.
 *
 * @param {[number, number, number]} rgb
 * @returns {'#050506' | '#f4f4f6'}
 */
export function computeContrastForeground(rgb) {
  const darkContrast = contrastRatio(rgb, DARK_FG_RGB);
  const lightContrast = contrastRatio(rgb, LIGHT_FG_RGB);
  return darkContrast >= lightContrast ? DARK_FG : LIGHT_FG;
}

/**
 * Applies resolved accent color and WCAG foreground CSS custom properties
 * onto the given root element (defaults to `document.documentElement`).
 *
 * @param {unknown} tintValue
 * @param {HTMLElement | null} [rootEl]
 */
export function applyAccentTokens(tintValue, rootEl = typeof document !== 'undefined' ? document.documentElement : null) {
  const parsed = parseTintColor(tintValue);
  const fg = computeContrastForeground(parsed.rgb);
  if (rootEl && rootEl.style) {
    const [r, g, b] = parsed.rgb;
    rootEl.style.setProperty('--accent', parsed.hex);
    rootEl.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
    rootEl.style.setProperty('--accent-fg', fg);
    rootEl.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.14)`);
    rootEl.style.setProperty('--accent-border', `rgba(${r}, ${g}, ${b}, 0.42)`);
  }
  return { ...parsed, fg };
}
