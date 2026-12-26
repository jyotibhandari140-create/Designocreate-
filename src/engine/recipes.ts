import { createId, upsertKeyframe } from './animation';
import type { EasingType, Keyframe, Layer, Project } from './types';

export type RecipeCategory = 'all' | 'kinetic' | 'cinematic' | 'ambient' | 'tech' | 'promo';

export interface MotionRecipe {
  id: string;
  name: string;
  category: Exclude<RecipeCategory, 'all'>;
  badge: string;
  description: string;
  accent: string;
  duration: number; // default recommended duration
  applyToLayer: (layer: Layer, projectDuration: number) => Layer;
  applyToProject?: (project: Project) => Project;
}

export const RECIPE_CATEGORIES: readonly { id: RecipeCategory; label: string }[] = [
  { id: 'all', label: 'All Recipes' },
  { id: 'kinetic', label: 'Kinetic' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'ambient', label: 'Ambient' },
  { id: 'tech', label: 'Tech' },
  { id: 'promo', label: 'Promo' },
];

function kf(time: number, value: number, easing: EasingType = 'easeInOut'): Keyframe {
  return {
    id: createId('kf'),
    time: Number(time.toFixed(3)),
    value,
    easing,
  };
}

export const MOTION_RECIPES: readonly MotionRecipe[] = [
  {
    id: 'recipe-kinetic-pop',
    name: 'Kinetic Pop',
    category: 'kinetic',
    badge: 'POP',
    accent: '#23E2B8',
    duration: 0.8,
    description: 'Energetic bounce entrance with scale overshoot, slight tilt, and glow spark.',
    applyToLayer: (layer, projDur) => {
      const inPt = layer.inPoint;
      const t0 = inPt;
      const t1 = inPt + 0.35;
      const t2 = inPt + 0.65;
      const t3 = inPt + 0.85;

      return {
        ...layer,
        effects: {
          ...(layer.effects ?? {}),
          glow: 75,
          glowColor: '#23E2B8',
        },
        keyframes: {
          ...layer.keyframes,
          scale: [
            kf(t0, 15, 'easeOut'),
            kf(t1, 122, 'easeInOut'),
            kf(t2, 94, 'easeInOut'),
            kf(t3, 100, 'easeOut'),
          ],
          opacity: [kf(t0, 0, 'easeOut'), kf(t1, 100, 'linear')],
          rotation: [kf(t0, -10, 'easeOut'), kf(t1, 4, 'easeInOut'), kf(t3, 0, 'easeOut')],
        },
        effectKeyframes: {
          ...layer.effectKeyframes,
          glow: [kf(t0, 0, 'easeOut'), kf(t1, 80, 'easeIn'), kf(t3, 0, 'easeOut')],
        },
      };
    },
  },
  {
    id: 'recipe-cinematic-drift',
    name: 'Cinematic Drift',
    category: 'cinematic',
    badge: 'DRIFT',
    accent: '#38BDF8',
    duration: 3.5,
    description: 'Slow atmospheric push in 2.5D depth with soft Gaussian blur reveal.',
    applyToLayer: (layer, projDur) => {
      const t0 = layer.inPoint;
      const t1 = Math.min(layer.outPoint, t0 + 3.0);
      return {
        ...layer,
        keyframes: {
          ...layer.keyframes,
          z: [kf(t0, -0.6, 'easeOut'), kf(t1, 0.45, 'easeOut')],
          opacity: [kf(t0, 0, 'easeOut'), kf(t0 + 0.8, 100, 'easeOut')],
          scale: [kf(t0, 92, 'easeOut'), kf(t1, 106, 'easeOut')],
        },
        effectKeyframes: {
          ...layer.effectKeyframes,
          blur: [kf(t0, 20, 'easeOut'), kf(t0 + 1.2, 0, 'easeOut')],
        },
      };
    },
  },
  {
    id: 'recipe-float-ambient',
    name: 'Floating Hover',
    category: 'ambient',
    badge: 'HOVER',
    accent: '#A78BFA',
    duration: 4.0,
    description: 'Smooth looping figure-8 oscillation with breathing scale and soft tilt.',
    applyToLayer: (layer, projDur) => {
      const t0 = layer.inPoint;
      const dur = Math.min(layer.outPoint - t0, 4.0);
      const q = dur / 4;
      return {
        ...layer,
        keyframes: {
          ...layer.keyframes,
          y: [
            kf(t0, layer.transform.y, 'easeInOut'),
            kf(t0 + q, layer.transform.y + 0.28, 'easeInOut'),
            kf(t0 + q * 2, layer.transform.y, 'easeInOut'),
            kf(t0 + q * 3, layer.transform.y - 0.22, 'easeInOut'),
            kf(t0 + dur, layer.transform.y, 'easeInOut'),
          ],
          rotation: [
            kf(t0, 0, 'easeInOut'),
            kf(t0 + q, 2.5, 'easeInOut'),
            kf(t0 + q * 2, 0, 'easeInOut'),
            kf(t0 + q * 3, -2.5, 'easeInOut'),
            kf(t0 + dur, 0, 'easeInOut'),
          ],
          scale: [
            kf(t0, 100, 'easeInOut'),
            kf(t0 + q * 2, 104, 'easeInOut'),
            kf(t0 + dur, 100, 'easeInOut'),
          ],
        },
      };
    },
  },
  {
    id: 'recipe-impact-slam',
    name: 'Impact Slam',
    category: 'kinetic',
    badge: 'SLAM',
    accent: '#F59E22',
    duration: 1.0,
    description: 'Dramatic drop from above with heavy ground rebound and vignette shock.',
    applyToLayer: (layer, projDur) => {
      const t0 = layer.inPoint;
      const tDrop = t0 + 0.28;
      const tRebound = t0 + 0.48;
      const tSettle = t0 + 0.72;
      return {
        ...layer,
        keyframes: {
          ...layer.keyframes,
          y: [
            kf(t0, layer.transform.y + 5.2, 'easeIn'),
            kf(tDrop, layer.transform.y - 0.18, 'easeOut'),
            kf(tRebound, layer.transform.y + 0.1, 'easeInOut'),
            kf(tSettle, layer.transform.y, 'easeOut'),
          ],
          scale: [
            kf(t0, 75, 'easeIn'),
            kf(tDrop, 126, 'easeOut'),
            kf(tRebound, 96, 'easeInOut'),
            kf(tSettle, 100, 'easeOut'),
          ],
          opacity: [kf(t0, 20, 'easeIn'), kf(tDrop, 100, 'linear')],
        },
        effectKeyframes: {
          ...layer.effectKeyframes,
          vignette: [kf(t0, 0, 'linear'), kf(tDrop, 65, 'easeOut'), kf(tSettle, 0, 'easeOut')],
        },
      };
    },
  },
  {
    id: 'recipe-neon-glitch',
    name: 'Neon Glitch Pulse',
    category: 'tech',
    badge: 'GLITCH',
    accent: '#EC4899',
    duration: 1.2,
    description: 'High-voltage cyberpunk chromatic flicker with hue spikes and glow pulse.',
    applyToLayer: (layer, projDur) => {
      const t0 = layer.inPoint;
      return {
        ...layer,
        effects: {
          ...(layer.effects ?? {}),
          glowColor: '#EC4899',
          glow: 90,
        },
        effectKeyframes: {
          ...layer.effectKeyframes,
          hueRotate: [
            kf(t0, 0, 'linear'),
            kf(t0 + 0.1, 140, 'linear'),
            kf(t0 + 0.2, -80, 'linear'),
            kf(t0 + 0.35, 180, 'linear'),
            kf(t0 + 0.55, 0, 'easeInOut'),
          ],
          glow: [
            kf(t0, 0, 'linear'),
            kf(t0 + 0.12, 100, 'linear'),
            kf(t0 + 0.22, 20, 'linear'),
            kf(t0 + 0.38, 90, 'linear'),
            kf(t0 + 0.7, 0, 'easeOut'),
          ],
        },
        keyframes: {
          ...layer.keyframes,
          scale: [
            kf(t0, 100, 'linear'),
            kf(t0 + 0.12, 108, 'linear'),
            kf(t0 + 0.22, 98, 'linear'),
            kf(t0 + 0.35, 104, 'linear'),
            kf(t0 + 0.6, 100, 'easeInOut'),
          ],
        },
      };
    },
  },
  {
    id: 'recipe-promo-spin',
    name: 'Elastic Spin',
    category: 'promo',
    badge: 'SPIN',
    accent: '#FACC15',
    duration: 1.0,
    description: 'Full 360-degree rotation with elastic scale overshoot into center stage.',
    applyToLayer: (layer, projDur) => {
      const t0 = layer.inPoint;
      const t1 = t0 + 0.75;
      const t2 = t0 + 1.0;
      return {
        ...layer,
        keyframes: {
          ...layer.keyframes,
          rotation: [kf(t0, -360, 'easeOut'), kf(t1, 15, 'easeInOut'), kf(t2, 0, 'easeOut')],
          scale: [kf(t0, 20, 'easeOut'), kf(t1, 116, 'easeInOut'), kf(t2, 100, 'easeOut')],
          opacity: [kf(t0, 0, 'easeOut'), kf(t0 + 0.35, 100, 'linear')],
        },
      };
    },
  },
];

export function filterRecipes(query: string, category: RecipeCategory = 'all'): MotionRecipe[] {
  const q = query.trim().toLowerCase();
  return MOTION_RECIPES.filter((r) => {
    if (category !== 'all' && r.category !== category) return false;
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.badge.toLowerCase().includes(q)
    );
  });
}
