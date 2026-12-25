export const PROJECT_SCHEMA_VERSION = 1;
export const PROJECT_FILE_FORMAT = 'designocreate.project';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type ResolutionPreset = '360p' | '480p' | '720p' | '1080p' | '1440p' | '4K';

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'hold' | 'bezier';

export type LayerType = 'image' | 'video' | 'audio' | 'text' | 'shape' | 'composition';

export type VideoEndBehavior = 'trim' | 'loop' | 'freeze';

export type ShapeKind = 'rect' | 'roundedRect' | 'ellipse' | 'star' | 'diamond' | 'ring' | 'path';

export interface PathPoint {
  id: string;
  x: number; // layer-local world units
  y: number; // layer-local world units (+Y up)
  inX: number; // relative handle offset from (x, y)
  inY: number;
  outX: number; // relative handle offset from (x, y)
  outY: number;
}

export interface VectorPathData {
  closed: boolean;
  points: PathPoint[];
}

export type TextAlign = 'left' | 'center' | 'right';

export type ImageFit = 'contain' | 'cover';

export interface Keyframe {
  id: string;
  time: number; // seconds, >= 0
  value: number;
  easing: EasingType;
  bezier?: [number, number, number, number]; // [x1, y1, x2, y2] for cubic-bezier curve
}

export type LayerAnimatableProperty = 'x' | 'y' | 'z' | 'scale' | 'rotation' | 'opacity';
export type CameraAnimatableProperty = 'x' | 'y' | 'z' | 'targetX' | 'targetY' | 'fov';

export type TrackMap<K extends string> = Partial<Record<K, Keyframe[]>>;

export interface LayerTransform {
  x: number; // world units (stage centered at 0,0)
  y: number; // world units (+Y is up)
  z: number; // depth in world units (+Z toward camera, -Z deeper back)
  scale: number; // percentage: 100 = 1.0x
  rotation: number; // degrees around Z axis
  opacity: number; // 0 to 100
}

export interface TextLayerContent {
  text: string;
  fontSize: number; // canvas px scale (e.g. 64..180)
  fontWeight: '500' | '600' | '700';
  color: string; // hex
  align: TextAlign;
  letterSpacing: number;
  lineHeight: number;
  backgroundColor: string; // empty string for transparent
  backgroundPadding: number;
  shadow: boolean;
}

export interface ShapeLayerContent {
  shape: ShapeKind;
  fill: string; // hex (empty string for transparent stroke-only paths)
  stroke: string; // hex
  strokeWidth: number; // 0..24
  cornerRadius: number; // 0..80 (for roundedRect)
  width: number; // world units
  height: number; // world units
  shadow: boolean;
  pathData?: VectorPathData;
}

export interface ImageLayerContent {
  assetId: string; // references ProjectAsset.id
  src: string; // local data URL or bundled asset path
  fit: ImageFit;
  width: number; // base world units width
  height: number; // base world units height
  borderRadius: number; // 0..64
  borderColor: string;
  borderWidth: number; // 0..24
  shadow: boolean;
}

export interface VideoLayerContent extends ImageLayerContent {
  sourceDuration: number; // original video length in seconds (> 0)
  trimStart: number; // seconds into source video
  trimEnd: number; // seconds into source video
  endBehavior: VideoEndBehavior; // 'trim' | 'loop' | 'freeze'
  playbackRate: number; // 0.25 to 4.0
  muted: boolean;
}

export interface AudioLayerContent {
  assetId: string;
  src: string; // local data URL or session object URL
  sourceDuration: number; // original audio length in seconds (> 0)
  trimStart: number;
  trimEnd: number;
  volume: number; // 0..100
  muted: boolean;
  peaks: number[]; // normalized 0..1 waveform bars
}

export interface CompositionLayerContent {
  accentColor: string;
  subtitle: string;
  width: number;
  height: number;
  borderRadius: number;
  shadow: boolean;
}

export interface BaseLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  inPoint: number; // seconds
  outPoint: number; // seconds
  transform: LayerTransform;
  keyframes: TrackMap<LayerAnimatableProperty>;
  // Forward-compatible extension hooks for future stages
  parentId?: string | null;
  groupId?: string | null;
  blendMode?: 'normal' | 'screen' | 'multiply' | 'additive';
  pluginData?: Record<string, unknown>;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  content: TextLayerContent;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  content: ShapeLayerContent;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  content: ImageLayerContent;
}

export interface VideoLayer extends BaseLayer {
  type: 'video';
  content: VideoLayerContent;
}

export interface AudioLayer extends BaseLayer {
  type: 'audio';
  content: AudioLayerContent;
}

export interface CompositionLayer extends BaseLayer {
  type: 'composition';
  content: CompositionLayerContent;
}

export type Layer =
  | TextLayer
  | ShapeLayer
  | ImageLayer
  | VideoLayer
  | AudioLayer
  | CompositionLayer;

export interface CameraState {
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  fov: number; // vertical degrees
}

export interface CameraRig extends CameraState {
  keyframes: TrackMap<CameraAnimatableProperty>;
}

export interface ProjectBackground {
  type: 'solid' | 'gradient';
  colorA: string;
  colorB: string;
  angle: number; // degrees
}

export interface ProjectAsset {
  id: string;
  name: string;
  mimeType: string;
  src: string; // data URL or bundled path (zero external links)
  width: number;
  height: number;
  duration?: number; // seconds, populated for video assets
  source: 'sample' | 'upload';
  createdAt: number;
}

export interface StageDimensions {
  width: number; // pixel width for export
  height: number; // pixel height for export
  worldWidth: number; // visible stage width at z=0 reference plane
  worldHeight: number; // visible stage height at z=0 reference plane
}

export interface Project {
  format: typeof PROJECT_FILE_FORMAT;
  schemaVersion: number;
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  aspectRatio: AspectRatio;
  resolution?: ResolutionPreset;
  thumbnail?: string; // local compressed JPEG data URL for Home Screen cards
  duration: number; // seconds
  fps: number; // default 30
  background: ProjectBackground;
  camera: CameraRig;
  layers: Layer[]; // ordered back-to-front in panel (last renders highest when same Z)
  assets: ProjectAsset[];
  // Forward-compatible fields for future Director/Pro/Audio stages
  metadata?: Record<string, unknown>;
}

export interface EvaluatedLayerState {
  transform: LayerTransform;
  visibleAtTime: boolean;
}

export interface JsonPresetManifest {
  format: 'designocreate.preset';
  schemaVersion: number;
  id: string;
  name: string;
  description: string;
  category: 'layer' | 'camera' | 'motion';
  author?: string;
  layerPatch?: Partial<Pick<BaseLayer, 'transform' | 'keyframes'>>;
  cameraPatch?: Partial<CameraRig>;
}

export const LAYER_ANIMATABLE_PROPS: readonly LayerAnimatableProperty[] = [
  'x',
  'y',
  'z',
  'scale',
  'rotation',
  'opacity',
] as const;

export const CAMERA_ANIMATABLE_PROPS: readonly CameraAnimatableProperty[] = [
  'x',
  'y',
  'z',
  'targetX',
  'targetY',
  'fov',
] as const;

export const PROPERTY_LABELS: Record<LayerAnimatableProperty, string> = {
  x: 'Position X',
  y: 'Position Y',
  z: 'Depth Z',
  scale: 'Scale',
  rotation: 'Rotation',
  opacity: 'Opacity',
};

export const CAMERA_PROPERTY_LABELS: Record<CameraAnimatableProperty, string> = {
  x: 'Camera X',
  y: 'Camera Y',
  z: 'Camera Distance Z',
  targetX: 'Look At X',
  targetY: 'Look At Y',
  fov: 'Field of View',
};

export const ASPECT_RATIO_PRESETS: Record<
  AspectRatio,
  { label: string; shortLabel: string; ratio: number; export720: { width: number; height: number } }
> = {
  '16:9': {
    label: 'Horizontal 16:9',
    shortLabel: '16:9',
    ratio: 16 / 9,
    export720: { width: 1280, height: 720 },
  },
  '9:16': {
    label: 'Vertical 9:16',
    shortLabel: '9:16',
    ratio: 9 / 16,
    export720: { width: 720, height: 1280 },
  },
  '1:1': {
    label: 'Square 1:1',
    shortLabel: '1:1',
    ratio: 1,
    export720: { width: 720, height: 720 },
  },
};

export const RESOLUTION_OPTIONS: {
  id: ResolutionPreset;
  label: string;
  shortEdge: number;
}[] = [
  { id: '360p', label: '360p SD', shortEdge: 360 },
  { id: '480p', label: '480p', shortEdge: 480 },
  { id: '720p', label: '720p HD', shortEdge: 720 },
  { id: '1080p', label: '1080p Full HD', shortEdge: 1080 },
  { id: '1440p', label: '1440p QHD', shortEdge: 1440 },
  { id: '4K', label: '4K UHD', shortEdge: 2160 },
];

function toEvenDimension(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

export function getResolutionDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset = '1080p',
): { width: number; height: number } {
  const shortEdge = RESOLUTION_OPTIONS.find((r) => r.id === resolution)?.shortEdge ?? 1080;
  if (aspectRatio === '16:9') {
    return { width: toEvenDimension((shortEdge * 16) / 9), height: toEvenDimension(shortEdge) };
  }
  if (aspectRatio === '9:16') {
    return { width: toEvenDimension(shortEdge), height: toEvenDimension((shortEdge * 16) / 9) };
  }
  return { width: toEvenDimension(shortEdge), height: toEvenDimension(shortEdge) };
}
