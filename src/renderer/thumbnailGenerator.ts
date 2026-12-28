import {
  evaluateEffectiveBackground,
  evaluateEffectiveCamera,
  evaluateLayer,
  evaluateLayerEffects,
  evaluateLighting,
  getStageDimensions,
} from '../engine/animation';
import { computeRangeVisualSignature } from '../engine/thumbnails';
import { evaluateLayerTransition } from '../engine/transitions';
import type { AspectRatio, Layer, Project, ProjectBackground, StickmanJointId } from '../engine/types';

interface CacheEntry {
  signature: string;
  dataUrl: string;
}

const MAX_CACHE_ENTRIES = 96;
const MAX_IMAGE_CACHE_ENTRIES = 48;
const MAX_FAILED_CACHE_ENTRIES = 64;
const thumbnailCache = new Map<string, CacheEntry>();
const imageCache = new Map<string, HTMLImageElement>();
const imageLoading = new Set<string>();
const imageFailed = new Set<string>();

const STICKMAN_BONES: readonly [StickmanJointId, StickmanJointId][] = [
  ['head', 'neck'],
  ['neck', 'leftShoulder'],
  ['neck', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftHand'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightHand'],
  ['neck', 'leftHip'],
  ['neck', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftFoot'],
  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightFoot'],
];

export function getThumbnailDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  if (aspectRatio === '9:16') return { width: 72, height: 128 };
  if (aspectRatio === '1:1') return { width: 96, height: 96 };
  return { width: 160, height: 90 };
}

function getOrLoadImage(src: string, onReady?: () => void): HTMLImageElement | null {
  if (typeof Image === 'undefined' || !src) return null;
  const cached = imageCache.get(src);
  if (cached) {
    // Refresh LRU position
    imageCache.delete(src);
    imageCache.set(src, cached);
    return cached;
  }
  if (imageLoading.has(src) || imageFailed.has(src)) return null;
  imageLoading.add(src);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    imageLoading.delete(src);
    imageCache.set(src, img);
    while (imageCache.size > MAX_IMAGE_CACHE_ENTRIES) {
      const oldestKey = imageCache.keys().next().value;
      if (!oldestKey) break;
      imageCache.delete(oldestKey);
    }
    onReady?.();
  };
  img.onerror = () => {
    imageLoading.delete(src);
    imageFailed.add(src);
    while (imageFailed.size > MAX_FAILED_CACHE_ENTRIES) {
      const oldestKey = imageFailed.values().next().value;
      if (!oldestKey) break;
      imageFailed.delete(oldestKey);
    }
  };
  img.src = src;
  return null;
}

function touchCache(key: string, entry: CacheEntry) {
  if (thumbnailCache.has(key)) {
    thumbnailCache.delete(key);
  }
  thumbnailCache.set(key, entry);
  while (thumbnailCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (!oldestKey) break;
    thumbnailCache.delete(oldestKey);
  }
}

function paintBackground(
  ctx: CanvasRenderingContext2D,
  bg: ProjectBackground,
  w: number,
  h: number,
  onAsyncAssetReady?: () => void,
) {
  if (bg.type === 'solid') {
    ctx.fillStyle = bg.colorA || '#090D16';
    ctx.fillRect(0, 0, w, h);
  } else if (bg.type === 'radial') {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    grad.addColorStop(0, bg.colorA || '#1E293B');
    if (bg.colorC) {
      grad.addColorStop(0.55, bg.colorC);
    }
    grad.addColorStop(1, bg.colorB || '#090D16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (bg.type === 'image' && bg.imageSrc) {
    ctx.fillStyle = bg.colorA || '#090D16';
    ctx.fillRect(0, 0, w, h);
    const img = getOrLoadImage(bg.imageSrc, onAsyncAssetReady);
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, (bg.imageOpacity ?? 100) / 100));
      const fit = bg.imageFit ?? 'cover';
      const imgAspect = img.naturalWidth / img.naturalHeight;
      const boxAspect = w / h;
      let dw = w;
      let dh = h;
      if (fit === 'contain') {
        if (imgAspect > boxAspect) {
          dh = w / imgAspect;
        } else {
          dw = h * imgAspect;
        }
      } else if (fit === 'cover') {
        if (imgAspect > boxAspect) {
          dw = h * imgAspect;
        } else {
          dh = w / imgAspect;
        }
      }
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      ctx.restore();
    }
  } else {
    const rad = ((bg.angle ?? 135) * Math.PI) / 180;
    const dx = Math.cos(rad) * w * 0.5;
    const dy = Math.sin(rad) * h * 0.5;
    const grad = ctx.createLinearGradient(w * 0.5 - dx, h * 0.5 - dy, w * 0.5 + dx, h * 0.5 + dy);
    grad.addColorStop(0, bg.colorA || '#0F172A');
    if (bg.colorC) {
      grad.addColorStop(0.5, bg.colorC);
    }
    grad.addColorStop(1, bg.colorB || '#090D16');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (bg.overlayOpacity && bg.overlayOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.95, bg.overlayOpacity / 100));
    ctx.fillStyle = bg.overlayColor || '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  if (bg.vignette && bg.vignette > 0) {
    const v = Math.max(0, Math.min(1, bg.vignette / 100));
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(0,0,0,${(v * 0.75).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  time: number,
  worldToPxX: number,
  worldToPxY: number,
  stageW: number,
  stageH: number,
  camX: number,
  camY: number,
  camZoomFactor: number,
  onAsyncAssetReady?: () => void,
) {
  const st = evaluateLayer(layer, time);
  if (!st.visibleAtTime) return;
  const tr = st.transform;
  const trans = evaluateLayerTransition(layer, time);
  const opacity = Math.max(0, Math.min(1, (tr.opacity / 100) * trans.opacityMultiplier));
  if (opacity <= 0.01) return;

  const fx = evaluateLayerEffects(layer, time);
  const depthFactor = Math.max(0.45, Math.min(2.2, 1 + tr.z * 0.08));
  const scale = (tr.scale / 100) * trans.scaleMultiplier * camZoomFactor * depthFactor;

  const px = stageW * 0.5 + (tr.x - camX + trans.offsetX) * worldToPxX * camZoomFactor * depthFactor;
  const py = stageH * 0.5 - (tr.y - camY + trans.offsetY) * worldToPxY * camZoomFactor * depthFactor;

  ctx.save();
  ctx.translate(px, py);
  ctx.rotate((-(tr.rotation + trans.rotationDeg) * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.globalAlpha = opacity;

  const filters: string[] = [];
  if (fx.brightness !== 100) filters.push(`brightness(${fx.brightness}%)`);
  if (fx.contrast !== 100) filters.push(`contrast(${fx.contrast}%)`);
  if (fx.saturate !== 100) filters.push(`saturate(${fx.saturate}%)`);
  if (fx.grayscale > 0) filters.push(`grayscale(${fx.grayscale}%)`);
  if (fx.sepia > 0) filters.push(`sepia(${fx.sepia}%)`);
  if (fx.blur > 0) filters.push(`blur(${Math.min(4, fx.blur * 0.15).toFixed(1)}px)`);
  if (filters.length > 0 && 'filter' in ctx) {
    ctx.filter = filters.join(' ');
  }

  if (layer.type === 'shape') {
    const rw = Math.max(4, layer.content.width * worldToPxX);
    const rh = Math.max(4, layer.content.height * worldToPxY);
    const kind = layer.content.shape;
    ctx.fillStyle = layer.content.fill || 'transparent';
    ctx.strokeStyle = layer.content.stroke || 'transparent';
    ctx.lineWidth = Math.max(0.5, layer.content.strokeWidth * 0.25);

    if (kind === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(0, 0, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      if (layer.content.fill) ctx.fill();
      if (layer.content.stroke && layer.content.strokeWidth > 0) ctx.stroke();
    } else if (kind === 'ring') {
      ctx.beginPath();
      ctx.ellipse(0, 0, rw / 2, rh / 2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = layer.content.stroke || layer.content.fill || '#23E2B8';
      ctx.lineWidth = Math.max(2, Math.min(rw, rh) * 0.14);
      ctx.stroke();
    } else if (kind === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -rh / 2);
      ctx.lineTo(rw / 2, 0);
      ctx.lineTo(0, rh / 2);
      ctx.lineTo(-rw / 2, 0);
      ctx.closePath();
      if (layer.content.fill) ctx.fill();
      if (layer.content.stroke && layer.content.strokeWidth > 0) ctx.stroke();
    } else if (kind === 'star') {
      const spikes = 5;
      const outer = Math.min(rw, rh) * 0.5;
      const inner = outer * 0.45;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i * Math.PI) / spikes - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      if (layer.content.fill) ctx.fill();
      if (layer.content.stroke && layer.content.strokeWidth > 0) ctx.stroke();
    } else {
      const corner = kind === 'roundedRect' ? Math.min(rw, rh) * Math.min(0.45, (layer.content.cornerRadius ?? 16) / 100) : 0;
      drawRoundedRect(ctx, -rw / 2, -rh / 2, rw, rh, corner);
      if (layer.content.fill) ctx.fill();
      if (layer.content.stroke && layer.content.strokeWidth > 0) ctx.stroke();
    }
  } else if (layer.type === 'text') {
    const text = layer.content.text || '';
    const fontSizePx = Math.max(5, Math.min(28, layer.content.fontSize * (stageH / 720)));
    ctx.font = `${layer.content.italic ? 'italic ' : ''}${layer.content.fontWeight || '700'} ${fontSizePx.toFixed(1)}px ${layer.content.fontFamily || 'sans-serif'}`;
    const rawAlign = layer.content.align;
    ctx.textAlign = rawAlign === 'left' || rawAlign === 'right' || rawAlign === 'center' ? rawAlign : 'center';
    ctx.textBaseline = 'middle';
    const lines = text.split('\n').slice(0, 3);
    const lineH = fontSizePx * Math.max(1, layer.content.lineHeight || 1.15);
    const startY = -((lines.length - 1) * lineH) / 2;

    if (layer.content.backgroundColor) {
      const maxW = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
      const padX = 4;
      const padY = 2;
      ctx.save();
      ctx.globalAlpha = opacity * ((layer.content.backgroundOpacity ?? 100) / 100);
      ctx.fillStyle = layer.content.backgroundColor;
      drawRoundedRect(ctx, -maxW / 2 - padX, -(lines.length * lineH) / 2 - padY, maxW + padX * 2, lines.length * lineH + padY * 2, 3);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = layer.content.color || '#FFFFFF';
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, 0, startY + idx * lineH);
    });
  } else if (layer.type === 'image' || layer.type === 'video') {
    const rw = Math.max(6, layer.content.width * worldToPxX);
    const rh = Math.max(6, layer.content.height * worldToPxY);
    const img = getOrLoadImage(layer.content.src, onAsyncAssetReady);
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0 && layer.type === 'image') {
      ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
    } else {
      drawRoundedRect(ctx, -rw / 2, -rh / 2, rw, rh, 3);
      ctx.fillStyle = layer.type === 'video' ? '#1E3A5F' : '#1E293B';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (layer.type === 'composition') {
    const rw = Math.max(8, layer.content.width * worldToPxX);
    const rh = Math.max(8, layer.content.height * worldToPxY);
    drawRoundedRect(ctx, -rw / 2, -rh / 2, rw, rh, 4);
    ctx.fillStyle = '#121D32';
    ctx.fill();
    ctx.strokeStyle = layer.content.accentColor || '#23E2B8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (layer.type === 'stickman') {
    const rw = Math.max(8, layer.content.width * worldToPxX);
    const rh = Math.max(8, layer.content.height * worldToPxY);
    const pose = layer.content.pose;
    ctx.strokeStyle = layer.content.strokeColor || '#23E2B8';
    ctx.lineWidth = Math.max(1.2, (layer.content.strokeWidth || 6) * 0.25);
    ctx.lineCap = 'round';
    for (const [aId, bId] of STICKMAN_BONES) {
      const a = pose[aId];
      const b = pose[bId];
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo((a.x - 0.5) * rw, (a.y - 0.5) * rh);
      ctx.lineTo((b.x - 0.5) * rw, (b.y - 0.5) * rh);
      ctx.stroke();
    }
    if (pose.head) {
      const hr = Math.max(2.5, Math.min(rw, rh) * 0.11);
      ctx.beginPath();
      ctx.arc((pose.head.x - 0.5) * rw, (pose.head.y - 0.5) * rh, hr, 0, Math.PI * 2);
      if (layer.content.headFilled) {
        ctx.fillStyle = layer.content.strokeColor || '#23E2B8';
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

export function getCachedRangeThumbnail(
  cacheKey: string,
  project: Project,
  rangeStart: number,
  rangeDuration: number,
  repTime: number,
  onAsyncAssetReady?: () => void,
): string | null {
  if (typeof document === 'undefined') return null;

  const signature = computeRangeVisualSignature(project, rangeStart, rangeDuration, repTime);
  const existing = thumbnailCache.get(cacheKey);
  if (existing && existing.signature === signature) {
    return existing.dataUrl;
  }

  const { width, height } = getThumbnailDimensions(project.aspectRatio);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const bg = evaluateEffectiveBackground(project, repTime);
  paintBackground(ctx, bg, width, height, onAsyncAssetReady);

  const dims = getStageDimensions(project.aspectRatio);
  const worldToPxX = width / dims.worldWidth;
  const worldToPxY = height / dims.worldHeight;
  const cam = evaluateEffectiveCamera(project, repTime);
  const camZoomFactor = Math.max(0.4, Math.min(2.6, (cam.zoom / 100) * (10.6 / Math.max(2.5, cam.z))));

  const visibleLayers = project.layers
    .map((layer, index) => ({ layer, index }))
    .filter(({ layer }) => layer.visible && layer.type !== 'audio')
    .sort((a, b) => {
      const dz = a.layer.transform.z - b.layer.transform.z;
      return dz !== 0 ? dz : a.index - b.index;
    });

  for (const { layer } of visibleLayers) {
    drawLayer(ctx, layer, repTime, worldToPxX, worldToPxY, width, height, cam.x, cam.y, camZoomFactor, onAsyncAssetReady);
  }

  const lighting = evaluateLighting(project.lighting, repTime);
  if (lighting.enabled) {
    const exp = lighting.exposure ?? 1;
    if (exp < 0.96) {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.45, (1 - exp) * 0.65).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    } else if (exp > 1.08) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.25, (exp - 1) * 0.35).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  const dataUrl = canvas.toDataURL('image/png');
  touchCache(cacheKey, { signature, dataUrl });
  return dataUrl;
}
