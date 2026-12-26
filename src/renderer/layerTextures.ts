import * as THREE from 'three';
import { computePathBounds } from '../engine/pathMath';
import { isFullCrop, normalizeCropRect } from '../engine/transformMath';
import {
  STICKMAN_BONES,
  STICKMAN_JOINT_IDS,
  STICKMAN_JOINT_LABELS,
  computePoseSignature,
  evaluateStickmanPose,
} from '../engine/stickman';
import {
  TEXT_FONT_OPTIONS,
  type CompositionLayer,
  type ImageLayer,
  type ProjectBackground,
  type ShapeLayer,
  type StickmanLayer,
  type TextFontFamily,
  type TextLayer,
  type TextTransformMode,
  type VideoLayer,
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

function resolveFontStack(fontFamily?: TextFontFamily, fontWeight?: string): string {
  if (fontFamily) {
    const found = TEXT_FONT_OPTIONS.find((f) => f.id === fontFamily);
    if (found) return found.stack;
  }
  return fontWeight === '700' || fontWeight === '800' || fontWeight === '900'
    ? DISPLAY_STACK
    : FONT_STACK;
}

function applyTextTransform(text: string, mode?: TextTransformMode): string {
  if (mode === 'uppercase') return text.toUpperCase();
  if (mode === 'lowercase') return text.toLowerCase();
  if (mode === 'capitalize') {
    return text.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return text;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return hex;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

const SCRAMBLE_GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*';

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
  imageEl?: HTMLImageElement | null,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(256, Math.round(width));
  canvas.height = Math.max(256, Math.round(height));
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;

  if (background.type === 'solid') {
    ctx.fillStyle = background.colorA || '#071126';
    ctx.fillRect(0, 0, w, h);
  } else if (background.type === 'radial') {
    const grad = ctx.createRadialGradient(
      cx,
      cy * 0.88,
      10,
      cx,
      cy,
      Math.hypot(w, h) * 0.56,
    );
    grad.addColorStop(0, background.colorA || '#14304C');
    if (background.colorC && background.colorC.trim()) {
      grad.addColorStop(0.55, background.colorB || '#0B1A33');
      grad.addColorStop(1, background.colorC);
    } else {
      grad.addColorStop(1, background.colorB || '#071126');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (background.type === 'image') {
    // Base fallback color behind image
    ctx.fillStyle = background.colorA || '#071126';
    ctx.fillRect(0, 0, w, h);

    if (imageEl && imageEl.naturalWidth > 0 && imageEl.naturalHeight > 0) {
      ctx.save();
      const opacity = Math.max(0, Math.min(1, (background.imageOpacity ?? 100) / 100));
      ctx.globalAlpha = opacity;
      const blurPx = Math.max(0, background.imageBlur ?? 0);
      if (blurPx > 0.2) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      const imgRatio = imageEl.naturalWidth / imageEl.naturalHeight;
      const boxRatio = w / h;
      let dw = w;
      let dh = h;
      let dx = 0;
      let dy = 0;
      if ((background.imageFit ?? 'cover') === 'cover') {
        if (imgRatio > boxRatio) {
          dh = h;
          dw = dh * imgRatio;
          dx = -(dw - w) / 2;
        } else {
          dw = w;
          dh = dw / imgRatio;
          dy = -(dh - h) / 2;
        }
      } else {
        if (imgRatio > boxRatio) {
          dw = w;
          dh = dw / imgRatio;
          dy = (h - dh) / 2;
        } else {
          dh = h;
          dw = dh * imgRatio;
          dx = (w - dw) / 2;
        }
      }
      // Slight bleed when blurred so canvas edges never show white/dark halos
      const bleed = blurPx > 0.2 ? blurPx * 2.2 : 0;
      ctx.drawImage(imageEl, dx - bleed, dy - bleed, dw + bleed * 2, dh + bleed * 2);
      ctx.restore();
    }

    const overlayOp = Math.max(0, Math.min(0.95, (background.overlayOpacity ?? 0) / 100));
    if (overlayOp > 0.005) {
      ctx.fillStyle = hexToRgba(background.overlayColor || '#071126', overlayOp);
      ctx.fillRect(0, 0, w, h);
    }
  } else {
    const rad = (((background.angle ?? 135) - 90) * Math.PI) / 180;
    const half = Math.hypot(w, h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half,
    );
    grad.addColorStop(0, background.colorA || '#071126');
    if (background.colorC && background.colorC.trim()) {
      grad.addColorStop(0.5, background.colorB || '#0E2440');
      grad.addColorStop(1, background.colorC);
    } else {
      grad.addColorStop(1, background.colorB || '#0C2D3A');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle atmospheric radial lift in center for editorial depth
    const glow = ctx.createRadialGradient(cx, cy * 0.85, 10, cx, cy * 0.85, Math.max(w, h) * 0.62);
    glow.addColorStop(0, 'rgba(35, 226, 184, 0.08)');
    glow.addColorStop(0.55, 'rgba(28, 47, 102, 0.04)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  const vignette = Math.max(0, Math.min(100, background.vignette ?? 0));
  if (vignette > 0.5) {
    const vAlpha = (vignette / 100) * 0.85;
    const vGrad = ctx.createRadialGradient(
      cx,
      cy,
      Math.min(w, h) * 0.25,
      cx,
      cy,
      Math.hypot(w, h) * 0.6,
    );
    vGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vGrad.addColorStop(0.65, `rgba(0, 0, 0, ${vAlpha * 0.35})`);
    vGrad.addColorStop(1, `rgba(0, 0, 0, ${vAlpha})`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, w, h);
  }

  return configureTexture(canvas, maxAnisotropy);
}

export function getTextAnimationBucket(layer: TextLayer, time: number): string {
  const anim = layer.content.textAnimation;
  if (!anim || anim.type === 'none') return '';
  const dur = Math.max(0.15, anim.duration || 1.2);
  const localT = time - layer.inPoint - (anim.delay || 0);
  if (anim.type === 'wave') {
    const phase = Math.max(0, localT) * Math.max(0.25, anim.intensity || 1) * 1.1;
    return `wave:${Math.round(phase * 30)}`;
  }
  let p = localT / dur;
  if (anim.loop && localT >= 0) {
    p = p % 1.35;
  }
  p = Math.max(-0.01, Math.min(1.05, p));
  return `${anim.type}:${Math.round(p * 60)}`;
}

export function getTextSignature(layer: TextLayer, time = 0): string {
  return `${JSON.stringify(layer.content)}|${getTextAnimationBucket(layer, time)}`;
}

export function buildTextLayerTexture(
  layer: TextLayer,
  maxAnisotropy: number,
  time = 0,
): GeneratedLayerTexture {
  const c = layer.content;
  const transformedText = applyTextTransform(c.text || ' ', c.textTransform);
  const rawParagraphs = transformedText.split('\n');
  const pxPerUnit = 160;
  const fontSize = Math.max(18, Math.min(240, c.fontSize));
  const family = resolveFontStack(c.fontFamily, c.fontWeight);
  const fontStylePrefix = c.italic ? 'italic ' : '';
  const fontString = `${fontStylePrefix}${c.fontWeight} ${fontSize}px ${family}`;
  const linePx = fontSize * Math.max(0.85, c.lineHeight || 1.15);
  const letterSpacing = c.letterSpacing || 0;
  const strokeW = Math.max(0, Math.min(24, c.strokeWidth ?? 0));

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = fontString;

  const maxLineBudgetPx = 1280;
  const measureWithSpacing = (txt: string) =>
    mctx.measureText(txt || ' ').width + Math.max(0, (txt.length - 1) * letterSpacing);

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
  const glowBlur = c.glowEnabled ? Math.max(4, Math.min(64, c.glowBlur ?? 22)) : 0;
  const shadowBlur = c.shadow ? Math.max(0, Math.min(64, c.shadowBlur ?? 18)) : 0;
  const shadowOffX = c.shadow ? c.shadowOffsetX ?? 0 : 0;
  const shadowOffY = c.shadow ? c.shadowOffsetY ?? 6 : 0;
  const animExtraMargin =
    c.textAnimation && c.textAnimation.type !== 'none'
      ? Math.max(24, fontSize * 0.42)
      : 0;
  const margin = Math.ceil(
    Math.max(
      18,
      strokeW * 1.6 + 12,
      shadowBlur * 1.6 + Math.max(Math.abs(shadowOffX), Math.abs(shadowOffY)) + 10,
      glowBlur * 1.7 + 12,
      animExtraMargin,
    ),
  );

  const canvasW = Math.min(2048, Math.ceil(maxLineW + bgPad * 2 + margin * 2));
  const canvasH = Math.min(2048, Math.ceil(lines.length * linePx + bgPad * 1.4 + margin * 2));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(64, canvasW);
  canvas.height = Math.max(64, canvasH);
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (hasBg) {
    ctx.save();
    if (c.shadow) {
      ctx.shadowColor = c.shadowColor || 'rgba(0, 0, 0, 0.42)';
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetX = shadowOffX;
      ctx.shadowOffsetY = shadowOffY;
    }
    const bgAlpha = Math.max(0, Math.min(1, (c.backgroundOpacity ?? 100) / 100));
    ctx.fillStyle = c.backgroundColor.startsWith('#')
      ? hexToRgba(c.backgroundColor, bgAlpha)
      : c.backgroundColor;
    const bgRadius = c.backgroundRadius !== undefined ? c.backgroundRadius : Math.min(24, bgPad * 0.85);
    drawRoundedRectPath(
      ctx,
      margin,
      margin,
      canvas.width - margin * 2,
      canvas.height - margin * 2,
      bgRadius,
    );
    ctx.fill();
    ctx.restore();
  }

  // Evaluate text animation state
  const anim = c.textAnimation;
  const hasAnim = Boolean(anim && anim.type !== 'none');
  const animDur = Math.max(0.15, anim?.duration ?? 1.2);
  const animDelay = anim?.delay ?? 0;
  const animIntensity = Math.max(0.2, Math.min(2.0, anim?.intensity ?? 1.0));
  const localTime = time - layer.inPoint - animDelay;
  let animProgress = 1;
  if (hasAnim && anim) {
    if (anim.type === 'wave') {
      animProgress = Math.max(0, localTime);
    } else {
      let raw = localTime / animDur;
      if (anim.loop && localTime >= 0) {
        raw = raw % 1.35;
      }
      animProgress = Math.max(0, Math.min(1, raw));
    }
  }

  // Prepare fill paint (solid or directional gradient)
  const makeFillStyle = (): string | CanvasGradient => {
    if (c.fillMode === 'gradient') {
      const angleRad = (((c.gradientAngle ?? 90) - 90) * Math.PI) / 180;
      const gcx = canvas.width / 2;
      const gcy = canvas.height / 2;
      const halfSpan = Math.hypot(maxLineW, lines.length * linePx) / 2;
      const g = ctx.createLinearGradient(
        gcx - Math.cos(angleRad) * halfSpan,
        gcy - Math.sin(angleRad) * halfSpan,
        gcx + Math.cos(angleRad) * halfSpan,
        gcy + Math.sin(angleRad) * halfSpan,
      );
      g.addColorStop(0, c.gradientColorA || c.color || '#FFFFFF');
      g.addColorStop(1, c.gradientColorB || '#23E2B8');
      return g;
    }
    return c.color || '#FFFFFF';
  };

  ctx.save();
  ctx.font = fontString;
  ctx.textBaseline = 'middle';

  const fillStyle = makeFillStyle();
  const innerLeft = margin + bgPad;
  const innerRight = canvas.width - margin - bgPad;
  const innerWidth = Math.max(40, innerRight - innerLeft);
  const startY = canvas.height / 2 - ((lines.length - 1) * linePx) / 2;

  // Blur-in applies whole-layer filter during entrance
  if (hasAnim && anim?.type === 'blurIn' && animProgress < 0.999) {
    const bPx = (1 - animProgress) * 18 * animIntensity;
    if (bPx > 0.2) {
      ctx.filter = `blur(${bPx.toFixed(1)}px)`;
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, animProgress * 1.15));
  }

  const totalChars = Math.max(
    1,
    lines.reduce((acc, l) => acc + l.length, 0),
  );
  const totalWords = Math.max(
    1,
    lines.reduce((acc, l) => acc + l.split(/\s+/).filter(Boolean).length, 0),
  );
  let globalCharIdx = 0;
  let globalWordIdx = 0;

  const drawSingleGlyph = (
    glyph: string,
    gx: number,
    gy: number,
    alpha: number,
    yOffset = 0,
  ) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, alpha));

    // Soft glow bloom pass
    if (c.glowEnabled && glowBlur > 0) {
      ctx.save();
      ctx.shadowColor = c.glowColor || '#23E2B8';
      ctx.shadowBlur = glowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.fillStyle = c.glowColor || '#23E2B8';
      ctx.fillText(glyph, gx, gy + yOffset);
      ctx.restore();
    }

    // Shadow on text when not already cast by backing card
    if (c.shadow && !hasBg) {
      ctx.shadowColor = c.shadowColor || 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetX = shadowOffX;
      ctx.shadowOffsetY = shadowOffY;
    }

    // Outline stroke behind fill for crisp legibility
    if (strokeW > 0 && c.strokeColor) {
      ctx.strokeStyle = c.strokeColor;
      ctx.lineWidth = strokeW * 1.8;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
      ctx.strokeText(glyph, gx, gy + yOffset);
      // Clear shadow on fill pass so shadow doesn't double up
      ctx.shadowColor = 'transparent';
    }

    ctx.fillStyle = fillStyle;
    ctx.fillText(glyph, gx, gy + yOffset);
    ctx.restore();
  };

  const staggerFrac = Math.min(0.82, Math.max(0.08, 0.15 + (anim?.stagger ?? 0.06) * 4.5));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const y = startY + i * linePx;
    const baseW = ctx.measureText(line).width;
    const totalW = baseW + Math.max(0, (line.length - 1) * letterSpacing);

    let x = innerLeft;
    if (c.align === 'center') {
      x = (canvas.width - totalW) / 2;
    } else if (c.align === 'right') {
      x = innerRight - totalW;
    }

    // Justify lines with > 1 word except last line
    const words = line.split(' ');
    const useJustify =
      c.align === 'justify' && i < lines.length - 1 && words.length > 1 && innerWidth > totalW;
    const extraSpacePerGap = useJustify ? (innerWidth - totalW) / (words.length - 1) : 0;

    // Fast path for non-animated, non-justified, zero-spacing lines
    if (!hasAnim && !useJustify && Math.abs(letterSpacing) < 0.05) {
      drawSingleGlyph(line, x, y, 1, 0);
      globalCharIdx += line.length;
    } else if (hasAnim && anim?.type === 'fadeByWord') {
      let cursor = x;
      for (let wi = 0; wi < words.length; wi++) {
        const word = words[wi];
        const wStart = (globalWordIdx / Math.max(1, totalWords)) * staggerFrac;
        const wWin = Math.max(0.18, 1 - staggerFrac);
        const wp = Math.max(0, Math.min(1, (animProgress - wStart) / wWin));
        const eased = 1 - Math.pow(1 - wp, 3);
        const wordAlpha = eased;
        const wordOffset = (1 - eased) * fontSize * 0.14 * animIntensity;
        if (Math.abs(letterSpacing) < 0.05) {
          drawSingleGlyph(word, cursor, y, wordAlpha, wordOffset);
          cursor += ctx.measureText(word).width;
        } else {
          for (const ch of word) {
            drawSingleGlyph(ch, cursor, y, wordAlpha, wordOffset);
            cursor += ctx.measureText(ch).width + letterSpacing;
          }
        }
        if (wi < words.length - 1) {
          cursor += ctx.measureText(' ').width + letterSpacing + extraSpacePerGap;
        }
        globalWordIdx++;
      }
      globalCharIdx += line.length;
    } else {
      let cursor = x;
      const typewriterCutoff =
        hasAnim && anim?.type === 'typewriter' ? Math.floor(animProgress * (totalChars + 0.5)) : totalChars;
      let wordBoundaryExtra = 0;
      const charWin = Math.max(0.16, 1 - staggerFrac);

      for (let ci = 0; ci < line.length; ci++) {
        const ch = line[ci];
        let glyphToDraw = ch;
        let chAlpha = 1;
        let chYOff = 0;
        let chScale = 1;

        if (hasAnim && anim) {
          const cRatio = globalCharIdx / Math.max(1, totalChars - 1);
          const cStart = cRatio * staggerFrac;
          const cp = Math.max(0, Math.min(1, (animProgress - cStart) / charWin));

          if (anim.type === 'typewriter') {
            chAlpha = globalCharIdx < typewriterCutoff ? 1 : 0;
          } else if (anim.type === 'fadeByChar') {
            chAlpha = cp * cp * (3 - 2 * cp);
          } else if (anim.type === 'slideUpChars') {
            const eased = 1 - Math.pow(1 - cp, 3);
            chAlpha = eased;
            chYOff = (1 - eased) * fontSize * 0.55 * animIntensity;
          } else if (anim.type === 'slideDownChars') {
            const eased = 1 - Math.pow(1 - cp, 3);
            chAlpha = eased;
            chYOff = -(1 - eased) * fontSize * 0.55 * animIntensity;
          } else if (anim.type === 'zoomInChars') {
            const c1 = 1.65 * animIntensity;
            const c3 = c1 + 1;
            const back = 1 + c3 * Math.pow(cp - 1, 3) + c1 * Math.pow(cp - 1, 2);
            chAlpha = Math.min(1, cp * 2.2);
            chScale = Math.max(0.15, back);
          } else if (anim.type === 'bounceChars') {
            const c1 = 1.70158 * animIntensity;
            const c3 = c1 + 1;
            const back = 1 + c3 * Math.pow(cp - 1, 3) + c1 * Math.pow(cp - 1, 2);
            chAlpha = Math.min(1, cp * 2.5);
            chYOff = -(1 - back) * fontSize * 0.45;
          } else if (anim.type === 'wave') {
            chYOff =
              Math.sin(animProgress * 4.5 + globalCharIdx * 0.55) *
              fontSize *
              0.16 *
              animIntensity;
          } else if (anim.type === 'scramble') {
            const lockPoint = cRatio * 0.8 + 0.12;
            if (ch !== ' ' && animProgress < lockPoint) {
              const tick = Math.floor(Math.max(0, localTime) * 18) + globalCharIdx * 7;
              glyphToDraw = SCRAMBLE_GLYPHS[Math.abs(tick) % SCRAMBLE_GLYPHS.length];
              chAlpha = Math.min(1, animProgress * 3 + 0.15);
            }
          }
        }

        const chWidth = ctx.measureText(ch).width;
        if (Math.abs(chScale - 1) > 0.01) {
          ctx.save();
          const cxGlyph = cursor + chWidth / 2;
          ctx.translate(cxGlyph, y);
          ctx.scale(chScale, chScale);
          ctx.translate(-cxGlyph, -y);
          drawSingleGlyph(glyphToDraw, cursor, y, chAlpha, chYOff);
          ctx.restore();
        } else {
          drawSingleGlyph(glyphToDraw, cursor, y, chAlpha, chYOff);
        }
        cursor += chWidth + letterSpacing;
        if (ch === ' ' && useJustify) {
          wordBoundaryExtra = extraSpacePerGap;
          cursor += wordBoundaryExtra;
        }
        globalCharIdx++;
      }

      // Draw subtle blinking caret for active typewriter animation
      if (
        hasAnim &&
        anim?.type === 'typewriter' &&
        typewriterCutoff >= globalCharIdx - line.length &&
        typewriterCutoff <= globalCharIdx &&
        animProgress < 0.99
      ) {
        const caretBlink = Math.floor(Math.max(0, localTime) * 4) % 2 === 0;
        if (caretBlink) {
          const shownPrefix = line.slice(0, Math.max(0, typewriterCutoff - (globalCharIdx - line.length)));
          const caretX =
            x +
            ctx.measureText(shownPrefix).width +
            Math.max(0, (shownPrefix.length - 1) * letterSpacing) +
            4;
          ctx.fillStyle = c.glowColor || c.color || '#23E2B8';
          ctx.fillRect(caretX, y - fontSize * 0.42, Math.max(3, fontSize * 0.055), fontSize * 0.84);
        }
      }
    }

    // Underline & strikethrough decorations
    const decoWidth = useJustify ? innerWidth : totalW;
    if (c.underline) {
      ctx.save();
      ctx.fillStyle = fillStyle;
      ctx.fillRect(x, y + fontSize * 0.44, decoWidth, Math.max(2, fontSize * 0.06));
      ctx.restore();
    }
    if (c.strikethrough) {
      ctx.save();
      ctx.fillStyle = fillStyle;
      ctx.fillRect(x, y + fontSize * 0.02, decoWidth, Math.max(2, fontSize * 0.055));
      ctx.restore();
    }
  }
  ctx.restore();

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: canvas.width / pxPerUnit,
    worldHeight: canvas.height / pxPerUnit,
    contentWidth: Math.max(0.2, (canvas.width - margin * 2) / pxPerUnit),
    contentHeight: Math.max(0.2, (canvas.height - margin * 2) / pxPerUnit),
    signature: getTextSignature(layer, time),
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
    const crop = isFullCrop(c.crop) ? null : normalizeCropRect(c.crop);
    const sx = crop ? crop.x * img.naturalWidth : 0;
    const sy = crop ? crop.y * img.naturalHeight : 0;
    const sw = crop ? Math.max(1, crop.width * img.naturalWidth) : img.naturalWidth;
    const sh = crop ? Math.max(1, crop.height * img.naturalHeight) : img.naturalHeight;

    const imgRatio = sw / sh;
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
      const isTransparentGraphic =
        c.src.startsWith('data:image/svg+xml') || (!c.shadow && c.borderWidth === 0);
      if (!isTransparentGraphic) {
        ctx.fillStyle = '#0E172A';
        ctx.fillRect(x, y, cardW, cardH);
      }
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

    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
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
    crop: c.crop ?? null,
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
    const crop = isFullCrop(c.crop) ? null : normalizeCropRect(c.crop);
    const sx = crop ? crop.x * video.videoWidth : 0;
    const sy = crop ? crop.y * video.videoHeight : 0;
    const sw = crop ? Math.max(1, crop.width * video.videoWidth) : video.videoWidth;
    const sh = crop ? Math.max(1, crop.height * video.videoHeight) : video.videoHeight;

    const vidRatio = sw / sh;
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

    ctx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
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

export function getStickmanSignature(layer: StickmanLayer, time = 0): string {
  const c = layer.content;
  const activePose = evaluateStickmanPose(c, time);
  return [
    'stickman',
    computePoseSignature(activePose),
    c.width,
    c.height,
    c.strokeColor,
    c.strokeWidth,
    c.jointColor,
    c.jointRadius,
    c.headRadius,
    c.headFilled,
    c.showJoints,
    c.showLabels,
    c.shadow,
  ].join('|');
}

export function buildStickmanLayerTexture(
  layer: StickmanLayer,
  maxAnisotropy: number,
  time = 0,
): GeneratedLayerTexture {
  const c = layer.content;
  const pose = evaluateStickmanPose(c, time);
  const pxPerUnit = 160;
  const margin = Math.max(48, Math.round(Math.max(c.headRadius, c.strokeWidth, c.jointRadius) * 2.2));
  const boxW = Math.max(120, Math.round(c.width * pxPerUnit));
  const boxH = Math.max(120, Math.round(c.height * pxPerUnit));

  const scaleFactor = Math.min(1, 1400 / Math.max(boxW + margin * 2, boxH + margin * 2));
  const canvasW = Math.max(64, Math.round((boxW + margin * 2) * scaleFactor));
  const canvasH = Math.max(64, Math.round((boxH + margin * 2) * scaleFactor));

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scaleFactor, scaleFactor);

  const mapPt = (pt: { x: number; y: number }) => ({
    x: margin + pt.x * boxW,
    y: margin + pt.y * boxH,
  });

  ctx.save();
  if (c.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
  }

  ctx.strokeStyle = c.strokeColor || '#23E2B8';
  ctx.lineWidth = Math.max(2, c.strokeWidth || 8);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Bones
  ctx.beginPath();
  for (const [fromId, toId] of STICKMAN_BONES) {
    const a = mapPt(pose[fromId]);
    const b = mapPt(pose[toId]);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  // Head circle
  const headPt = mapPt(pose.head);
  const headR = Math.max(10, c.headRadius || 28);
  ctx.beginPath();
  ctx.arc(headPt.x, headPt.y, headR, 0, Math.PI * 2);
  if (c.headFilled) {
    ctx.fillStyle = c.strokeColor || '#23E2B8';
    ctx.fill();
  } else {
    ctx.fillStyle = '#0B101C';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Joints
  if (c.showJoints) {
    const jr = Math.max(3, c.jointRadius || 8);
    for (const id of STICKMAN_JOINT_IDS) {
      if (id === 'head') continue;
      const pt = mapPt(pose[id]);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, jr, 0, Math.PI * 2);
      ctx.fillStyle = c.jointColor || '#F59E22';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#090D16';
      ctx.stroke();
    }
  }

  if (c.showLabels) {
    ctx.font = `600 13px ${FONT_STACK}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    for (const id of STICKMAN_JOINT_IDS) {
      const pt = mapPt(pose[id]);
      const label = STICKMAN_JOINT_LABELS[id];
      ctx.fillStyle = 'rgba(9, 13, 22, 0.78)';
      ctx.fillRect(pt.x + 12, pt.y - 9, label.length * 7.2 + 8, 18);
      ctx.fillStyle = '#EEF2F7';
      ctx.fillText(label, pt.x + 16, pt.y);
    }
  }

  return {
    texture: configureTexture(canvas, maxAnisotropy),
    worldWidth: (boxW + margin * 2) / pxPerUnit,
    worldHeight: (boxH + margin * 2) / pxPerUnit,
    contentWidth: boxW / pxPerUnit,
    contentHeight: boxH / pxPerUnit,
    signature: getStickmanSignature(layer, time),
  };
}

