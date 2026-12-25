import { EASING_OPTIONS } from '../engine/easing';
import { moduleRegistry } from './registry';

let initialized = false;

export function registerBuiltInModules(): void {
  if (initialized) return;
  initialized = true;

  // Built-in vector shape modules
  const shapes = [
    {
      id: 'roundedRect',
      name: 'Rounded Card',
      description: 'Soft-corner rectangular plane for cards and lower thirds.',
      shape: 'roundedRect' as const,
      defaultFill: '#23E2B8',
      defaultStroke: '#FFFFFF',
      defaultWidth: 4.2,
      defaultHeight: 2.5,
    },
    {
      id: 'rect',
      name: 'Rectangle',
      description: 'Sharp-edged plane for backdrops, panels, and frames.',
      shape: 'rect' as const,
      defaultFill: '#1C2F66',
      defaultStroke: '#23E2B8',
      defaultWidth: 4.4,
      defaultHeight: 2.6,
    },
    {
      id: 'ellipse',
      name: 'Circle / Ellipse',
      description: 'Smooth circular badge, halo, or focal disc.',
      shape: 'ellipse' as const,
      defaultFill: '#F59E22',
      defaultStroke: '#FFF3DC',
      defaultWidth: 2.4,
      defaultHeight: 2.4,
    },
    {
      id: 'diamond',
      name: 'Diamond',
      description: 'Keyframe-inspired 45-degree geometric accent.',
      shape: 'diamond' as const,
      defaultFill: '#F59E22',
      defaultStroke: '#FFFFFF',
      defaultWidth: 2.0,
      defaultHeight: 2.0,
    },
    {
      id: 'star',
      name: 'Star',
      description: 'Crisp five-point graphic emblem.',
      shape: 'star' as const,
      defaultFill: '#23E2B8',
      defaultStroke: '#090D16',
      defaultWidth: 2.4,
      defaultHeight: 2.4,
    },
    {
      id: 'ring',
      name: 'Ring',
      description: 'Hollow framing ring for depth orbits and callouts.',
      shape: 'ring' as const,
      defaultFill: '#23E2B8',
      defaultStroke: '#23E2B8',
      defaultWidth: 3.2,
      defaultHeight: 3.2,
    },
  ];

  for (const s of shapes) {
    moduleRegistry.register({
      kind: 'shape',
      version: '1.0.0',
      ...s,
    });
  }

  // Built-in easing modules
  for (const e of EASING_OPTIONS) {
    moduleRegistry.register({
      kind: 'easing',
      id: e.id,
      name: e.label,
      version: '1.0.0',
      description: e.description,
      easing: e.id,
    });
  }

  // Built-in export format modules (360p–4K, 20–60 FPS)
  moduleRegistry.register({
    kind: 'exporter',
    id: 'mp4-h264',
    name: 'MP4 (H.264)',
    version: '2.0.0',
    description: 'Frame-by-frame WebCodecs H.264 MP4 export (360p to 4K, 20–60 FPS) with AAC audio.',
    container: 'mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    defaultResolution: { width: 1920, height: 1080 },
    defaultFps: 60,
    supportsWebCodecs: true,
  });

  moduleRegistry.register({
    kind: 'exporter',
    id: 'webm-vp9',
    name: 'WebM (VP9 / VP8)',
    version: '2.0.0',
    description: 'Frame-by-frame WebCodecs WebM export (360p to 4K, 20–60 FPS) with Opus audio.',
    container: 'webm',
    mimeType: 'video/webm',
    extension: 'webm',
    defaultResolution: { width: 1920, height: 1080 },
    defaultFps: 60,
    supportsWebCodecs: true,
  });
}

registerBuiltInModules();
