import type { ColorWheelValue, LayerEffects } from './types';

export const DEFAULT_COLOR_WHEEL: ColorWheelValue = { x: 0, y: 0, lum: 0 };

export function clampColorWheel(wheel: Partial<ColorWheelValue> | undefined): ColorWheelValue {
  const rawX = Number(wheel?.x ?? 0);
  const rawY = Number(wheel?.y ?? 0);
  const rawLum = Number(wheel?.lum ?? 0);
  const x = Number.isFinite(rawX) ? rawX : 0;
  const y = Number.isFinite(rawY) ? rawY : 0;
  const len = Math.hypot(x, y);
  const nx = len > 1 ? x / len : x;
  const ny = len > 1 ? y / len : y;
  return {
    x: Math.round(nx * 1000) / 1000,
    y: Math.round(ny * 1000) / 1000,
    lum: Math.max(-1, Math.min(1, Math.round((Number.isFinite(rawLum) ? rawLum : 0) * 1000) / 1000)),
  };
}

export function isNeutralColorWheel(wheel: ColorWheelValue | undefined, eps = 0.004): boolean {
  if (!wheel) return true;
  return Math.abs(wheel.x) <= eps && Math.abs(wheel.y) <= eps && Math.abs(wheel.lum) <= eps;
}

/**
 * Converts a normalized color wheel vector (x, y in unit disk, angle = hue,
 * radius = strength) into a balanced RGB tint offset centered around (0, 0, 0).
 * Top (y < 0) = Magenta/Red, Right (x > 0) = Red/Yellow/Orange, Bottom-Left = Cyan/Blue.
 * Uses standard HSV-like hue angle aligned with visual CSS conic-gradient wheel.
 */
export function wheelToRgbOffset(
  wheel: ColorWheelValue | undefined,
): [number, number, number] {
  if (!wheel) return [0, 0, 0];
  const rMag = Math.min(1, Math.hypot(wheel.x, wheel.y));
  if (rMag <= 0.0005) return [0, 0, 0];

  // Angle matches CSS conic-gradient(from 90deg, red, yellow, lime, cyan, blue, magenta, red)
  // Screen y grows downward, so atan2(y, x) maps 0° = right (Red), 90° = bottom (Green/Yellow), etc.
  const angle = Math.atan2(wheel.y, wheel.x);
  const hueDeg = ((angle * 180) / Math.PI + 360) % 360;
  const h = hueDeg / 60;
  const c = 1;
  const x = 1 - Math.abs((h % 2) - 1);

  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 1) {
    r = c; g = x; b = 0;
  } else if (h < 2) {
    r = x; g = c; b = 0;
  } else if (h < 3) {
    r = 0; g = c; b = x;
  } else if (h < 4) {
    r = 0; g = x; b = c;
  } else if (h < 5) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }

  // Center around average so pushing a wheel tints color without globally crushing brightness
  const avg = (r + g + b) / 3;
  return [
    (r - avg) * rMag,
    (g - avg) * rMag,
    (b - avg) * rMag,
  ];
}

export function resetColorGradingPatch(): Partial<LayerEffects> {
  return {
    brightness: 100,
    contrast: 100,
    exposure: 0,
    saturate: 100,
    vibrance: 0,
    temperature: 0,
    tint: 0,
    hueRotate: 0,
    shadowsWheel: { ...DEFAULT_COLOR_WHEEL },
    midtonesWheel: { ...DEFAULT_COLOR_WHEEL },
    highlightsWheel: { ...DEFAULT_COLOR_WHEEL },
  };
}

export function hasActiveColorGrading(effects: Partial<LayerEffects>): boolean {
  return (
    Math.abs((effects.brightness ?? 100) - 100) > 0.1 ||
    Math.abs((effects.contrast ?? 100) - 100) > 0.1 ||
    Math.abs(effects.exposure ?? 0) > 0.1 ||
    Math.abs((effects.saturate ?? 100) - 100) > 0.1 ||
    Math.abs(effects.vibrance ?? 0) > 0.1 ||
    Math.abs(effects.temperature ?? 0) > 0.1 ||
    Math.abs(effects.tint ?? 0) > 0.1 ||
    Math.abs(effects.hueRotate ?? 0) > 0.1 ||
    !isNeutralColorWheel(effects.shadowsWheel) ||
    !isNeutralColorWheel(effects.midtonesWheel) ||
    !isNeutralColorWheel(effects.highlightsWheel)
  );
}

/**
 * Pure TypeScript reference implementation matching the GLSL shader math in
 * `src/renderer/sceneEngine.ts` so every color wheel & slider is unit-testable.
 */
export function applyColorGradingToRgb(
  rgb: readonly [number, number, number],
  effects: LayerEffects,
): [number, number, number] {
  let r = rgb[0];
  let g = rgb[1];
  let b = rgb[2];

  // 1. Exposure (-100..100 -> -2..+2 EV stops)
  const exp = (effects.exposure ?? 0) / 100;
  if (Math.abs(exp) > 0.001) {
    const gain = Math.pow(2, exp * 1.4);
    r *= gain; g *= gain; b *= gain;
  }

  // 2. Temperature (cool blue <-> warm amber) & Tint (green <-> magenta)
  const temp = (effects.temperature ?? 0) / 100;
  const tint = (effects.tint ?? 0) / 100;
  r += temp * 0.22 + tint * 0.1;
  g += -tint * 0.14;
  b += -temp * 0.22 + tint * 0.1;

  // 3. 3-Way Color Wheels (Shadows / Midtones / Highlights)
  const lum = Math.max(0, Math.min(1, r * 0.2126 + g * 0.7152 + b * 0.0722));
  const wShadow = Math.pow(1 - lum, 2);
  const wMid = 4 * lum * (1 - lum);
  const wHigh = Math.pow(lum, 2);

  const sRgb = wheelToRgbOffset(effects.shadowsWheel);
  const mRgb = wheelToRgbOffset(effects.midtonesWheel);
  const hRgb = wheelToRgbOffset(effects.highlightsWheel);
  const sLum = effects.shadowsWheel?.lum ?? 0;
  const mLum = effects.midtonesWheel?.lum ?? 0;
  const hLum = effects.highlightsWheel?.lum ?? 0;

  const wheelScale = 0.52;
  r += (sRgb[0] * wheelScale + sLum * 0.35) * wShadow + (mRgb[0] * wheelScale + mLum * 0.35) * wMid + (hRgb[0] * wheelScale + hLum * 0.35) * wHigh;
  g += (sRgb[1] * wheelScale + sLum * 0.35) * wShadow + (mRgb[1] * wheelScale + mLum * 0.35) * wMid + (hRgb[1] * wheelScale + hLum * 0.35) * wHigh;
  b += (sRgb[2] * wheelScale + sLum * 0.35) * wShadow + (mRgb[2] * wheelScale + mLum * 0.35) * wMid + (hRgb[2] * wheelScale + hLum * 0.35) * wHigh;

  // 4. Brightness & Contrast
  const br = effects.brightness / 100;
  const ct = effects.contrast / 100;
  r = (r * br - 0.5) * ct + 0.5;
  g = (g * br - 0.5) * ct + 0.5;
  b = (b * br - 0.5) * ct + 0.5;

  // 5. Vibrance (protects already-saturated colors)
  const vib = (effects.vibrance ?? 0) / 100;
  if (Math.abs(vib) > 0.001) {
    const l2 = r * 0.2126 + g * 0.7152 + b * 0.0722;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = Math.min(1, Math.max(0, maxC - minC));
    const amt = vib * (1 - chroma * 0.75);
    r = l2 + (r - l2) * (1 + amt);
    g = l2 + (g - l2) * (1 + amt);
    b = l2 + (b - l2) * (1 + amt);
  }

  // 6. Saturation
  const sat = effects.saturate / 100;
  const l3 = r * 0.2126 + g * 0.7152 + b * 0.0722;
  r = l3 + (r - l3) * sat;
  g = l3 + (g - l3) * sat;
  b = l3 + (b - l3) * sat;

  return [
    Math.max(0, Math.min(1.6, r)),
    Math.max(0, Math.min(1.6, g)),
    Math.max(0, Math.min(1.6, b)),
  ];
}

export const COLOR_GRADE_PRESETS: readonly {
  id: string;
  label: string;
  patch: Partial<LayerEffects>;
}[] = [
  {
    id: 'cinematic',
    label: 'Teal & Orange',
    patch: {
      contrast: 118,
      exposure: 6,
      saturate: 112,
      vibrance: 18,
      temperature: 14,
      shadowsWheel: { x: -0.42, y: 0.22, lum: -0.08 },
      midtonesWheel: { x: 0.08, y: 0.02, lum: 0.04 },
      highlightsWheel: { x: 0.36, y: -0.06, lum: 0.08 },
    },
  },
  {
    id: 'moody',
    label: 'Moody Film',
    patch: {
      contrast: 124,
      exposure: -10,
      saturate: 84,
      vibrance: 14,
      temperature: -12,
      tint: 8,
      shadowsWheel: { x: -0.25, y: 0.3, lum: -0.14 },
      midtonesWheel: { x: 0.0, y: 0.0, lum: -0.05 },
      highlightsWheel: { x: 0.16, y: -0.04, lum: -0.04 },
    },
  },
  {
    id: 'golden',
    label: 'Golden Hour',
    patch: {
      brightness: 106,
      contrast: 108,
      exposure: 12,
      saturate: 118,
      vibrance: 24,
      temperature: 38,
      tint: -6,
      shadowsWheel: { x: 0.14, y: -0.05, lum: 0.03 },
      midtonesWheel: { x: 0.24, y: 0.04, lum: 0.05 },
      highlightsWheel: { x: 0.32, y: 0.12, lum: 0.1 },
    },
  },
  {
    id: 'crisp-bw',
    label: 'Crisp B&W',
    patch: {
      contrast: 132,
      exposure: 4,
      saturate: 0,
      vibrance: 0,
      shadowsWheel: { x: 0, y: 0, lum: -0.12 },
      midtonesWheel: { x: 0, y: 0, lum: 0.02 },
      highlightsWheel: { x: 0, y: 0, lum: 0.12 },
    },
  },
];
