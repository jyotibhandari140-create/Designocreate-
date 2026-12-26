import { clamp, roundTo } from './animation';
import type { MediaCrop } from './types';

export type TransformHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export type CropHandle = 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const MIN_LAYER_SCALE = 10;
export const MAX_LAYER_SCALE = 600;
export const MIN_CONTENT_SIZE = 0.25;
export const MAX_CONTENT_SIZE = 28;
export const MIN_CROP_SIZE = 0.05;

export function normalizeRotationDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let r = deg % 360;
  if (r > 180) r -= 360;
  if (r <= -180) r += 360;
  return roundTo(r, 1);
}

/**
 * Computes uniform percentage scale from a corner handle drag in world/screen space.
 */
export function computeScaleFromCornerDrag(params: {
  startScale: number;
  startDistance: number;
  currentDistance: number;
  minScale?: number;
  maxScale?: number;
}): number {
  const {
    startScale,
    startDistance,
    currentDistance,
    minScale = MIN_LAYER_SCALE,
    maxScale = MAX_LAYER_SCALE,
  } = params;
  const safeStart = Math.max(0.01, startDistance);
  const ratio = Math.max(0.05, currentDistance / safeStart);
  return roundTo(clamp(startScale * ratio, minScale, maxScale), 1);
}

/**
 * Computes updated world (width, height) and anchored center (x, y) when dragging an
 * edge handle (`n`, `s`, `e`, `w`) on a possibly rotated object.
 * The opposite edge remains stationary in world space.
 */
export function computeResizeFromEdgeDrag(params: {
  handle: 'n' | 's' | 'e' | 'w';
  startX: number;
  startY: number;
  startWidth: number;
  startHeight: number;
  scalePercent: number;
  rotationDeg: number;
  pointerDeltaWorldX: number;
  pointerDeltaWorldY: number;
  minSize?: number;
  maxSize?: number;
}): { width: number; height: number; x: number; y: number } {
  const {
    handle,
    startX,
    startY,
    startWidth,
    startHeight,
    scalePercent,
    rotationDeg,
    pointerDeltaWorldX,
    pointerDeltaWorldY,
    minSize = MIN_CONTENT_SIZE,
    maxSize = MAX_CONTENT_SIZE,
  } = params;

  const s = Math.max(0.1, scalePercent / 100);
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Project world drag delta into layer-local axes (before scale)
  const localDx = (pointerDeltaWorldX * cos + pointerDeltaWorldY * sin) / s;
  const localDy = (-pointerDeltaWorldX * sin + pointerDeltaWorldY * cos) / s;

  let nextW = startWidth;
  let nextH = startHeight;
  let shiftLocalX = 0;
  let shiftLocalY = 0;

  if (handle === 'e') {
    nextW = clamp(startWidth + localDx, minSize, maxSize);
    shiftLocalX = (nextW - startWidth) / 2;
  } else if (handle === 'w') {
    nextW = clamp(startWidth - localDx, minSize, maxSize);
    shiftLocalX = -(nextW - startWidth) / 2;
  } else if (handle === 'n') {
    nextH = clamp(startHeight + localDy, minSize, maxSize);
    shiftLocalY = (nextH - startHeight) / 2;
  } else if (handle === 's') {
    nextH = clamp(startHeight - localDy, minSize, maxSize);
    shiftLocalY = -(nextH - startHeight) / 2;
  }

  // Convert local center shift back to world space so the opposite edge stays anchored
  const shiftWorldX = (shiftLocalX * cos - shiftLocalY * sin) * s;
  const shiftWorldY = (shiftLocalX * sin + shiftLocalY * cos) * s;

  return {
    width: roundTo(nextW, 3),
    height: roundTo(nextH, 3),
    x: roundTo(startX + shiftWorldX, 3),
    y: roundTo(startY + shiftWorldY, 3),
  };
}

/**
 * Computes object rotation (degrees, +CCW in world space matching Three.js rotation.z)
 * from a pointer angle around the object's projected screen center.
 * Screen +Y points down, so screen angle delta is negated for CCW world rotation.
 */
export function computeRotationFromPointer(params: {
  centerX: number;
  centerY: number;
  startPointerX: number;
  startPointerY: number;
  currentPointerX: number;
  currentPointerY: number;
  startRotationDeg: number;
  snap15?: boolean;
}): number {
  const {
    centerX,
    centerY,
    startPointerX,
    startPointerY,
    currentPointerX,
    currentPointerY,
    startRotationDeg,
    snap15 = false,
  } = params;
  const startAngle = Math.atan2(startPointerY - centerY, startPointerX - centerX);
  const currAngle = Math.atan2(currentPointerY - centerY, currentPointerX - centerX);
  // Negate because screen Y grows downward while world +rotation.z is CCW
  const deltaDeg = -((currAngle - startAngle) * 180) / Math.PI;
  let raw = startRotationDeg + deltaDeg;
  if (snap15) {
    raw = Math.round(raw / 15) * 15;
  }
  return normalizeRotationDeg(raw);
}

export function isFullCrop(crop?: MediaCrop | null): boolean {
  if (!crop) return true;
  return (
    Math.abs(crop.x) < 0.002 &&
    Math.abs(crop.y) < 0.002 &&
    Math.abs(crop.width - 1) < 0.002 &&
    Math.abs(crop.height - 1) < 0.002
  );
}

export function normalizeCropRect(crop?: MediaCrop | null): MediaCrop {
  if (!crop) return { x: 0, y: 0, width: 1, height: 1 };
  const x = clamp(Number.isFinite(crop.x) ? crop.x : 0, 0, 1 - MIN_CROP_SIZE);
  const y = clamp(Number.isFinite(crop.y) ? crop.y : 0, 0, 1 - MIN_CROP_SIZE);
  const width = clamp(
    Number.isFinite(crop.width) ? crop.width : 1,
    MIN_CROP_SIZE,
    1 - x,
  );
  const height = clamp(
    Number.isFinite(crop.height) ? crop.height : 1,
    MIN_CROP_SIZE,
    1 - y,
  );
  return {
    x: roundTo(x, 4),
    y: roundTo(y, 4),
    width: roundTo(width, 4),
    height: roundTo(height, 4),
  };
}

export function updateCropRectByHandle(params: {
  startCrop: MediaCrop;
  handle: CropHandle;
  dxNorm: number;
  dyNorm: number;
  aspectRatio?: number | null; // target crop (pixelW / pixelH) divided by media (natW / natH)
  minSize?: number;
}): MediaCrop {
  const { startCrop, handle, dxNorm, dyNorm, minSize = MIN_CROP_SIZE } = params;
  const s = normalizeCropRect(startCrop);

  if (handle === 'move') {
    const x = clamp(s.x + dxNorm, 0, 1 - s.width);
    const y = clamp(s.y + dyNorm, 0, 1 - s.height);
    return {
      x: roundTo(x, 4),
      y: roundTo(y, 4),
      width: s.width,
      height: s.height,
    };
  }

  let left = s.x;
  let right = s.x + s.width;
  let top = s.y;
  let bottom = s.y + s.height;

  if (handle.includes('w')) {
    left = clamp(s.x + dxNorm, 0, right - minSize);
  }
  if (handle.includes('e')) {
    right = clamp(s.x + s.width + dxNorm, left + minSize, 1);
  }
  if (handle.includes('n')) {
    top = clamp(s.y + dyNorm, 0, bottom - minSize);
  }
  if (handle.includes('s')) {
    bottom = clamp(s.y + s.height + dyNorm, top + minSize, 1);
  }

  return normalizeCropRect({
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  });
}

/**
 * Fits a centered normalized crop rectangle for the requested output aspect ratio
 * (`targetPixelRatio = targetW / targetH`) inside a media frame of (`naturalWidth x naturalHeight`).
 */
export function computeCenteredAspectCrop(
  naturalWidth: number,
  naturalHeight: number,
  targetPixelRatio: number,
): MediaCrop {
  const natRatio = Math.max(0.05, naturalWidth) / Math.max(0.05, naturalHeight);
  const safeTarget = Math.max(0.05, targetPixelRatio);

  if (natRatio > safeTarget) {
    // Source is wider than target — trim left/right
    const width = clamp(safeTarget / natRatio, MIN_CROP_SIZE, 1);
    return {
      x: roundTo((1 - width) / 2, 4),
      y: 0,
      width: roundTo(width, 4),
      height: 1,
    };
  }
  // Source is taller than target — trim top/bottom
  const height = clamp(natRatio / safeTarget, MIN_CROP_SIZE, 1);
  return {
    x: 0,
    y: roundTo((1 - height) / 2, 4),
    width: 1,
    height: roundTo(height, 4),
  };
}

/**
 * Computes clean updated layer world dimensions after applying a crop so the image
 * preserves its true cropped aspect ratio without stretching.
 */
export function computeCroppedWorldSize(params: {
  naturalWidth: number;
  naturalHeight: number;
  crop: MediaCrop;
  currentWidth: number;
  currentHeight: number;
}): { width: number; height: number } {
  const { naturalWidth, naturalHeight, crop, currentWidth, currentHeight } = params;
  const c = normalizeCropRect(crop);
  const croppedPxW = Math.max(1, naturalWidth * c.width);
  const croppedPxH = Math.max(1, naturalHeight * c.height);
  const croppedRatio = croppedPxW / croppedPxH;

  // Preserve visual area smoothly around the larger current axis
  const baseArea = Math.max(0.2, currentWidth * currentHeight);
  let nextW = Math.sqrt(baseArea * croppedRatio);
  let nextH = nextW / croppedRatio;

  if (nextW > MAX_CONTENT_SIZE) {
    const k = MAX_CONTENT_SIZE / nextW;
    nextW *= k;
    nextH *= k;
  }
  if (nextH > MAX_CONTENT_SIZE) {
    const k = MAX_CONTENT_SIZE / nextH;
    nextW *= k;
    nextH *= k;
  }
  nextW = Math.max(MIN_CONTENT_SIZE, nextW);
  nextH = Math.max(MIN_CONTENT_SIZE, nextH);

  return { width: roundTo(nextW, 3), height: roundTo(nextH, 3) };
}
