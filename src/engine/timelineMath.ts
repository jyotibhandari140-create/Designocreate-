import type { AudioLayer, AudioLayerContent, Layer, Project, VideoLayer, VideoLayerContent } from './types';

export const MIN_CLIP_DURATION = 0.1;
export const MIN_COMPOSITION_DURATION = 1;
export const MAX_COMPOSITION_DURATION = 86400; // 24 hours finite safety guard (no 60s/300s cap)
export const MIN_TIMELINE_ZOOM = 2;
export const MAX_TIMELINE_ZOOM = 240;

export interface TimecodeParts {
  minutes: number;
  seconds: number;
  frames: number;
}

export interface VideoSampleResult {
  active: boolean;
  sourceTime: number;
  isFrozen: boolean;
  isLoopWrapped: boolean;
  loopCount: number;
}

export interface ClipDragPatch {
  inPoint: number;
  outPoint: number;
  nextCompositionDuration?: number;
  contentPatch?: Partial<VideoLayerContent> | Partial<AudioLayerContent>;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundTime(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function snapTimeToFrame(time: number, fps: number, enabled = true): number {
  const safeTime = Math.max(0, Number.isFinite(time) ? time : 0);
  if (!enabled) return roundTime(safeTime);
  const safeFps = clamp(Math.round(fps || 30), 1, 240);
  return roundTime(Math.round(safeTime * safeFps) / safeFps);
}

export function secondsToParts(totalSeconds: number, fps: number): TimecodeParts {
  const safeFps = clamp(Math.round(fps || 30), 1, 240);
  const totalFrames = Math.max(0, Math.round(Math.max(0, totalSeconds) * safeFps));
  const frames = totalFrames % safeFps;
  const wholeSeconds = Math.floor(totalFrames / safeFps);
  const seconds = wholeSeconds % 60;
  const minutes = Math.floor(wholeSeconds / 60);
  return { minutes, seconds, frames };
}

export function partsToSeconds(parts: TimecodeParts, fps: number): number {
  const safeFps = clamp(Math.round(fps || 30), 1, 240);
  const minutes = Math.max(0, Math.floor(Number.isFinite(parts.minutes) ? parts.minutes : 0));
  const seconds = Math.max(0, Math.floor(Number.isFinite(parts.seconds) ? parts.seconds : 0));
  const frames = Math.max(0, Math.floor(Number.isFinite(parts.frames) ? parts.frames : 0));
  const total = minutes * 60 + seconds + frames / safeFps;
  return clamp(roundTime(total), MIN_COMPOSITION_DURATION, MAX_COMPOSITION_DURATION);
}

export function formatTimecode(totalSeconds: number, fps: number): string {
  const { minutes, seconds, frames } = secondsToParts(totalSeconds, fps);
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const ff = String(frames).padStart(2, '0');
  return `${mm}:${ss}:${ff}`;
}

export function formatDurationCompact(durationSeconds: number): string {
  const safe = Math.max(0, durationSeconds);
  if (safe >= 60) {
    const mins = Math.floor(safe / 60);
    const secs = safe - mins * 60;
    const secStr = secs >= 10 ? secs.toFixed(1) : `0${secs.toFixed(1)}`;
    return `${mins}:${secStr.replace(/\.0$/, '')}`;
  }
  return `${safe.toFixed(safe >= 10 ? 1 : 2)}s`;
}

export function formatRulerTick(seconds: number): string {
  const rounded = Math.round(seconds * 100) / 100;
  if (rounded >= 60) {
    const mins = Math.floor(rounded / 60);
    const secs = Math.round(rounded - mins * 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}s`;
}

const MAJOR_TICK_STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600];

export function getAdaptiveTickStep(
  pxPerSec: number,
  duration: number,
  targetSpacingPx = 88,
): { major: number; minor: number } {
  const safePx = Math.max(0.25, pxPerSec);
  const rawStep = targetSpacingPx / safePx;
  const maxReasonableMajor = Math.max(1, duration / 2);
  let major = MAJOR_TICK_STEPS[MAJOR_TICK_STEPS.length - 1];
  for (const step of MAJOR_TICK_STEPS) {
    if (step >= rawStep || step >= maxReasonableMajor) {
      major = step;
      break;
    }
  }
  const minor =
    major <= 0.5 ? 0.25 : major <= 2 ? major / 2 : major <= 10 ? major / 5 : major / 4;
  return { major, minor };
}

export function computeFitPxPerSec(availableWidthPx: number, duration: number): number {
  const safeWidth = Math.max(180, availableWidthPx);
  const safeDuration = Math.max(1, duration);
  const ideal = safeWidth / safeDuration;
  return clamp(Number(ideal.toFixed(2)), 0.5, MAX_TIMELINE_ZOOM);
}

export function getEffectiveTrimRange(
  content: Pick<VideoLayerContent, 'sourceDuration' | 'trimStart' | 'trimEnd'>,
): { sourceDuration: number; trimStart: number; trimEnd: number; trimLength: number } {
  const sourceDuration = Math.max(MIN_CLIP_DURATION, content.sourceDuration || MIN_CLIP_DURATION);
  const trimStart = clamp(Number.isFinite(content.trimStart) ? content.trimStart : 0, 0, sourceDuration - 0.05);
  const trimEnd = clamp(
    Number.isFinite(content.trimEnd) ? content.trimEnd : sourceDuration,
    trimStart + 0.05,
    sourceDuration,
  );
  return {
    sourceDuration,
    trimStart: roundTime(trimStart),
    trimEnd: roundTime(trimEnd),
    trimLength: Math.max(0.05, trimEnd - trimStart),
  };
}

export function getMaxVideoTrimDuration(
  content: Pick<VideoLayerContent, 'sourceDuration' | 'trimStart' | 'trimEnd' | 'playbackRate'>,
): number {
  const { trimLength } = getEffectiveTrimRange(content);
  const speed = clamp(content.playbackRate || 1, 0.25, 4);
  return roundTime(trimLength / speed);
}

export function resolveVideoSampleTime(layer: VideoLayer, compTime: number): VideoSampleResult {
  const eps = 1e-4;
  if (!layer.visible || compTime < layer.inPoint - eps || compTime > layer.outPoint + eps) {
    return {
      active: false,
      sourceTime: 0,
      isFrozen: false,
      isLoopWrapped: false,
      loopCount: 0,
    };
  }

  const { trimStart, trimEnd, trimLength } = getEffectiveTrimRange(layer.content);
  const speed = clamp(layer.content.playbackRate || 1, 0.25, 4);
  const elapsed = Math.max(0, compTime - layer.inPoint);
  const scaled = elapsed * speed;

  if (layer.content.endBehavior === 'loop') {
    const loopCount = Math.floor(scaled / trimLength);
    const offset = scaled - loopCount * trimLength;
    return {
      active: true,
      sourceTime: roundTime(clamp(trimStart + offset, trimStart, trimEnd)),
      isFrozen: false,
      isLoopWrapped: loopCount > 0,
      loopCount,
    };
  }

  if (layer.content.endBehavior === 'freeze') {
    const isFrozen = scaled >= trimLength - eps;
    return {
      active: true,
      sourceTime: roundTime(isFrozen ? trimEnd : clamp(trimStart + scaled, trimStart, trimEnd)),
      isFrozen,
      isLoopWrapped: false,
      loopCount: 0,
    };
  }

  // 'trim' mode: clip stops once trimmed source footage completes
  if (scaled > trimLength + eps) {
    return {
      active: false,
      sourceTime: roundTime(trimEnd),
      isFrozen: false,
      isLoopWrapped: false,
      loopCount: 0,
    };
  }
  return {
    active: true,
    sourceTime: roundTime(clamp(trimStart + scaled, trimStart, trimEnd)),
    isFrozen: false,
    isLoopWrapped: false,
    loopCount: 0,
  };
}

export function resolveAudioSampleTime(
  layer: AudioLayer,
  compTime: number,
): { active: boolean; sourceTime: number } {
  const eps = 1e-4;
  if (!layer.visible || compTime < layer.inPoint - eps || compTime > layer.outPoint + eps) {
    return { active: false, sourceTime: 0 };
  }
  const { trimStart, trimEnd, trimLength } = getEffectiveTrimRange(layer.content);
  const elapsed = Math.max(0, compTime - layer.inPoint);
  if (elapsed > trimLength + eps) {
    return { active: false, sourceTime: roundTime(trimEnd) };
  }
  return {
    active: true,
    sourceTime: roundTime(clamp(trimStart + elapsed, trimStart, trimEnd)),
  };
}

function applySnap(
  value: number,
  fps: number,
  snap: boolean,
  snapTargets: number[] = [],
  snapThresholdSec = 0,
): number {
  const safeVal = Math.max(0, value);
  if (!snap) return roundTime(safeVal);

  if (snapThresholdSec > 0) {
    let bestTarget: number | null = null;
    let bestDist = snapThresholdSec;
    for (const target of snapTargets) {
      const dist = Math.abs(safeVal - target);
      if (dist <= bestDist) {
        bestDist = dist;
        bestTarget = target;
      }
    }
    if (bestTarget !== null) return roundTime(Math.max(0, bestTarget));
  }

  return snapTimeToFrame(safeVal, fps, true);
}

export function computeClipDragPatch(
  layer: Layer,
  handle: 'left' | 'right' | 'move',
  deltaSeconds: number,
  options: {
    fps: number;
    snap: boolean;
    compositionDuration: number;
    minDuration?: number;
    snapTargets?: number[];
    snapThresholdSec?: number;
  },
): ClipDragPatch {
  const minDur = options.minDuration ?? MIN_CLIP_DURATION;
  const targets = options.snapTargets ?? [];
  const threshold = options.snapThresholdSec ?? 0;
  const oldIn = layer.inPoint;
  const oldOut = layer.outPoint;
  const oldLen = Math.max(minDur, oldOut - oldIn);

  if (handle === 'move') {
    const rawIn = Math.max(0, oldIn + deltaSeconds);
    const nextIn = applySnap(rawIn, options.fps, options.snap, targets, threshold);
    const nextOut = roundTime(nextIn + oldLen);
    return {
      inPoint: nextIn,
      outPoint: nextOut,
      ...(nextOut > options.compositionDuration
        ? { nextCompositionDuration: Math.min(MAX_COMPOSITION_DURATION, roundTime(nextOut)) }
        : {}),
    };
  }

  if (
    (layer.type === 'video' && layer.content.endBehavior === 'trim') ||
    layer.type === 'audio'
  ) {
    const { sourceDuration, trimStart, trimEnd } = getEffectiveTrimRange(layer.content);
    const speed =
      layer.type === 'video' ? clamp(layer.content.playbackRate || 1, 0.25, 4) : 1;

    if (handle === 'left') {
      const maxLeftExtend = trimStart / speed;
      const minIn = Math.max(0, oldIn - maxLeftExtend);
      const maxIn = Math.max(minIn, oldOut - minDur);
      const rawIn = clamp(oldIn + deltaSeconds, minIn, maxIn);
      const snappedIn = clamp(
        applySnap(rawIn, options.fps, options.snap, targets, threshold),
        minIn,
        maxIn,
      );
      const appliedDelta = snappedIn - oldIn;
      const nextTrimStart = clamp(roundTime(trimStart + appliedDelta * speed), 0, trimEnd - 0.05);
      return {
        inPoint: roundTime(snappedIn),
        outPoint: roundTime(oldOut),
        contentPatch: { trimStart: nextTrimStart },
      };
    }

    // handle === 'right'
    const maxRightExtend = (sourceDuration - trimEnd) / speed;
    const minOut = oldIn + minDur;
    const maxOut = Math.max(minOut, oldOut + maxRightExtend);
    const rawOut = clamp(oldOut + deltaSeconds, minOut, maxOut);
    const snappedOut = clamp(
      applySnap(rawOut, options.fps, options.snap, targets, threshold),
      minOut,
      maxOut,
    );
    const appliedDelta = snappedOut - oldOut;
    const nextTrimEnd = clamp(
      roundTime(trimEnd + appliedDelta * speed),
      trimStart + 0.05,
      sourceDuration,
    );
    return {
      inPoint: roundTime(oldIn),
      outPoint: roundTime(snappedOut),
      ...(snappedOut > options.compositionDuration
        ? { nextCompositionDuration: Math.min(MAX_COMPOSITION_DURATION, roundTime(snappedOut)) }
        : {}),
      contentPatch: { trimEnd: nextTrimEnd },
    };
  }

  // Image, Text, Shape, or Video with 'loop' / 'freeze': no arbitrary upper duration limit
  if (handle === 'left') {
    const maxIn = Math.max(0, oldOut - minDur);
    const rawIn = clamp(oldIn + deltaSeconds, 0, maxIn);
    const snappedIn = clamp(
      applySnap(rawIn, options.fps, options.snap, targets, threshold),
      0,
      maxIn,
    );
    return {
      inPoint: roundTime(snappedIn),
      outPoint: roundTime(oldOut),
    };
  }

  // handle === 'right'
  const minOut = oldIn + minDur;
  const rawOut = clamp(oldOut + deltaSeconds, minOut, MAX_COMPOSITION_DURATION);
  const snappedOut = clamp(
    applySnap(rawOut, options.fps, options.snap, targets, threshold),
    minOut,
    MAX_COMPOSITION_DURATION,
  );
  return {
    inPoint: roundTime(oldIn),
    outPoint: roundTime(snappedOut),
    ...(snappedOut > options.compositionDuration
      ? { nextCompositionDuration: Math.min(MAX_COMPOSITION_DURATION, roundTime(snappedOut)) }
      : {}),
  };
}

export function extendCompositionDurationNonDestructive(
  project: Project,
  nextDuration: number,
): Project {
  const safeDuration = clamp(
    Number.isFinite(nextDuration) ? roundTime(nextDuration) : project.duration,
    MIN_COMPOSITION_DURATION,
    MAX_COMPOSITION_DURATION,
  );
  // Intentionally do NOT modify or retime any layer inPoint/outPoint or keyframes!
  return {
    ...project,
    duration: safeDuration,
  };
}

export function clientXToTimelineTime(params: {
  clientX: number;
  scrollerLeft: number;
  scrollLeft: number;
  labelColWidth: number;
  pxPerSec: number;
  duration: number;
  fps: number;
  snap: boolean;
}): number {
  const {
    clientX,
    scrollerLeft,
    scrollLeft,
    labelColWidth,
    pxPerSec,
    duration,
    fps,
    snap,
  } = params;
  const trackOffsetX = clientX - scrollerLeft + scrollLeft - labelColWidth;
  const raw = clamp(trackOffsetX / Math.max(0.5, pxPerSec), 0, Math.max(0, duration));
  return snapTimeToFrame(raw, fps, snap);
}

export function computeKeyframeDragTime(params: {
  startClientX: number;
  currentClientX: number;
  startScrollLeft: number;
  currentScrollLeft: number;
  originTime: number;
  pxPerSec: number;
  duration: number;
  fps: number;
  snap: boolean;
}): number {
  const {
    startClientX,
    currentClientX,
    startScrollLeft,
    currentScrollLeft,
    originTime,
    pxPerSec,
    duration,
    fps,
    snap,
  } = params;
  const dx = currentClientX - startClientX + (currentScrollLeft - startScrollLeft);
  const raw = clamp(originTime + dx / Math.max(0.5, pxPerSec), 0, Math.max(0, duration));
  return snapTimeToFrame(raw, fps, snap);
}

export function computeScrubAutoScrollDelta(params: {
  clientX: number;
  scrollerLeft: number;
  scrollerRight: number;
  labelColWidth: number;
  scrollLeft: number;
}): number {
  const { clientX, scrollerLeft, scrollerRight, labelColWidth, scrollLeft } = params;
  if (clientX > scrollerRight - 28) {
    return Math.min(28, Math.max(4, (clientX - (scrollerRight - 28)) * 0.7));
  }
  const leftThreshold = scrollerLeft + labelColWidth + 24;
  if (clientX < leftThreshold && scrollLeft > 0) {
    return -Math.min(scrollLeft, Math.max(4, (leftThreshold - clientX) * 0.6));
  }
  return 0;
}

/**
 * Computes new timeline horizontal zoom (pxPerSec) and scrollLeft during a two-finger
 * pinch gesture, keeping the timeline time under the pinch midpoint anchored.
 */
export function computeTimelinePinchZoom(params: {
  startPxPerSec: number;
  startScrollLeft: number;
  startDistance: number;
  currentDistance: number;
  midClientX: number;
  scrollerLeft: number;
  labelColWidth: number;
}): { pxPerSec: number; scrollLeft: number } {
  const {
    startPxPerSec,
    startScrollLeft,
    startDistance,
    currentDistance,
    midClientX,
    scrollerLeft,
    labelColWidth,
  } = params;
  const safeStartPx = Math.max(MIN_TIMELINE_ZOOM, startPxPerSec);
  const ratio = clamp(currentDistance / Math.max(12, startDistance), 0.25, 4);
  const nextPxPerSec = Number(clamp(safeStartPx * ratio, MIN_TIMELINE_ZOOM, MAX_TIMELINE_ZOOM).toFixed(2));
  const trackMidPx = Math.max(0, midClientX - scrollerLeft + startScrollLeft - labelColWidth);
  const timeAtMid = trackMidPx / safeStartPx;
  const nextTrackMidPx = timeAtMid * nextPxPerSec;
  const nextScrollLeft = Math.max(0, Math.round(nextTrackMidPx - (midClientX - scrollerLeft - labelColWidth)));
  return { pxPerSec: nextPxPerSec, scrollLeft: nextScrollLeft };
}
