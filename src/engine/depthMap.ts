import { clamp } from './timelineMath';

/**
 * Pure heuristic generator mapping RGBA pixels of a single flat photo to a normalized
 * grayscale height/depth buffer (255 = foreground/near, 0 = background/far).
 * Truthfully implements 2.5D relief estimation (luminance contrast + center salience + vertical gradient),
 * not 360-degree 3D mesh reconstruction.
 */
export function computeDepthPixelBuffer(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bias = 0,
): Uint8ClampedArray {
  const total = Math.max(0, width * height);
  const out = new Uint8ClampedArray(total * 4);
  if (total === 0 || rgba.length < total * 4) return out;

  const safeBias = clamp(bias, -1, 1);
  for (let y = 0; y < height; y++) {
    const ny = height > 1 ? y / (height - 1) : 0.5;
    // Lower/mid frame typically lies closer to viewer in standard perspective scenes
    const horizonWeight = ny * 0.28;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const a = rgba[idx + 3];

      const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const nx = width > 1 ? (x / (width - 1)) * 2 - 1 : 0;
      const nyCentered = ny * 2 - 1;
      const radialDist = Math.min(1, Math.hypot(nx, nyCentered * 0.85));
      const centerSalience = (1 - radialDist) * 0.34;

      const depthNorm = clamp(luma * 0.48 + centerSalience + horizonWeight + safeBias * 0.25, 0, 1);
      const val = Math.round(depthNorm * 255);
      out[idx] = val;
      out[idx + 1] = val;
      out[idx + 2] = val;
      out[idx + 3] = a;
    }
  }
  return out;
}

export async function buildDepthMapDataUrl(
  imageSrc: string,
  options: { maxSize?: number; bias?: number } = {},
): Promise<string | null> {
  if (typeof document === 'undefined' || !imageSrc) return null;
  const maxSize = Math.max(32, Math.min(512, options.maxSize ?? 192));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = imageSrc;
    });

    const scale = Math.min(1, maxSize / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(8, Math.round((img.naturalWidth || maxSize) * scale));
    const h = Math.max(8, Math.round((img.naturalHeight || maxSize) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const depthRgba = computeDepthPixelBuffer(imgData.data, w, h, options.bias ?? 0);
    const nextData = new ImageData(new Uint8ClampedArray(depthRgba), w, h);
    ctx.putImageData(nextData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}
