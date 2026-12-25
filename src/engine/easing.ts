import type { EasingType } from './types';

export type BezierTuple = [number, number, number, number];

export interface EasingDefinition {
  id: EasingType;
  label: string;
  description: string;
  bezier: BezierTuple;
  evaluate: (t: number) => number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function clampBezierTuple(b: BezierTuple): BezierTuple {
  const x1 = clamp01(b[0]);
  const x2 = clamp01(b[2]);
  const y1 = Number.isFinite(b[1]) ? Math.max(-0.8, Math.min(1.8, b[1])) : 0;
  const y2 = Number.isFinite(b[3]) ? Math.max(-0.8, Math.min(1.8, b[3])) : 1;
  return [x1, y1, x2, y2];
}

function cubicCoord(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * u * p1 + 3 * inv * u * u * p2 + u * u * u;
}

function cubicSlope(u: number, p1: number, p2: number): number {
  const inv = 1 - u;
  return 3 * inv * inv * p1 + 6 * inv * u * (p2 - p1) + 3 * u * u * (1 - p2);
}

/**
 * Evaluates a CSS/After-Effects style cubic-bezier curve (0,0)-(x1,y1)-(x2,y2)-(1,1)
 * using Newton-Raphson with a bisection fallback for guaranteed convergence.
 */
export function evaluateCubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rawX: number,
): number {
  const x = clamp01(rawX);
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const cx1 = clamp01(x1);
  const cx2 = clamp01(x2);

  // Fast linear path
  if (Math.abs(cx1 - y1) < 1e-4 && Math.abs(cx2 - y2) < 1e-4) {
    return x;
  }

  let u = x;
  // Newton-Raphson iterations
  for (let i = 0; i < 8; i++) {
    const err = cubicCoord(u, cx1, cx2) - x;
    if (Math.abs(err) < 1e-6) {
      return cubicCoord(u, y1, y2);
    }
    const d = cubicSlope(u, cx1, cx2);
    if (Math.abs(d) < 1e-6) break;
    u -= err / d;
    if (u < 0 || u > 1) break;
  }

  // Bisection fallback
  let lo = 0;
  let hi = 1;
  u = x;
  for (let i = 0; i < 16; i++) {
    const val = cubicCoord(u, cx1, cx2);
    if (Math.abs(val - x) < 1e-6) break;
    if (val < x) lo = u;
    else hi = u;
    u = 0.5 * (lo + hi);
  }

  return cubicCoord(u, y1, y2);
}

export const EASING_BEZIER_PRESETS: Record<Exclude<EasingType, 'hold'>, BezierTuple> = {
  linear: [0, 0, 1, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
  bezier: [0.22, 1, 0.36, 1],
};

export const OVERSHOOT_BEZIER: BezierTuple = [0.34, 1.38, 0.64, 1];

export function getBezierForEasing(type: EasingType, custom?: BezierTuple): BezierTuple {
  if (type === 'bezier' && custom) {
    return clampBezierTuple(custom);
  }
  if (type === 'hold') {
    return [0, 0, 1, 1];
  }
  return [...EASING_BEZIER_PRESETS[type]] as BezierTuple;
}

export const EASING_FUNCTIONS: Record<EasingType, (t: number, bezier?: BezierTuple) => number> = {
  linear: (raw) => clamp01(raw),
  easeIn: (raw) => {
    const t = clamp01(raw);
    return t * t * t;
  },
  easeOut: (raw) => {
    const t = clamp01(raw);
    const inv = 1 - t;
    return 1 - inv * inv * inv;
  },
  easeInOut: (raw) => {
    const t = clamp01(raw);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  },
  hold: (raw) => (raw >= 1 ? 1 : 0),
  bezier: (raw, custom) => {
    const [x1, y1, x2, y2] = custom ? clampBezierTuple(custom) : EASING_BEZIER_PRESETS.bezier;
    return evaluateCubicBezier(x1, y1, x2, y2, raw);
  },
};

export const EASING_OPTIONS: readonly EasingDefinition[] = [
  {
    id: 'easeInOut',
    label: 'Ease In-Out',
    description: 'Smooth acceleration and deceleration',
    bezier: EASING_BEZIER_PRESETS.easeInOut,
    evaluate: EASING_FUNCTIONS.easeInOut,
  },
  {
    id: 'easeOut',
    label: 'Ease Out',
    description: 'Fast start, gentle landing',
    bezier: EASING_BEZIER_PRESETS.easeOut,
    evaluate: EASING_FUNCTIONS.easeOut,
  },
  {
    id: 'easeIn',
    label: 'Ease In',
    description: 'Gentle start, fast finish',
    bezier: EASING_BEZIER_PRESETS.easeIn,
    evaluate: EASING_FUNCTIONS.easeIn,
  },
  {
    id: 'linear',
    label: 'Linear',
    description: 'Constant speed between keyframes',
    bezier: EASING_BEZIER_PRESETS.linear,
    evaluate: EASING_FUNCTIONS.linear,
  },
  {
    id: 'hold',
    label: 'Hold',
    description: 'Step instantly at the next keyframe',
    bezier: [0, 0, 1, 1],
    evaluate: EASING_FUNCTIONS.hold,
  },
  {
    id: 'bezier',
    label: 'Custom Bezier',
    description: 'Edited in the Pro Graph Editor',
    bezier: EASING_BEZIER_PRESETS.bezier,
    evaluate: (t) => EASING_FUNCTIONS.bezier(t),
  },
] as const;

export function applyEasing(type: EasingType, t: number, bezier?: BezierTuple): number {
  const fn = EASING_FUNCTIONS[type] ?? EASING_FUNCTIONS.linear;
  return fn(t, bezier);
}
