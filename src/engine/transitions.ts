import { applyEasing } from './easing';
import type {
  EasingType,
  Layer,
  LayerTransitionConfig,
  LayerTransitionType,
  TransitionCategoryId,
  TransitionDirection,
} from './types';

export const DEFAULT_LAYER_TRANSITION: LayerTransitionConfig = {
  inType: 'none',
  inDuration: 0.5,
  inEasing: 'easeOut',
  inDirection: 'left',
  inIntensity: 75,
  outType: 'none',
  outDuration: 0.5,
  outEasing: 'easeIn',
  outDirection: 'right',
  outIntensity: 75,
};

export interface TransitionCategoryMeta {
  id: TransitionCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export const TRANSITION_CATEGORIES: readonly TransitionCategoryMeta[] = [
  { id: 'in', label: 'In Transitions', shortLabel: 'In', description: 'Entrance animations when a clip enters' },
  { id: 'out', label: 'Out Transitions', shortLabel: 'Out', description: 'Exit animations when a clip leaves' },
  { id: 'between', label: 'Between Clips', shortLabel: 'Between', description: 'Bridged transitions connecting two clips' },
  { id: 'combined', label: 'Combined In + Out', shortLabel: 'In + Out', description: 'Matched entrance and exit transition pairs' },
  { id: 'cameraMotion', label: 'Camera and Motion', shortLabel: 'Motion', description: 'Dynamic camera, push, slide, spin, and zoom moves' },
  { id: 'creative', label: 'Creative Transitions', shortLabel: 'Creative', description: 'Stylized glitch, flash, light leak, iris, and dissolve' },
];

export interface TransitionPreset {
  id: LayerTransitionType;
  label: string;
  category: 'basic' | 'wipe' | 'motion' | 'stylized';
  categories: readonly TransitionCategoryId[];
  description: string;
  directions: readonly TransitionDirection[];
  defaultDirection: TransitionDirection;
  defaultDuration: number;
  supportsIntensity?: boolean;
}

export const DIRECTION_LABELS: Record<TransitionDirection, string> = {
  left: 'Left',
  right: 'Right',
  up: 'Up',
  down: 'Down',
  in: 'In',
  out: 'Out',
  cw: 'Clockwise',
  ccw: 'Counter-CW',
};

export const TRANSITION_PRESETS: readonly TransitionPreset[] = [
  {
    id: 'none',
    label: 'None',
    category: 'basic',
    categories: ['in', 'out'],
    description: 'Hard cut with no transition',
    directions: [],
    defaultDirection: 'left',
    defaultDuration: 0.5,
  },
  {
    id: 'fade',
    label: 'Fade In / Out',
    category: 'basic',
    categories: ['in', 'out'],
    description: 'Clean opacity fade in or fade out',
    directions: [],
    defaultDirection: 'in',
    defaultDuration: 0.5,
  },
  {
    id: 'crossDissolve',
    label: 'Cross Dissolve',
    category: 'basic',
    categories: ['in', 'out', 'between'],
    description: 'Smooth optical dissolve across boundaries and cuts',
    directions: [],
    defaultDirection: 'in',
    defaultDuration: 0.65,
  },
  {
    id: 'wipe',
    label: 'Wipe',
    category: 'wipe',
    categories: ['in', 'out', 'between'],
    description: 'Directional linear wipe across the frame',
    directions: ['left', 'right', 'up', 'down'],
    defaultDirection: 'left',
    defaultDuration: 0.55,
  },
  {
    id: 'slide',
    label: 'Slide',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Smooth positional slide into or out of view',
    directions: ['left', 'right', 'up', 'down'],
    defaultDirection: 'left',
    defaultDuration: 0.5,
    supportsIntensity: true,
  },
  {
    id: 'push',
    label: 'Push',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Momentum push sweep with subtle motion surge',
    directions: ['left', 'right', 'up', 'down'],
    defaultDirection: 'left',
    defaultDuration: 0.5,
    supportsIntensity: true,
  },
  {
    id: 'zoomIn',
    label: 'Zoom In',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Optical punch zoom from subtle depth into frame',
    directions: ['in', 'out'],
    defaultDirection: 'in',
    defaultDuration: 0.5,
    supportsIntensity: true,
  },
  {
    id: 'zoomOut',
    label: 'Zoom Out',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Pull-back zoom release across scale and depth',
    directions: ['out', 'in'],
    defaultDirection: 'out',
    defaultDuration: 0.5,
    supportsIntensity: true,
  },
  {
    id: 'spin',
    label: 'Spin',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Rotational whip spin with dynamic scale momentum',
    directions: ['cw', 'ccw'],
    defaultDirection: 'cw',
    defaultDuration: 0.55,
    supportsIntensity: true,
  },
  {
    id: 'blur',
    label: 'Blur',
    category: 'motion',
    categories: ['in', 'out', 'between', 'cameraMotion'],
    description: 'Gaussian optical focus rack dissolve',
    directions: ['in', 'out'],
    defaultDirection: 'in',
    defaultDuration: 0.5,
    supportsIntensity: true,
  },
  {
    id: 'flash',
    label: 'Flash',
    category: 'stylized',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Bright exposure strobe flash across the edit',
    directions: [],
    defaultDirection: 'in',
    defaultDuration: 0.4,
    supportsIntensity: true,
  },
  {
    id: 'reveal',
    label: 'Reveal',
    category: 'wipe',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Crisp directional mask reveal glide',
    directions: ['left', 'right', 'up', 'down'],
    defaultDirection: 'up',
    defaultDuration: 0.55,
  },
  {
    id: 'split',
    label: 'Split',
    category: 'wipe',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Dual-curtain center split reveal',
    directions: ['left', 'up'],
    defaultDirection: 'left',
    defaultDuration: 0.55,
  },
  {
    id: 'glitch',
    label: 'Glitch',
    category: 'stylized',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Digital slice offset & RGB chromatic burst',
    directions: ['left', 'right'],
    defaultDirection: 'left',
    defaultDuration: 0.45,
    supportsIntensity: true,
  },
  {
    id: 'lightLeak',
    label: 'Light Leak',
    category: 'stylized',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Warm cinematic lens flare & amber light wash',
    directions: ['left', 'right', 'up', 'down'],
    defaultDirection: 'left',
    defaultDuration: 0.65,
    supportsIntensity: true,
  },
  {
    id: 'iris',
    label: 'Iris Circle',
    category: 'wipe',
    categories: ['in', 'out', 'creative'],
    description: 'Circular spotlight iris open / close',
    directions: ['in', 'out'],
    defaultDirection: 'in',
    defaultDuration: 0.55,
  },
  {
    id: 'dissolve',
    label: 'Noise Dissolve',
    category: 'stylized',
    categories: ['in', 'out', 'between', 'creative'],
    description: 'Organic film grain & pixel dissolve',
    directions: [],
    defaultDirection: 'in',
    defaultDuration: 0.6,
  },
  {
    id: 'wipeRadial',
    label: 'Radial Wipe',
    category: 'wipe',
    categories: ['in', 'out', 'creative'],
    description: 'Clock-sweep radial wipe',
    directions: ['cw', 'ccw'],
    defaultDirection: 'cw',
    defaultDuration: 0.6,
  },
];

export interface CombinedTransitionBundle {
  id: string;
  label: string;
  description: string;
  inType: LayerTransitionType;
  inDirection: TransitionDirection;
  inDuration: number;
  inEasing: EasingType;
  outType: LayerTransitionType;
  outDirection: TransitionDirection;
  outDuration: number;
  outEasing: EasingType;
  intensity: number;
}

export const COMBINED_TRANSITION_BUNDLES: readonly CombinedTransitionBundle[] = [
  {
    id: 'fade-pair',
    label: 'Smooth Fade In + Out',
    description: 'Classic soft fade entrance paired with gentle fade exit',
    inType: 'fade',
    inDirection: 'in',
    inDuration: 0.5,
    inEasing: 'easeOut',
    outType: 'fade',
    outDirection: 'out',
    outDuration: 0.5,
    outEasing: 'easeIn',
    intensity: 75,
  },
  {
    id: 'slide-flow',
    label: 'Directional Slide Flow',
    description: 'Slides in from left, glides smoothly out to right',
    inType: 'slide',
    inDirection: 'left',
    inDuration: 0.5,
    inEasing: 'easeOut',
    outType: 'slide',
    outDirection: 'right',
    outDuration: 0.5,
    outEasing: 'easeIn',
    intensity: 80,
  },
  {
    id: 'zoom-punch',
    label: 'Zoom In + Zoom Out',
    description: 'Dynamic zoom entrance and release pull-back exit',
    inType: 'zoomIn',
    inDirection: 'in',
    inDuration: 0.45,
    inEasing: 'easeOut',
    outType: 'zoomOut',
    outDirection: 'out',
    outDuration: 0.45,
    outEasing: 'easeIn',
    intensity: 80,
  },
  {
    id: 'wipe-curtain',
    label: 'Split Curtain + Wipe',
    description: 'Opens from center split and wipes cleanly on exit',
    inType: 'split',
    inDirection: 'left',
    inDuration: 0.55,
    inEasing: 'easeInOut',
    outType: 'wipe',
    outDirection: 'right',
    outDuration: 0.5,
    outEasing: 'easeIn',
    intensity: 75,
  },
  {
    id: 'spin-blur',
    label: 'Spin + Blur Rack',
    description: 'Rotational momentum entrance paired with optical blur exit',
    inType: 'spin',
    inDirection: 'cw',
    inDuration: 0.55,
    inEasing: 'easeOut',
    outType: 'blur',
    outDirection: 'out',
    outDuration: 0.5,
    outEasing: 'easeIn',
    intensity: 85,
  },
  {
    id: 'glitch-flash',
    label: 'Glitch In + Flash Out',
    description: 'Chromatic digital glitch entrance with strobe flash cut',
    inType: 'glitch',
    inDirection: 'left',
    inDuration: 0.4,
    inEasing: 'easeOut',
    outType: 'flash',
    outDirection: 'out',
    outDuration: 0.35,
    outEasing: 'easeIn',
    intensity: 90,
  },
  {
    id: 'lightleak-dissolve',
    label: 'Light Leak + Dissolve',
    description: 'Warm amber flare entrance paired with cross-dissolve exit',
    inType: 'lightLeak',
    inDirection: 'left',
    inDuration: 0.65,
    inEasing: 'easeOut',
    outType: 'crossDissolve',
    outDirection: 'out',
    outDuration: 0.6,
    outEasing: 'easeIn',
    intensity: 85,
  },
];

export function normalizeTransitionTypeAndDirection(
  type: LayerTransitionType,
  direction?: TransitionDirection,
): { canonicalType: LayerTransitionType; direction: TransitionDirection } {
  switch (type) {
    case 'slideLeft':
      return { canonicalType: 'slide', direction: direction ?? 'left' };
    case 'slideRight':
      return { canonicalType: 'slide', direction: direction ?? 'right' };
    case 'slideUp':
      return { canonicalType: 'slide', direction: direction ?? 'up' };
    case 'slideDown':
      return { canonicalType: 'slide', direction: direction ?? 'down' };
    case 'wipeHorizontal':
      return { canonicalType: 'wipe', direction: direction ?? 'left' };
    case 'wipeVertical':
      return { canonicalType: 'wipe', direction: direction ?? 'up' };
    case 'zoom':
      return { canonicalType: 'zoomIn', direction: direction ?? 'in' };
    default: {
      const preset = TRANSITION_PRESETS.find((p) => p.id === type);
      return {
        canonicalType: type,
        direction: direction ?? preset?.defaultDirection ?? 'left',
      };
    }
  }
}

export function getTransitionPresetMeta(type: LayerTransitionType): TransitionPreset {
  const { canonicalType } = normalizeTransitionTypeAndDirection(type);
  return TRANSITION_PRESETS.find((p) => p.id === canonicalType) ?? TRANSITION_PRESETS[0];
}

export function filterTransitionsByCategory(
  category: TransitionCategoryId,
  query = '',
): TransitionPreset[] {
  const q = query.trim().toLowerCase();
  return TRANSITION_PRESETS.filter((p) => {
    if (!p.categories.includes(category)) return false;
    if (!q) return true;
    return p.label.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.id.toLowerCase().includes(q);
  });
}

export function directionToShaderCode(direction: TransitionDirection): number {
  switch (direction) {
    case 'left':
      return 0;
    case 'right':
      return 1;
    case 'up':
      return 2;
    case 'down':
      return 3;
    case 'in':
      return 0;
    case 'out':
      return 1;
    case 'cw':
      return 0;
    case 'ccw':
      return 1;
    default:
      return 0;
  }
}

export function transitionTypeToShaderCode(type: LayerTransitionType): number {
  const { canonicalType } = normalizeTransitionTypeAndDirection(type);
  switch (canonicalType) {
    case 'none':
      return 0;
    case 'fade':
    case 'crossDissolve':
      return 1;
    case 'slide':
      return 2;
    case 'push':
      return 3;
    case 'wipe':
      return 4;
    case 'reveal':
      return 5;
    case 'split':
      return 6;
    case 'wipeRadial':
      return 7;
    case 'zoomIn':
      return 8;
    case 'zoomOut':
      return 9;
    case 'spin':
      return 10;
    case 'blur':
      return 11;
    case 'flash':
      return 12;
    case 'lightLeak':
      return 13;
    case 'iris':
      return 14;
    case 'glitch':
      return 15;
    case 'dissolve':
      return 16;
    default:
      return 0;
  }
}

export interface EvaluatedTransition {
  active: boolean;
  phase: 'in' | 'out' | 'none';
  type: LayerTransitionType;
  /** 0 = completely hidden/transitioned out, 1 = completely visible */
  progress: number;
  /** Transform offsets for renderer & export */
  offsetX: number;
  offsetY: number;
  scaleMultiplier: number;
  rotationDeg: number;
  opacityMultiplier: number;
  /** Extra optical/stylized effects driven smoothly by transition */
  blurAmount: number;
  flashBoost: number;
  lightLeakAmount: number;
  directionCode: number;
  intensity: number;
  /** Numeric code for WebGL fragment shader */
  shaderCode: number;
}

export function evaluateLayerTransition(
  layer: Layer,
  currentTime: number,
): EvaluatedTransition {
  const cfg = layer.transition ?? DEFAULT_LAYER_TRANSITION;
  const inPoint = layer.inPoint;
  const outPoint = layer.outPoint;
  const clipSpan = Math.max(0.1, outPoint - inPoint);

  const inDur = Math.max(0.05, Math.min(cfg.inDuration, clipSpan / 2));
  const outDur = Math.max(0.05, Math.min(cfg.outDuration, clipSpan / 2));

  // 1. Entrance Transition (In)
  if (cfg.inType !== 'none' && currentTime >= inPoint && currentTime < inPoint + inDur) {
    const rawT = (currentTime - inPoint) / inDur;
    const progress = Math.max(0, Math.min(1, applyEasing(cfg.inEasing, rawT)));
    return buildTransitionState(
      'in',
      cfg.inType,
      progress,
      cfg.inDirection,
      cfg.inIntensity ?? 75,
    );
  }

  // 2. Exit Transition (Out)
  if (cfg.outType !== 'none' && currentTime > outPoint - outDur && currentTime <= outPoint) {
    const rawT = (outPoint - currentTime) / outDur;
    const progress = Math.max(0, Math.min(1, applyEasing(cfg.outEasing, rawT)));
    return buildTransitionState(
      'out',
      cfg.outType,
      progress,
      cfg.outDirection,
      cfg.outIntensity ?? 75,
    );
  }

  return {
    active: false,
    phase: 'none',
    type: 'none',
    progress: 1,
    offsetX: 0,
    offsetY: 0,
    scaleMultiplier: 1,
    rotationDeg: 0,
    opacityMultiplier: 1,
    blurAmount: 0,
    flashBoost: 0,
    lightLeakAmount: 0,
    directionCode: 0,
    intensity: 0.75,
    shaderCode: 0,
  };
}

function directionOffsetSign(
  direction: TransitionDirection,
  phase: 'in' | 'out',
): { dx: number; dy: number } {
  const factor = phase === 'in' ? 1 : -1;
  switch (direction) {
    case 'left':
      return { dx: 1 * factor, dy: 0 };
    case 'right':
      return { dx: -1 * factor, dy: 0 };
    case 'up':
      return { dx: 0, dy: -1 * factor };
    case 'down':
      return { dx: 0, dy: 1 * factor };
    default:
      return { dx: 1 * factor, dy: 0 };
  }
}

function buildTransitionState(
  phase: 'in' | 'out',
  rawType: LayerTransitionType,
  progress: number,
  rawDirection?: TransitionDirection,
  rawIntensity = 75,
): EvaluatedTransition {
  const { canonicalType, direction } = normalizeTransitionTypeAndDirection(rawType, rawDirection);
  const intensity = Math.max(0.1, Math.min(1.5, rawIntensity / 100));
  const rem = 1 - progress;

  let offsetX = 0;
  let offsetY = 0;
  let scaleMultiplier = 1;
  let rotationDeg = 0;
  let opacityMultiplier = 1;
  let blurAmount = 0;
  let flashBoost = 0;
  let lightLeakAmount = 0;

  switch (canonicalType) {
    case 'fade':
    case 'crossDissolve':
      opacityMultiplier = progress;
      break;
    case 'slide': {
      const { dx, dy } = directionOffsetSign(direction, phase);
      offsetX = rem * 4.2 * intensity * dx;
      offsetY = rem * 2.6 * intensity * dy;
      opacityMultiplier = Math.min(1, 0.25 + progress * 1.15);
      break;
    }
    case 'push': {
      const { dx, dy } = directionOffsetSign(direction, phase);
      offsetX = rem * 5.8 * intensity * dx;
      offsetY = rem * 3.6 * intensity * dy;
      scaleMultiplier = 1 + rem * 0.08 * intensity;
      blurAmount = rem * 6.5 * intensity;
      opacityMultiplier = Math.min(1, 0.35 + progress * 1.1);
      break;
    }
    case 'zoomIn': {
      const dirSign = direction === 'out' ? -1 : 1;
      scaleMultiplier =
        dirSign > 0
          ? Math.max(0.15, 1 - rem * 0.72 * intensity)
          : 1 + rem * 0.85 * intensity;
      blurAmount = rem * 5.0 * intensity;
      opacityMultiplier = Math.min(1, progress * 1.25);
      break;
    }
    case 'zoomOut': {
      const dirSign = direction === 'in' ? -1 : 1;
      scaleMultiplier =
        dirSign > 0
          ? 1 + rem * 0.85 * intensity
          : Math.max(0.15, 1 - rem * 0.72 * intensity);
      blurAmount = rem * 5.0 * intensity;
      opacityMultiplier = Math.min(1, progress * 1.25);
      break;
    }
    case 'spin': {
      const spinSign = direction === 'ccw' ? -1 : 1;
      const phaseSign = phase === 'in' ? -1 : 1;
      rotationDeg = rem * 180 * intensity * spinSign * phaseSign;
      scaleMultiplier = Math.max(0.2, 1 - rem * 0.55 * intensity);
      blurAmount = rem * 4.0 * intensity;
      opacityMultiplier = Math.min(1, 0.15 + progress * 1.15);
      break;
    }
    case 'blur': {
      blurAmount = rem * 22 * intensity;
      scaleMultiplier = 1 + rem * 0.08 * intensity;
      opacityMultiplier = progress;
      break;
    }
    case 'flash': {
      // Peaks brightly near cut boundary then settles
      flashBoost = Math.sin((1 - rem) * Math.PI * 0.5) < 0.99 ? Math.pow(rem, 0.7) * 1.35 * intensity : 0;
      opacityMultiplier = Math.min(1, 0.25 + progress * 1.1);
      break;
    }
    case 'lightLeak': {
      lightLeakAmount = Math.sin(rem * Math.PI) * 1.2 * intensity + rem * 0.45 * intensity;
      opacityMultiplier = Math.min(1, 0.2 + progress * 1.1);
      break;
    }
    case 'glitch': {
      const jitter = Math.sin(progress * 52) * rem * 0.35 * intensity;
      offsetX = direction === 'right' ? -jitter : jitter;
      opacityMultiplier = progress < 0.2 ? (Math.sin(progress * 44) > 0 ? 0.92 : 0.25) : Math.min(1, 0.4 + progress * 0.8);
      break;
    }
    case 'wipe':
    case 'reveal':
    case 'split':
    case 'wipeRadial':
    case 'iris':
    case 'dissolve':
      // Opacity multiplier stays near 1 so mesh stays active and fragment shader performs crisp wipe/reveal/split/iris/dissolve.
      opacityMultiplier = 1;
      break;
    default:
      opacityMultiplier = progress;
      break;
  }

  return {
    active: true,
    phase,
    type: rawType,
    progress,
    offsetX,
    offsetY,
    scaleMultiplier,
    rotationDeg,
    opacityMultiplier,
    blurAmount,
    flashBoost,
    lightLeakAmount,
    directionCode: directionToShaderCode(direction),
    intensity,
    shaderCode: transitionTypeToShaderCode(canonicalType),
  };
}

export function applyBetweenClipsTransition(
  layers: readonly Layer[],
  leftLayerId: string,
  rightLayerId: string,
  options: {
    type: LayerTransitionType;
    duration?: number;
    direction?: TransitionDirection;
    easing?: EasingType;
    intensity?: number;
  },
): { layers: Layer[]; updated: boolean } {
  const left = layers.find((l) => l.id === leftLayerId);
  const right = layers.find((l) => l.id === rightLayerId);
  if (!left || !right || left.type === 'audio' || right.type === 'audio') {
    return { layers: [...layers], updated: false };
  }

  const dur = Math.max(0.15, Math.min(2.5, options.duration ?? 0.6));
  const easing = options.easing ?? 'easeInOut';
  const intensity = options.intensity ?? 80;
  const { canonicalType, direction } = normalizeTransitionTypeAndDirection(
    options.type,
    options.direction,
  );

  // If clips are touching cleanly without overlap, expand boundary gently by half duration so cross-fade blends smoothly
  const gap = right.inPoint - left.outPoint;
  let nextLeftOut = left.outPoint;
  let nextRightIn = right.inPoint;
  if (Math.abs(gap) <= 0.15) {
    const mid = (left.outPoint + right.inPoint) / 2;
    const half = Math.min(dur * 0.4, (left.outPoint - left.inPoint) * 0.35, (right.outPoint - right.inPoint) * 0.35);
    nextLeftOut = Number((mid + half).toFixed(3));
    nextRightIn = Number(Math.max(0, mid - half).toFixed(3));
  }

  const oppositeDir: TransitionDirection =
    direction === 'left'
      ? 'right'
      : direction === 'right'
        ? 'left'
        : direction === 'up'
          ? 'down'
          : direction === 'down'
            ? 'up'
            : direction === 'cw'
              ? 'ccw'
              : direction === 'ccw'
                ? 'cw'
                : direction === 'in'
                  ? 'out'
                  : 'in';

  const nextLayers = layers.map((l) => {
    if (l.id === leftLayerId) {
      return {
        ...l,
        outPoint: Math.max(l.inPoint + 0.2, nextLeftOut),
        transition: {
          ...DEFAULT_LAYER_TRANSITION,
          ...(l.transition ?? {}),
          outType: canonicalType,
          outDuration: dur,
          outEasing: easing,
          outDirection: oppositeDir,
          outIntensity: intensity,
        },
      };
    }
    if (l.id === rightLayerId) {
      return {
        ...l,
        inPoint: Math.min(l.outPoint - 0.2, nextRightIn),
        transition: {
          ...DEFAULT_LAYER_TRANSITION,
          ...(l.transition ?? {}),
          inType: canonicalType,
          inDuration: dur,
          inEasing: easing,
          inDirection: direction,
          inIntensity: intensity,
        },
      };
    }
    return l;
  });

  return { layers: nextLayers, updated: true };
}

export function applyCombinedBundleToLayer(
  layer: Layer,
  bundle: CombinedTransitionBundle,
  overrides?: Partial<{ durationScale: number; intensity: number }>,
): Layer {
  const durScale = overrides?.durationScale ?? 1;
  const intensity = overrides?.intensity ?? bundle.intensity;
  return {
    ...layer,
    transition: {
      ...DEFAULT_LAYER_TRANSITION,
      ...(layer.transition ?? {}),
      inType: bundle.inType,
      inDirection: bundle.inDirection,
      inDuration: Number(Math.max(0.1, Math.min(2.5, bundle.inDuration * durScale)).toFixed(2)),
      inEasing: bundle.inEasing,
      inIntensity: intensity,
      outType: bundle.outType,
      outDirection: bundle.outDirection,
      outDuration: Number(Math.max(0.1, Math.min(2.5, bundle.outDuration * durScale)).toFixed(2)),
      outEasing: bundle.outEasing,
      outIntensity: intensity,
    },
  };
}

export const TRANSITION_DND_MIME = 'application/x-designocreate-transition';

export interface TransitionDropPayload {
  type: LayerTransitionType;
  mode: 'in' | 'out' | 'between' | 'combined';
  duration: number;
  direction?: TransitionDirection;
  easing?: EasingType;
  intensity?: number;
  outType?: LayerTransitionType;
  outDirection?: TransitionDirection;
  outDuration?: number;
  outEasing?: EasingType;
}

// Fallback module-level store for browsers/tests where DataTransfer.getData is restricted during dragover
let activeDragTransitionPayload: TransitionDropPayload | null = null;

export function setActiveTransitionDragPayload(payload: TransitionDropPayload | null): void {
  activeDragTransitionPayload = payload;
}

export function getActiveTransitionDragPayload(): TransitionDropPayload | null {
  return activeDragTransitionPayload;
}
