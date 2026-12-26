import { DEFAULT_LIGHTING_CONFIG } from './animation';
import { createBlankProject } from './samples';
import type {
  AspectRatio,
  Layer,
  Project,
  ProjectBackground,
  ShapeLayer,
  TextLayer,
} from './types';

export type TemplateCategory = 'all' | 'social' | 'presentations' | 'promotions' | 'motion';

export interface ProjectTemplate {
  id: string;
  name: string;
  category: Exclude<TemplateCategory, 'all'>;
  aspectRatio: AspectRatio;
  duration: number;
  description: string;
  tags: readonly string[];
  preview: {
    bgStyle: string;
    accentColor: string;
    headline: string;
    subline: string;
    badge?: string;
    shapeStyle: 'orb' | 'card' | 'bars' | 'diamond' | 'split' | 'lower-third';
  };
  buildProject: () => Project;
}

export const TEMPLATE_CATEGORIES: readonly { id: TemplateCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'social', label: 'Social' },
  { id: 'presentations', label: 'Presentations' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'motion', label: 'Motion' },
];

function tid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function makeProjectBase(
  name: string,
  aspectRatio: AspectRatio,
  duration: number,
  background: ProjectBackground,
  layers: Layer[],
): Project {
  const base = createBlankProject({ name, aspectRatio, duration });
  return {
    ...base,
    background,
    lighting: { ...DEFAULT_LIGHTING_CONFIG },
    layers,
  };
}

function mkText(
  name: string,
  text: string,
  opts: Partial<TextLayer['transform']> &
    Partial<TextLayer['content']> & {
      duration: number;
      inPoint?: number;
      keyframes?: TextLayer['keyframes'];
    },
): TextLayer {
  return {
    id: tid('txt'),
    name,
    type: 'text',
    visible: true,
    locked: false,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.duration,
    transform: {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      z: opts.z ?? 0.5,
      scale: opts.scale ?? 100,
      rotation: opts.rotation ?? 0,
      opacity: opts.opacity ?? 100,
    },
    keyframes: opts.keyframes ?? {},
    content: {
      text,
      fontFamily: opts.fontFamily ?? 'DM Sans',
      fontSize: opts.fontSize ?? 72,
      fontWeight: opts.fontWeight ?? '700',
      color: opts.color ?? '#FFFFFF',
      align: opts.align ?? 'center',
      letterSpacing: opts.letterSpacing ?? 0,
      lineHeight: opts.lineHeight ?? 1.15,
      backgroundColor: opts.backgroundColor ?? '',
      backgroundPadding: opts.backgroundPadding ?? 16,
      shadow: opts.shadow ?? true,
      fillMode: opts.fillMode,
      gradientColorA: opts.gradientColorA,
      gradientColorB: opts.gradientColorB,
      gradientAngle: opts.gradientAngle,
      glowEnabled: opts.glowEnabled,
      glowColor: opts.glowColor,
      glowBlur: opts.glowBlur,
      backgroundRadius: opts.backgroundRadius,
      textTransform: opts.textTransform,
    },
  };
}

function mkShape(
  name: string,
  shape: ShapeLayer['content']['shape'],
  opts: Partial<ShapeLayer['transform']> &
    Partial<ShapeLayer['content']> & {
      duration: number;
      inPoint?: number;
      keyframes?: ShapeLayer['keyframes'];
    },
): ShapeLayer {
  return {
    id: tid('shp'),
    name,
    type: 'shape',
    visible: true,
    locked: false,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.duration,
    transform: {
      x: opts.x ?? 0,
      y: opts.y ?? 0,
      z: opts.z ?? 0,
      scale: opts.scale ?? 100,
      rotation: opts.rotation ?? 0,
      opacity: opts.opacity ?? 100,
    },
    keyframes: opts.keyframes ?? {},
    content: {
      shape,
      fill: opts.fill ?? '#23E2B8',
      stroke: opts.stroke ?? '#FFFFFF',
      strokeWidth: opts.strokeWidth ?? 0,
      cornerRadius: opts.cornerRadius ?? 20,
      width: opts.width ?? 3.5,
      height: opts.height ?? 3.5,
      shadow: opts.shadow ?? true,
    },
  };
}

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [
  {
    id: 'tpl-keynote-title',
    name: 'Modern Keynote Title',
    category: 'presentations',
    aspectRatio: '16:9',
    duration: 8,
    description: 'Clean executive title slide with animated accent bar and depth glow.',
    tags: ['keynote', 'slide', 'title', 'business', 'intro'],
    preview: {
      bgStyle: 'linear-gradient(135deg, #090F1E 0%, #10253A 55%, #0A3A40 100%)',
      accentColor: '#23E2B8',
      headline: 'FUTURE VISION',
      subline: 'Product Keynote 2026',
      shapeStyle: 'bars',
    },
    buildProject: () =>
      makeProjectBase(
        'Modern Keynote Title',
        '16:9',
        8,
        {
          type: 'gradient',
          colorA: '#090F1E',
          colorB: '#0D3B46',
          angle: 135,
        },
        [
          mkShape('Accent Ring', 'ring', {
            x: 4.3, y: 0.4, z: -1.4, width: 4.2, height: 4.2,
            fill: '', stroke: '#23E2B8', strokeWidth: 8, opacity: 35, duration: 8,
          }),
          mkShape('Title Bar', 'roundedRect', {
            x: 0, y: -0.95, z: 0.2, width: 3.4, height: 0.22,
            fill: '#23E2B8', cornerRadius: 20, duration: 8,
            keyframes: {
              scale: [
                { id: tid('kf'), time: 0, value: 20, easing: 'easeOut' },
                { id: tid('kf'), time: 0.7, value: 100, easing: 'easeOut' },
              ],
            },
          }),
          mkText('Eyebrow', 'KEYNOTE PRESENTATION', {
            x: 0, y: 1.15, z: 0.4, fontSize: 30, fontWeight: '600',
            letterSpacing: 6, color: '#23E2B8', duration: 8,
          }),
          mkText('Main Title', 'FUTURE\nVISION', {
            x: 0, y: 0.15, z: 0.6, fontSize: 102, fontWeight: '800',
            lineHeight: 0.96, color: '#F8FAFC', duration: 8,
            keyframes: {
              y: [
                { id: tid('kf'), time: 0, value: -0.3, easing: 'easeOut' },
                { id: tid('kf'), time: 0.85, value: 0.15, easing: 'easeOut' },
              ],
              opacity: [
                { id: tid('kf'), time: 0, value: 0, easing: 'easeOut' },
                { id: tid('kf'), time: 0.6, value: 100, easing: 'easeOut' },
              ],
            },
          }),
          mkText('Subtitle', 'Design · Motion · Impact', {
            x: 0, y: -1.55, z: 0.5, fontSize: 38, fontWeight: '500',
            color: '#CBD5E1', duration: 8,
          }),
        ],
      ),
  },
  {
    id: 'tpl-creator-reel',
    name: 'Creator Intro Story',
    category: 'social',
    aspectRatio: '9:16',
    duration: 8,
    description: 'Vertical social reel intro with vibrant gradient card and crisp typography.',
    tags: ['reel', 'tiktok', 'shorts', 'story', 'vertical'],
    preview: {
      bgStyle: 'linear-gradient(160deg, #160B29 0%, #3B185F 50%, #F43F5E 100%)',
      accentColor: '#FDE047',
      headline: 'CREATE DAILY',
      subline: '@yourhandle',
      badge: 'NEW REEL',
      shapeStyle: 'orb',
    },
    buildProject: () =>
      makeProjectBase(
        'Creator Intro Story',
        '9:16',
        8,
        {
          type: 'gradient',
          colorA: '#160B29',
          colorB: '#BE123C',
          angle: 160,
        },
        [
          mkShape('Glow Orb', 'ellipse', {
            x: 0, y: 1.4, z: -1.2, width: 4.8, height: 4.8,
            fill: '#F59E22', opacity: 32, duration: 8,
          }),
          mkShape('Badge Pill', 'roundedRect', {
            x: 0, y: 2.35, z: 0.3, width: 2.8, height: 0.72,
            fill: '#FDE047', cornerRadius: 40, duration: 8,
          }),
          mkText('Badge Text', 'NEW REEL', {
            x: 0, y: 2.35, z: 0.5, fontSize: 32, fontWeight: '800',
            letterSpacing: 3, color: '#090D16', duration: 8, shadow: false,
          }),
          mkText('Headline', 'CREATE\nWITHOUT\nLIMITS', {
            x: 0, y: 0.2, z: 0.7, fontSize: 94, fontWeight: '800',
            lineHeight: 0.96, color: '#FFFFFF', duration: 8,
            keyframes: {
              scale: [
                { id: tid('kf'), time: 0, value: 82, easing: 'easeOut' },
                { id: tid('kf'), time: 0.75, value: 100, easing: 'easeOut' },
              ],
            },
          }),
          mkText('Handle', '@yourhandle', {
            x: 0, y: -2.4, z: 0.6, fontSize: 40, fontWeight: '600',
            color: '#FDE68A', duration: 8,
          }),
        ],
      ),
  },
  {
    id: 'tpl-flash-sale',
    name: 'Flash Sale Promo',
    category: 'promotions',
    aspectRatio: '1:1',
    duration: 6,
    description: 'High-impact square promotional card built for quick offers & launches.',
    tags: ['sale', 'discount', 'offer', 'promo', 'square'],
    preview: {
      bgStyle: 'linear-gradient(135deg, #1F0914 0%, #7F1D1D 55%, #F59E22 100%)',
      accentColor: '#FACC15',
      headline: '50% OFF',
      subline: 'LIMITED TIME ONLY',
      badge: 'FLASH SALE',
      shapeStyle: 'diamond',
    },
    buildProject: () =>
      makeProjectBase(
        'Flash Sale Promo',
        '1:1',
        6,
        {
          type: 'gradient',
          colorA: '#2A0A18',
          colorB: '#991B1B',
          angle: 135,
        },
        [
          mkShape('Frame Diamond', 'diamond', {
            x: 0, y: 0, z: -0.6, width: 6.2, height: 6.2,
            fill: '#F59E22', opacity: 24, duration: 6,
            keyframes: {
              rotation: [
                { id: tid('kf'), time: 0, value: 0, easing: 'linear' },
                { id: tid('kf'), time: 6, value: 45, easing: 'linear' },
              ],
            },
          }),
          mkText('Top Tag', 'FLASH SALE', {
            x: 0, y: 1.8, z: 0.4, fontSize: 38, fontWeight: '800',
            letterSpacing: 6, color: '#FDE047', duration: 6,
          }),
          mkText('Offer', '50% OFF', {
            x: 0, y: 0.2, z: 0.7, fontSize: 128, fontWeight: '800',
            color: '#FFFFFF', duration: 6,
            keyframes: {
              scale: [
                { id: tid('kf'), time: 0, value: 75, easing: 'easeOut' },
                { id: tid('kf'), time: 0.55, value: 105, easing: 'easeOut' },
                { id: tid('kf'), time: 0.8, value: 100, easing: 'easeInOut' },
              ],
            },
          }),
          mkText('CTA', 'LIMITED TIME · SHOP NOW', {
            x: 0, y: -1.45, z: 0.5, fontSize: 32, fontWeight: '700',
            color: '#090D16', backgroundColor: '#FACC15', backgroundPadding: 18,
            backgroundRadius: 24, shadow: false, duration: 6,
          }),
        ],
      ),
  },
  {
    id: 'tpl-lower-third',
    name: 'Kinetic Lower Third',
    category: 'motion',
    aspectRatio: '16:9',
    duration: 7,
    description: 'Broadcast-ready animated name & role banner for interviews and videos.',
    tags: ['broadcast', 'name', 'banner', 'video', 'youtube'],
    preview: {
      bgStyle: 'linear-gradient(135deg, #090D16 0%, #162033 100%)',
      accentColor: '#23E2B8',
      headline: 'ALEX RIVERA',
      subline: 'Creative Director',
      shapeStyle: 'lower-third',
    },
    buildProject: () =>
      makeProjectBase(
        'Kinetic Lower Third',
        '16:9',
        7,
        { type: 'solid', colorA: '#0A101D', colorB: '#0A101D', angle: 135 },
        [
          mkShape('Accent Spine', 'roundedRect', {
            x: -5.25, y: -2.05, z: 0.3, width: 0.22, height: 1.55,
            fill: '#23E2B8', cornerRadius: 8, duration: 7,
          }),
          mkShape('Banner Plate', 'roundedRect', {
            x: -2.6, y: -2.05, z: 0.1, width: 5.1, height: 1.55,
            fill: '#111B2E', stroke: '#23314C', strokeWidth: 3, cornerRadius: 12, duration: 7,
          }),
          mkText('Speaker Name', 'ALEX RIVERA', {
            x: -2.7, y: -1.8, z: 0.5, fontSize: 54, fontWeight: '800',
            align: 'left', color: '#FFFFFF', duration: 7,
            keyframes: {
              x: [
                { id: tid('kf'), time: 0, value: -3.5, easing: 'easeOut' },
                { id: tid('kf'), time: 0.65, value: -2.7, easing: 'easeOut' },
              ],
            },
          }),
          mkText('Speaker Role', 'Creative Director · Studio', {
            x: -2.7, y: -2.35, z: 0.5, fontSize: 30, fontWeight: '500',
            align: 'left', color: '#23E2B8', duration: 7,
          }),
        ],
      ),
  },
  {
    id: 'tpl-quote-card',
    name: 'Bold Quote Card',
    category: 'social',
    aspectRatio: '9:16',
    duration: 7,
    description: 'Editorial vertical quote layout with subtle frame and author credit.',
    tags: ['quote', 'typography', 'editorial', 'inspiration'],
    preview: {
      bgStyle: 'linear-gradient(180deg, #0B1324 0%, #102A3A 100%)',
      accentColor: '#38BDF8',
      headline: '“Make it simple.”',
      subline: '— Design Studio',
      shapeStyle: 'card',
    },
    buildProject: () =>
      makeProjectBase(
        'Bold Quote Card',
        '9:16',
        7,
        {
          type: 'gradient',
          colorA: '#0B1324',
          colorB: '#123347',
          angle: 180,
        },
        [
          mkShape('Quote Card', 'roundedRect', {
            x: 0, y: 0, z: -0.3, width: 5.0, height: 6.4,
            fill: '#0E192D', stroke: '#38BDF8', strokeWidth: 4, cornerRadius: 28, duration: 7,
          }),
          mkText('Quote Mark', '“', {
            x: 0, y: 2.1, z: 0.4, fontSize: 120, fontWeight: '800',
            color: '#38BDF8', duration: 7, shadow: false,
          }),
          mkText('Quote Body', 'Great design\nis felt before\nit is understood.', {
            x: 0, y: 0.2, z: 0.5, fontSize: 58, fontWeight: '700',
            lineHeight: 1.25, color: '#F8FAFC', duration: 7,
          }),
          mkText('Author', '— DESIGN STUDIO', {
            x: 0, y: -2.05, z: 0.5, fontSize: 28, fontWeight: '600',
            letterSpacing: 4, color: '#38BDF8', duration: 7,
          }),
        ],
      ),
  },
  {
    id: 'tpl-product-showcase',
    name: 'Product Showcase',
    category: 'presentations',
    aspectRatio: '16:9',
    duration: 8,
    description: 'Split-screen launch slide featuring a bold hero card and crisp callout.',
    tags: ['product', 'launch', 'showcase', 'deck'],
    preview: {
      bgStyle: 'linear-gradient(125deg, #090D16 0%, #111F38 60%, #1E293B 100%)',
      accentColor: '#A78BFA',
      headline: 'STUDIO PRO',
      subline: 'Built for Creators',
      shapeStyle: 'split',
    },
    buildProject: () =>
      makeProjectBase(
        'Product Showcase',
        '16:9',
        8,
        {
          type: 'gradient',
          colorA: '#090D16',
          colorB: '#1D1840',
          angle: 125,
        },
        [
          mkShape('Feature Card', 'roundedRect', {
            x: 2.75, y: 0, z: -0.2, width: 4.5, height: 4.2,
            fill: '#17213B', stroke: '#A78BFA', strokeWidth: 4, cornerRadius: 28, duration: 8,
          }),
          mkShape('Star Accent', 'star', {
            x: 2.75, y: 0.3, z: 0.3, width: 2.0, height: 2.0,
            fill: '#A78BFA', duration: 8,
          }),
          mkText('Tag', 'NOW AVAILABLE', {
            x: -2.6, y: 1.25, z: 0.5, fontSize: 28, fontWeight: '700',
            letterSpacing: 5, align: 'left', color: '#A78BFA', duration: 8,
          }),
          mkText('Product Name', 'STUDIO\nPRO', {
            x: -2.6, y: 0.05, z: 0.6, fontSize: 92, fontWeight: '800',
            lineHeight: 0.96, align: 'left', color: '#FFFFFF', duration: 8,
          }),
          mkText('Caption', 'Fast, sharp, and effortless editing.', {
            x: -2.6, y: -1.55, z: 0.5, fontSize: 34, fontWeight: '500',
            align: 'left', color: '#CBD5E1', duration: 8,
          }),
        ],
      ),
  },
  {
    id: 'tpl-event-announce',
    name: 'Event Announcement',
    category: 'promotions',
    aspectRatio: '1:1',
    duration: 7,
    description: 'Clean date & headline poster for live streams, webinars, or launches.',
    tags: ['event', 'webinar', 'live', 'poster', 'date'],
    preview: {
      bgStyle: 'linear-gradient(145deg, #06211F 0%, #0E3D3A 60%, #104963 100%)',
      accentColor: '#23E2B8',
      headline: 'LIVE EVENT',
      subline: 'FRIDAY · 7:00 PM',
      badge: 'RSVP NOW',
      shapeStyle: 'card',
    },
    buildProject: () =>
      makeProjectBase(
        'Event Announcement',
        '1:1',
        7,
        {
          type: 'gradient',
          colorA: '#06211F',
          colorB: '#0E4259',
          angle: 145,
        },
        [
          mkShape('Glow Ring', 'ring', {
            x: 0, y: 0, z: -0.6, width: 6.4, height: 6.4,
            fill: '', stroke: '#23E2B8', strokeWidth: 5, opacity: 35, duration: 7,
          }),
          mkText('Date', 'FRIDAY · 7:00 PM', {
            x: 0, y: 1.8, z: 0.4, fontSize: 34, fontWeight: '700',
            letterSpacing: 5, color: '#23E2B8', duration: 7,
          }),
          mkText('Event Title', 'DESIGN\nSUMMIT', {
            x: 0, y: 0.25, z: 0.6, fontSize: 108, fontWeight: '800',
            lineHeight: 0.96, color: '#FFFFFF', duration: 7,
          }),
          mkText('RSVP', 'SAVE YOUR SEAT', {
            x: 0, y: -1.75, z: 0.5, fontSize: 32, fontWeight: '800',
            color: '#090D16', backgroundColor: '#23E2B8', backgroundPadding: 18,
            backgroundRadius: 28, shadow: false, duration: 7,
          }),
        ],
      ),
  },
  {
    id: 'tpl-neon-opener',
    name: 'Geometric Neon Opener',
    category: 'motion',
    aspectRatio: '16:9',
    duration: 6,
    description: 'Dynamic animated diamond & glow headline opener for YouTube intros.',
    tags: ['opener', 'intro', 'youtube', 'neon', 'animation'],
    preview: {
      bgStyle: 'linear-gradient(135deg, #070914 0%, #16143A 55%, #0D2D3E 100%)',
      accentColor: '#38BDF8',
      headline: 'ON AIR',
      subline: 'Motion Channel',
      shapeStyle: 'diamond',
    },
    buildProject: () =>
      makeProjectBase(
        'Geometric Neon Opener',
        '16:9',
        6,
        {
          type: 'gradient',
          colorA: '#070914',
          colorB: '#0E293D',
          angle: 135,
        },
        [
          mkShape('Spin Diamond', 'diamond', {
            x: 0, y: 0, z: -0.6, width: 4.5, height: 4.5,
            fill: '#0E2038', stroke: '#38BDF8', strokeWidth: 10, duration: 6,
            keyframes: {
              rotation: [
                { id: tid('kf'), time: 0, value: -15, easing: 'easeInOut' },
                { id: tid('kf'), time: 6, value: 30, easing: 'easeInOut' },
              ],
            },
          }),
          mkText('Title', 'STUDIO', {
            x: 0, y: 0.25, z: 0.6, fontSize: 118, fontWeight: '800',
            letterSpacing: 10, color: '#FFFFFF', glowEnabled: true,
            glowColor: '#38BDF8', glowBlur: 24, duration: 6,
          }),
          mkText('Subtitle', 'MOTION DESIGN CHANNEL', {
            x: 0, y: -1.15, z: 0.5, fontSize: 32, fontWeight: '600',
            letterSpacing: 6, color: '#38BDF8', duration: 6,
          }),
        ],
      ),
  },
];

export function filterTemplates(
  query: string,
  category: TemplateCategory,
): ProjectTemplate[] {
  const q = query.trim().toLowerCase();
  return PROJECT_TEMPLATES.filter((t) => {
    if (category !== 'all' && t.category !== category) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      t.description.toLowerCase().includes(q) ||
      t.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  });
}
