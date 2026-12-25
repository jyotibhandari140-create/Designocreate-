export interface TouchPoint {
  x: number;
  y: number;
}

export const MIN_STAGE_ZOOM = 0.5;
export const MAX_STAGE_ZOOM = 3;

export function clampStageZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Number(Math.max(MIN_STAGE_ZOOM, Math.min(MAX_STAGE_ZOOM, zoom)).toFixed(3));
}

export function exceedsTouchThreshold(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  thresholdPx = 5,
): boolean {
  return Math.hypot(currentX - startX, currentY - startY) > thresholdPx;
}

export function computeTwoFingerMidpointAndDistance(a: TouchPoint, b: TouchPoint): {
  midX: number;
  midY: number;
  distance: number;
} {
  return {
    midX: (a.x + b.x) / 2,
    midY: (a.y + b.y) / 2,
    distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
  };
}

export function computePinchZoomPan(params: {
  startZoom: number;
  startPanX: number;
  startPanY: number;
  startMidX: number;
  startMidY: number;
  startDistance: number;
  currentMidX: number;
  currentMidY: number;
  currentDistance: number;
  maxPanPx?: number;
}): {
  zoom: number;
  panX: number;
  panY: number;
} {
  const {
    startZoom,
    startPanX,
    startPanY,
    startMidX,
    startMidY,
    startDistance,
    currentMidX,
    currentMidY,
    currentDistance,
    maxPanPx = 420,
  } = params;

  const scaleRatio = Math.max(0.25, currentDistance / Math.max(1, startDistance));
  const zoom = clampStageZoom(startZoom * scaleRatio);
  const rawPanX = startPanX + (currentMidX - startMidX);
  const rawPanY = startPanY + (currentMidY - startMidY);
  const panX = Math.round(Math.max(-maxPanPx, Math.min(maxPanPx, rawPanX)));
  const panY = Math.round(Math.max(-maxPanPx, Math.min(maxPanPx, rawPanY)));

  return { zoom, panX, panY };
}

/**
 * Ensures the playhead sits inside [inPoint, outPoint) when a new layer/text is inserted
 * so the newly created layer is immediately visible on the 2.5D preview stage.
 */
export function clampTimeIntoClip(
  currentTime: number,
  inPoint: number,
  outPoint: number,
): number {
  const safeIn = Math.max(0, inPoint);
  const safeOut = Math.max(safeIn + 0.05, outPoint);
  if (currentTime >= safeIn && currentTime < safeOut) {
    return currentTime;
  }
  const margin = Math.min(0.15, (safeOut - safeIn) * 0.25);
  return Number((safeIn + margin).toFixed(3));
}
