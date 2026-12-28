/**
 * Pure mathematical functions for Preview View Controls (Zoom, Pan, Fit, 100%).
 * Strictly independent of layer Transform Scale, Position, and Keyframes.
 */

export const PREVIEW_ZOOM_MIN = 0.1; // 10%
export const PREVIEW_ZOOM_MAX = 5.0; // 500%

export const PREVIEW_ZOOM_PRESETS = [
  0.25, // 25%
  0.33, // 33%
  0.5,  // 50%
  0.75, // 75%
  1.0,  // 100%
  1.25, // 125%
  1.5,  // 150%
  2.0,  // 200%
  3.0,  // 300%
  4.0,  // 400%
  5.0,  // 500%
] as const;

export type PreviewZoomPreset = (typeof PREVIEW_ZOOM_PRESETS)[number];

export function clampPreviewZoom(
  zoom: number,
  min = PREVIEW_ZOOM_MIN,
  max = PREVIEW_ZOOM_MAX,
): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 1.0;
  return Number(Math.max(min, Math.min(max, zoom)).toFixed(3));
}

export function formatZoomPercentage(zoom: number): string {
  const pct = Math.round(zoom * 100);
  return `${pct}%`;
}

export function getNextZoomPreset(
  currentZoom: number,
  direction: 'in' | 'out',
  presets: readonly number[] = PREVIEW_ZOOM_PRESETS,
): number {
  const current = clampPreviewZoom(currentZoom);
  if (direction === 'in') {
    const next = presets.find((p) => p > current + 0.02);
    return next !== undefined ? next : Math.min(PREVIEW_ZOOM_MAX, Number((current * 1.25).toFixed(2)));
  } else {
    const reversed = [...presets].reverse();
    const prev = reversed.find((p) => p < current - 0.02);
    return prev !== undefined ? prev : Math.max(PREVIEW_ZOOM_MIN, Number((current / 1.25).toFixed(2)));
  }
}

/**
 * Calculates adjusted pan offset so the point directly beneath the pointer
 * remains at the exact same screen coordinate before and after zooming.
 */
export function computeZoomTowardPoint(
  pointerOffsetFromCenter: { x: number; y: number },
  prevPan: { x: number; y: number },
  prevZoom: number,
  nextZoom: number,
): { x: number; y: number } {
  if (prevZoom <= 0 || nextZoom <= 0) return prevPan;
  const scaleChange = nextZoom / prevZoom;
  const nextPanX = pointerOffsetFromCenter.x - (pointerOffsetFromCenter.x - prevPan.x) * scaleChange;
  const nextPanY = pointerOffsetFromCenter.y - (pointerOffsetFromCenter.y - prevPan.y) * scaleChange;
  return {
    x: Number(nextPanX.toFixed(2)),
    y: Number(nextPanY.toFixed(2)),
  };
}

/**
 * Clamps pan offset to guarantee that the canvas never wanders completely
 * off-screen or becomes inaccessible to the user.
 */
export function clampPanOffset(
  pan: { x: number; y: number },
  zoom: number,
  stageWidthOrSize: number | { width: number; height: number },
  stageHeight?: number,
): { x: number; y: number };
export function clampPanOffset(
  panX: number,
  panY: number,
  zoom: number,
  stageSize: { width: number; height: number },
  containerSize?: { width: number; height: number },
): { x: number; y: number };
export function clampPanOffset(
  arg1: { x: number; y: number } | number,
  arg2: number,
  arg3?: number | { width: number; height: number },
  arg4?: number | { width: number; height: number },
  arg5?: { width: number; height: number },
): { x: number; y: number } {
  let px: number;
  let py: number;
  let z: number;
  let sw: number;
  let sh: number;
  let cw = 800;
  let ch = 600;

  if (typeof arg1 === 'object' && arg1 !== null) {
    px = arg1.x;
    py = arg1.y;
    z = arg2;
    if (typeof arg3 === 'number') {
      sw = arg3;
      sh = typeof arg4 === 'number' ? arg4 : 360;
    } else if (arg3 && typeof arg3 === 'object') {
      sw = arg3.width;
      sh = arg3.height;
    } else {
      sw = 640;
      sh = 360;
    }
  } else {
    px = arg1;
    py = arg2;
    z = typeof arg3 === 'number' ? arg3 : 1.0;
    if (arg4 && typeof arg4 === 'object') {
      sw = arg4.width;
      sh = arg4.height;
    } else {
      sw = 640;
      sh = 360;
    }
    if (arg5 && typeof arg5 === 'object') {
      cw = arg5.width;
      ch = arg5.height;
    }
  }

  // Ensure at least 60px of the canvas remains within the viewport boundary
  const effectiveW = Math.max(60, sw * z);
  const effectiveH = Math.max(60, sh * z);

  const maxSpanX = Math.max(80, (effectiveW / 2) + (cw / 2) - 60);
  const maxSpanY = Math.max(80, (effectiveH / 2) + (ch / 2) - 60);

  const safeX = Number.isFinite(px) ? px : 0;
  const safeY = Number.isFinite(py) ? py : 0;

  return {
    x: Math.round(Math.max(-maxSpanX, Math.min(maxSpanX, safeX))),
    y: Math.round(Math.max(-maxSpanY, Math.min(maxSpanY, safeY))),
  };
}
