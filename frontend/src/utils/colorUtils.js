// ============================================================================
// Color Utility Functions for Custom Color Picker & Dynamic SaaS Theming
// Full HSV <-> RGB <-> HEX conversions, WCAG Contrast & Theme Shade Derivation
// ============================================================================

export const DEFAULT_THEME_COLOR = '#7c3aed'; // Premium Purple default

/**
 * Validates whether a string is a valid 3 or 6 digit hex color
 */
export function isValidHex(hex) {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex?.trim() || '');
}

/**
 * Normalizes hex to full #RRGGBB format
 */
export function normalizeHex(hex) {
  if (!hex) return DEFAULT_THEME_COLOR;
  let clean = hex.trim();
  if (!clean.startsWith('#')) clean = `#${clean}`;
  if (clean.length === 4) {
    clean = `#${clean[1]}${clean[1]}${clean[2]}${clean[2]}${clean[3]}${clean[3]}`;
  }
  return isValidHex(clean) ? clean.toLowerCase() : DEFAULT_THEME_COLOR;
}

/**
 * Converts HEX string (#RRGGBB or #RGB) to { r, g, b } [0-255]
 */
export function hexToRgb(hex) {
  const norm = normalizeHex(hex);
  const r = parseInt(norm.slice(1, 3), 16);
  const g = parseInt(norm.slice(3, 5), 16);
  const b = parseInt(norm.slice(5, 7), 16);
  return { r, g, b };
}

/**
 * Converts RGB [0-255] to #RRGGBB
 */
export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
  const toHex = (v) => clamp(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Converts RGB [0-255] to HSV { h: 0-360, s: 0-1, v: 0-1 }
 */
export function rgbToHsv(r, g, b) {
  const rNorm = Math.max(0, Math.min(255, r)) / 255;
  const gNorm = Math.max(0, Math.min(255, g)) / 255;
  const bNorm = Math.max(0, Math.min(255, b)) / 255;

  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rNorm) {
      h = ((gNorm - bNorm) / delta) % 6;
    } else if (max === gNorm) {
      h = (bNorm - rNorm) / delta + 2;
    } else {
      h = (rNorm - gNorm) / delta + 4;
    }
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s, v };
}

/**
 * Converts HSV { h: 0-360, s: 0-1, v: 0-1 } to RGB { r, g, b } [0-255]
 */
export function hsvToRgb(h, s, v) {
  const hClamped = ((Number(h) % 360) + 360) % 360;
  const sClamped = Math.max(0, Math.min(1, Number(s) || 0));
  const vClamped = Math.max(0, Math.min(1, Number(v) || 0));

  const c = vClamped * sClamped;
  const x = c * (1 - Math.abs(((hClamped / 60) % 2) - 1));
  const m = vClamped - c;

  let rPrime = 0;
  let gPrime = 0;
  let bPrime = 0;

  if (hClamped >= 0 && hClamped < 60) {
    rPrime = c; gPrime = x; bPrime = 0;
  } else if (hClamped >= 60 && hClamped < 120) {
    rPrime = x; gPrime = c; bPrime = 0;
  } else if (hClamped >= 120 && hClamped < 180) {
    rPrime = 0; gPrime = c; bPrime = x;
  } else if (hClamped >= 180 && hClamped < 240) {
    rPrime = 0; gPrime = x; bPrime = c;
  } else if (hClamped >= 240 && hClamped < 300) {
    rPrime = x; gPrime = 0; bPrime = c;
  } else {
    rPrime = c; gPrime = 0; bPrime = x;
  }

  return {
    r: Math.round((rPrime + m) * 255),
    g: Math.round((gPrime + m) * 255),
    b: Math.round((bPrime + m) * 255),
  };
}

/**
 * Converts HSV to HEX directly
 */
export function hsvToHex(h, s, v) {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

/**
 * Calculates WCAG relative luminance to determine optimal text contrast
 */
export function getLuminance(r, g, b) {
  const a = [r, g, b].map((v) => {
    const val = v / 255;
    return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

/**
 * Returns '#ffffff' or '#0f172a' depending on contrast against background
 */
export function getContrastColor(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lum = getLuminance(r, g, b);
  return lum > 0.42 ? '#0f172a' : '#ffffff';
}

/**
 * Derives a full suite of accessible, harmonized theme tokens from any HEX color
 */
export function deriveThemeShades(baseHex) {
  const hex = normalizeHex(baseHex);
  const { r, g, b } = hexToRgb(hex);
  const { h, s, v } = rgbToHsv(r, g, b);

  // Hover: Slightly darker/deeper value
  const hoverV = Math.max(0.15, v * 0.88);
  const hoverHex = hsvToHex(h, Math.min(1, s * 1.05), hoverV);

  // Dark shade: used for deep active borders or dark text accents
  const darkV = Math.max(0.1, v * 0.72);
  const darkHex = hsvToHex(h, Math.min(1, s * 1.1), darkV);

  // Light shade: very soft, luminous tint for subtle pill/card backgrounds
  const lightS = Math.min(0.25, s * 0.25);
  const lightV = 0.98;
  const lightHex = hsvToHex(h, lightS, lightV);

  const contrastColor = getContrastColor(hex);

  return {
    primary: hex,
    primaryHover: hoverHex,
    primaryDark: darkHex,
    primaryLight: lightHex,
    primaryRgb: `${r}, ${g}, ${b}`,
    primaryContrast: contrastColor,
    focusRing: `rgba(${r}, ${g}, ${b}, 0.25)`,
    primaryGlow: `rgba(${r}, ${g}, ${b}, 0.35)`,
    primarySubtle: `rgba(${r}, ${g}, ${b}, 0.08)`,
  };
}

/**
 * Applies theme CSS custom properties to an HTML element (default: document.documentElement)
 */
export function applyThemeVariables(hex, element = document.documentElement) {
  if (!element || !element.style) return;
  const shades = deriveThemeShades(hex);

  element.style.setProperty('--primary', shades.primary);
  element.style.setProperty('--primary-hover', shades.primaryHover);
  element.style.setProperty('--primary-dark', shades.primaryDark);
  element.style.setProperty('--primary-light', shades.primaryLight);
  element.style.setProperty('--primary-rgb', shades.primaryRgb);
  element.style.setProperty('--primary-contrast', shades.primaryContrast);
  element.style.setProperty('--sidebar-bg', shades.primary);
  element.style.setProperty('--sidebar-gradient', `linear-gradient(180deg, ${shades.primary} 0%, ${shades.primaryDark} 100%)`);
  element.style.setProperty('--sidebar-contrast', '#ffffff');
  element.style.setProperty('--accent', shades.primary);
  element.style.setProperty('--focus-ring', shades.focusRing);
  element.style.setProperty('--primary-glow', shades.primaryGlow);
  element.style.setProperty('--primary-subtle', shades.primarySubtle);
}
