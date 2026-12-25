import * as THREE from 'three';
import { computePathBounds } from '../engine/pathMath';
import type {
  CompositionLayer,
  ImageLayer,
  ProjectBackground,
  ShapeLayer,
  TextLayer,
  VideoLayer,
} from '../engine/types';

export interface GeneratedLayerTexture {
  texture: THREE.CanvasTexture;
  worldWidth: number;
  worldHeight: number;
  contentWidth: number;
  contentHeight: number;
  offsetX?: number;
  offsetY?: number;
  signature: string;
}

const FONT_STACK = '"DM Sans", "Outfit", ui-sans-serif, system-ui, sans-serif';
const DISPLAY_STACK = '"Outfit", "DM Sans", ui-sans-serif, system-ui, sans-serif';

function configureTexture(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(Math.max(0, r), w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function buildBackgroundTexture(
  background: ProjectBackground,
  width: number,
  height: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(256, Math.round(width));
  canvas.height = Math.max(256, Math.round(height));
  const ctx = canvas.getContext('2d')!;

  if (background.type === 'solid') {
    ctx.fillStyle = background.colorA;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    const rad = ((background.angle - 90) * Math.PI) / 180;
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const half = Math.hypot(canvas.width, canvas.height) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half,
    );
    grad.addColorStop(0, background.colorA);
    grad.addColorStop(1, background.colorB);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle atmospheric radial lift in center for editorial depth
    const glow = ctx.createRadialGradient(
      cx,
      cy * 0.85,
      10,
      cx,
      cy * 0.85,
      Math.max(canvas.width, canvas.height) * 0.62,
    );
    glow.addColorStop(0, 'rgba(35, 226, 184, 0.10)');
    glow.addColorStop(0.55, 'rgba(28, 47, 102, 0.05)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  return configureTexture(canvas, maxAnisotropy);
}

export function getTextSignature(layer: TextLayer): string {
  return JSON.stringify(layer.content);
}

export function buildTextLayerTexture(
  layer: TextLayer,
  maxAnisotropy: number,
): GeneratedLayerTexture {
  const c = layer.content;
  const rawParagraphs = (c.text || ' ').split('\n');
  const pxPerUnit = 160;
  const fontSize = Math.max(18, Math.min(240, c.fontSize));
  const family = c.fontWeight === '700' ? DISPLAY_STACK : FONT_STACK;
  const linePx = fontSize * Math.max(0.85, c.lineHeight || 1.15);

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `${c.fontWeight} ${fontSize}px ${family}`;

  const maxLineBudgetPx = 1280;
  const measureWithSpacing = (txt: string) =>
    mctx.measureText(txt || ' ').width + Math.max(0, (txt.length - 1) * (c.letterSpacing || 0));

  const lines: string[] = [];
  for (const para of rawParagraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    if (measureWithSpacing(para) <= maxLineBudgetPx) {
      lines.push(para);
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measureWithSpacing(candidate) > maxLineBudgetPx) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  if (lines.length === 0) lines.push(' ');

  let maxLineW = 40;
  for (const line of lines) {
    maxLineW = Math.max(maxLineW, measureWithSpacing(line));
  }

  const hasBg = Boolean(c.backgroundColor && c.backgroundColor.trim());
  const bgPad = hasBg ? Math.max(6, c.backgroundPadding || 20) : 0;
  const shadowMargin = c.shadow ? 40 : 14;

  const canvasW = Math.min(2048, Math.ceil(maxLineW + bgPad * 2 + shadowMargin * 2));
  const canvasH = Math.min(2048, Math.ceil(lines.length * linePx + bgPad * 1.4 + shadowMargin * 2));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, canvasW);
  canvas.height = Math.max(64, canvasH);
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (hasBg) {
    ctx.save();
    if (c.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
    }
    ctx.fillStyle = c.backgroundColor;
    drawRoundedRectPath(
      ctx,
      shadowMargin,
      shadowMargin,
      canvas.width - shadowMargin * 2,
      canvas.height - shadowMargin * 2,
      Math.min(24, bgPad * 0.85),
    );
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.font = `${c.fontWeight} ${fontSize}px ${family}`;
  ctx.fillStyle = c.color || '#FFFFFF';
  ctx.textBaseline = 'middle';

  if (c.shadow && !hasBg) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
  }

  const innerLeft = shadowMargin + bgPad;
  const innerRight = canvas.width - shadowMargin - bgPad;
  const startY = canvas.height / 2 - ((lines.length - 1) * linePx) / 2;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const y = startY + i * linePx;
    const baseW = ctx.measureText(line).width;
    const totalW = baseW + Math.max(0, (line.length - 1) * (c.letterSpacing || 0));

    let x = innerLeft;
    if (c.align === 'center') {
      x = (canvas.width - totalW) / 2;
    } else if (c.align === 'right') {
      x = innerRight - totalW;
    }

    if (Math.abs(c.letterSpacing || 0) < 0.05) {
      ctx.fillText(line, x, y);
    } else {
      let cursor = x;
      for (const ch of line) {
        ctx.fillText(ch, cursor, y);
        cursor += ctx.measureText(ch).width + (c.letterSpacing || 0);
      }
    }
  }
  ctx.restore();

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: canvas.width / pxPerUnit,
    worldHeight: canvas.height / pxPerUnit,
    contentWidth: Math.max(0.2, (canvas.width - shadowMargin * 2) / pxPerUnit),
    contentHeight: Math.max(0.2, (canvas.height - shadowMargin * 2) / pxPerUnit),
    signature: getTextSignature(layer),
  };
}

export function getShapeSignature(layer: ShapeLayer): string {
  return JSON.stringify(layer.content);
}

export function buildShapeLayerTexture(
  layer: ShapeLayer,
  maxAnisotropy: number,
): GeneratedLayerTexture {
  const c = layer.content;
  const pxPerUnit = 160;
  const strokeW = Math.max(0, c.strokeWidth || 0);

  // Custom bezier vector path rendering (exact pixel match with interactive preview overlay)
  if (c.shape === 'path' && c.pathData && c.pathData.points.length >= 2) {
    const path = c.pathData;
    const b = computePathBounds(path);
    const padPx = Math.max(24, strokeW * 2.5 + (c.shadow ? 48 : 16));
    const innerW = Math.max(40, Math.round(b.width * pxPerUnit));
    const innerH = Math.max(40, Math.round(b.height * pxPerUnit));
    const rawW = innerW + padPx * 2;
    const rawH = innerH + padPx * 2;
    const scaleFactor = Math.min(1, 1400 / Math.max(rawW, rawH));

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.round(rawW * scaleFactor));
    canvas.height = Math.max(64, Math.round(rawH * scaleFactor));
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scaleFactor, scaleFactor);

    const toPx = (lx: number, ly: number) => ({
      x: rawW / 2 + (lx - b.centerX) * pxPerUnit,
      y: rawH / 2 - (ly - b.centerY) * pxPerUnit,
    });

    const tracePath = () => {
      const pts = path.points;
      const p0 = toPx(pts[0].x, pts[0].y);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      const segs = path.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segs; i++) {
        const a = pts[i];
        const next = pts[(i + 1) % pts.length];
        const c1 = toPx(a.x + a.outX, a.y + a.outY);
        const c2 = toPx(next.x + next.inX, next.y + next.inY);
        const end = toPx(next.x, next.y);
        ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y);
      }
      if (path.closed) ctx.closePath();
    };

    const hasFill = path.closed && Boolean(c.fill && c.fill.trim());
    const hasStroke = strokeW > 0 && Boolean(c.stroke && c.stroke.trim());

    ctx.save();
    if (c.shadow) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
    }
    if (hasFill) {
      tracePath();
      ctx.fillStyle = c.fill;
      ctx.fill();
    } else if (hasStroke) {
      tracePath();
      ctx.strokeStyle = c.stroke;
      ctx.lineWidth = strokeW * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();

    if (hasFill && hasStroke) {
      ctx.save();
      tracePath();
      ctx.strokeStyle = c.stroke;
      ctx.lineWidth = strokeW * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    return {
      texture: configureTexture(canvas, maxAnisotropy),
      worldWidth: rawW / pxPerUnit,
      worldHeight: rawH / pxPerUnit,
      contentWidth: b.width,
      contentHeight: b.height,
      offsetX: b.centerX,
      offsetY: b.centerY,
      signature: getShapeSignature(layer),
    };
  }

  const shadowMargin = c.shadow ? 48 : 20;
  const shapeW = Math.max(40, Math.round(c.width * pxPerUnit));
  const shapeH = Math.max(40, Math.round(c.height * pxPerUnit));

  const scaleFactor = Math.min(1, 1400 / Math.max(shapeW + shadowMargin * 2, shapeH + shadowMargin * 2));
  const canvasW = Math.max(64, Math.round((shapeW + shadowMargin * 2) * scaleFactor));
  const canvasH = Math.max(64, Math.round((shapeH + shadowMargin * 2) * scaleFactor));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scaleFactor, scaleFactor);

  const x = shadowMargin;
  const y = shadowMargin;
  const cx = x + shapeW / 2;
  const cy = y + shapeH / 2;

  ctx.save();
  if (c.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.44)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
  }

  if (c.shape === 'ring') {
    const r = Math.min(shapeW, shapeH) / 2 - Math.max(10, strokeW * 1.2);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(6, r), 0, Math.PI * 2);
    ctx.strokeStyle = c.fill || c.stroke || '#23E2B8';
    ctx.lineWidth = Math.max(8, strokeW * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.beginPath();
    if (c.shape === 'rect') {
      ctx.rect(x, y, shapeW, shapeH);
    } else if (c.shape === 'roundedRect') {
      drawRoundedRectPath(ctx, x, y, shapeW, shapeH, Math.max(0, c.cornerRadius) * 2.2);
    } else if (c.shape === 'ellipse') {
      ctx.ellipse(cx, cy, shapeW / 2, shapeH / 2, 0, 0, Math.PI * 2);
    } else if (c.shape === 'diamond') {
      ctx.moveTo(cx, y);
      ctx.lineTo(x + shapeW, cy);
      ctx.lineTo(cx, y + shapeH);
      ctx.lineTo(x, cy);
      ctx.closePath();
    } else if (c.shape === 'star') {
      const outer = Math.min(shapeW, shapeH) / 2;
      const inner = outer * 0.44;
      const spikes = 5;
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const rad = i % 2 === 0 ? outer : inner;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    ctx.fillStyle = c.fill || '#23E2B8';
    ctx.fill();
    ctx.restore();

    if (strokeW > 0 && c.stroke) {
      ctx.save();
      if (c.shape === 'rect') {
        ctx.strokeRect(x, y, shapeW, shapeH);
      } else if (c.shape === 'roundedRect') {
        drawRoundedRectPath(ctx, x, y, shapeW, shapeH, Math.max(0, c.cornerRadius) * 2.2);
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = strokeW * 2;
        ctx.stroke();
      } else if (c.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(cx, cy, shapeW / 2, shapeH / 2, 0, 0, Math.PI * 2);
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = strokeW * 2;
        ctx.stroke();
      } else if (c.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.lineTo(x + shapeW, cy);
        ctx.lineTo(cx, y + shapeH);
        ctx.lineTo(x, cy);
        ctx.closePath();
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = strokeW * 2;
        ctx.stroke();
      } else if (c.shape === 'star') {
        const outer = Math.min(shapeW, shapeH) / 2;
        const inner = outer * 0.44;
        const spikes = 5;
        ctx.beginPath();
        for (let i = 0; i < spikes * 2; i++) {
          const angle = (i * Math.PI) / spikes - Math.PI / 2;
          const rad = i % 2 === 0 ? outer : inner;
          const px = cx + Math.cos(angle) * rad;
          const py = cy + Math.sin(angle) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = c.stroke;
        ctx.lineWidth = strokeW * 2;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: (shapeW + shadowMargin * 2) / pxPerUnit,
    worldHeight: (shapeH + shadowMargin * 2) / pxPerUnit,
    contentWidth: shapeW / pxPerUnit,
    contentHeight: shapeH / pxPerUnit,
    signature: getShapeSignature(layer),
  };
}

export function getImageSignature(layer: ImageLayer): string {
  return JSON.stringify(layer.content);
}

const imageElementCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  const existing = imageElementCache.get(src);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = src;
  });

  imageElementCache.set(src, promise);
  return promise;
}

export function buildImageLayerTexture(
  layer: ImageLayer,
  img: HTMLImageElement | null,
  maxAnisotropy: number,
): GeneratedLayerTexture {
  const c = layer.content;
  const pxPerUnit = 160;
  const shadowMargin = c.shadow ? 48 : 20;
  const cardW = Math.max(40, Math.round(c.width * pxPerUnit));
  const cardH = Math.max(40, Math.round(c.height * pxPerUnit));

  const scaleFactor = Math.min(1, 1280 / Math.max(cardW + shadowMargin * 2, cardH + shadowMargin * 2));
  const canvasW = Math.max(64, Math.round((cardW + shadowMargin * 2) * scaleFactor));
  const canvasH = Math.max(64, Math.round((cardH + shadowMargin * 2) * scaleFactor));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scaleFactor, scaleFactor);

  const x = shadowMargin;
  const y = shadowMargin;
  const r = Math.max(0, c.borderRadius || 0) * 1.6;

  // Soft shadow behind rounded frame
  if (c.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
    ctx.fillStyle = '#0B1220';
    ctx.fill();
    ctx.restore();
  }

  // Clipped image content
  ctx.save();
  drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
  ctx.clip();

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = cardW / cardH;

    let dw = cardW;
    let dh = cardH;
    let dx = x;
    let dy = y;

    if (c.fit === 'cover') {
      if (imgRatio > boxRatio) {
        dh = cardH;
        dw = dh * imgRatio;
        dx = x - (dw - cardW) / 2;
      } else {
        dw = cardW;
        dh = dw / imgRatio;
        dy = y - (dh - cardH) / 2;
      }
    } else {
      ctx.fillStyle = '#0E172A';
      ctx.fillRect(x, y, cardW, cardH);
      if (imgRatio > boxRatio) {
        dw = cardW;
        dh = dw / imgRatio;
        dy = y + (cardH - dh) / 2;
      } else {
        dh = cardH;
        dw = dh * imgRatio;
        dx = x + (cardW - dw) / 2;
      }
    }

    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    // Graceful placeholder surface while image decodes
    const grad = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
    grad.addColorStop(0, '#142038');
    grad.addColorStop(1, '#102F3B');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = 'rgba(35, 226, 184, 0.5)';
    ctx.font = `600 32px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(layer.name, x + cardW / 2, y + cardH / 2);
  }
  ctx.restore();

  // Optional crisp border frame
  if (c.borderWidth > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
    ctx.strokeStyle = c.borderColor || '#FFFFFF';
    ctx.lineWidth = c.borderWidth * 1.4;
    ctx.stroke();
    ctx.restore();
  }

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: (cardW + shadowMargin * 2) / pxPerUnit,
    worldHeight: (cardH + shadowMargin * 2) / pxPerUnit,
    contentWidth: cardW / pxPerUnit,
    contentHeight: cardH / pxPerUnit,
    signature: getImageSignature(layer),
  };
}

export function getVideoSignature(layer: VideoLayer): string {
  const c = layer.content;
  return JSON.stringify({
    src: c.src,
    fit: c.fit,
    width: c.width,
    height: c.height,
    borderRadius: c.borderRadius,
    borderColor: c.borderColor,
    borderWidth: c.borderWidth,
    shadow: c.shadow,
  });
}

export function paintVideoFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  layer: VideoLayer,
  video: HTMLVideoElement | null,
  statusLabel?: string,
): { worldWidth: number; worldHeight: number; contentWidth: number; contentHeight: number } {
  const c = layer.content;
  const pxPerUnit = 160;
  const shadowMargin = c.shadow ? 48 : 20;
  const cardW = Math.max(40, Math.round(c.width * pxPerUnit));
  const cardH = Math.max(40, Math.round(c.height * pxPerUnit));

  const scaleFactor = Math.min(1, 1280 / Math.max(cardW + shadowMargin * 2, cardH + shadowMargin * 2));
  const canvasW = Math.max(64, Math.round((cardW + shadowMargin * 2) * scaleFactor));
  const canvasH = Math.max(64, Math.round((cardH + shadowMargin * 2) * scaleFactor));

  if (canvas.width !== canvasW || canvas.height !== canvasH) {
    canvas.width = canvasW;
    canvas.height = canvasH;
  }

  ctx.save();
  ctx.setTransform(scaleFactor, 0, 0, scaleFactor, 0, 0);
  ctx.clearRect(0, 0, cardW + shadowMargin * 2, cardH + shadowMargin * 2);

  const x = shadowMargin;
  const y = shadowMargin;
  const r = Math.max(0, c.borderRadius || 0) * 1.6;

  if (c.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
    ctx.fillStyle = '#0B1220';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
  ctx.clip();

  if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const vidRatio = video.videoWidth / video.videoHeight;
    const boxRatio = cardW / cardH;

    let dw = cardW;
    let dh = cardH;
    let dx = x;
    let dy = y;

    if (c.fit === 'cover') {
      if (vidRatio > boxRatio) {
        dh = cardH;
        dw = dh * vidRatio;
        dx = x - (dw - cardW) / 2;
      } else {
        dw = cardW;
        dh = dw / vidRatio;
        dy = y - (dh - cardH) / 2;
      }
    } else {
      ctx.fillStyle = '#0E172A';
      ctx.fillRect(x, y, cardW, cardH);
      if (vidRatio > boxRatio) {
        dw = cardW;
        dh = dw / vidRatio;
        dy = y + (cardH - dh) / 2;
      } else {
        dh = cardH;
        dw = dh * vidRatio;
        dx = x + (cardW - dw) / 2;
      }
    }

    ctx.drawImage(video, dx, dy, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
    grad.addColorStop(0, '#13213D');
    grad.addColorStop(1, '#1A2D4F');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.fillStyle = 'rgba(245, 158, 34, 0.72)';
    ctx.font = `600 30px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(statusLabel || layer.name, x + cardW / 2, y + cardH / 2);
  }
  ctx.restore();

  if (c.borderWidth > 0) {
    ctx.save();
    drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
    ctx.strokeStyle = c.borderColor || '#FFFFFF';
    ctx.lineWidth = c.borderWidth * 1.4;
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  return {
    worldWidth: (cardW + shadowMargin * 2) / pxPerUnit,
    worldHeight: (cardH + shadowMargin * 2) / pxPerUnit,
    contentWidth: cardW / pxPerUnit,
    contentHeight: cardH / pxPerUnit,
  };
}

export function buildVideoLayerTexture(
  layer: VideoLayer,
  video: HTMLVideoElement | null,
  maxAnisotropy: number,
  statusLabel?: string,
): GeneratedLayerTexture & { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const dims = paintVideoFrameToCanvas(ctx, canvas, layer, video, statusLabel);
  return {
    texture: configureTexture(canvas, maxAnisotropy),
    canvas,
    ctx,
    ...dims,
    signature: getVideoSignature(layer),
  };
}

export function getCompositionSignature(layer: CompositionLayer): string {
  return JSON.stringify({ name: layer.name, content: layer.content });
}

export function buildCompositionLayerTexture(
  layer: CompositionLayer,
  maxAnisotropy: number,
): GeneratedLayerTexture {
  const c = layer.content;
  const pxPerUnit = 160;
  const shadowMargin = c.shadow ? 48 : 20;
  const cardW = Math.max(80, Math.round(c.width * pxPerUnit));
  const cardH = Math.max(60, Math.round(c.height * pxPerUnit));

  const scaleFactor = Math.min(1, 1280 / Math.max(cardW + shadowMargin * 2, cardH + shadowMargin * 2));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, Math.round((cardW + shadowMargin * 2) * scaleFactor));
  canvas.height = Math.max(64, Math.round((cardH + shadowMargin * 2) * scaleFactor));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scaleFactor, scaleFactor);

  const x = shadowMargin;
  const y = shadowMargin;
  const r = Math.max(0, c.borderRadius || 0) * 1.4;
  const accent = c.accentColor || '#38BDF8';

  if (c.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
    ctx.fillStyle = '#0D172B';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRectPath(ctx, x, y, cardW, cardH, r);
  const grad = ctx.createLinearGradient(x, y, x + cardW, y + cardH);
  grad.addColorStop(0, '#101D36');
  grad.addColorStop(1, '#0A1324');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Subtle corner accent strip & grid
  ctx.fillStyle = accent;
  drawRoundedRectPath(ctx, x + 24, y + 22, 92, 26, 8);
  ctx.fill();

  ctx.fillStyle = '#090D16';
  ctx.font = `700 14px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COMP', x + 70, y + 35);

  ctx.fillStyle = '#EEF2F7';
  ctx.font = `700 ${Math.max(24, Math.min(48, Math.round(cardH * 0.14)))}px ${DISPLAY_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(layer.name, x + cardW / 2, y + cardH / 2 - 12);

  if (c.subtitle) {
    ctx.fillStyle = '#93A3BD';
    ctx.font = `500 ${Math.max(16, Math.min(26, Math.round(cardH * 0.08)))}px ${FONT_STACK}`;
    ctx.fillText(c.subtitle, x + cardW / 2, y + cardH / 2 + 28);
  }
  ctx.restore();

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: (cardW + shadowMargin * 2) / pxPerUnit,
    worldHeight: (cardH + shadowMargin * 2) / pxPerUnit,
    contentWidth: cardW / pxPerUnit,
    contentHeight: cardH / pxPerUnit,
    signature: getCompositionSignature(layer),
  };
}
