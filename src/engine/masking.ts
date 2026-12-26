import type { LayerMaskConfig, LayerMaskType, TrackMatteType } from './types';

export const DEFAULT_LAYER_MASK: LayerMaskConfig = {
  enabled: false,
  type: 'rect',
  x: 0,
  y: 0,
  width: 1.0,
  height: 1.0,
  rotation: 0,
  feather: 0,
  expansion: 0,
  opacity: 100,
  invert: false,
};

export const MASK_SHAPES: readonly { id: LayerMaskType; label: string }[] = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'ellipse', label: 'Ellipse' },
  { id: 'rounded', label: 'Rounded' },
  { id: 'star', label: 'Star' },
];

export const TRACK_MATTE_OPTIONS: readonly {
  id: TrackMatteType;
  label: string;
  description: string;
}[] = [
  { id: 'alpha', label: 'Alpha Matte', description: 'Show where matte layer is opaque' },
  { id: 'invertAlpha', label: 'Inverted Alpha', description: 'Show where matte layer is transparent' },
  { id: 'luma', label: 'Luma Matte', description: 'Show where matte layer is bright' },
  { id: 'invertLuma', label: 'Inverted Luma', description: 'Show where matte layer is dark' },
];

/**
 * Calculates mask alpha coverage [0..1] at normalized UV [0..1]
 * with center at (0.5 + mask.x/2, 0.5 - mask.y/2).
 */
export function computeMaskSample(u: number, v: number, mask: LayerMaskConfig): number {
  if (!mask.enabled) return 1.0;

  // Convert UV [0..1] to centered coordinates [-1..1]
  const cx = 0.5 + (mask.x || 0) * 0.5;
  const cy = 0.5 - (mask.y || 0) * 0.5;
  let dx = (u - cx) * 2;
  let dy = (v - cy) * 2;

  // Apply mask rotation (degrees CCW)
  const rad = ((mask.rotation || 0) * Math.PI) / 180;
  const cosA = Math.cos(-rad);
  const sinA = Math.sin(-rad);
  const rx = dx * cosA - dy * sinA;
  const ry = dx * sinA + dy * cosA;

  // Mask dimensions with expansion factor
  const expFactor = 1 + (mask.expansion || 0) / 100;
  const halfW = Math.max(0.02, (mask.width || 1) * expFactor);
  const halfH = Math.max(0.02, (mask.height || 1) * expFactor);
  const featherNorm = Math.max(0.001, (mask.feather || 0) / 100);

  let dist = 0;
  switch (mask.type) {
    case 'ellipse': {
      const qx = rx / halfW;
      const qy = ry / halfH;
      dist = Math.hypot(qx, qy) - 1.0;
      break;
    }
    case 'rounded': {
      const qx = Math.max(0, Math.abs(rx) - halfW * 0.7);
      const qy = Math.max(0, Math.abs(ry) - halfH * 0.7);
      const cornerDist = Math.hypot(qx, qy) - halfW * 0.3;
      dist = cornerDist;
      break;
    }
    case 'star': {
      const r = Math.hypot(rx, ry);
      const angle = Math.atan2(ry, rx);
      const starMod = 0.7 + 0.3 * Math.cos(angle * 5);
      dist = r / (halfW * starMod) - 1.0;
      break;
    }
    case 'rect':
    default: {
      const qx = Math.abs(rx) - halfW;
      const qy = Math.abs(ry) - halfH;
      dist = Math.max(qx, qy);
      break;
    }
  }

  // Soft feather ramp: smoothstep across feather boundary
  let coverage = 1.0 - Math.max(0, Math.min(1, dist / featherNorm));
  if (mask.invert) {
    coverage = 1.0 - coverage;
  }
  const maskOp = Math.max(0, Math.min(1, (mask.opacity ?? 100) / 100));
  return 1.0 - (1.0 - coverage) * maskOp;
}
