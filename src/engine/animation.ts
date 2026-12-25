import { applyEasing } from './easing';
import {
  ASPECT_RATIO_PRESETS,
  type AspectRatio,
  type CameraAnimatableProperty,
  type CameraRig,
  type CameraState,
  type EasingType,
  type EvaluatedLayerState,
  type Keyframe,
  type Layer,
  type LayerAnimatableProperty,
  type LayerTransform,
  type Project,
  type StageDimensions,
} from './types';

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

export function evaluateLayer(layer: Layer, time: number): EvaluatedLayerState {
  const base = layer.transform;
  const kf = layer.keyframes;

  const transform: LayerTransform = {
    x: evaluateTrack(kf.x, time, base.x),
    y: evaluateTrack(kf.y, time, base.y),
    z: evaluateTrack(kf.z, time, base.z),
    scale: clamp(evaluateTrack(kf.scale, time, base.scale), 1, 500),
    rotation: evaluateTrack(kf.rotation, time, base.rotation),
    opacity: clamp(evaluateTrack(kf.opacity, time, base.opacity), 0, 100),
  };

  const visibleAtTime =
    layer.visible && time >= layer.inPoint - 1e-4 && time <= layer.outPoint + 1e-4;

  return { transform, visibleAtTime };
}

export function evaluateCamera(camera: CameraRig, time: number): CameraState {
  const kf = camera.keyframes;
  return {
    x: evaluateTrack(kf.x, time, camera.x),
    y: evaluateTrack(kf.y, time, camera.y),
    z: clamp(evaluateTrack(kf.z, time, camera.z), 2.5, 40),
    targetX: evaluateTrack(kf.targetX, time, camera.targetX),
    targetY: evaluateTrack(kf.targetY, time, camera.targetY),
    fov: clamp(evaluateTrack(kf.fov, time, camera.fov), 18, 95),
  };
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
  for (const layer of project.layers) {
    for (const track of Object.values(layer.keyframes)) {
      if (track) count += track.length;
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
