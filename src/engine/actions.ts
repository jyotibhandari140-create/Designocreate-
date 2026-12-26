import { clamp, roundTo, upsertKeyframe } from './animation';
import type {
  CameraRig,
  EasingType,
  EffectAnimatableProperty,
  Keyframe,
  Layer,
  LayerAnimatableProperty,
  LayerEffects,
  LightingConfig,
  LightingPreset,
  ProjectBackground,
} from './types';

export type ActionCategory = 'entrance' | 'emphasis' | 'exit';

export interface AnimationActionDef {
  id: string;
  label: string;
  category: ActionCategory;
  description: string;
}

export const ANIMATION_ACTIONS: readonly AnimationActionDef[] = [
  // Entrances
  { id: 'fadeIn', label: 'Fade In', category: 'entrance', description: 'Smooth opacity reveal' },
  { id: 'popIn', label: 'Pop In', category: 'entrance', description: 'Elastic scale bounce' },
  { id: 'slideLeft', label: 'Slide Left', category: 'entrance', description: 'Enter from left edge' },
  { id: 'slideRight', label: 'Slide Right', category: 'entrance', description: 'Enter from right edge' },
  { id: 'slideUp', label: 'Slide Up', category: 'entrance', description: 'Rise into frame' },
  { id: 'slideDown', label: 'Slide Down', category: 'entrance', description: 'Drop into frame' },
  { id: 'zoomIn', label: 'Zoom In', category: 'entrance', description: 'Push forward from depth' },
  { id: 'spinIn', label: 'Spin In', category: 'entrance', description: 'Rotate smoothly into place' },
  { id: 'blurReveal', label: 'Blur Reveal', category: 'entrance', description: 'Pull focus from blur' },
  // Emphasis / Loops
  { id: 'pulse', label: 'Pulse', category: 'emphasis', description: 'Rhythmic scale beat' },
  { id: 'float', label: 'Float', category: 'emphasis', description: 'Gentle vertical hover' },
  { id: 'swing', label: 'Swing', category: 'emphasis', description: 'Pendulum rotation sway' },
  { id: 'shake', label: 'Shake', category: 'emphasis', description: 'Energetic horizontal jolt' },
  { id: 'spin360', label: 'Spin 360°', category: 'emphasis', description: 'Complete full turn' },
  { id: 'glowPulse', label: 'Glow Pulse', category: 'emphasis', description: 'Radiant halo wave' },
  { id: 'breathe', label: 'Breathe', category: 'emphasis', description: 'Calm scale + glow' },
  // Exits
  { id: 'fadeOut', label: 'Fade Out', category: 'exit', description: 'Smooth fade away' },
  { id: 'popOut', label: 'Pop Out', category: 'exit', description: 'Quick shrink exit' },
  { id: 'slideAwayRight', label: 'Slide Out →', category: 'exit', description: 'Sweep out to right' },
  { id: 'slideAwayDown', label: 'Drop Out ↓', category: 'exit', description: 'Fall out of frame' },
  { id: 'zoomOut', label: 'Zoom Out', category: 'exit', description: 'Recede into distance' },
  { id: 'spinOut', label: 'Spin Out', category: 'exit', description: 'Twist and vanish' },
  { id: 'blurExit', label: 'Blur Exit', category: 'exit', description: 'Soft focus dissolve' },
] as const;

export interface ApplyActionOptions {
  actionId: string;
  startTime: number;
  duration: number;
  projectDuration: number;
  intensity: number; // 0.25..2.0
  easing: EasingType;
  motionBlur?: boolean;
}

/**
 * Generates real, editable keyframes on the layer for the chosen animation action.
 * Never destroys unrelated properties and respects project duration bounds.
 */
export function applyAnimationActionToLayer(
  layer: Layer,
  options: ApplyActionOptions,
): Layer {
  const { actionId, projectDuration } = options;
  const dur = clamp(options.duration, 0.2, 6);
  const k = clamp(options.intensity, 0.25, 2.5);
  const t0 = clamp(options.startTime, 0, Math.max(0, projectDuration - 0.1));
  const t1 = clamp(t0 + dur, t0 + 0.1, projectDuration);
  const mid = t0 + (t1 - t0) * 0.5;
  const q1 = t0 + (t1 - t0) * 0.25;
  const q3 = t0 + (t1 - t0) * 0.75;
  const easing = options.easing;

  const base = layer.transform;
  const nextKf: Partial<Record<LayerAnimatableProperty, Keyframe[]>> = { ...layer.keyframes };
  const nextFxKf: Partial<Record<EffectAnimatableProperty, Keyframe[]>> = {
    ...(layer.effectKeyframes ?? {}),
  };

  const setTrack = (prop: LayerAnimatableProperty, points: [number, number, EasingType?][]) => {
    let track = nextKf[prop] ? [...nextKf[prop]!] : [];
    for (const [time, val, ease] of points) {
      track = upsertKeyframe(track, time, roundTo(val, 2), ease ?? easing, projectDuration);
    }
    nextKf[prop] = track;
  };

  const setFxTrack = (prop: EffectAnimatableProperty, points: [number, number, EasingType?][]) => {
    let track = nextFxKf[prop] ? [...nextFxKf[prop]!] : [];
    for (const [time, val, ease] of points) {
      track = upsertKeyframe(track, time, roundTo(val, 2), ease ?? easing, projectDuration);
    }
    nextFxKf[prop] = track;
  };

  switch (actionId) {
    case 'fadeIn':
      setTrack('opacity', [
        [t0, 0],
        [t1, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'popIn':
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.35, base.opacity > 5 ? base.opacity : 100],
      ]);
      setTrack('scale', [
        [t0, Math.max(10, base.scale * 0.2)],
        [t0 + (t1 - t0) * 0.7, Math.min(400, base.scale * (1 + 0.14 * k)), 'easeOut'],
        [t1, base.scale, 'easeInOut'],
      ]);
      break;
    case 'slideLeft':
      setTrack('x', [
        [t0, base.x - 4.5 * k],
        [t1, base.x],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.45, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'slideRight':
      setTrack('x', [
        [t0, base.x + 4.5 * k],
        [t1, base.x],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.45, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'slideUp':
      setTrack('y', [
        [t0, base.y - 3.0 * k],
        [t1, base.y],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.45, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'slideDown':
      setTrack('y', [
        [t0, base.y + 3.0 * k],
        [t1, base.y],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.45, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'zoomIn':
      setTrack('scale', [
        [t0, Math.max(12, base.scale * Math.max(0.15, 0.55 / k))],
        [t1, base.scale],
      ]);
      setTrack('z', [
        [t0, Math.max(-7, base.z - 2.6 * k)],
        [t1, base.z],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.5, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'spinIn':
      setTrack('rotation', [
        [t0, base.rotation - 180 * k],
        [t1, base.rotation],
      ]);
      setTrack('scale', [
        [t0, Math.max(15, base.scale * 0.4)],
        [t1, base.scale],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t0 + (t1 - t0) * 0.45, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'blurReveal':
      setFxTrack('blur', [
        [t0, Math.min(24, 14 * k)],
        [t1, 0],
      ]);
      setTrack('opacity', [
        [t0, 0],
        [t1, base.opacity > 5 ? base.opacity : 100],
      ]);
      break;
    case 'pulse':
      setTrack('scale', [
        [t0, base.scale],
        [mid, Math.min(400, base.scale * (1 + 0.16 * k))],
        [t1, base.scale],
      ]);
      break;
    case 'float':
      setTrack('y', [
        [t0, base.y],
        [q1, base.y + 0.45 * k],
        [q3, base.y - 0.45 * k],
        [t1, base.y],
      ]);
      break;
    case 'swing':
      setTrack('rotation', [
        [t0, base.rotation],
        [q1, base.rotation + 14 * k],
        [q3, base.rotation - 14 * k],
        [t1, base.rotation],
      ]);
      break;
    case 'shake': {
      const steps = 6;
      const pts: [number, number][] = [];
      for (let i = 0; i <= steps; i++) {
        const tm = t0 + ((t1 - t0) * i) / steps;
        const offset = i === 0 || i === steps ? 0 : (i % 2 === 0 ? -1 : 1) * 0.35 * k;
        pts.push([tm, base.x + offset]);
      }
      setTrack('x', pts);
      break;
    }
    case 'spin360':
      setTrack('rotation', [
        [t0, base.rotation],
        [t1, base.rotation + 360],
      ]);
      break;
    case 'glowPulse':
      setFxTrack('glow', [
        [t0, 0],
        [mid, Math.min(100, 65 * k)],
        [t1, 0],
      ]);
      break;
    case 'breathe':
      setTrack('scale', [
        [t0, base.scale],
        [mid, Math.min(400, base.scale * (1 + 0.08 * k))],
        [t1, base.scale],
      ]);
      setFxTrack('glow', [
        [t0, 10],
        [mid, Math.min(100, 40 * k)],
        [t1, 10],
      ]);
      break;
    case 'fadeOut':
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'popOut':
      setTrack('scale', [
        [t0, base.scale],
        [t0 + (t1 - t0) * 0.3, Math.min(400, base.scale * (1 + 0.1 * k))],
        [t1, Math.max(5, base.scale * 0.15)],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'slideAwayRight':
      setTrack('x', [
        [t0, base.x],
        [t1, base.x + 5.0 * k],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'slideAwayDown':
      setTrack('y', [
        [t0, base.y],
        [t1, base.y - 3.6 * k],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'zoomOut':
      setTrack('scale', [
        [t0, base.scale],
        [t1, Math.max(10, base.scale * 0.45)],
      ]);
      setTrack('z', [
        [t0, base.z],
        [t1, Math.max(-7, base.z - 3.0 * k)],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'spinOut':
      setTrack('rotation', [
        [t0, base.rotation],
        [t1, base.rotation + 180 * k],
      ]);
      setTrack('scale', [
        [t0, base.scale],
        [t1, 12],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
    case 'blurExit':
      setFxTrack('blur', [
        [t0, 0],
        [t1, Math.min(24, 16 * k)],
      ]);
      setTrack('opacity', [
        [t0, base.opacity],
        [t1, 0],
      ]);
      break;
  }

  const MOTION_ACTION_IDS = new Set([
    'slideLeft',
    'slideRight',
    'slideUp',
    'slideDown',
    'zoomIn',
    'spinIn',
    'popIn',
    'shake',
    'spin360',
    'swing',
    'popOut',
    'slideAwayRight',
    'slideAwayDown',
    'zoomOut',
    'spinOut',
  ]);

  if (options.motionBlur && MOTION_ACTION_IDS.has(actionId)) {
    const blurPeak = Math.min(85, Math.round(42 * k));
    setFxTrack('motionBlur', [
      [t0, 0],
      [mid, blurPeak, 'easeInOut'],
      [t1, 0, 'easeOut'],
    ]);
  }

  return {
    ...layer,
    keyframes: nextKf,
    effectKeyframes: Object.keys(nextFxKf).length > 0 ? nextFxKf : layer.effectKeyframes,
  };
}

/**
 * Reverses all keyframe timings across a layer's [inPoint, outPoint] span.
 */
export function reverseLayerKeyframes(layer: Layer): Layer {
  const minT = layer.inPoint;
  const maxT = layer.outPoint;
  const reverseTrack = (track: Keyframe[] | undefined) => {
    if (!track || track.length === 0) return track;
    return track
      .map((kf) => ({ ...kf, time: roundTo(clamp(minT + (maxT - kf.time), 0, Math.max(maxT, 0.1)), 3) }))
      .sort((a, b) => a.time - b.time);
  };

  const nextKf: Layer['keyframes'] = {};
  for (const key of Object.keys(layer.keyframes) as LayerAnimatableProperty[]) {
    nextKf[key] = reverseTrack(layer.keyframes[key]);
  }
  const nextFxKf: NonNullable<Layer['effectKeyframes']> = {};
  if (layer.effectKeyframes) {
    for (const key of Object.keys(layer.effectKeyframes) as EffectAnimatableProperty[]) {
      nextFxKf[key] = reverseTrack(layer.effectKeyframes[key]);
    }
  }
  return {
    ...layer,
    keyframes: nextKf,
    ...(layer.effectKeyframes ? { effectKeyframes: nextFxKf } : {}),
  };
}

export const EFFECT_PRESETS: readonly {
  id: string;
  label: string;
  effects: Partial<LayerEffects>;
}[] = [
  {
    id: 'clean',
    label: 'Reset',
    effects: {
      blur: 0,
      brightness: 100,
      contrast: 100,
      saturate: 100,
      hueRotate: 0,
      grayscale: 0,
      sepia: 0,
      invert: 0,
      glow: 0,
      vignette: 0,
    },
  },
  {
    id: 'cinematic',
    label: 'Cinema',
    effects: { contrast: 122, saturate: 112, brightness: 96, vignette: 35, glow: 0 },
  },
  {
    id: 'vivid',
    label: 'Vivid',
    effects: { brightness: 108, contrast: 118, saturate: 145, glow: 12 },
  },
  {
    id: 'neonGlow',
    label: 'Neon Glow',
    effects: { brightness: 110, contrast: 115, saturate: 135, glow: 58, glowColor: '#23E2B8' },
  },
  {
    id: 'amberDream',
    label: 'Golden',
    effects: { brightness: 108, contrast: 106, sepia: 32, saturate: 125, glow: 28, glowColor: '#F59E22' },
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    effects: { grayscale: 100, contrast: 138, brightness: 94, vignette: 48 },
  },
  {
    id: 'dreamBlur',
    label: 'Soft Blur',
    effects: { blur: 6, brightness: 108, saturate: 115, glow: 22 },
  },
  {
    id: 'retro',
    label: 'Vintage',
    effects: { sepia: 55, contrast: 92, brightness: 104, saturate: 82, vignette: 38 },
  },
] as const;

export const LIGHTING_PRESETS: readonly {
  id: LightingPreset;
  label: string;
  config: Partial<LightingConfig>;
}[] = [
  {
    id: 'studio',
    label: 'Studio',
    config: {
      enabled: true,
      exposure: 1.0,
      ambientColor: '#D9ECFF',
      ambientIntensity: 1.0,
      keyColor: '#FFF1DC',
      keyIntensity: 0.0,
      keyAngleX: 25,
      keyAngleY: 35,
      rimColor: '#23E2B8',
      rimIntensity: 0.0,
      rimAngle: -135,
      spotlightEnabled: false,
      spotlightIntensity: 0.85,
    },
  },
  {
    id: 'dramatic',
    label: 'Dramatic',
    config: {
      enabled: true,
      exposure: 1.06,
      ambientColor: '#6E88B5',
      ambientIntensity: 0.58,
      keyColor: '#FFE5BD',
      keyIntensity: 0.85,
      keyAngleX: 48,
      keyAngleY: 28,
      rimColor: '#38BDF8',
      rimIntensity: 0.65,
      rimAngle: -140,
      spotlightEnabled: true,
      spotlightColor: '#FFF5E0',
      spotlightIntensity: 0.9,
      spotlightX: -1.5,
      spotlightY: 2.0,
      spotlightRadius: 6.5,
    },
  },
  {
    id: 'warmSunset',
    label: 'Sunset',
    config: {
      enabled: true,
      exposure: 1.05,
      ambientColor: '#FDBA74',
      ambientIntensity: 0.72,
      keyColor: '#FF8C42',
      keyIntensity: 0.78,
      keyAngleX: -52,
      keyAngleY: 16,
      rimColor: '#F472B6',
      rimIntensity: 0.45,
      rimAngle: 120,
      spotlightEnabled: true,
      spotlightColor: '#FFE0B2',
      spotlightIntensity: 0.55,
      spotlightX: 2.5,
      spotlightY: 1.5,
      spotlightRadius: 9.0,
    },
  },
  {
    id: 'coolNeon',
    label: 'Neon',
    config: {
      enabled: true,
      exposure: 1.08,
      ambientColor: '#7DD3FC',
      ambientIntensity: 0.62,
      keyColor: '#23E2B8',
      keyIntensity: 0.72,
      keyAngleX: -40,
      keyAngleY: 32,
      rimColor: '#A78BFA',
      rimIntensity: 0.85,
      rimAngle: 145,
      spotlightEnabled: true,
      spotlightColor: '#23E2B8',
      spotlightIntensity: 0.65,
      spotlightX: 0,
      spotlightY: 0,
      spotlightRadius: 8.5,
    },
  },
  {
    id: 'highKey',
    label: 'High Key',
    config: {
      enabled: true,
      exposure: 1.24,
      ambientColor: '#FFFFFF',
      ambientIntensity: 1.15,
      keyColor: '#FFFFFF',
      keyIntensity: 0.35,
      keyAngleX: 15,
      keyAngleY: 45,
      rimColor: '#E0F2FE',
      rimIntensity: 0.25,
      rimAngle: -90,
      spotlightEnabled: false,
    },
  },
  {
    id: 'noir',
    label: 'Noir',
    config: {
      enabled: true,
      exposure: 0.94,
      ambientColor: '#64748B',
      ambientIntensity: 0.38,
      keyColor: '#E2E8F0',
      keyIntensity: 0.95,
      keyAngleX: 60,
      keyAngleY: 30,
      rimColor: '#94A3B8',
      rimIntensity: 0.55,
      rimAngle: -165,
      spotlightEnabled: true,
      spotlightColor: '#FFFFFF',
      spotlightIntensity: 1.25,
      spotlightX: 0,
      spotlightY: 0.5,
      spotlightRadius: 5.5,
    },
  },
] as const;

export const CAMERA_MOTION_PRESETS: readonly {
  id: string;
  label: string;
  apply: (camera: CameraRig, duration: number) => CameraRig;
}[] = [
  {
    id: 'pushIn',
    label: 'Push In',
    apply: (cam, dur) => ({
      ...cam,
      keyframes: {
        ...cam.keyframes,
        z: upsertKeyframe(upsertKeyframe([], 0, 12.6, 'easeInOut', dur), dur, 8.2, 'easeInOut', dur),
      },
    }),
  },
  {
    id: 'pullBack',
    label: 'Pull Back',
    apply: (cam, dur) => ({
      ...cam,
      keyframes: {
        ...cam.keyframes,
        z: upsertKeyframe(upsertKeyframe([], 0, 7.8, 'easeInOut', dur), dur, 13.4, 'easeInOut', dur),
      },
    }),
  },
  {
    id: 'orbit',
    label: 'Hero Orbit',
    apply: (cam, dur) => ({
      ...cam,
      keyframes: {
        ...cam.keyframes,
        x: upsertKeyframe(upsertKeyframe([], 0, -2.6, 'easeInOut', dur), dur, 2.6, 'easeInOut', dur),
        y: upsertKeyframe(upsertKeyframe([], 0, 0.8, 'easeInOut', dur), dur, -0.4, 'easeInOut', dur),
        z: upsertKeyframe(upsertKeyframe([], 0, 11.4, 'easeInOut', dur), dur * 0.5, 9.8, 'easeInOut', dur),
      },
    }),
  },
  {
    id: 'panLeftRight',
    label: 'Parallax Pan',
    apply: (cam, dur) => ({
      ...cam,
      keyframes: {
        ...cam.keyframes,
        x: upsertKeyframe(upsertKeyframe([], 0, -3.2, 'easeInOut', dur), dur, 3.2, 'easeInOut', dur),
        targetX: upsertKeyframe(upsertKeyframe([], 0, -0.8, 'easeInOut', dur), dur, 0.8, 'easeInOut', dur),
      },
    }),
  },
  {
    id: 'dutchTilt',
    label: 'Dutch Tilt',
    apply: (cam, dur) => ({
      ...cam,
      keyframes: {
        ...cam.keyframes,
        roll: upsertKeyframe(upsertKeyframe([], 0, -7, 'easeInOut', dur), dur, 7, 'easeInOut', dur),
        fov: upsertKeyframe(upsertKeyframe([], 0, 42, 'easeInOut', dur), dur * 0.5, 52, 'easeInOut', dur),
      },
    }),
  },
  {
    id: 'handheld',
    label: 'Handheld',
    apply: (cam) => ({
      ...cam,
      shake: 32,
      keyframes: { ...cam.keyframes },
    }),
  },
] as const;

export const BACKGROUND_PRESETS: readonly {
  id: string;
  label: string;
  bg: ProjectBackground;
}[] = [
  {
    id: 'midnightTeal',
    label: 'Midnight Teal',
    bg: { type: 'gradient', colorA: '#071126', colorB: '#102F3B', colorC: '', angle: 135, vignette: 20 },
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    bg: { type: 'solid', colorA: '#0A0F1A', colorB: '#0A0F1A', colorC: '', angle: 135, vignette: 0 },
  },
  {
    id: 'sunsetAmber',
    label: 'Sunset Amber',
    bg: { type: 'gradient', colorA: '#1E142D', colorB: '#7C2D12', colorC: '#F59E22', angle: 150, vignette: 18 },
  },
  {
    id: 'royalIndigo',
    label: 'Royal Indigo',
    bg: { type: 'radial', colorA: '#2D3A8C', colorB: '#0B1026', colorC: '', angle: 135, vignette: 25 },
  },
  {
    id: 'emeraldStudio',
    label: 'Emerald',
    bg: { type: 'radial', colorA: '#136B6F', colorB: '#07151F', colorC: '', angle: 135, vignette: 22 },
  },
  {
    id: 'crimsonStage',
    label: 'Crimson',
    bg: { type: 'gradient', colorA: '#140914', colorB: '#5B122C', colorC: '', angle: 135, vignette: 30 },
  },
  {
    id: 'pureWhite',
    label: 'Clean White',
    bg: { type: 'solid', colorA: '#F8FAFC', colorB: '#F8FAFC', colorC: '', angle: 0, vignette: 0 },
  },
  {
    id: 'softPaper',
    label: 'Soft Paper',
    bg: { type: 'radial', colorA: '#FFFFFF', colorB: '#DBE5F3', colorC: '', angle: 0, vignette: 8 },
  },
] as const;
