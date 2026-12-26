import { applyEasing } from './easing';
import type { EasingType, Layer, LayerTransitionConfig, LayerTransitionType } from './types';

export const DEFAULT_LAYER_TRANSITION: LayerTransitionConfig = {
  inType: 'none',
  inDuration: 0.5,
  inEasing: 'easeOut',
  outType: 'none',
  outDuration: 0.5,
  outEasing: 'easeIn',
};

export interface TransitionPreset {
  id: LayerTransitionType;
  label: string;
  category: 'basic' | 'wipe' | 'motion' | 'stylized';
  description: string;
}

export const TRANSITION_PRESETS: readonly TransitionPreset[] = [
  { id: 'none', label: 'None', category: 'basic', description: 'Cut with no transition' },
  { id: 'fade', label: 'Cross Dissolve', category: 'basic', description: 'Smooth opacity dissolve' },
  { id: 'slideLeft', label: 'Slide Left', category: 'motion', description: 'Pushes into frame from the right' },
  { id: 'slideRight', label: 'Slide Right', category: 'motion', description: 'Pushes into frame from the left' },
  { id: 'slideUp', label: 'Slide Up', category: 'motion', description: 'Rises into frame from bottom' },
  { id: 'slideDown', label: 'Slide Down', category: 'motion', description: 'Drops into frame from top' },
  { id: 'wipeHorizontal', label: 'Wipe Horizontal', category: 'wipe', description: 'Linear left-to-right wipe' },
  { id: 'wipeVertical', label: 'Wipe Vertical', category: 'wipe', description: 'Linear top-to-bottom wipe' },
  { id: 'wipeRadial', label: 'Radial Wipe', category: 'wipe', description: 'Clockwise radial sweep' },
  { id: 'zoom', label: 'Zoom Pop', category: 'motion', description: 'Scales up dynamically into frame' },
  { id: 'iris', label: 'Iris Circle', category: 'wipe', description: 'Circular spotlight expansion' },
  { id: 'glitch', label: 'Glitch Flash', category: 'stylized', description: 'Digital slice & chromatic flash' },
  { id: 'dissolve', label: 'Noise Dissolve', category: 'stylized', description: 'Pixelated grain dissolve' },
];

export interface EvaluatedTransition {
  active: boolean;
  phase: 'in' | 'out' | 'none';
  type: LayerTransitionType;
  /** 0 = completely hidden/transitioned out, 1 = completely visible */
  progress: number;
  /** Transform offsets for CPU and preview fallback */
  offsetX: number;
  offsetY: number;
  scaleMultiplier: number;
  opacityMultiplier: number;
  /** Numeric code for WebGL fragment shader */
  shaderCode: number;
}

export function transitionTypeToShaderCode(type: LayerTransitionType): number {
  switch (type) {
    case 'none':
      return 0;
    case 'fade':
      return 1;
    case 'slideLeft':
      return 2;
    case 'slideRight':
      return 3;
    case 'slideUp':
      return 4;
    case 'slideDown':
      return 5;
    case 'wipeHorizontal':
      return 6;
    case 'wipeVertical':
      return 7;
    case 'wipeRadial':
      return 8;
    case 'zoom':
      return 9;
    case 'iris':
      return 10;
    case 'glitch':
      return 11;
    case 'dissolve':
      return 12;
    default:
      return 0;
  }
}

export function evaluateLayerTransition(
  layer: Layer,
  currentTime: number,
): EvaluatedTransition {
  const cfg = layer.transition ?? DEFAULT_LAYER_TRANSITION;
  const inPoint = layer.inPoint;
  const outPoint = layer.outPoint;

  const inDur = Math.max(0.05, Math.min(cfg.inDuration, (outPoint - inPoint) / 2));
  const outDur = Math.max(0.05, Math.min(cfg.outDuration, (outPoint - inPoint) / 2));

  // 1. Entrance Transition (In)
  if (cfg.inType !== 'none' && currentTime >= inPoint && currentTime < inPoint + inDur) {
    const rawT = (currentTime - inPoint) / inDur;
    const progress = Math.max(0, Math.min(1, applyEasing(cfg.inEasing, rawT)));
    return buildTransitionState('in', cfg.inType, progress);
  }

  // 2. Exit Transition (Out)
  if (cfg.outType !== 'none' && currentTime > outPoint - outDur && currentTime <= outPoint) {
    const rawT = (outPoint - currentTime) / outDur;
    const progress = Math.max(0, Math.min(1, applyEasing(cfg.outEasing, rawT)));
    return buildTransitionState('out', cfg.outType, progress);
  }

  return {
    active: false,
    phase: 'none',
    type: 'none',
    progress: 1,
    offsetX: 0,
    offsetY: 0,
    scaleMultiplier: 1,
    opacityMultiplier: 1,
    shaderCode: 0,
  };
}

function buildTransitionState(
  phase: 'in' | 'out',
  type: LayerTransitionType,
  progress: number,
): EvaluatedTransition {
  let offsetX = 0;
  let offsetY = 0;
  let scaleMultiplier = 1;
  let opacityMultiplier = 1;

  switch (type) {
    case 'fade':
      opacityMultiplier = progress;
      break;
    case 'slideLeft':
      offsetX = (1 - progress) * (phase === 'in' ? 3.5 : -3.5);
      opacityMultiplier = Math.min(1, progress * 1.5);
      break;
    case 'slideRight':
      offsetX = (1 - progress) * (phase === 'in' ? -3.5 : 3.5);
      opacityMultiplier = Math.min(1, progress * 1.5);
      break;
    case 'slideUp':
      offsetY = (1 - progress) * (phase === 'in' ? -2.2 : 2.2);
      opacityMultiplier = Math.min(1, progress * 1.5);
      break;
    case 'slideDown':
      offsetY = (1 - progress) * (phase === 'in' ? 2.2 : -2.2);
      opacityMultiplier = Math.min(1, progress * 1.5);
      break;
    case 'zoom':
      scaleMultiplier = 0.2 + progress * 0.8;
      opacityMultiplier = progress;
      break;
    case 'glitch':
      opacityMultiplier = progress < 0.25 ? (Math.sin(progress * 40) > 0 ? 0.9 : 0.1) : progress;
      break;
    default:
      opacityMultiplier = progress;
      break;
  }

  return {
    active: true,
    phase,
    type,
    progress,
    offsetX,
    offsetY,
    scaleMultiplier,
    opacityMultiplier,
    shaderCode: transitionTypeToShaderCode(type),
  };
}
