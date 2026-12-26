import { computeMaskSample } from './masking';
import type { Layer, LayerMaskConfig } from './types';

export interface LayerHitCandidate {
  layerId: string;
  z: number;
  renderOrder: number;
  uvX: number;
  uvY: number;
  worldWidth: number;
  worldHeight: number;
  contentWidth: number;
  contentHeight: number;
  layerType: Layer['type'];
  mask?: LayerMaskConfig;
}

/**
 * Sorts raycast hits strictly front-to-back to match WebGL transparent draw order
 * (`renderOrder = layerIndex * 2`) and the Layers panel stack: higher `renderOrder`
 * draws on top regardless of parallax Z, with higher Z breaking ties.
 */
export function sortLayerHitsTopmost<T extends { z: number; renderOrder: number }>(
  hits: readonly T[],
): T[] {
  return [...hits].sort((a, b) => {
    const dro = b.renderOrder - a.renderOrder;
    if (dro !== 0) return dro;
    return b.z - a.z;
  });
}

/**
 * Maps Three.js PlaneGeometry UV coordinates (`uvX`, `uvY` in [0, 1], origin bottom-left)
 * into 2D HTMLCanvas pixel coordinates (`px`, `py`, origin top-left).
 */
export function uvToCanvasPixel(
  uvX: number,
  uvY: number,
  canvasWidth: number,
  canvasHeight: number,
): { px: number; py: number } {
  const safeW = Math.max(1, canvasWidth);
  const safeH = Math.max(1, canvasHeight);
  const u = Math.max(0, Math.min(0.999999, uvX));
  const v = Math.max(0, Math.min(0.999999, uvY));
  return {
    px: Math.min(safeW - 1, Math.max(0, Math.floor(u * safeW))),
    py: Math.min(safeH - 1, Math.max(0, Math.floor((1 - v) * safeH))),
  };
}

/**
 * Checks whether a PlaneGeometry UV lies inside the tight `contentWidth x contentHeight` box
 * centered inside `(worldWidth x worldHeight)` (excluding outer shadow/padding margins).
 */
export function isUvInsideContentBox(
  uvX: number,
  uvY: number,
  worldWidth: number,
  worldHeight: number,
  contentWidth: number,
  contentHeight: number,
): boolean {
  if (worldWidth <= 0 || worldHeight <= 0) return false;
  const rx = Math.min(1, Math.max(0.05, contentWidth / worldWidth));
  const ry = Math.min(1, Math.max(0.05, contentHeight / worldHeight));
  const minU = (1 - rx) / 2;
  const maxU = 1 - minU;
  const minV = (1 - ry) / 2;
  const maxV = 1 - minV;
  return uvX >= minU && uvX <= maxU && uvY >= minV && uvY <= maxV;
}

/**
 * Samples pixel alpha in a small neighborhood radius around `(px, py)` so thin strokes,
 * text glyphs, and stickman limbs remain forgiving to select while transparent margins
 * pass clicks through to layers underneath.
 */
export function hasOpaquePixelNear(
  sampleAlpha: (x: number, y: number) => number,
  px: number,
  py: number,
  width: number,
  height: number,
  radiusPx = 4,
  minAlpha = 12,
): boolean {
  if (width <= 0 || height <= 0) return false;
  const cx = Math.min(width - 1, Math.max(0, Math.round(px)));
  const cy = Math.min(height - 1, Math.max(0, Math.round(py)));
  if (sampleAlpha(cx, cy) >= minAlpha) return true;

  if (radiusPx <= 0) return false;
  const r = Math.max(1, Math.round(radiusPx));
  const rings: number[] = [];
  if (r <= 3) {
    for (let k = 1; k <= r; k++) rings.push(k);
  } else {
    const step = Math.max(2, Math.round(r / 3));
    for (let k = 2; k < r; k += step) rings.push(k);
    rings.push(r);
  }
  for (const ring of rings) {
    const diag = Math.max(1, Math.round(ring * 0.7));
    const offsets: Array<[number, number]> = [
      [ring, 0],
      [-ring, 0],
      [0, ring],
      [0, -ring],
      [diag, diag],
      [-diag, diag],
      [diag, -diag],
      [-diag, -diag],
    ];
    for (const [dx, dy] of offsets) {
      const sx = Math.min(width - 1, Math.max(0, cx + dx));
      const sy = Math.min(height - 1, Math.max(0, cy + dy));
      if (sampleAlpha(sx, sy) >= minAlpha) return true;
    }
  }
  return false;
}

/**
 * Evaluates whether a candidate hit is visibly hit at its UV coordinate, respecting
 * optional analytical masks and pixel opacity.
 */
export function isCandidateVisiblyHit(
  candidate: LayerHitCandidate,
  checkOpaquePixel: (candidate: LayerHitCandidate) => boolean | null,
): boolean {
  if (candidate.mask?.enabled) {
    const maskAlpha = computeMaskSample(candidate.uvX, candidate.uvY, candidate.mask);
    if (maskAlpha < 0.08) return false;
  }
  const pixelOpaque = checkOpaquePixel(candidate);
  if (pixelOpaque !== null) {
    return pixelOpaque;
  }
  // Fallback when direct pixel readback is unavailable (e.g. tainted cross-origin media)
  return isUvInsideContentBox(
    candidate.uvX,
    candidate.uvY,
    candidate.worldWidth,
    candidate.worldHeight,
    candidate.contentWidth,
    candidate.contentHeight,
  );
}

/**
 * Selects the topmost layer from raycast intersections:
 * Pass 1 picks the frontmost visible opaque hit.
 * Pass 2 falls back to tight text/stickman content bounds only when no opaque layer lies behind.
 */
export function pickTopmostLayerId(
  candidates: readonly LayerHitCandidate[],
  checkOpaquePixel: (candidate: LayerHitCandidate) => boolean | null,
): string | null {
  if (candidates.length === 0) return null;
  const sorted = sortLayerHitsTopmost(candidates);

  for (const c of sorted) {
    if (isCandidateVisiblyHit(c, checkOpaquePixel)) {
      return c.layerId;
    }
  }

  for (const c of sorted) {
    if (c.layerType !== 'text' && c.layerType !== 'stickman') continue;
    if (c.mask?.enabled && computeMaskSample(c.uvX, c.uvY, c.mask) < 0.08) continue;
    if (
      isUvInsideContentBox(
        c.uvX,
        c.uvY,
        c.worldWidth,
        c.worldHeight,
        c.contentWidth,
        c.contentHeight,
      )
    ) {
      return c.layerId;
    }
  }

  return null;
}
