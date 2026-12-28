export const PROJECT_SCHEMA_VERSION = 1;
export const PROJECT_FILE_FORMAT = 'designocreate.project';

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type ResolutionPreset = '360p' | '480p' | '720p' | '1080p' | '1440p' | '4K';

export type EasingType = 'linear' | 'easeIn' | 'easeOut' | 'easeInOut' | 'hold' | 'bezier';

export type LayerType = 'image' | 'video' | 'audio' | 'text' | 'shape' | 'composition' | 'stickman';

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

export type TextAlign = 'left' | 'center' | 'right' | 'justify';

export type TextFontFamily =
  | 'DM Sans'
  | 'Outfit'
  | 'Inter'
  | 'Montserrat'
  | 'Space Grotesk'
  | 'Oswald'
  | 'Bebas Neue'
  | 'Playfair Display'
  | 'Lora'
  | 'Pacifico'
  | 'JetBrains Mono';

export const TEXT_FONT_OPTIONS: readonly {
  id: TextFontFamily;
  label: string;
  stack: string;
  category: string;
}[] = [
  { id: 'DM Sans', label: 'DM Sans', stack: '"DM Sans", ui-sans-serif, system-ui, sans-serif', category: 'Sans' },
  { id: 'Outfit', label: 'Outfit', stack: '"Outfit", ui-sans-serif, system-ui, sans-serif', category: 'Display' },
  { id: 'Inter', label: 'Inter', stack: '"Inter", ui-sans-serif, system-ui, sans-serif', category: 'Sans' },
  { id: 'Montserrat', label: 'Montserrat', stack: '"Montserrat", ui-sans-serif, system-ui, sans-serif', category: 'Geometric' },
  { id: 'Space Grotesk', label: 'Space Grotesk', stack: '"Space Grotesk", ui-sans-serif, system-ui, sans-serif', category: 'Tech' },
  { id: 'Oswald', label: 'Oswald', stack: '"Oswald", Impact, sans-serif', category: 'Condensed' },
  { id: 'Bebas Neue', label: 'Bebas Neue', stack: '"Bebas Neue", Impact, sans-serif', category: 'Headline' },
  { id: 'Playfair Display', label: 'Playfair Display', stack: '"Playfair Display", Georgia, serif', category: 'Serif' },
  { id: 'Lora', label: 'Lora', stack: '"Lora", Georgia, serif', category: 'Serif' },
  { id: 'Pacifico', label: 'Pacifico', stack: '"Pacifico", cursive', category: 'Script' },
  { id: 'JetBrains Mono', label: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, monospace', category: 'Mono' },
] as const;

export type TextTransformMode = 'none' | 'uppercase' | 'lowercase' | 'capitalize';

export type TextAnimationType =
  | 'none'
  | 'typewriter'
  | 'fadeByWord'
  | 'fadeByChar'
  | 'slideUpChars'
  | 'slideDownChars'
  | 'zoomInChars'
  | 'wave'
  | 'bounceChars'
  | 'scramble'
  | 'blurIn';

export interface TextAnimationConfig {
  type: TextAnimationType;
  duration: number; // seconds
  delay: number; // seconds after layer inPoint
  stagger: number; // seconds between words/chars
  intensity: number; // 0.2..2.0
  loop: boolean;
}

export type ImageFit = 'contain' | 'cover';

export interface Keyframe {
  id: string;
  time: number; // seconds, >= 0
  value: number;
  easing: EasingType;
  bezier?: [number, number, number, number]; // [x1, y1, x2, y2] for cubic-bezier curve
}

export type LayerAnimatableProperty = 'x' | 'y' | 'z' | 'scale' | 'rotation' | 'opacity';
export type CameraAnimatableProperty =
  | 'x'
  | 'y'
  | 'z'
  | 'rotX'
  | 'rotY'
  | 'targetX'
  | 'targetY'
  | 'targetZ'
  | 'fov'
  | 'zoom'
  | 'perspective'
  | 'focusDistance'
  | 'focusBlur'
  | 'roll'
  | 'shake';

export interface ColorWheelValue {
  /** Horizontal chromatic offset on color wheel [-1..1] */
  x: number;
  /** Vertical chromatic offset on color wheel [-1..1] */
  y: number;
  /** Luminance lift/gamma/gain offset [-1..1] */
  lum: number;
}

export type EffectAnimatableProperty =
  | 'blur'
  | 'motionBlur'
  | 'motionBlurAngle'
  | 'brightness'
  | 'contrast'
  | 'exposure'
  | 'saturate'
  | 'vibrance'
  | 'temperature'
  | 'tint'
  | 'hueRotate'
  | 'grayscale'
  | 'sepia'
  | 'invert'
  | 'glow'
  | 'vignette'
  | 'filmGrain'
  | 'chromaticAberration'
  | 'distortion'
  | 'distortionScale';

export type LightingAnimatableProperty =
  | 'ambientIntensity'
  | 'keyIntensity'
  | 'keyAngleX'
  | 'keyAngleY'
  | 'rimIntensity'
  | 'exposure'
  | 'spotlightIntensity'
  | 'spotlightX'
  | 'spotlightY'
  | 'shadowIntensity'
  | 'shadowBlur'
  | 'shadowDistance'
  | 'shadowAngle'
  | 'shadowSize';

export type TrackMap<K extends string> = Partial<Record<K, Keyframe[]>>;

export type DistortionType = 'wave' | 'bulge' | 'ripple' | 'twist';

export interface LayerEffects {
  blur: number; // 0..24 px
  motionBlur?: number; // 0..100 %
  motionBlurAngle?: number; // -180..180 deg
  brightness: number; // 0..200 %
  contrast: number; // 0..200 %
  exposure?: number; // -100..100 (maps to -2..+2 EV stops)
  saturate: number; // 0..250 %
  vibrance?: number; // -100..100
  temperature?: number; // -100..100 (cool blue ↔ warm amber)
  tint?: number; // -100..100 (green ↔ magenta)
  hueRotate: number; // -180..180 deg
  grayscale: number; // 0..100 %
  sepia: number; // 0..100 %
  invert: number; // 0..100 %
  glow: number; // 0..100 %
  glowColor: string; // hex
  vignette: number; // 0..100 %
  filmGrain?: number; // 0..100 %
  filmGrainSize?: number; // 1..4 px
  chromaticAberration?: number; // 0..100 %
  chromaticAngle?: number; // -180..180 deg
  distortion?: number; // 0..100 %
  distortionType?: DistortionType;
  distortionScale?: number; // 1..20
  shadowsWheel?: ColorWheelValue;
  midtonesWheel?: ColorWheelValue;
  highlightsWheel?: ColorWheelValue;
}

export type MotionPathLoopMode = 'once' | 'loop' | 'pingpong';

export interface LayerMotionPath {
  enabled: boolean;
  path: VectorPathData; // world-space cubic bezier curve
  progress: number; // 0..100 %
  autoOrient: boolean;
  orientOffset: number; // degrees
  loopMode: MotionPathLoopMode;
  speed: number; // 0.25..4
  showPath: boolean;
  keyframes?: {
    progress?: Keyframe[];
  };
}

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
  fontFamily?: TextFontFamily;
  fontSize: number; // canvas px scale (e.g. 64..180)
  fontWeight: '400' | '500' | '600' | '700' | '800' | '900';
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  textTransform?: TextTransformMode;
  color: string; // hex
  fillMode?: 'solid' | 'gradient';
  gradientColorA?: string;
  gradientColorB?: string;
  gradientAngle?: number; // degrees
  strokeColor?: string;
  strokeWidth?: number; // 0..18 px
  align: TextAlign;
  letterSpacing: number;
  lineHeight: number;
  backgroundColor: string; // empty string for transparent
  backgroundPadding: number;
  backgroundRadius?: number; // 0..64
  backgroundOpacity?: number; // 0..100
  shadow: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  glowEnabled?: boolean;
  glowColor?: string;
  glowBlur?: number;
  textAnimation?: TextAnimationConfig;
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

export interface MediaCrop {
  x: number; // normalized left [0..1]
  y: number; // normalized top [0..1]
  width: number; // normalized width (0.05..1]
  height: number; // normalized height (0.05..1]
}

export interface ImagePoseWarpData {
  basePose: StickmanPose;
  pose: StickmanPose;
  strength: number;
  falloffPower: number;
  pinBorders: boolean;
}

export interface ImageLayerContent {
  assetId: string; // references ProjectAsset.id
  src: string; // local data URL or bundled asset path (holds warped output when poseWarp is active)
  originalSrc?: string; // untouched original photograph preserved for Undo/Reset/Re-edit
  fit: ImageFit;
  width: number; // base world units width
  height: number; // base world units height
  borderRadius: number; // 0..64
  borderColor: string;
  borderWidth: number; // 0..24
  shadow: boolean;
  crop?: MediaCrop;
  poseWarp?: ImagePoseWarpData;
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

export type StickmanJointId =
  | 'head'
  | 'neck'
  | 'leftShoulder'
  | 'rightShoulder'
  | 'leftElbow'
  | 'rightElbow'
  | 'leftHand'
  | 'rightHand'
  | 'leftHip'
  | 'rightHip'
  | 'leftKnee'
  | 'rightKnee'
  | 'leftFoot'
  | 'rightFoot';

export interface StickmanJointPoint {
  x: number; // normalized [0..1] across stickman box width
  y: number; // normalized [0..1] across stickman box height (0 = top, 1 = bottom)
  confidence?: number;
}

export type StickmanPose = Record<StickmanJointId, StickmanJointPoint>;

export interface StickmanPoseKeyframe {
  id: string;
  time: number; // seconds
  pose: StickmanPose;
  easing: EasingType;
}

export interface StickmanLayerContent {
  pose: StickmanPose;
  basePose?: StickmanPose; // original detected/manual pose for Reset
  poseKeyframes?: StickmanPoseKeyframe[];
  width: number; // world units
  height: number; // world units
  strokeColor: string;
  strokeWidth: number; // px on texture canvas
  jointColor: string;
  jointRadius: number; // px
  headRadius: number; // px
  headFilled: boolean;
  showJoints: boolean;
  showLabels: boolean;
  shadow: boolean;
  role?: 'photo-overlay' | 'separate-character';
  linkedPhotoLayerId?: string;
  detectionSource?: 'mediapipe' | 'manual';
}

export type LayerTransitionType =
  | 'none'
  | 'fade'
  | 'crossDissolve'
  | 'wipe'
  | 'slide'
  | 'zoomIn'
  | 'zoomOut'
  | 'spin'
  | 'blur'
  | 'flash'
  | 'push'
  | 'reveal'
  | 'split'
  | 'glitch'
  | 'lightLeak'
  | 'iris'
  | 'dissolve'
  | 'wipeRadial'
  // Legacy directional aliases kept for backward project compatibility
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'wipeHorizontal'
  | 'wipeVertical'
  | 'zoom';

export type TransitionDirection =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'in'
  | 'out'
  | 'cw'
  | 'ccw';

export type TransitionCategoryId =
  | 'in'
  | 'out'
  | 'between'
  | 'combined'
  | 'cameraMotion'
  | 'creative';

export interface LayerTransitionConfig {
  inType: LayerTransitionType;
  inDuration: number; // seconds (0.1..3)
  inEasing: EasingType;
  inDirection?: TransitionDirection;
  inIntensity?: number; // 0..100
  outType: LayerTransitionType;
  outDuration: number; // seconds (0.1..3)
  outEasing: EasingType;
  outDirection?: TransitionDirection;
  outIntensity?: number; // 0..100
}

export type LayerMaskType = 'rect' | 'ellipse' | 'rounded' | 'star';
export type TrackMatteType = 'alpha' | 'luma' | 'invertAlpha' | 'invertLuma';

export interface LayerMaskConfig {
  enabled: boolean;
  type: LayerMaskType;
  x: number; // normalized [-1..1]
  y: number; // normalized [-1..1]
  width: number; // normalized [0.05..2.0]
  height: number; // normalized [0.05..2.0]
  rotation: number; // degrees
  feather: number; // 0..100 px
  expansion: number; // -50..50 %
  opacity: number; // 0..100 %
  invert: boolean;
  trackMatteLayerId?: string;
  trackMatteType?: TrackMatteType;
}

export type CaptionStylePreset = 'clean' | 'boxed' | 'neon' | 'karaoke' | 'outline';

export interface CaptionBlock {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
}

export interface ProjectCaptions {
  enabled: boolean;
  blocks: CaptionBlock[];
  stylePreset: CaptionStylePreset;
  fontSize: number;
  color: string;
  backgroundColor: string;
  backgroundPadding: number;
  borderRadius: number;
  positionY: number; // 5..45% from bottom
  highlightActiveWord: boolean;
}

export interface ProjectAudioSettings {
  masterVolume: number; // 0..100
  masterMuted: boolean;
  duckingAmount: number; // 0..100
  duckingEnabled: boolean;
  duckingPercent?: number;
  duckingAttack?: number;
  voiceFadeDuration?: number;
}

export type AudioTrackRole = 'voice' | 'music' | 'sfx';

export interface LayerDepth25DConfig {
  enabled: boolean;
  mode: 'plane' | 'depthMap';
  depthIntensity: number; // -200..200 (%)
  nearPlane: number; // -12..12 world units
  farPlane: number; // -12..12 world units
  displacementBias: number; // -1..1
  depthMapSrc?: string; // optional user depth map or generated luminance map
}

export interface LayerMaterialConfig {
  lightingResponse: number; // 0..200 (%)
  roughness: number; // 0..100 (%)
  specular: number; // 0..100 (%)
  shadowCast: boolean;
  shadowReceive: boolean;
}

export type PreviewQuality = 'draft' | 'balanced' | 'high' | 'ultra';

export interface TimelineTrack {
  id: string;
  name: string;
  kind: 'object' | 'voice' | 'music' | 'sfx';
  locked: boolean;
  visible: boolean;
  muted: boolean;
  solo: boolean;
  order: number;
}

export interface DirectorScene {
  id: string;
  name: string;
  startTime: number;
  duration: number;
  notes?: string;
  color?: string;
  backgroundOverride?: ProjectBackground;
}

export interface DirectorShot {
  id: string;
  sceneId: string;
  name: string;
  startTime: number;
  duration: number;
  cameraMoveId?: CameraMoveId;
  cameraOverride?: Partial<CameraState>;
  backgroundOverride?: ProjectBackground;
  scriptText?: string;
  notes?: string;
  transitionType?: LayerTransitionType;
  thumbnail?: string;
}

export interface ScriptEntry {
  id: string;
  sceneId?: string;
  shotId?: string;
  speaker: string;
  text: string;
  startTime: number;
  endTime: number;
  audioLayerId?: string;
  role: AudioTrackRole;
}

export interface WorldSettings {
  depthNear: number; // world Z near clip/fade plane
  depthFar: number; // world Z far depth plane
  parallaxStrength: number; // 0..200 (%)
  depthFog: number; // 0..100 (%)
  depthFogColor: string;
}

export interface DirectorModeConfig {
  enabled: boolean;
  workflowLevel: 'basic' | 'pro';
  activeSceneId?: string | null;
  activeShotId?: string | null;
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
  effects?: Partial<LayerEffects>;
  effectKeyframes?: TrackMap<EffectAnimatableProperty>;
  motionPath?: LayerMotionPath;
  transition?: LayerTransitionConfig;
  mask?: LayerMaskConfig;
  // 2.5D Rotation, Depth Map & Material
  rotationX?: number; // degrees (-75..75)
  rotationY?: number; // degrees (-75..75)
  depth25D?: LayerDepth25DConfig;
  material?: LayerMaterialConfig;
  // Track & Audio Classification
  trackId?: string;
  audioRole?: AudioTrackRole;
  sceneId?: string;
  // Parent, Group & Blending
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

export interface StickmanLayer extends BaseLayer {
  type: 'stickman';
  content: StickmanLayerContent;
}

export type Layer =
  | TextLayer
  | ShapeLayer
  | ImageLayer
  | VideoLayer
  | AudioLayer
  | CompositionLayer
  | StickmanLayer;

export type CameraMoveId =
  | 'none'
  | 'dollyZoom'
  | 'wide'
  | 'medium'
  | 'closeUp'
  | 'layerStack'
  | 'layerStackBelow'
  | 'layerDrift'
  | 'scrollUpLeaving'
  | 'scrollUpArriving'
  | 'scrollDownLeaving'
  | 'scrollDownArriving'
  | 'scrollPageThenPushIn'
  | 'scrollDownAndPushIn'
  | 'creepAndDrift'
  | 'breathingIdle'
  | 'handheldDocumentary'
  | 'slowRoll'
  | 'shakeSlowPush'
  | 'parallaxOrbit';

export type CameraMoveDirection = 'in' | 'out' | 'left' | 'right' | 'up' | 'down';

export interface CameraMoveConfig {
  moveId: CameraMoveId;
  direction?: CameraMoveDirection;
  intensity: number; // 0.25..2.0
  speed: number; // 0.25..3.0
  startTime: number; // seconds
  endTime: number; // seconds
  affectedProps?: CameraAnimatableProperty[];
  baseSnapshot?: Partial<CameraState>;
  baseKeyframes?: Partial<Record<CameraAnimatableProperty, Keyframe[]>>;
}

export interface CameraState {
  x: number;
  y: number;
  z: number;
  rotX?: number; // Pitch degrees (-60..60)
  rotY?: number; // Yaw degrees (-60..60)
  targetX: number;
  targetY: number;
  targetZ?: number; // depth look-at point
  fov: number; // vertical degrees
  zoom?: number; // optical zoom % (25..400, default 100)
  perspective?: number; // depth perspective strength % (0..200, default 100)
  focusDistance?: number; // focal plane distance in world units (1..30)
  focusBlur?: number; // depth-of-field blur amount (0..100%)
  roll?: number; // Rotation Z / Dutch angle degrees (-180..180)
  shake?: number; // handheld camera shake intensity (0..100)
}

export interface CameraRig extends CameraState {
  keyframes: TrackMap<CameraAnimatableProperty>;
  cameraMove?: CameraMoveConfig;
}

export type LightingPreset =
  | 'studio'
  | 'dramatic'
  | 'warmSunset'
  | 'coolNeon'
  | 'highKey'
  | 'noir'
  | 'custom';

export interface LightingConfig {
  enabled: boolean;
  preset: LightingPreset;
  exposure: number; // 0.5..2.0
  ambientColor: string;
  ambientIntensity: number; // 0..2.0
  keyColor: string;
  keyIntensity: number; // 0..2.5
  keyAngleX: number; // -90..90 deg
  keyAngleY: number; // -90..90 deg
  keyPosX?: number; // -12..12 world units
  keyPosY?: number; // -12..12 world units
  keyPosZ?: number; // 2..20 world units
  useKeyPosition?: boolean;
  rimColor: string;
  rimIntensity: number; // 0..2.0
  rimAngle: number; // -180..180 deg
  spotlightEnabled: boolean;
  spotlightColor: string;
  spotlightIntensity: number; // 0..2.0
  spotlightX: number; // -10..10 world units
  spotlightY: number; // -6..6 world units
  spotlightZ?: number; // 2..20 world units
  spotlightRadius: number; // 2..18 world units
  spotlightSoftness?: number; // 0..100 %
  shadowEnabled?: boolean;
  shadowIntensity?: number; // 0..100 %
  shadowBlur?: number; // 0..100 %
  shadowDistance?: number; // 0..100 %
  shadowAngle?: number; // 0..360 deg (direction shadow is cast toward)
  shadowSize?: number; // 50..200 %
  useCustomShadowAngle?: boolean;
  shadowColor?: string;
  keyframes?: TrackMap<LightingAnimatableProperty>;
}

export interface ProjectBackground {
  type: 'solid' | 'gradient' | 'radial' | 'image';
  colorA: string;
  colorB: string;
  colorC?: string;
  angle: number; // degrees
  imageSrc?: string;
  imageFit?: ImageFit;
  imageOpacity?: number; // 0..100
  imageBlur?: number; // 0..24 px
  overlayColor?: string;
  overlayOpacity?: number; // 0..90
  vignette?: number; // 0..100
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
  lighting?: LightingConfig;
  layers: Layer[]; // ordered back-to-front in panel (last renders highest when same Z)
  assets: ProjectAsset[];
  captions?: ProjectCaptions;
  audioSettings?: ProjectAudioSettings;
  tracks?: TimelineTrack[];
  scenes?: DirectorScene[];
  shots?: DirectorShot[];
  scriptLines?: ScriptEntry[];
  world?: WorldSettings;
  directorMode?: DirectorModeConfig;
  // Forward-compatible fields for future Director/Pro/Audio stages
  metadata?: Record<string, unknown>;
}

export interface EvaluatedLayerState {
  transform: LayerTransform;
  rotationX: number;
  rotationY: number;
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
  'rotX',
  'rotY',
  'roll',
  'targetX',
  'targetY',
  'targetZ',
  'zoom',
  'fov',
  'perspective',
  'focusDistance',
  'focusBlur',
  'shake',
] as const;

export const EFFECT_ANIMATABLE_PROPS: readonly EffectAnimatableProperty[] = [
  'blur',
  'motionBlur',
  'motionBlurAngle',
  'brightness',
  'contrast',
  'exposure',
  'saturate',
  'vibrance',
  'temperature',
  'tint',
  'hueRotate',
  'grayscale',
  'sepia',
  'invert',
  'glow',
  'vignette',
  'filmGrain',
  'chromaticAberration',
  'distortion',
  'distortionScale',
] as const;

export const LIGHTING_ANIMATABLE_PROPS: readonly LightingAnimatableProperty[] = [
  'ambientIntensity',
  'keyIntensity',
  'keyAngleX',
  'keyAngleY',
  'rimIntensity',
  'exposure',
  'spotlightIntensity',
  'spotlightX',
  'spotlightY',
  'shadowIntensity',
  'shadowBlur',
  'shadowDistance',
  'shadowAngle',
  'shadowSize',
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
  x: 'Position X',
  y: 'Position Y',
  z: 'Position Z',
  rotX: 'Rotation X (Pitch)',
  rotY: 'Rotation Y (Yaw)',
  roll: 'Rotation Z (Roll)',
  targetX: 'Look At X',
  targetY: 'Look At Y',
  targetZ: 'Look At Z',
  zoom: 'Zoom',
  fov: 'Field of View',
  perspective: 'Perspective & Depth',
  focusDistance: 'Focus Distance',
  focusBlur: 'Depth Blur (DOF)',
  shake: 'Handheld Shake',
};

export const EFFECT_PROPERTY_LABELS: Record<EffectAnimatableProperty, string> = {
  blur: 'Blur',
  motionBlur: 'Motion Blur',
  motionBlurAngle: 'Motion Angle',
  brightness: 'Brightness',
  contrast: 'Contrast',
  exposure: 'Exposure',
  saturate: 'Saturation',
  vibrance: 'Vibrance',
  temperature: 'Temperature',
  tint: 'Tint',
  hueRotate: 'Hue Rotate',
  grayscale: 'Grayscale',
  sepia: 'Sepia',
  invert: 'Invert',
  glow: 'Glow / Bloom',
  vignette: 'Vignette',
  filmGrain: 'Film Grain',
  chromaticAberration: 'Chromatic Aberration',
  distortion: 'Distortion',
  distortionScale: 'Distortion Scale',
};

export const LIGHTING_PROPERTY_LABELS: Record<LightingAnimatableProperty, string> = {
  exposure: 'Exposure',
  ambientIntensity: 'Ambient Light',
  keyIntensity: 'Key Light',
  keyAngleX: 'Key Angle X',
  keyAngleY: 'Key Angle Y',
  rimIntensity: 'Rim Light',
  spotlightIntensity: 'Spotlight',
  spotlightX: 'Spotlight X',
  spotlightY: 'Spotlight Y',
  shadowIntensity: 'Shadow Opacity',
  shadowBlur: 'Shadow Softness',
  shadowDistance: 'Shadow Distance',
  shadowAngle: 'Shadow Angle',
  shadowSize: 'Shadow Size',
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
