import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type AspectRatio,
  type AudioLayer,
  type CompositionLayer,
  type ImageLayer,
  type Layer,
  type Project,
  type ProjectAsset,
  type ResolutionPreset,
  type ShapeKind,
  type ShapeLayer,
  type TextLayer,
  type VectorPathData,
  type VideoLayer,
} from './types';
import { createId } from './animation';
import { createSampleWavePath, normalizePathToLocal } from './pathMath';

function svgToDataUrl(svg: string): string {
  // Pure JS UTF-8 safe data URL so it works cleanly in both browser and Node tests.
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const SAMPLE_ASSETS: ProjectAsset[] = [
  {
    id: 'sample_horizon_grid',
    name: 'Studio Horizon',
    mimeType: 'image/svg+xml',
    width: 960,
    height: 600,
    source: 'sample',
    createdAt: 0,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 600" width="960" height="600">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#09132B"/>
            <stop offset="52%" stop-color="#13305A"/>
            <stop offset="100%" stop-color="#0D4F58"/>
          </linearGradient>
          <radialGradient id="glow" cx="50%" cy="62%" r="48%">
            <stop offset="0%" stop-color="#23E2B8" stop-opacity="0.48"/>
            <stop offset="100%" stop-color="#23E2B8" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="960" height="600" fill="url(#sky)"/>
        <rect width="960" height="600" fill="url(#glow)"/>
        <circle cx="480" cy="310" r="145" fill="#F59E22" fill-opacity="0.18"/>
        <circle cx="480" cy="310" r="96" fill="#23E2B8" fill-opacity="0.22" stroke="#23E2B8" stroke-opacity="0.45" stroke-width="2"/>
        <g stroke="#8EEAD8" stroke-opacity="0.24" stroke-width="1.5">
          <line x1="0" y1="360" x2="960" y2="360"/>
          <line x1="0" y1="396" x2="960" y2="396"/>
          <line x1="0" y1="444" x2="960" y2="444"/>
          <line x1="0" y1="506" x2="960" y2="506"/>
          <line x1="0" y1="576" x2="960" y2="576"/>
          <line x1="480" y1="360" x2="480" y2="600"/>
          <line x1="400" y1="360" x2="210" y2="600"/>
          <line x1="560" y1="360" x2="750" y2="600"/>
          <line x1="320" y1="360" x2="0" y2="540"/>
          <line x1="640" y1="360" x2="960" y2="540"/>
        </g>
        <rect x="0" y="0" width="960" height="600" fill="none" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="3"/>
      </svg>
    `),
  },
  {
    id: 'sample_editorial_card',
    name: 'Architectural Frame',
    mimeType: 'image/svg+xml',
    width: 800,
    height: 600,
    source: 'sample',
    createdAt: 0,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1E315E"/>
            <stop offset="100%" stop-color="#0B142A"/>
          </linearGradient>
          <linearGradient id="sun" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FDB44B"/>
            <stop offset="100%" stop-color="#F59E22"/>
          </linearGradient>
        </defs>
        <rect width="800" height="600" rx="28" fill="url(#bg)"/>
        <circle cx="590" cy="175" r="88" fill="url(#sun)"/>
        <path d="M0 440 L185 245 L335 375 L515 190 L800 440 L800 600 L0 600 Z" fill="#13787C"/>
        <path d="M0 490 L225 315 L410 465 L610 285 L800 475 L800 600 L0 600 Z" fill="#23E2B8" fill-opacity="0.9"/>
        <path d="M0 540 L260 410 L470 520 L690 420 L800 510 L800 600 L0 600 Z" fill="#09132B"/>
        <rect x="44" y="42" width="128" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.65"/>
        <rect x="44" y="64" width="76" height="8" rx="4" fill="#23E2B8" fill-opacity="0.75"/>
      </svg>
    `),
  },
  {
    id: 'sample_brand_mark',
    name: 'Layered Mark',
    mimeType: 'image/svg+xml',
    width: 640,
    height: 480,
    source: 'sample',
    createdAt: 0,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" width="640" height="480">
        <rect x="210" y="60" width="310" height="220" rx="40" fill="#1C2F66"/>
        <rect x="155" y="110" width="310" height="220" rx="40" fill="#13787C"/>
        <rect x="100" y="160" width="310" height="220" rx="40" fill="#23E2B8"/>
        <path d="M218 214 L318 270 L218 326 Z" fill="#09132B" stroke="#09132B" stroke-width="18" stroke-linejoin="round"/>
      </svg>
    `),
  },
  {
    id: 'sample_amber_poster',
    name: 'Signal Poster',
    mimeType: 'image/svg+xml',
    width: 640,
    height: 800,
    source: 'sample',
    createdAt: 0,
    src: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 800" width="640" height="800">
        <defs>
          <linearGradient id="pbg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#F6F8FC"/>
            <stop offset="100%" stop-color="#DCE6F5"/>
          </linearGradient>
        </defs>
        <rect width="640" height="800" rx="28" fill="url(#pbg)"/>
        <rect x="44" y="44" width="552" height="530" rx="18" fill="#0A142D"/>
        <circle cx="320" cy="300" r="158" fill="#13787C"/>
        <circle cx="320" cy="300" r="110" fill="#23E2B8"/>
        <path d="M160 440 Q320 260 480 440" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
        <rect x="292" y="272" width="56" height="56" transform="rotate(45 320 300)" fill="#F59E22"/>
        <rect x="64" y="618" width="248" height="22" rx="11" fill="#0A142D"/>
        <rect x="64" y="660" width="420" height="14" rx="7" fill="#64748B"/>
        <rect x="64" y="690" width="330" height="14" rx="7" fill="#94A3B8"/>
        <rect x="492" y="616" width="84" height="84" rx="16" fill="#F59E22"/>
      </svg>
    `),
  },
];

export function createTextLayer(overrides?: Partial<TextLayer>): TextLayer {
  return {
    id: createId('txt'),
    name: 'Title Text',
    type: 'text',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 8,
    transform: {
      x: 0,
      y: 0,
      z: 1.2,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      text: 'Motion in Depth',
      fontSize: 96,
      fontWeight: '700',
      color: '#EEF2F7',
      align: 'center',
      letterSpacing: -1,
      lineHeight: 1.12,
      backgroundColor: '',
      backgroundPadding: 20,
      shadow: true,
    },
    ...overrides,
  };
}

export function createShapeLayer(shape: ShapeKind = 'roundedRect', overrides?: Partial<ShapeLayer>): ShapeLayer {
  const defaultLabels: Record<ShapeKind, string> = {
    roundedRect: 'Rounded Card',
    rect: 'Rectangle',
    ellipse: 'Circle',
    star: 'Star',
    diamond: 'Diamond',
    ring: 'Ring',
    path: 'Vector Path',
  };
  const defaultColors: Record<ShapeKind, string> = {
    roundedRect: '#23E2B8',
    rect: '#1C2F66',
    ellipse: '#F59E22',
    star: '#23E2B8',
    diamond: '#F59E22',
    ring: '#23E2B8',
    path: '#23E2B8',
  };

  return {
    id: createId('shp'),
    name: defaultLabels[shape],
    type: 'shape',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 8,
    transform: {
      x: 0,
      y: 0,
      z: -0.6,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      shape,
      fill: defaultColors[shape],
      stroke: shape === 'path' ? '#FFFFFF' : '',
      strokeWidth: shape === 'path' ? 4 : 0,
      cornerRadius: shape === 'roundedRect' ? 28 : 0,
      width: shape === 'ellipse' || shape === 'star' || shape === 'diamond' ? 2.4 : 4.2,
      height: shape === 'ellipse' || shape === 'star' || shape === 'diamond' ? 2.4 : 2.6,
      shadow: true,
      ...(shape === 'path' ? { pathData: createSampleWavePath() } : {}),
    },
    ...overrides,
  };
}

export function createVectorPathLayer(
  worldPath: VectorPathData,
  overrides?: Partial<ShapeLayer>,
): ShapeLayer {
  const { localPath, centerX, centerY, width, height } = normalizePathToLocal(worldPath);
  return createShapeLayer('path', {
    name: 'Custom Path',
    transform: {
      x: centerX,
      y: centerY,
      z: 2.2,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    content: {
      shape: 'path',
      fill: worldPath.closed ? '#23E2B8' : '',
      stroke: '#FFFFFF',
      strokeWidth: 4,
      cornerRadius: 0,
      width: Math.max(0.8, width),
      height: Math.max(0.8, height),
      shadow: true,
      pathData: localPath,
    },
    ...overrides,
  });
}

export function createImageLayer(asset: ProjectAsset, overrides?: Partial<ImageLayer>): ImageLayer {
  const aspect = asset.height > 0 ? asset.width / asset.height : 16 / 9;
  const baseWidth = aspect >= 1 ? 5.6 : 4.0;
  const baseHeight = baseWidth / aspect;

  return {
    id: createId('img'),
    name: asset.name,
    type: 'image',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 8,
    transform: {
      x: 0,
      y: 0,
      z: 0,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      assetId: asset.id,
      src: asset.src,
      fit: 'contain',
      width: Number(baseWidth.toFixed(2)),
      height: Number(baseHeight.toFixed(2)),
      borderRadius: 18,
      borderColor: '#FFFFFF',
      borderWidth: 0,
      shadow: true,
    },
    ...overrides,
  };
}

export function createVideoLayer(
  asset: ProjectAsset,
  sourceDuration: number,
  overrides?: Partial<VideoLayer>,
): VideoLayer {
  const aspect = asset.height > 0 ? asset.width / asset.height : 16 / 9;
  const baseWidth = aspect >= 1 ? 5.6 : 4.0;
  const baseHeight = baseWidth / aspect;
  const safeDuration = Math.max(0.1, Number.isFinite(sourceDuration) ? sourceDuration : 5);

  return {
    id: createId('vid'),
    name: asset.name,
    type: 'video',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: safeDuration,
    transform: {
      x: 0,
      y: 0,
      z: 0,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      assetId: asset.id,
      src: asset.src,
      fit: 'contain',
      width: Number(baseWidth.toFixed(2)),
      height: Number(baseHeight.toFixed(2)),
      borderRadius: 18,
      borderColor: '#FFFFFF',
      borderWidth: 0,
      shadow: true,
      sourceDuration: Number(safeDuration.toFixed(3)),
      trimStart: 0,
      trimEnd: Number(safeDuration.toFixed(3)),
      endBehavior: 'trim',
      playbackRate: 1,
      muted: false,
    },
    ...overrides,
  };
}

export function createDeterministicAudioPeaks(seed = 'audio', count = 48): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const peaks: number[] = [];
  for (let i = 0; i < count; i++) {
    h ^= (i + 1) * 2654435761;
    h = Math.imul(h, 16777619);
    const val = ((h >>> 0) % 1000) / 1000;
    peaks.push(Number((0.18 + val * 0.78).toFixed(2)));
  }
  return peaks;
}

export function createAudioLayer(
  asset: ProjectAsset,
  sourceDuration: number,
  overrides?: Partial<AudioLayer>,
): AudioLayer {
  const safeDuration = Math.max(0.2, Number.isFinite(sourceDuration) ? sourceDuration : 5);
  return {
    id: createId('aud'),
    name: asset.name,
    type: 'audio',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: Number(safeDuration.toFixed(3)),
    transform: {
      x: 0,
      y: 0,
      z: 0,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      assetId: asset.id,
      src: asset.src,
      sourceDuration: Number(safeDuration.toFixed(3)),
      trimStart: 0,
      trimEnd: Number(safeDuration.toFixed(3)),
      volume: 85,
      muted: false,
      peaks: createDeterministicAudioPeaks(asset.name + asset.id),
    },
    ...overrides,
  };
}

export function createCompositionLayer(
  overrides?: Partial<CompositionLayer>,
): CompositionLayer {
  return {
    id: createId('cmp'),
    name: 'Sub-Composition',
    type: 'composition',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 8,
    transform: {
      x: 0,
      y: 0,
      z: 0.4,
      scale: 100,
      rotation: 0,
      opacity: 100,
    },
    keyframes: {},
    content: {
      accentColor: '#38BDF8',
      subtitle: 'Nested Pre-Comp',
      width: 4.8,
      height: 2.9,
      borderRadius: 20,
      shadow: true,
    },
    ...overrides,
  };
}

export function createStarterProject(): Project {
  const now = Date.now();
  const poster = SAMPLE_ASSETS[3];
  const frame = SAMPLE_ASSETS[1];

  const layers: Layer[] = [
    createShapeLayer('rect', {
      id: 'layer_bg_plane',
      name: 'Back Plane',
      transform: { x: 0.9, y: 0.4, z: -4.2, scale: 118, rotation: -3, opacity: 92 },
      keyframes: {
        x: [
          { id: 'kf_bp_x0', time: 0, value: 1.4, easing: 'easeInOut' },
          { id: 'kf_bp_x1', time: 8, value: 0.2, easing: 'easeInOut' },
        ],
      },
      content: {
        shape: 'roundedRect',
        fill: '#1C2F66',
        stroke: '#324E99',
        strokeWidth: 3,
        cornerRadius: 34,
        width: 8.6,
        height: 5.1,
        shadow: true,
      },
    }),
    createShapeLayer('roundedRect', {
      id: 'layer_mid_plane',
      name: 'Mid Teal Plane',
      transform: { x: -0.6, y: -0.25, z: -2.4, scale: 100, rotation: 2, opacity: 96 },
      keyframes: {
        rotation: [
          { id: 'kf_mp_r0', time: 0, value: 4, easing: 'easeInOut' },
          { id: 'kf_mp_r1', time: 8, value: -1.5, easing: 'easeInOut' },
        ],
      },
      content: {
        shape: 'roundedRect',
        fill: '#13787C',
        stroke: '#23E2B8',
        strokeWidth: 2,
        cornerRadius: 30,
        width: 7.4,
        height: 4.5,
        shadow: true,
      },
    }),
    createShapeLayer('ring', {
      id: 'layer_orbit_ring',
      name: 'Depth Ring',
      transform: { x: -3.5, y: 1.5, z: -1.4, scale: 100, rotation: 0, opacity: 65 },
      keyframes: {
        rotation: [
          { id: 'kf_rg_r0', time: 0, value: 0, easing: 'linear' },
          { id: 'kf_rg_r1', time: 8, value: 90, easing: 'linear' },
        ],
      },
      content: {
        shape: 'ring',
        fill: '#23E2B8',
        stroke: '#23E2B8',
        strokeWidth: 8,
        cornerRadius: 0,
        width: 3.1,
        height: 3.1,
        shadow: false,
      },
    }),
    createImageLayer(frame, {
      id: 'layer_hero_card',
      name: 'Editorial Frame',
      transform: { x: -2.15, y: 0.15, z: -0.6, scale: 96, rotation: -4, opacity: 100 },
      keyframes: {
        y: [
          { id: 'kf_hc_y0', time: 0, value: -0.55, easing: 'easeOut' },
          { id: 'kf_hc_y1', time: 2.2, value: 0.15, easing: 'easeInOut' },
          { id: 'kf_hc_y2', time: 8, value: 0.32, easing: 'easeInOut' },
        ],
        rotation: [
          { id: 'kf_hc_r0', time: 0, value: -8, easing: 'easeOut' },
          { id: 'kf_hc_r1', time: 2.4, value: -4, easing: 'easeInOut' },
          { id: 'kf_hc_r2', time: 8, value: -2, easing: 'easeInOut' },
        ],
      },
      content: {
        assetId: frame.id,
        src: frame.src,
        fit: 'cover',
        width: 5.1,
        height: 3.55,
        borderRadius: 22,
        borderColor: '#FFFFFF',
        borderWidth: 10,
        shadow: true,
      },
    }),
    createImageLayer(poster, {
      id: 'layer_poster_card',
      name: 'Signal Poster',
      transform: { x: 2.75, y: -0.1, z: 0.5, scale: 92, rotation: 5, opacity: 100 },
      keyframes: {
        x: [
          { id: 'kf_pc_x0', time: 0, value: 3.4, easing: 'easeOut' },
          { id: 'kf_pc_x1', time: 2.0, value: 2.65, easing: 'easeInOut' },
          { id: 'kf_pc_x2', time: 8, value: 2.4, easing: 'easeInOut' },
        ],
        rotation: [
          { id: 'kf_pc_r0', time: 0, value: 10, easing: 'easeOut' },
          { id: 'kf_pc_r1', time: 8, value: 3.5, easing: 'easeInOut' },
        ],
      },
      content: {
        assetId: poster.id,
        src: poster.src,
        fit: 'cover',
        width: 3.1,
        height: 3.9,
        borderRadius: 20,
        borderColor: '#FFFFFF',
        borderWidth: 10,
        shadow: true,
      },
    }),
    createShapeLayer('diamond', {
      id: 'layer_kf_accent',
      name: 'Amber Diamond',
      transform: { x: 0.3, y: -1.75, z: 1.5, scale: 62, rotation: 0, opacity: 100 },
      keyframes: {
        x: [
          { id: 'kf_dm_x0', time: 0, value: -1.8, easing: 'easeInOut' },
          { id: 'kf_dm_x1', time: 4, value: 0.35, easing: 'easeInOut' },
          { id: 'kf_dm_x2', time: 8, value: 2.1, easing: 'easeInOut' },
        ],
        rotation: [
          { id: 'kf_dm_r0', time: 0, value: 0, easing: 'linear' },
          { id: 'kf_dm_r1', time: 8, value: 180, easing: 'linear' },
        ],
      },
      content: {
        shape: 'diamond',
        fill: '#F59E22',
        stroke: '#FFF4DE',
        strokeWidth: 6,
        cornerRadius: 0,
        width: 0.9,
        height: 0.9,
        shadow: true,
      },
    }),
    createTextLayer({
      id: 'layer_headline',
      name: 'Hero Title',
      transform: { x: -0.2, y: 0.42, z: 1.9, scale: 100, rotation: 0, opacity: 100 },
      keyframes: {
        opacity: [
          { id: 'kf_hd_o0', time: 0, value: 0, easing: 'easeOut' },
          { id: 'kf_hd_o1', time: 0.7, value: 100, easing: 'easeOut' },
        ],
        y: [
          { id: 'kf_hd_y0', time: 0, value: 0.02, easing: 'easeOut' },
          { id: 'kf_hd_y1', time: 1.2, value: 0.42, easing: 'easeInOut' },
        ],
      },
      content: {
        text: 'Designocreate',
        fontSize: 112,
        fontWeight: '700',
        color: '#FFFFFF',
        align: 'center',
        letterSpacing: -2,
        lineHeight: 1.08,
        backgroundColor: '#09132B',
        backgroundPadding: 28,
        shadow: true,
      },
    }),
    createTextLayer({
      id: 'layer_subtitle',
      name: 'Subtitle',
      transform: { x: -0.2, y: -0.78, z: 2.05, scale: 100, rotation: 0, opacity: 100 },
      keyframes: {
        opacity: [
          { id: 'kf_sb_o0', time: 0, value: 0, easing: 'easeOut' },
          { id: 'kf_sb_o1', time: 0.5, value: 0, easing: 'easeOut' },
          { id: 'kf_sb_o2', time: 1.2, value: 100, easing: 'easeOut' },
        ],
      },
      content: {
        text: '2.5D Motion Design',
        fontSize: 44,
        fontWeight: '600',
        color: '#23E2B8',
        align: 'center',
        letterSpacing: 1.2,
        lineHeight: 1.15,
        backgroundColor: '#09132B',
        backgroundPadding: 18,
        shadow: true,
      },
    }),
  ];

  return {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'starter_designocreate_stage1',
    name: 'Depth Showcase',
    createdAt: now,
    updatedAt: now,
    aspectRatio: '16:9',
    duration: 8,
    fps: 30,
    background: {
      type: 'gradient',
      colorA: '#071126',
      colorB: '#0F2547',
      angle: 135,
    },
    camera: {
      x: 0,
      y: 0,
      z: 10.6,
      targetX: 0,
      targetY: 0,
      fov: 45,
      keyframes: {
        x: [
          { id: 'kf_cam_x0', time: 0, value: -1.45, easing: 'easeInOut' },
          { id: 'kf_cam_x1', time: 4, value: 0.65, easing: 'easeInOut' },
          { id: 'kf_cam_x2', time: 8, value: 1.35, easing: 'easeInOut' },
        ],
        y: [
          { id: 'kf_cam_y0', time: 0, value: 0.25, easing: 'easeInOut' },
          { id: 'kf_cam_y1', time: 8, value: -0.15, easing: 'easeInOut' },
        ],
        z: [
          { id: 'kf_cam_z0', time: 0, value: 12.2, easing: 'easeInOut' },
          { id: 'kf_cam_z1', time: 8, value: 9.6, easing: 'easeInOut' },
        ],
      },
    },
    layers,
    assets: [],
  };
}

export function createBlankProject(options: {
  name: string;
  aspectRatio: AspectRatio;
  resolution?: ResolutionPreset;
  duration?: number;
}): Project {
  const now = Date.now();
  return {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: createId('proj'),
    name: options.name.trim() || 'Untitled Project',
    createdAt: now,
    updatedAt: now,
    aspectRatio: options.aspectRatio,
    ...(options.resolution ? { resolution: options.resolution } : {}),
    duration: options.duration ?? 8,
    fps: 30,
    background: {
      type: 'gradient',
      colorA: '#071126',
      colorB: '#0F2547',
      angle: 135,
    },
    camera: {
      x: 0,
      y: 0,
      z: 10.6,
      targetX: 0,
      targetY: 0,
      fov: 45,
      keyframes: {},
    },
    layers: [],
    assets: [],
  };
}
