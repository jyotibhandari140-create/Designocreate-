import { STICKMAN_JOINT_IDS } from './stickman';
import type { StickmanJointId, StickmanPose } from './types';

export interface WarpPoint {
  x: number;
  y: number;
}

export interface PhotoWarpOptions {
  /** Blend strength of joint displacement [0..1.5], default 1.0 */
  strength?: number;
  /** Controls locality / falloff stiffness [0.5..3.0]. Higher = tighter around moved joint, default 1.25 */
  falloffPower?: number;
  /** Pin perimeter border points so the image frame stays anchored cleanly */
  pinBorders?: boolean;
  /** Also anchor joints that haven't moved strongly to prevent background drift */
  anchorStaticJoints?: boolean;
}

export interface PhotoWarpConfig {
  basePose: StickmanPose;
  pose: StickmanPose;
  strength: number;
  falloffPower: number;
  pinBorders: boolean;
}

export interface DeformedMesh {
  cols: number;
  rows: number;
  srcVertices: WarpPoint[];
  dstVertices: WarpPoint[];
  /** Flat triangle vertex indices (3 per triangle) */
  triangles: number[];
  /** Maximum joint displacement in normalized coordinates */
  maxJointShift: number;
}

const DEFAULT_OPTIONS: Required<PhotoWarpOptions> = {
  strength: 1.0,
  falloffPower: 1.25,
  pinBorders: true,
  anchorStaticJoints: true,
};

/**
 * 12 perimeter anchor points keep the photograph corners and edges locked
 * cleanly so warped limbs do not tear empty holes along the image border.
 */
const BORDER_ANCHORS: readonly WarpPoint[] = [
  { x: 0, y: 0 },
  { x: 0.33, y: 0 },
  { x: 0.67, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 0.33 },
  { x: 1, y: 0.67 },
  { x: 1, y: 1 },
  { x: 0.67, y: 1 },
  { x: 0.33, y: 1 },
  { x: 0, y: 1 },
  { x: 0, y: 0.67 },
  { x: 0, y: 0.33 },
];

export interface ControlPair {
  src: WarpPoint;
  dst: WarpPoint;
  weightScale: number;
}

/**
 * Builds the source->target control handles from the rest pose (`basePose`)
 * and edited pose (`targetPose`), plus optional pinned border anchors.
 */
export function buildControlPairs(
  basePose: StickmanPose,
  targetPose: StickmanPose,
  options?: PhotoWarpOptions,
): ControlPair[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const pairs: ControlPair[] = [];

  for (const id of STICKMAN_JOINT_IDS) {
    const s = basePose[id];
    const t = targetPose[id];
    if (!s || !t) continue;
    const dx = (t.x - s.x) * opts.strength;
    const dy = (t.y - s.y) * opts.strength;
    // Give head and torso slightly stronger structural authority for natural bends
    const isTorso = id === 'neck' || id === 'leftShoulder' || id === 'rightShoulder' || id === 'leftHip' || id === 'rightHip';
    const isMoved = Math.hypot(dx, dy) > 0.002;
    const weightScale = isMoved ? (isTorso ? 1.3 : 1.15) : opts.anchorStaticJoints ? 0.95 : 0.35;
    pairs.push({
      src: { x: s.x, y: s.y },
      dst: { x: s.x + dx, y: s.y + dy },
      weightScale,
    });
  }

  // Add subtle bone midpoint handles so limbs bend cohesively along their length
  const boneMids: readonly [StickmanJointId, StickmanJointId][] = [
    ['leftShoulder', 'leftElbow'],
    ['leftElbow', 'leftHand'],
    ['rightShoulder', 'rightElbow'],
    ['rightElbow', 'rightHand'],
    ['leftHip', 'leftKnee'],
    ['leftKnee', 'leftFoot'],
    ['rightHip', 'rightKnee'],
    ['rightKnee', 'rightFoot'],
    ['neck', 'leftHip'],
    ['neck', 'rightHip'],
  ];

  for (const [aId, bId] of boneMids) {
    const sa = basePose[aId];
    const sb = basePose[bId];
    const ta = targetPose[aId];
    const tb = targetPose[bId];
    if (!sa || !sb || !ta || !tb) continue;
    const sx = (sa.x + sb.x) * 0.5;
    const sy = (sa.y + sb.y) * 0.5;
    const dx = ((ta.x + tb.x) * 0.5 - sx) * opts.strength;
    const dy = ((ta.y + tb.y) * 0.5 - sy) * opts.strength;
    pairs.push({
      src: { x: sx, y: sy },
      dst: { x: sx + dx, y: sy + dy },
      weightScale: 0.72,
    });
  }

  if (opts.pinBorders) {
    for (const bp of BORDER_ANCHORS) {
      pairs.push({
        src: { x: bp.x, y: bp.y },
        dst: { x: bp.x, y: bp.y },
        weightScale: 1.0,
      });
    }
  }

  return pairs;
}

/**
 * Returns the maximum normalized displacement between two poses.
 */
export function getMaxJointShift(basePose: StickmanPose, targetPose: StickmanPose): number {
  let maxShift = 0;
  for (const id of STICKMAN_JOINT_IDS) {
    const a = basePose[id];
    const b = targetPose[id];
    if (!a || !b) continue;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > maxShift) maxShift = d;
  }
  return maxShift;
}

/**
 * True when any joint has been meaningfully moved relative to the base pose.
 */
export function hasPoseChanged(
  basePose: StickmanPose,
  targetPose: StickmanPose,
  epsilon = 0.0025,
): boolean {
  return getMaxJointShift(basePose, targetPose) > epsilon;
}

/**
 * Moving Least Squares (Similarity) deformation — Schaefer, McPhail & Warren (2006).
 * Preserves local angles and proportions far better than plain radial displacement,
 * so rotating a forearm, tilting a head, or bending a knee bends the photo naturally.
 */
export function deformPointMLS(
  vx: number,
  vy: number,
  pairs: readonly ControlPair[],
  falloffPower = 1.25,
  pinBorders = true,
): WarpPoint {
  // Exact boundary lock when pinBorders is enabled
  if (pinBorders && (vx <= 0.0001 || vx >= 0.9999 || vy <= 0.0001 || vy >= 0.9999)) {
    return { x: vx, y: vy };
  }

  const n = pairs.length;
  if (n === 0) return { x: vx, y: vy };

  const eps = 1e-6;
  const weights = new Float64Array(n);
  let wSum = 0;
  let pxStar = 0;
  let pyStar = 0;
  let qxStar = 0;
  let qyStar = 0;

  for (let i = 0; i < n; i++) {
    const cp = pairs[i];
    const dx = cp.src.x - vx;
    const dy = cp.src.y - vy;
    const dist2 = dx * dx + dy * dy;
    if (dist2 < eps) {
      return { x: cp.dst.x, y: cp.dst.y };
    }
    const w = cp.weightScale / Math.pow(dist2, falloffPower);
    weights[i] = w;
    wSum += w;
    pxStar += w * cp.src.x;
    pyStar += w * cp.src.y;
    qxStar += w * cp.dst.x;
    qyStar += w * cp.dst.y;
  }

  if (wSum <= eps || !Number.isFinite(wSum)) {
    return { x: vx, y: vy };
  }

  pxStar /= wSum;
  pyStar /= wSum;
  qxStar /= wSum;
  qyStar /= wSum;

  // Complex-number Similarity MLS (Schaefer, McPhail & Warren 2006):
  // s = (sum w_i * conj(pHat_i) * qHat_i) / (sum w_i * |pHat_i|^2)
  // f(v) = q* + s * (v - p*)
  // Guarantees exact identity f(v) = v when q_i = p_i and preserves angles/proportions.
  let muS = 0;
  let sRe = 0;
  let sIm = 0;

  for (let i = 0; i < n; i++) {
    const w = weights[i];
    const phx = pairs[i].src.x - pxStar;
    const phy = pairs[i].src.y - pyStar;
    const qhx = pairs[i].dst.x - qxStar;
    const qhy = pairs[i].dst.y - qyStar;

    muS += w * (phx * phx + phy * phy);
    // conj(ph) * qh = (phx - i*phy) * (qhx + i*qhy)
    sRe += w * (phx * qhx + phy * qhy);
    sIm += w * (phx * qhy - phy * qhx);
  }

  if (muS <= 1e-8 || !Number.isFinite(muS)) {
    return { x: vx + (qxStar - pxStar), y: vy + (qyStar - pyStar) };
  }

  const a = sRe / muS;
  const b = sIm / muS;
  const vpx = vx - pxStar;
  const vpy = vy - pyStar;
  const outX = qxStar + (a * vpx - b * vpy);
  const outY = qyStar + (a * vpy + b * vpx);

  if (!Number.isFinite(outX) || !Number.isFinite(outY)) {
    return { x: vx, y: vy };
  }

  return {
    x: Math.max(-0.25, Math.min(1.25, outX)),
    y: Math.max(-0.25, Math.min(1.25, outY)),
  };
}

/**
 * Generates a normalized triangle mesh deformed by Similarity MLS.
 */
export function computeDeformedMesh(
  cols: number,
  rows: number,
  basePose: StickmanPose,
  targetPose: StickmanPose,
  options?: PhotoWarpOptions,
): DeformedMesh {
  const safeCols = Math.max(4, Math.min(60, Math.round(cols)));
  const safeRows = Math.max(4, Math.min(60, Math.round(rows)));
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const maxJointShift = getMaxJointShift(basePose, targetPose);
  const changed = maxJointShift > 0.0005 && Math.abs(opts.strength) > 0.001;
  const pairs = changed ? buildControlPairs(basePose, targetPose, opts) : [];

  const srcVertices: WarpPoint[] = [];
  const dstVertices: WarpPoint[] = [];

  for (let r = 0; r <= safeRows; r++) {
    const v = r / safeRows;
    for (let c = 0; c <= safeCols; c++) {
      const u = c / safeCols;
      srcVertices.push({ x: u, y: v });
      if (!changed) {
        dstVertices.push({ x: u, y: v });
      } else {
        dstVertices.push(deformPointMLS(u, v, pairs, opts.falloffPower, opts.pinBorders));
      }
    }
  }

  const stride = safeCols + 1;
  const triangles: number[] = [];
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const tl = r * stride + c;
      const tr = tl + 1;
      const bl = (r + 1) * stride + c;
      const br = bl + 1;
      // Two triangles per quad
      triangles.push(tl, tr, br);
      triangles.push(tl, br, bl);
    }
  }

  return { cols: safeCols, rows: safeRows, srcVertices, dstVertices, triangles, maxJointShift };
}

/**
 * Draws a single textured affine-mapped triangle onto a 2D canvas context
 * with a small outward bleed to eliminate sub-pixel hairline seams.
 */
function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number,
) {
  const denom = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
  if (Math.abs(denom) < 1e-6) return;

  // Skip severely folded/degenerate triangles so extreme bends don't leave dark streaks
  const dstArea = (dx1 - dx0) * (dy2 - dy0) - (dx2 - dx0) * (dy1 - dy0);
  if (dstArea * denom <= 0) return;

  // Small centroid expansion avoids visible anti-aliasing seams between stretched triangles
  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const bleed = 1.15;
  const expand = (x: number, y: number): [number, number] => {
    const vx = x - cx;
    const vy = y - cy;
    const len = Math.hypot(vx, vy);
    if (len < 1e-4) return [x, y];
    return [x + (vx / len) * bleed, y + (vy / len) * bleed];
  };

  const [ex0, ey0] = expand(dx0, dy0);
  const [ex1, ey1] = expand(dx1, dy1);
  const [ex2, ey2] = expand(dx2, dy2);

  // Solve affine transform: dst = [a c e; b d f] * src
  const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / denom;
  const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / denom;
  const c = ((sx1 - sx0) * (dx2 - dx0) - (sx2 - sx0) * (dx1 - dx0)) / denom;
  const d = ((sx1 - sx0) * (dy2 - dy0) - (sx2 - sx0) * (dy1 - dy0)) / denom;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - d * sy0;

  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(d)) {
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

export interface RenderWarpedPhotoParams {
  canvas: HTMLCanvasElement;
  img: HTMLImageElement;
  basePose: StickmanPose;
  targetPose: StickmanPose;
  options?: PhotoWarpOptions;
  /** Mesh resolution — use ~18x22 during live drag, ~26x32 for crisp commit */
  cols?: number;
  rows?: number;
  /** Optional debug wireframe overlay */
  showMesh?: boolean;
}

/**
 * Renders the visibly warped photograph into the provided HTMLCanvasElement.
 * Original `img` pixels remain completely untouched.
 */
export function renderWarpedPhotoToCanvas({
  canvas,
  img,
  basePose,
  targetPose,
  options,
  cols = 20,
  rows = 24,
  showMesh = false,
}: RenderWarpedPhotoParams): { warped: boolean; maxJointShift: number } {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { warped: false, maxJointShift: 0 };

  const iw = img.naturalWidth || canvas.width || 1;
  const ih = img.naturalHeight || canvas.height || 1;
  const cw = canvas.width;
  const ch = canvas.height;

  ctx.clearRect(0, 0, cw, ch);

  const opts = { ...DEFAULT_OPTIONS, ...options };
  const changed = hasPoseChanged(basePose, targetPose) && Math.abs(opts.strength) > 0.001;

  if (!changed) {
    ctx.drawImage(img, 0, 0, iw, ih, 0, 0, cw, ch);
    return { warped: false, maxJointShift: 0 };
  }

  // Paint base image underneath so stretched or skipped triangles never expose dark canvas void
  ctx.drawImage(img, 0, 0, iw, ih, 0, 0, cw, ch);

  // Scale transform maps canvas coords cleanly if canvas resolution differs from natural img size
  const mesh = computeDeformedMesh(cols, rows, basePose, targetPose, opts);
  const { srcVertices, dstVertices, triangles } = mesh;

  // Draw on a normalized temp source? Better: draw triangle directly using canvas-space src coords!
  // Create a cached-size offscreen source if cw/ch != iw/ih so affine transform matches drawImage(img, 0, 0).
  let srcDrawable: CanvasImageSource = img;
  let sxScale = iw;
  let syScale = ih;
  if (Math.abs(iw - cw) > 2 || Math.abs(ih - ch) > 2) {
    const tmp = document.createElement('canvas');
    tmp.width = cw;
    tmp.height = ch;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.drawImage(img, 0, 0, iw, ih, 0, 0, cw, ch);
      srcDrawable = tmp;
      sxScale = cw;
      syScale = ch;
    }
  }

  for (let i = 0; i < triangles.length; i += 3) {
    const i0 = triangles[i];
    const i1 = triangles[i + 1];
    const i2 = triangles[i + 2];
    const s0 = srcVertices[i0];
    const s1 = srcVertices[i1];
    const s2 = srcVertices[i2];
    const d0 = dstVertices[i0];
    const d1 = dstVertices[i1];
    const d2 = dstVertices[i2];

    drawTexturedTriangle(
      ctx,
      srcDrawable,
      s0.x * sxScale,
      s0.y * syScale,
      s1.x * sxScale,
      s1.y * syScale,
      s2.x * sxScale,
      s2.y * syScale,
      d0.x * cw,
      d0.y * ch,
      d1.x * cw,
      d1.y * ch,
      d2.x * cw,
      d2.y * ch,
    );
  }

  if (showMesh) {
    ctx.save();
    ctx.strokeStyle = 'rgba(35, 226, 184, 0.32)';
    ctx.lineWidth = Math.max(0.75, cw / 900);
    ctx.beginPath();
    for (let i = 0; i < triangles.length; i += 3) {
      const d0 = dstVertices[triangles[i]];
      const d1 = dstVertices[triangles[i + 1]];
      const d2 = dstVertices[triangles[i + 2]];
      ctx.moveTo(d0.x * cw, d0.y * ch);
      ctx.lineTo(d1.x * cw, d1.y * ch);
      ctx.lineTo(d2.x * cw, d2.y * ch);
      ctx.closePath();
    }
    ctx.stroke();
    ctx.restore();
  }

  return { warped: true, maxJointShift: mesh.maxJointShift };
}

/**
 * Generates a high-quality PNG data URL of the warped photograph for committing
 * to a Designocreate ImageLayer while keeping the original photo untouched.
 */
export function renderWarpedPhotoDataUrl(
  img: HTMLImageElement,
  basePose: StickmanPose,
  targetPose: StickmanPose,
  options?: PhotoWarpOptions,
  maxDimension = 1200,
): string {
  const iw = img.naturalWidth || 800;
  const ih = img.naturalHeight || 1000;
  const scale = Math.min(1, maxDimension / Math.max(iw, ih));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.round(iw * scale));
  canvas.height = Math.max(64, Math.round(ih * scale));

  renderWarpedPhotoToCanvas({
    canvas,
    img,
    basePose,
    targetPose,
    options,
    cols: 26,
    rows: 32,
  });

  return canvas.toDataURL('image/png');
}
