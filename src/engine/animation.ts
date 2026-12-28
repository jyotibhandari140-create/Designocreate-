import { applyEasing } from './easing';
import { samplePathPointAndTangent } from './pathMath';
import {
  ASPECT_RATIO_PRESETS,
  type AspectRatio,
  type CameraAnimatableProperty,
  type CameraRig,
  type CameraState,
  type EasingType,
  type EffectAnimatableProperty,
  type EvaluatedLayerState,
  type Keyframe,
  type Layer,
  type LayerAnimatableProperty,
  type LayerEffects,
  type LayerTransform,
  type LightingAnimatableProperty,
  type LightingConfig,
  type Project,
  type ProjectBackground,
  type StageDimensions,
} from './types';

import { DEFAULT_COLOR_WHEEL, hasActiveColorGrading, clampColorWheel } from './colorGrading';

export const DEFAULT_LAYER_EFFECTS: LayerEffects = {
  blur: 0,
  motionBlur: 0,
  motionBlurAngle: 0,
  brightness: 100,
  contrast: 100,
  exposure: 0,
  saturate: 100,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  hueRotate: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
  glow: 0,
  glowColor: '#23E2B8',
  vignette: 0,
  filmGrain: 0,
  filmGrainSize: 1.5,
  chromaticAberration: 0,
  chromaticAngle: 0,
  distortion: 0,
  distortionType: 'wave',
  distortionScale: 8,
  shadowsWheel: { ...DEFAULT_COLOR_WHEEL },
  midtonesWheel: { ...DEFAULT_COLOR_WHEEL },
  highlightsWheel: { ...DEFAULT_COLOR_WHEEL },
};

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  enabled: true,
  preset: 'studio',
  exposure: 1.0,
  ambientColor: '#D9ECFF',
  ambientIntensity: 1.0,
  keyColor: '#FFF1DC',
  keyIntensity: 0.0,
  keyAngleX: 25,
  keyAngleY: 35,
  keyPosX: 4.5,
  keyPosY: 5.5,
  keyPosZ: 10,
  useKeyPosition: false,
  rimColor: '#23E2B8',
  rimIntensity: 0.0,
  rimAngle: -135,
  spotlightEnabled: false,
  spotlightColor: '#FFFFFF',
  spotlightIntensity: 0.85,
  spotlightX: 0,
  spotlightY: 1,
  spotlightZ: 8,
  spotlightRadius: 7.5,
  spotlightSoftness: 55,
  shadowEnabled: false,
  shadowIntensity: 48,
  shadowBlur: 35,
  shadowDistance: 45,
  shadowAngle: 135,
  shadowSize: 100,
  useCustomShadowAngle: true,
  shadowColor: '#050811',
  keyframes: {},
};

export const KEYFRAME_EPSILON = 0.02; // seconds tolerance for "on keyframe" checks

export function createId(prefix = 'id'): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36).slice(-4);
  return `${prefix}_${timePart}${randomPart}`;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundTo(value: number, decimals = 3): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function sortKeyframes(keyframes: readonly Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

export function evaluateTrack(
  keyframes: readonly Keyframe[] | undefined,
  time: number,
  fallbackValue: number,
): number {
  if (!keyframes || keyframes.length === 0) {
    return fallbackValue;
  }

  const sorted = sortKeyframes(keyframes);

  if (time <= sorted[0].time) {
    return sorted[0].value;
  }

  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return last.value;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (time >= start.time && time <= end.time) {
      const span = end.time - start.time;
      if (span <= 1e-6) {
        return end.value;
      }
      const rawT = (time - start.time) / span;
      const eased = applyEasing(start.easing, rawT, start.bezier);
      return start.value + (end.value - start.value) * eased;
    }
  }

  return fallbackValue;
}

export function findKeyframeAtTime(
  keyframes: readonly Keyframe[] | undefined,
  time: number,
  epsilon = KEYFRAME_EPSILON,
): Keyframe | null {
  if (!keyframes || keyframes.length === 0) return null;
  let best: Keyframe | null = null;
  let bestDist = Infinity;
  for (const kf of keyframes) {
    const dist = Math.abs(kf.time - time);
    if (dist <= epsilon && dist < bestDist) {
      best = kf;
      bestDist = dist;
    }
  }
  return best;
}

export function upsertKeyframe(
  keyframes: readonly Keyframe[] | undefined,
  time: number,
  value: number,
  easing: EasingType = 'easeInOut',
  duration = 60,
): Keyframe[] {
  const safeTime = roundTo(clamp(time, 0, Math.max(0.1, duration)), 3);
  const existing = keyframes ? [...keyframes] : [];
  const match = findKeyframeAtTime(existing, safeTime);

  if (match) {
    return sortKeyframes(
      existing.map((kf) =>
        kf.id === match.id
          ? { ...kf, value: roundTo(value, 3), easing: easing ?? kf.easing }
          : kf,
      ),
    );
  }

  existing.push({
    id: createId('kf'),
    time: safeTime,
    value: roundTo(value, 3),
    easing,
  });

  return sortKeyframes(existing);
}

export function removeKeyframe(
  keyframes: readonly Keyframe[] | undefined,
  keyframeId: string,
): Keyframe[] {
  if (!keyframes) return [];
  return keyframes.filter((kf) => kf.id !== keyframeId);
}

export function moveKeyframe(
  keyframes: readonly Keyframe[] | undefined,
  keyframeId: string,
  newTime: number,
  duration: number,
): Keyframe[] {
  if (!keyframes) return [];
  const safeTime = roundTo(clamp(newTime, 0, Math.max(0.1, duration)), 3);
  const updated = keyframes.map((kf) =>
    kf.id === keyframeId ? { ...kf, time: safeTime } : kf,
  );
  return sortKeyframes(updated);
}

export function updateKeyframeEasing(
  keyframes: readonly Keyframe[] | undefined,
  keyframeId: string,
  easing: EasingType,
  bezier?: [number, number, number, number],
): Keyframe[] {
  if (!keyframes) return [];
  return keyframes.map((kf) =>
    kf.id === keyframeId
      ? {
          ...kf,
          easing,
          bezier: easing === 'bezier' ? bezier ?? kf.bezier ?? [0.22, 1, 0.36, 1] : undefined,
        }
      : kf,
  );
}

export function updateKeyframeBezier(
  keyframes: readonly Keyframe[] | undefined,
  keyframeId: string,
  bezier: [number, number, number, number],
): Keyframe[] {
  if (!keyframes) return [];
  return keyframes.map((kf) =>
    kf.id === keyframeId
      ? {
          ...kf,
          easing: 'bezier' as const,
          bezier: [
            roundTo(clamp(bezier[0], 0, 1), 3),
            roundTo(clamp(bezier[1], -0.8, 1.8), 3),
            roundTo(clamp(bezier[2], 0, 1), 3),
            roundTo(clamp(bezier[3], -0.8, 1.8), 3),
          ],
        }
      : kf,
  );
}

export function updateKeyframePoint(
  keyframes: readonly Keyframe[] | undefined,
  keyframeId: string,
  newTime: number,
  newValue: number,
  duration: number,
): Keyframe[] {
  if (!keyframes) return [];
  const safeTime = roundTo(clamp(newTime, 0, Math.max(0.1, duration)), 3);
  const safeValue = roundTo(newValue, 3);
  return sortKeyframes(
    keyframes.map((kf) =>
      kf.id === keyframeId ? { ...kf, time: safeTime, value: safeValue } : kf,
    ),
  );
}

export function evaluateLayerEffects(layer: Layer, time: number): Required<LayerEffects> {
  const base = layer.effects ?? {};
  const kf = layer.effectKeyframes ?? {};
  return {
    blur: clamp(evaluateTrack(kf.blur, time, base.blur ?? DEFAULT_LAYER_EFFECTS.blur), 0, 24),
    motionBlur: clamp(
      evaluateTrack(kf.motionBlur, time, base.motionBlur ?? DEFAULT_LAYER_EFFECTS.motionBlur ?? 0),
      0,
      100,
    ),
    motionBlurAngle: clamp(
      evaluateTrack(
        kf.motionBlurAngle,
        time,
        base.motionBlurAngle ?? DEFAULT_LAYER_EFFECTS.motionBlurAngle ?? 0,
      ),
      -180,
      180,
    ),
    brightness: clamp(
      evaluateTrack(kf.brightness, time, base.brightness ?? DEFAULT_LAYER_EFFECTS.brightness),
      0,
      200,
    ),
    contrast: clamp(
      evaluateTrack(kf.contrast, time, base.contrast ?? DEFAULT_LAYER_EFFECTS.contrast),
      0,
      200,
    ),
    exposure: clamp(
      evaluateTrack(kf.exposure, time, base.exposure ?? DEFAULT_LAYER_EFFECTS.exposure ?? 0),
      -100,
      100,
    ),
    saturate: clamp(
      evaluateTrack(kf.saturate, time, base.saturate ?? DEFAULT_LAYER_EFFECTS.saturate),
      0,
      250,
    ),
    vibrance: clamp(
      evaluateTrack(kf.vibrance, time, base.vibrance ?? DEFAULT_LAYER_EFFECTS.vibrance ?? 0),
      -100,
      100,
    ),
    temperature: clamp(
      evaluateTrack(kf.temperature, time, base.temperature ?? DEFAULT_LAYER_EFFECTS.temperature ?? 0),
      -100,
      100,
    ),
    tint: clamp(
      evaluateTrack(kf.tint, time, base.tint ?? DEFAULT_LAYER_EFFECTS.tint ?? 0),
      -100,
      100,
    ),
    hueRotate: clamp(
      evaluateTrack(kf.hueRotate, time, base.hueRotate ?? DEFAULT_LAYER_EFFECTS.hueRotate),
      -180,
      180,
    ),
    grayscale: clamp(
      evaluateTrack(kf.grayscale, time, base.grayscale ?? DEFAULT_LAYER_EFFECTS.grayscale),
      0,
      100,
    ),
    sepia: clamp(evaluateTrack(kf.sepia, time, base.sepia ?? DEFAULT_LAYER_EFFECTS.sepia), 0, 100),
    invert: clamp(
      evaluateTrack(kf.invert, time, base.invert ?? DEFAULT_LAYER_EFFECTS.invert),
      0,
      100,
    ),
    glow: clamp(evaluateTrack(kf.glow, time, base.glow ?? DEFAULT_LAYER_EFFECTS.glow), 0, 100),
    glowColor: base.glowColor || DEFAULT_LAYER_EFFECTS.glowColor,
    vignette: clamp(
      evaluateTrack(kf.vignette, time, base.vignette ?? DEFAULT_LAYER_EFFECTS.vignette),
      0,
      100,
    ),
    filmGrain: clamp(
      evaluateTrack(kf.filmGrain, time, base.filmGrain ?? DEFAULT_LAYER_EFFECTS.filmGrain ?? 0),
      0,
      100,
    ),
    filmGrainSize: clamp(base.filmGrainSize ?? DEFAULT_LAYER_EFFECTS.filmGrainSize ?? 1.5, 1, 4),
    chromaticAberration: clamp(
      evaluateTrack(
        kf.chromaticAberration,
        time,
        base.chromaticAberration ?? DEFAULT_LAYER_EFFECTS.chromaticAberration ?? 0,
      ),
      0,
      100,
    ),
    chromaticAngle: clamp(
      base.chromaticAngle ?? DEFAULT_LAYER_EFFECTS.chromaticAngle ?? 0,
      -180,
      180,
    ),
    distortion: clamp(
      evaluateTrack(kf.distortion, time, base.distortion ?? DEFAULT_LAYER_EFFECTS.distortion ?? 0),
      0,
      100,
    ),
    distortionType: base.distortionType ?? DEFAULT_LAYER_EFFECTS.distortionType ?? 'wave',
    distortionScale: clamp(
      evaluateTrack(
        kf.distortionScale,
        time,
        base.distortionScale ?? DEFAULT_LAYER_EFFECTS.distortionScale ?? 8,
      ),
      1,
      20,
    ),
    shadowsWheel: clampColorWheel(base.shadowsWheel),
    midtonesWheel: clampColorWheel(base.midtonesWheel),
    highlightsWheel: clampColorWheel(base.highlightsWheel),
  };
}

export function hasActiveLayerEffects(effects: LayerEffects): boolean {
  return (
    effects.blur > 0.05 ||
    (effects.motionBlur ?? 0) > 0.1 ||
    hasActiveColorGrading(effects) ||
    effects.grayscale > 0.1 ||
    effects.sepia > 0.1 ||
    effects.invert > 0.1 ||
    effects.glow > 0.1 ||
    effects.vignette > 0.1 ||
    (effects.filmGrain ?? 0) > 0.1 ||
    (effects.chromaticAberration ?? 0) > 0.1 ||
    (effects.distortion ?? 0) > 0.1
  );
}

export function evaluateLighting(lighting: LightingConfig | undefined, time: number): Required<LightingConfig> {
  const base = lighting ?? DEFAULT_LIGHTING_CONFIG;
  const kf = base.keyframes ?? {};
  return {
    ...DEFAULT_LIGHTING_CONFIG,
    ...base,
    keyframes: kf,
    enabled: base.enabled !== false,
    exposure: clamp(evaluateTrack(kf.exposure, time, base.exposure ?? 1.0), 0.4, 2.2),
    ambientIntensity: clamp(
      evaluateTrack(kf.ambientIntensity, time, base.ambientIntensity ?? 1.0),
      0,
      2.2,
    ),
    keyIntensity: clamp(evaluateTrack(kf.keyIntensity, time, base.keyIntensity ?? 0), 0, 2.5),
    keyAngleX: clamp(evaluateTrack(kf.keyAngleX, time, base.keyAngleX ?? 25), -89, 89),
    keyAngleY: clamp(evaluateTrack(kf.keyAngleY, time, base.keyAngleY ?? 35), -89, 89),
    keyPosX: clamp(base.keyPosX ?? DEFAULT_LIGHTING_CONFIG.keyPosX ?? 4.5, -14, 14),
    keyPosY: clamp(base.keyPosY ?? DEFAULT_LIGHTING_CONFIG.keyPosY ?? 5.5, -14, 14),
    keyPosZ: clamp(base.keyPosZ ?? DEFAULT_LIGHTING_CONFIG.keyPosZ ?? 10, 1.5, 22),
    useKeyPosition: Boolean(base.useKeyPosition),
    rimIntensity: clamp(evaluateTrack(kf.rimIntensity, time, base.rimIntensity ?? 0), 0, 2.2),
    spotlightIntensity: clamp(
      evaluateTrack(kf.spotlightIntensity, time, base.spotlightIntensity ?? 0.85),
      0,
      2.5,
    ),
    spotlightX: clamp(evaluateTrack(kf.spotlightX, time, base.spotlightX ?? 0), -12, 12),
    spotlightY: clamp(evaluateTrack(kf.spotlightY, time, base.spotlightY ?? 1), -8, 8),
    spotlightZ: clamp(base.spotlightZ ?? 8, 1.5, 22),
    spotlightSoftness: clamp(base.spotlightSoftness ?? 55, 0, 100),
    shadowEnabled: Boolean(base.shadowEnabled),
    shadowIntensity: clamp(
      evaluateTrack(kf.shadowIntensity, time, base.shadowIntensity ?? DEFAULT_LIGHTING_CONFIG.shadowIntensity ?? 48),
      0,
      100,
    ),
    shadowBlur: clamp(
      evaluateTrack(kf.shadowBlur, time, base.shadowBlur ?? DEFAULT_LIGHTING_CONFIG.shadowBlur ?? 35),
      0,
      100,
    ),
    shadowDistance: clamp(
      evaluateTrack(
        kf.shadowDistance,
        time,
        base.shadowDistance ?? DEFAULT_LIGHTING_CONFIG.shadowDistance ?? 45,
      ),
      0,
      100,
    ),
    shadowAngle: clamp(
      evaluateTrack(
        kf.shadowAngle,
        time,
        base.shadowAngle ?? DEFAULT_LIGHTING_CONFIG.shadowAngle ?? 135,
      ),
      0,
      360,
    ),
    shadowSize: clamp(
      evaluateTrack(
        kf.shadowSize,
        time,
        base.shadowSize ?? DEFAULT_LIGHTING_CONFIG.shadowSize ?? 100,
      ),
      50,
      200,
    ),
    useCustomShadowAngle:
      base.useCustomShadowAngle ?? DEFAULT_LIGHTING_CONFIG.useCustomShadowAngle ?? true,
    shadowColor: base.shadowColor || DEFAULT_LIGHTING_CONFIG.shadowColor || '#050811',
  };
}

/**
 * Pure helper computing world-space XY offset and scale multiplier for cast shadows.
 * Shared between the Three.js scene renderer and unit tests.
 */
export function computeShadowOffset(
  lighting: Pick<
    Required<LightingConfig>,
    'shadowDistance' | 'shadowAngle' | 'shadowSize' | 'useCustomShadowAngle'
  >,
  keyDirX: number,
  keyDirY: number,
  layerZ: number,
): { offsetX: number; offsetY: number; scaleMul: number } {
  const distScale =
    ((lighting.shadowDistance ?? 45) / 100) * Math.max(0.25, 0.55 + (layerZ + 2) * 0.14) * 1.45;
  let dirX = -keyDirX;
  let dirY = -keyDirY;
  if (lighting.useCustomShadowAngle) {
    // 0 deg = right (+X), 90 deg = down (-Y), 180 deg = left (-X), 270 deg = up (+Y)
    const rad = ((lighting.shadowAngle ?? 135) * Math.PI) / 180;
    dirX = Math.cos(rad);
    dirY = -Math.sin(rad);
  } else if (Math.hypot(dirX, dirY) < 0.001) {
    // Fallback to lower-right when key light is straight-on
    dirX = -0.707;
    dirY = -0.707;
  }
  const scaleMul = Math.max(0.5, Math.min(2.0, (lighting.shadowSize ?? 100) / 100)) * 1.02;
  return {
    offsetX: dirX * distScale,
    offsetY: dirY * distScale,
    scaleMul,
  };
}

export const DEFAULT_WORLD_SETTINGS = {
  depthNear: -12,
  depthFar: 12,
  parallaxStrength: 100,
  depthFog: 0,
  depthFogColor: '#090D16',
} as const;

export function fovToFocalLengthMm(fovDeg: number): number {
  const safeFov = clamp(fovDeg, 10, 120);
  const rad = (safeFov * Math.PI) / 180;
  // Standard 35mm full-frame vertical sensor height = 24mm (half = 12mm)
  return roundTo(12 / Math.max(0.05, Math.tan(rad / 2)), 1);
}

export function focalLengthMmToFov(focalLengthMm: number): number {
  const safeMm = clamp(focalLengthMm, 12, 200);
  const rad = 2 * Math.atan(12 / safeMm);
  return roundTo(clamp((rad * 180) / Math.PI, 15, 105), 1);
}

export function evaluateLayer(layer: Layer, time: number): EvaluatedLayerState {
  const base = layer.transform;
  const kf = layer.keyframes;

  let x = evaluateTrack(kf.x, time, base.x);
  let y = evaluateTrack(kf.y, time, base.y);
  let rotation = evaluateTrack(kf.rotation, time, base.rotation);

  const mp = layer.motionPath;
  if (mp && mp.enabled && mp.path && mp.path.points.length >= 2) {
    const rawProgress = evaluateTrack(mp.keyframes?.progress, time, mp.progress ?? 0) / 100;
    const speed = Math.max(0.1, mp.speed || 1);
    let t = rawProgress * speed;
    if (mp.loopMode === 'loop') {
      t = ((t % 1) + 1) % 1;
    } else if (mp.loopMode === 'pingpong') {
      const m = ((t % 2) + 2) % 2;
      t = m <= 1 ? m : 2 - m;
    } else {
      t = clamp(t, 0, 1);
    }
    const sample = samplePathPointAndTangent(mp.path, t);
    x = sample.x;
    y = sample.y;
    if (mp.autoOrient) {
      rotation = sample.angleDeg + (mp.orientOffset || 0);
    }
  }

  const transform: LayerTransform = {
    x,
    y,
    z: evaluateTrack(kf.z, time, base.z),
    scale: clamp(evaluateTrack(kf.scale, time, base.scale), 1, 600),
    rotation,
    opacity: clamp(evaluateTrack(kf.opacity, time, base.opacity), 0, 100),
  };

  const visibleAtTime =
    layer.visible && time >= layer.inPoint - 1e-4 && time <= layer.outPoint + 1e-4;

  return {
    transform,
    rotationX: clamp(layer.rotationX ?? 0, -75, 75),
    rotationY: clamp(layer.rotationY ?? 0, -75, 75),
    visibleAtTime,
  };
}

export function evaluateLayerHierarchy(
  layer: Layer,
  allLayers: readonly Layer[],
  time: number,
  visited: Set<string> = new Set(),
): EvaluatedLayerState {
  const local = evaluateLayer(layer, time);
  if (!layer.parentId || layer.parentId === layer.id || visited.has(layer.id)) {
    return local;
  }
  const parent = allLayers.find((l) => l.id === layer.parentId);
  if (!parent) return local;

  const nextVisited = new Set(visited);
  nextVisited.add(layer.id);
  const pState = evaluateLayerHierarchy(parent, allLayers, time, nextVisited);

  const pScale = pState.transform.scale / 100;
  const pRad = (pState.transform.rotation * Math.PI) / 180;
  const cos = Math.cos(pRad);
  const sin = Math.sin(pRad);

  const scaledX = local.transform.x * pScale;
  const scaledY = local.transform.y * pScale;

  const worldX = pState.transform.x + scaledX * cos - scaledY * sin;
  const worldY = pState.transform.y + scaledX * sin + scaledY * cos;
  const worldZ = pState.transform.z + local.transform.z;

  return {
    transform: {
      x: roundTo(worldX, 4),
      y: roundTo(worldY, 4),
      z: roundTo(worldZ, 4),
      scale: clamp(local.transform.scale * pScale, 1, 600),
      rotation: roundTo(local.transform.rotation + pState.transform.rotation, 3),
      opacity: clamp((local.transform.opacity * pState.transform.opacity) / 100, 0, 100),
    },
    rotationX: clamp(local.rotationX + pState.rotationX, -75, 75),
    rotationY: clamp(local.rotationY + pState.rotationY, -75, 75),
    visibleAtTime: local.visibleAtTime && pState.visibleAtTime,
  };
}

export function evaluateCamera(
  camera: CameraRig,
  time: number,
): Required<CameraState> {
  const kf = camera.keyframes;
  const shakeAmount = clamp(evaluateTrack(kf.shake, time, camera.shake ?? 0), 0, 100);
  const shakeAmp = shakeAmount * 0.008;
  // Deterministic handheld micro-shake so scrubbing/export stays frame-identical
  const shakeX =
    shakeAmp > 0 ? (Math.sin(time * 11.3) * 0.6 + Math.sin(time * 23.7 + 1.4) * 0.4) * shakeAmp : 0;
  const shakeY =
    shakeAmp > 0
      ? (Math.cos(time * 13.1 + 0.8) * 0.6 + Math.sin(time * 19.9 + 2.7) * 0.4) * shakeAmp
      : 0;
  const shakeRoll = shakeAmp > 0 ? Math.sin(time * 8.7 + 0.3) * shakeAmount * 0.035 : 0;

  return {
    x: evaluateTrack(kf.x, time, camera.x) + shakeX,
    y: evaluateTrack(kf.y, time, camera.y) + shakeY,
    z: clamp(evaluateTrack(kf.z, time, camera.z), 2.5, 40),
    rotX: clamp(evaluateTrack(kf.rotX, time, camera.rotX ?? 0), -65, 65),
    rotY: clamp(evaluateTrack(kf.rotY, time, camera.rotY ?? 0), -65, 65),
    targetX: evaluateTrack(kf.targetX, time, camera.targetX),
    targetY: evaluateTrack(kf.targetY, time, camera.targetY),
    targetZ: clamp(evaluateTrack(kf.targetZ, time, camera.targetZ ?? 0), -8, 8),
    fov: clamp(evaluateTrack(kf.fov, time, camera.fov), 15, 105),
    zoom: clamp(evaluateTrack(kf.zoom, time, camera.zoom ?? 100), 25, 400),
    perspective: clamp(evaluateTrack(kf.perspective, time, camera.perspective ?? 100), 0, 200),
    focusDistance: clamp(evaluateTrack(kf.focusDistance, time, camera.focusDistance ?? 10.6), 1, 35),
    focusBlur: clamp(evaluateTrack(kf.focusBlur, time, camera.focusBlur ?? 0), 0, 100),
    roll: clamp(evaluateTrack(kf.roll, time, camera.roll ?? 0), -180, 180) + shakeRoll,
    shake: shakeAmount,
  };
}

export function findShotAtTime<T extends { startTime: number; duration: number }>(
  shots: readonly T[] | undefined,
  time: number,
): T | undefined {
  if (!shots || shots.length === 0) return undefined;
  const eps = 1e-4;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    const start = s.startTime;
    const end = s.startTime + s.duration;
    const isLast = i === shots.length - 1;
    if (isLast) {
      if (time >= start - eps && time <= end + eps) return s;
    } else if (time >= start - eps && time < end - eps) {
      return s;
    }
  }
  if (time < shots[0].startTime) return shots[0];
  return shots[shots.length - 1];
}

export function findSceneAtTime<T extends { startTime: number; duration: number }>(
  scenes: readonly T[] | undefined,
  time: number,
): T | undefined {
  if (!scenes || scenes.length === 0) return undefined;
  const eps = 1e-4;
  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const start = s.startTime;
    const end = s.startTime + s.duration;
    const isLast = i === scenes.length - 1;
    if (isLast) {
      if (time >= start - eps && time <= end + eps) return s;
    } else if (time >= start - eps && time < end - eps) {
      return s;
    }
  }
  if (time < scenes[0].startTime) return scenes[0];
  return scenes[scenes.length - 1];
}

export function evaluateEffectiveCamera(
  project: Pick<Project, 'camera' | 'shots'>,
  time: number,
): Required<CameraState> {
  const base = evaluateCamera(project.camera, time);
  const activeShot = findShotAtTime(project.shots, time);
  if (!activeShot?.cameraOverride) return base;
  const ov = activeShot.cameraOverride;
  return {
    x: typeof ov.x === 'number' ? ov.x : base.x,
    y: typeof ov.y === 'number' ? ov.y : base.y,
    z: typeof ov.z === 'number' ? clamp(ov.z, 2.5, 40) : base.z,
    rotX: typeof ov.rotX === 'number' ? clamp(ov.rotX, -65, 65) : base.rotX,
    rotY: typeof ov.rotY === 'number' ? clamp(ov.rotY, -65, 65) : base.rotY,
    targetX: typeof ov.targetX === 'number' ? ov.targetX : base.targetX,
    targetY: typeof ov.targetY === 'number' ? ov.targetY : base.targetY,
    targetZ: typeof ov.targetZ === 'number' ? clamp(ov.targetZ, -8, 8) : base.targetZ,
    fov: typeof ov.fov === 'number' ? clamp(ov.fov, 15, 105) : base.fov,
    zoom: typeof ov.zoom === 'number' ? clamp(ov.zoom, 25, 400) : base.zoom,
    perspective: typeof ov.perspective === 'number' ? clamp(ov.perspective, 0, 200) : base.perspective,
    focusDistance:
      typeof ov.focusDistance === 'number' ? clamp(ov.focusDistance, 1, 35) : base.focusDistance,
    focusBlur: typeof ov.focusBlur === 'number' ? clamp(ov.focusBlur, 0, 100) : base.focusBlur,
    roll: typeof ov.roll === 'number' ? clamp(ov.roll, -180, 180) : base.roll,
    shake: typeof ov.shake === 'number' ? clamp(ov.shake, 0, 100) : base.shake,
  };
}

export function evaluateEffectiveBackground(
  project: Pick<Project, 'background' | 'scenes' | 'shots'>,
  time: number,
): ProjectBackground {
  const activeShot = findShotAtTime(project.shots, time);
  if (activeShot?.backgroundOverride) {
    return activeShot.backgroundOverride;
  }
  const activeScene = activeShot
    ? project.scenes?.find((sc) => sc.id === activeShot.sceneId) ?? findSceneAtTime(project.scenes, time)
    : findSceneAtTime(project.scenes, time);
  if (activeScene?.backgroundOverride) {
    return activeScene.backgroundOverride;
  }
  return project.background;
}

export function getStageDimensions(aspectRatio: AspectRatio): StageDimensions {
  const preset = ASPECT_RATIO_PRESETS[aspectRatio];
  const { width, height } = preset.export720;

  // Keep the stage area visually consistent without stretching content across ratios.
  // Reference height at 16:9 is 9 world units; 9:16 uses 9 world units height or adapts width cleanly.
  if (aspectRatio === '16:9') {
    return { width, height, worldWidth: 16, worldHeight: 9 };
  }
  if (aspectRatio === '9:16') {
    return { width, height, worldWidth: 9, worldHeight: 16 };
  }
  return { width, height, worldWidth: 10, worldHeight: 10 };
}

export function countProjectKeyframes(project: Project): number {
  let count = 0;
  for (const track of Object.values(project.camera.keyframes)) {
    if (track) count += track.length;
  }
  if (project.lighting?.keyframes) {
    for (const track of Object.values(project.lighting.keyframes)) {
      if (track) count += track.length;
    }
  }
  for (const layer of project.layers) {
    for (const track of Object.values(layer.keyframes)) {
      if (track) count += track.length;
    }
    if (layer.effectKeyframes) {
      for (const track of Object.values(layer.effectKeyframes)) {
        if (track) count += track.length;
      }
    }
    if (layer.motionPath?.keyframes?.progress) {
      count += layer.motionPath.keyframes.progress.length;
    }
    if (layer.type === 'stickman' && layer.content.poseKeyframes) {
      count += layer.content.poseKeyframes.length;
    }
  }
  return count;
}

export function getLayerKeyframeTimes(layer: Layer): number[] {
  const times: number[] = [];
  for (const prop of Object.keys(layer.keyframes) as LayerAnimatableProperty[]) {
    const track = layer.keyframes[prop];
    if (!track) continue;
    for (const kf of track) {
      times.push(kf.time);
    }
  }
  if (layer.effectKeyframes) {
    for (const prop of Object.keys(layer.effectKeyframes) as EffectAnimatableProperty[]) {
      const track = layer.effectKeyframes[prop];
      if (!track) continue;
      for (const kf of track) times.push(kf.time);
    }
  }
  if (layer.motionPath?.keyframes?.progress) {
    for (const kf of layer.motionPath.keyframes.progress) times.push(kf.time);
  }
  if (layer.type === 'stickman' && layer.content.poseKeyframes) {
    for (const kf of layer.content.poseKeyframes) times.push(kf.time);
  }
  return times.sort((a, b) => a - b);
}

export function getLightingKeyframeTimes(lighting: LightingConfig | undefined): number[] {
  const times: number[] = [];
  if (!lighting?.keyframes) return times;
  for (const prop of Object.keys(lighting.keyframes) as LightingAnimatableProperty[]) {
    const track = lighting.keyframes[prop];
    if (!track) continue;
    for (const kf of track) times.push(kf.time);
  }
  return times.sort((a, b) => a - b);
}

export function getCameraKeyframeTimes(camera: CameraRig): number[] {
  const times: number[] = [];
  for (const prop of Object.keys(camera.keyframes) as CameraAnimatableProperty[]) {
    const track = camera.keyframes[prop];
    if (!track) continue;
    for (const kf of track) {
      times.push(kf.time);
    }
  }
  return times.sort((a, b) => a - b);
}

export function formatTimecode(seconds: number, fps = 30): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalFrames = Math.round(safe * fps);
  const mins = Math.floor(totalFrames / (fps * 60));
  const secs = Math.floor((totalFrames % (fps * 60)) / fps);
  const frames = totalFrames % fps;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;
}
