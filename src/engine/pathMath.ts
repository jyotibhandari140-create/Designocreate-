import { createId, roundTo } from './animation';
import type { PathPoint, VectorPathData } from './types';

export interface PathBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function createPathPoint(
  x: number,
  y: number,
  inX = 0,
  inY = 0,
  outX = 0,
  outY = 0,
): PathPoint {
  return {
    id: createId('pt'),
    x: roundTo(x, 3),
    y: roundTo(y, 3),
    inX: roundTo(inX, 3),
    inY: roundTo(inY, 3),
    outX: roundTo(outX, 3),
    outY: roundTo(outY, 3),
  };
}

function cubicPoint(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const inv = 1 - t;
  return (
    inv * inv * inv * p0 +
    3 * inv * inv * t * p1 +
    3 * inv * t * t * p2 +
    t * t * t * p3
  );
}

/**
 * Computes conservative visual bounds of a bezier path by sampling each cubic segment.
 */
export function computePathBounds(path: VectorPathData): PathBounds {
  const pts = path.points;
  if (pts.length === 0) {
    return { minX: -1, maxX: 1, minY: -1, maxY: 1, width: 2, height: 2, centerX: 0, centerY: 0 };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  const segCount = path.closed ? pts.length : Math.max(0, pts.length - 1);
  if (segCount === 0) {
    include(pts[0].x, pts[0].y);
  } else {
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      for (let s = 0; s <= 16; s++) {
        const t = s / 16;
        include(
          cubicPoint(a.x, a.x + a.outX, b.x + b.inX, b.x, t),
          cubicPoint(a.y, a.y + a.outY, b.y + b.inY, b.y, t),
        );
      }
    }
  }

  const width = Math.max(0.4, maxX - minX);
  const height = Math.max(0.4, maxY - minY);
  return {
    minX,
    maxX,
    minY,
    maxY,
    width,
    height,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Re-centers a world-space drawn path around its bounding-box center so
 * the resulting ShapeLayer has its pivot cleanly at (centerX, centerY).
 */
export function normalizePathToLocal(path: VectorPathData): {
  localPath: VectorPathData;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
} {
  const b = computePathBounds(path);
  return {
    localPath: {
      closed: path.closed,
      points: path.points.map((pt) => ({
        ...pt,
        x: roundTo(pt.x - b.centerX, 3),
        y: roundTo(pt.y - b.centerY, 3),
      })),
    },
    centerX: roundTo(b.centerX, 3),
    centerY: roundTo(b.centerY, 3),
    width: roundTo(b.width, 3),
    height: roundTo(b.height, 3),
  };
}

export function movePathPoint(path: VectorPathData, pointId: string, x: number, y: number): VectorPathData {
  return {
    ...path,
    points: path.points.map((pt) =>
      pt.id === pointId ? { ...pt, x: roundTo(x, 3), y: roundTo(y, 3) } : pt,
    ),
  };
}

export function movePathHandle(
  path: VectorPathData,
  pointId: string,
  handle: 'in' | 'out',
  relX: number,
  relY: number,
  mirror = true,
): VectorPathData {
  return {
    ...path,
    points: path.points.map((pt) => {
      if (pt.id !== pointId) return pt;
      const rx = roundTo(relX, 3);
      const ry = roundTo(relY, 3);
      if (handle === 'out') {
        return {
          ...pt,
          outX: rx,
          outY: ry,
          ...(mirror ? { inX: roundTo(-rx, 3), inY: roundTo(-ry, 3) } : {}),
        };
      }
      return {
        ...pt,
        inX: rx,
        inY: ry,
        ...(mirror ? { outX: roundTo(-rx, 3), outY: roundTo(-ry, 3) } : {}),
      };
    }),
  };
}

export function togglePathClosed(path: VectorPathData): VectorPathData {
  return { ...path, closed: !path.closed };
}

export function deletePathPoint(path: VectorPathData, pointId: string): VectorPathData {
  if (path.points.length <= 2) return path;
  return {
    ...path,
    points: path.points.filter((pt) => pt.id !== pointId),
  };
}

/**
 * Inserts a new smooth anchor point halfway along segment [segmentIndex -> next]
 * using de Casteljau subdivision so the curve shape stays exact.
 */
export function splitPathSegment(path: VectorPathData, segmentIndex: number): {
  path: VectorPathData;
  newPointId: string;
} {
  const pts = path.points;
  const maxSeg = path.closed ? pts.length : pts.length - 1;
  if (segmentIndex < 0 || segmentIndex >= maxSeg || pts.length < 2) {
    return { path, newPointId: '' };
  }

  const nextIdx = (segmentIndex + 1) % pts.length;
  const a = pts[segmentIndex];
  const b = pts[nextIdx];

  const p0x = a.x, p0y = a.y;
  const p1x = a.x + a.outX, p1y = a.y + a.outY;
  const p2x = b.x + b.inX, p2y = b.y + b.inY;
  const p3x = b.x, p3y = b.y;

  const q0x = (p0x + p1x) / 2, q0y = (p0y + p1y) / 2;
  const q1x = (p1x + p2x) / 2, q1y = (p1y + p2y) / 2;
  const q2x = (p2x + p3x) / 2, q2y = (p2y + p3y) / 2;

  const r0x = (q0x + q1x) / 2, r0y = (q0y + q1y) / 2;
  const r1x = (q1x + q2x) / 2, r1y = (q1y + q2y) / 2;

  const mx = (r0x + r1x) / 2, my = (r0y + r1y) / 2;

  const midPoint = createPathPoint(
    mx,
    my,
    r0x - mx,
    r0y - my,
    r1x - mx,
    r1y - my,
  );

  const nextPts = pts.map((pt, i) => {
    if (i === segmentIndex) {
      return { ...pt, outX: roundTo(q0x - pt.x, 3), outY: roundTo(q0y - pt.y, 3) };
    }
    if (i === nextIdx) {
      return { ...pt, inX: roundTo(q2x - pt.x, 3), inY: roundTo(q2y - pt.y, 3) };
    }
    return pt;
  });

  nextPts.splice(segmentIndex + 1, 0, midPoint);
  return {
    path: { ...path, points: nextPts },
    newPointId: midPoint.id,
  };
}

/**
 * Generates an SVG path `d` attribute for preview overlays or export.
 * Expects a coordinate mapper from layer-local world units to screen pixels.
 */
export function pathToSvgD(
  path: VectorPathData,
  mapPoint: (x: number, y: number) => { x: number; y: number },
): string {
  const pts = path.points;
  if (pts.length === 0) return '';
  const start = mapPoint(pts[0].x, pts[0].y);
  let d = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)}`;

  const segCount = path.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const c1 = mapPoint(a.x + a.outX, a.y + a.outY);
    const c2 = mapPoint(b.x + b.inX, b.y + b.inY);
    const end = mapPoint(b.x, b.y);
    d += ` C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${c2.x.toFixed(2)} ${c2.y.toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  if (path.closed && pts.length > 1) {
    d += ' Z';
  }
  return d;
}

/**
 * Creates a pleasing curved default ribbon/wave path if a user adds a path directly.
 */
export function createSampleWavePath(): VectorPathData {
  return {
    closed: true,
    points: [
      createPathPoint(-2.2, -0.6, -0.2, 0.5, 0.5, 0.9),
      createPathPoint(0.0, 0.85, -0.9, 0.1, 0.9, -0.1),
      createPathPoint(2.2, -0.45, -0.6, 0.85, 0.2, -0.6),
      createPathPoint(0.0, -1.1, 0.9, 0.15, -0.9, 0.2),
    ],
  };
}

function cubicDerivative(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const inv = 1 - t;
  return (
    3 * inv * inv * (p1 - p0) +
    6 * inv * t * (p2 - p1) +
    3 * t * t * (p3 - p2)
  );
}

/**
 * Evaluates a cubic bezier VectorPathData at normalized progress t in [0..1]
 * using arc-length approximation so objects glide at constant speed along curves.
 */
export function samplePathPointAndTangent(
  path: VectorPathData,
  tInput: number,
): { x: number; y: number; dx: number; dy: number; angleDeg: number } {
  const pts = path.points;
  if (pts.length === 0) {
    return { x: 0, y: 0, dx: 1, dy: 0, angleDeg: 0 };
  }
  if (pts.length === 1) {
    return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0, angleDeg: 0 };
  }

  const t = Math.max(0, Math.min(1, Number.isFinite(tInput) ? tInput : 0));
  const segCount = path.closed ? pts.length : pts.length - 1;
  const subSamples = 16;

  // Build cumulative arc-length table for smooth uniform-speed traversal
  const lengths: number[] = [0];
  let totalLen = 0;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    let prevX = a.x;
    let prevY = a.y;
    for (let s = 1; s <= subSamples; s++) {
      const u = s / subSamples;
      const px = cubicPoint(a.x, a.x + a.outX, b.x + b.inX, b.x, u);
      const py = cubicPoint(a.y, a.y + a.outY, b.y + b.inY, b.y, u);
      totalLen += Math.hypot(px - prevX, py - prevY);
      lengths.push(totalLen);
      prevX = px;
      prevY = py;
    }
  }

  let segIdx = 0;
  let localU = 0;

  if (totalLen < 1e-4) {
    return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0, angleDeg: 0 };
  }

  const targetLen = t * totalLen;
  // Find segment sub-interval matching targetLen
  let lo = 0;
  let hi = lengths.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (lengths[mid] <= targetLen) lo = mid;
    else hi = mid;
  }
  const segLen = Math.max(1e-6, lengths[hi] - lengths[lo]);
  const frac = (targetLen - lengths[lo]) / segLen;
  const globalStep = lo + frac;
  segIdx = Math.min(segCount - 1, Math.floor(globalStep / subSamples));
  localU = (globalStep - segIdx * subSamples) / subSamples;

  const a = pts[segIdx];
  const b = pts[(segIdx + 1) % pts.length];
  const x = cubicPoint(a.x, a.x + a.outX, b.x + b.inX, b.x, localU);
  const y = cubicPoint(a.y, a.y + a.outY, b.y + b.inY, b.y, localU);
  const dx = cubicDerivative(a.x, a.x + a.outX, b.x + b.inX, b.x, localU);
  const dy = cubicDerivative(a.y, a.y + a.outY, b.y + b.inY, b.y, localU);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

  return {
    x: roundTo(x, 3),
    y: roundTo(y, 3),
    dx: roundTo(dx, 3),
    dy: roundTo(dy, 3),
    angleDeg: roundTo(angleDeg, 2),
  };
}

export function reversePath(path: VectorPathData): VectorPathData {
  return {
    ...path,
    points: [...path.points].reverse().map((pt) => ({
      ...pt,
      inX: pt.outX,
      inY: pt.outY,
      outX: pt.inX,
      outY: pt.inY,
    })),
  };
}

export type MotionPathPresetId = 'arc' | 'scurve' | 'orbit' | 'infinity' | 'wave' | 'diagonal';

export const MOTION_PATH_PRESETS: readonly {
  id: MotionPathPresetId;
  label: string;
}[] = [
  { id: 'arc', label: 'Arc Lift' },
  { id: 'scurve', label: 'S-Curve' },
  { id: 'orbit', label: 'Orbit Loop' },
  { id: 'infinity', label: 'Infinity ∞' },
  { id: 'wave', label: 'Wave Float' },
  { id: 'diagonal', label: 'Diagonal' },
] as const;

export function createMotionPathPreset(kind: MotionPathPresetId): VectorPathData {
  if (kind === 'arc') {
    return {
      closed: false,
      points: [
        createPathPoint(-4.0, -1.2, 0, 0, 1.4, 2.2),
        createPathPoint(0.0, 1.8, -1.6, 0, 1.6, 0),
        createPathPoint(4.0, -1.2, -1.4, 2.2, 0, 0),
      ],
    };
  }
  if (kind === 'scurve') {
    return {
      closed: false,
      points: [
        createPathPoint(-4.2, -1.6, 0, 0, 1.8, 0.2),
        createPathPoint(0.0, 0.0, -1.2, -1.8, 1.2, 1.8),
        createPathPoint(4.2, 1.6, -1.8, -0.2, 0, 0),
      ],
    };
  }
  if (kind === 'orbit') {
    const rx = 3.2;
    const ry = 1.9;
    const k = 0.55228475;
    return {
      closed: true,
      points: [
        createPathPoint(0, ry, -rx * k, 0, rx * k, 0),
        createPathPoint(rx, 0, 0, ry * k, 0, -ry * k),
        createPathPoint(0, -ry, rx * k, 0, -rx * k, 0),
        createPathPoint(-rx, 0, 0, -ry * k, 0, ry * k),
      ],
    };
  }
  if (kind === 'infinity') {
    return {
      closed: true,
      points: [
        createPathPoint(0, 0, -1.4, -1.6, 1.4, 1.6),
        createPathPoint(3.6, 0, 0, 1.8, 0, -1.8),
        createPathPoint(0, 0, 1.4, -1.6, -1.4, 1.6),
        createPathPoint(-3.6, 0, 0, 1.8, 0, -1.8),
      ],
    };
  }
  if (kind === 'wave') {
    return {
      closed: false,
      points: [
        createPathPoint(-4.4, 0, 0, 0, 0.8, 1.8),
        createPathPoint(-2.2, 0, -0.8, 1.8, 0.8, -1.8),
        createPathPoint(0, 0, -0.8, -1.8, 0.8, 1.8),
        createPathPoint(2.2, 0, -0.8, 1.8, 0.8, -1.8),
        createPathPoint(4.4, 0, -0.8, -1.8, 0, 0),
      ],
    };
  }
  return {
    closed: false,
    points: [
      createPathPoint(-4.2, -2.0, 0, 0, 1.2, 0.4),
      createPathPoint(4.2, 2.0, -1.2, -0.4, 0, 0),
    ],
  };
}

