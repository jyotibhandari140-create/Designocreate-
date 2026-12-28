import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  FileJson,
  Film,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Image as ImageIcon,
  Keyboard,
  Layers,
  LayoutTemplate,
  Lock,
  MoreHorizontal,
  Music,
  Palette,
  Pause,
  PenTool,
  PersonStanding,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  Search,
  Settings2,
  Shuffle,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Star,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wand2,
  X,
  Compass,
  Mic,
} from 'lucide-react';
import { CAMERA_MOTION_PRESETS } from '../engine/actions';
import { evaluateCamera, findKeyframeAtTime } from '../engine/animation';
import { EASING_OPTIONS, type BezierTuple } from '../engine/easing';
import {
  OBJECT_CATEGORIES,
  filterObjectsCatalog,
  objectSvgToDataUrl,
  type DesignObjectItem,
  type ObjectCategory,
} from '../engine/objectsCatalog';
import { SAMPLE_ASSETS } from '../engine/samples';
import type { ProjectTemplate } from '../engine/templates';
import {
  ASPECT_RATIO_PRESETS,
  CAMERA_PROPERTY_LABELS,
  type AspectRatio,
  type CameraAnimatableProperty,
  type CameraRig,
  type EasingType,
  type EffectAnimatableProperty,
  type Layer,
  type LayerAnimatableProperty,
  type LayerEffects,
  type LayerMotionPath,
  type LightingAnimatableProperty,
  type LightingConfig,
  type ProjectAsset,
  type ProjectBackground,
  type ResolutionPreset,
  type ShapeKind,
  type StickmanLayer,
  type TextLayer,
} from '../engine/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { moduleRegistry } from '../modules/registry';
import { ActionsSection } from './ActionsSection';
import { BackgroundControls } from './BackgroundControls';
import { CameraMovesSection } from './CameraMovesSection';
import { ColorAdjustmentPanel } from './ColorAdjustmentPanel';
import { EffectsSection } from './EffectsSection';
import { ExpandableTextEditor } from './ExpandableTextEditor';
import { LightingPanel } from './LightingPanel';
import { MotionPathSection } from './MotionPathSection';
import { PeoplePanel, type AddCharacterPayload } from './PeoplePanel';
import type { CharacterLibraryEntry } from '../engine/characters';
import { PropertiesPanel, type SelectedKeyframeRef } from './PropertiesPanel';
import type { ApplyCameraMoveOptions } from '../engine/cameraMoves';
import type { CameraMoveId } from '../engine/types';
import { TemplatesPanel, type TemplateApplyMode } from './TemplatesPanel';
import { TextStyleSection } from './TextStyleSection';
import { CaptionsPanel } from './CaptionsPanel';
import { PlacePanel } from './PlacePanel';
import { RecipesPanel } from './RecipesPanel';
import { VoicePanel } from './VoicePanel';
import { TransitionsPanel } from './TransitionsPanel';
import { MaskPanel } from './MaskPanel';
import type { AlignAction } from '../engine/alignMath';
import type { CombinedTransitionBundle } from '../engine/transitions';
import type {
  LayerMaskConfig,
  LayerTransitionConfig,
  LayerTransitionType,
  ProjectAudioSettings,
  ProjectCaptions,
  TransitionDirection,
} from '../engine/types';
import type { MotionRecipe } from '../engine/recipes';
import type { TabletKeyboardPreference } from '../shortcuts/deviceKeyboard';

export type MobilePanelId =
  | 'add'
  | 'media'
  | 'layers'
  | 'recipes'
  | 'captions'
  | 'voice'
  | 'place'
  | 'transitions'
  | 'mask'
  | 'templates'
  | 'background'
  | 'people'
  | 'text'
  | 'camera'
  | 'effects'
  | 'animation'
  | 'properties'
  | 'more';

export const MOBILE_NAV_ITEMS: readonly {
  id: MobilePanelId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'add', label: 'Add', icon: Plus },
  { id: 'media', label: 'Media', icon: ImageIcon },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'recipes', label: 'Recipes', icon: Wand2 },
  { id: 'captions', label: 'Captions', icon: Subtitles },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'place', label: 'Place', icon: Compass },
  { id: 'transitions', label: 'Trans', icon: Shuffle },
  { id: 'mask', label: 'Mask', icon: Scissors },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'background', label: 'BG', icon: Palette },
  { id: 'people', label: 'People', icon: PersonStanding },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'camera', label: 'Camera', icon: Camera },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'animation', label: 'Animation', icon: Activity },
  { id: 'properties', label: 'Properties', icon: Sliders },
  { id: 'more', label: 'More', icon: MoreHorizontal },
];

const PANEL_TITLES: Record<MobilePanelId, string> = {
  add: 'Add Media & Objects',
  media: 'Media Library',
  layers: 'Layers',
  recipes: 'Motion Recipes',
  captions: 'Captions & Subtitles',
  voice: 'Voice & Audio Studio',
  place: 'Place & Alignment',
  transitions: 'Transitions',
  mask: 'Mask & Track Matte',
  templates: 'Templates Library',
  background: 'Background',
  people: 'People',
  text: 'Text Editor',
  camera: '2.5D Camera',
  effects: 'Effects & Color',
  animation: 'Animation',
  properties: 'Properties',
  more: 'More Options',
};

const RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1'];

function shapeIcon(shape: ShapeKind) {
  switch (shape) {
    case 'ellipse':
    case 'ring':
      return <Circle className="w-4 h-4" />;
    case 'diamond':
      return <Diamond className="w-4 h-4" />;
    case 'star':
      return <Star className="w-4 h-4" />;
    default:
      return <Square className="w-4 h-4" />;
  }
}

interface MobilePanelsProps {
  activePanel: MobilePanelId | null;
  onSelectPanel: (panel: MobilePanelId | null) => void;
  layers: Layer[];
  assets: ProjectAsset[];
  background: ProjectBackground;
  camera: CameraRig;
  projectName?: string;
  aspectRatio: AspectRatio;
  resolution?: ResolutionPreset;
  duration: number;
  fps: number;
  currentTime: number;
  isPlaying: boolean;
  timelineViewMode: 'timeline' | 'graph';
  selectedLayer: Layer | null;
  selectedLayerId: string | null;
  selectedLayerIds: readonly string[];
  selectedKeyframe: SelectedKeyframeRef | null;
  isEditingPath: boolean;
  textCollapsed: boolean;
  textAutoFocus: boolean;
  onToggleTextCollapse: () => void;
  onSelectLayer: (id: string | null, multi?: boolean) => void;
  onAddText: () => void;
  onAddShape: (shape: ShapeKind) => void;
  onAddDesignObject?: (item: DesignObjectItem) => void;
  onApplyTemplate?: (template: ProjectTemplate, mode: TemplateApplyMode) => void;
  onAddComposition: () => void;
  onOpenPenTool: () => void;
  onEditPath: () => void;
  onAddSampleImage: (asset: ProjectAsset) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onUploadAudio: (file: File) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onMoveLayerOrder: (layerId: string, dir: 'up' | 'down') => void;
  onReorderLayer?: (layerId: string, targetDisplaySlot: number) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  onUpdateLayerMeta: (layerId: string, patch: Partial<Pick<Layer, 'name' | 'inPoint' | 'outPoint'>>) => void;
  onSetLayerPropValue: (layerId: string, prop: LayerAnimatableProperty, value: number) => void;
  onToggleLayerKeyframe: (layerId: string, prop: LayerAnimatableProperty) => void;
  onUpdateLayerContent: (layerId: string, patch: Record<string, unknown>, commit?: boolean) => void;
  onSetCameraPropValue: (prop: CameraAnimatableProperty, value: number) => void;
  onToggleCameraKeyframe: (prop: CameraAnimatableProperty) => void;
  onApplyCameraMove?: (moveId: CameraMoveId, options?: ApplyCameraMoveOptions) => void;
  onApplyCameraPreset?: (presetId: string) => void;
  onResetCamera: () => void;
  lighting?: LightingConfig;
  editingMotionPath?: boolean;
  onSetEffectValue?: (layerId: string, prop: EffectAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleEffectKeyframe?: (layerId: string, prop: EffectAnimatableProperty) => void;
  onUpdateEffects?: (layerId: string, patch: Partial<LayerEffects>, commit?: boolean) => void;
  onRemoveEffectProp?: (layerId: string, prop: EffectAnimatableProperty) => void;
  onSetBlendMode?: (layerId: string, mode: NonNullable<Layer['blendMode']>) => void;
  onUpdateMotionPath?: (layerId: string, patch: Partial<LayerMotionPath> | null, commit?: boolean) => void;
  onToggleMotionPathProgressKf?: (layerId: string) => void;
  onSetMotionPathProgress?: (layerId: string, value: number, commit?: boolean) => void;
  onToggleEditMotionPath?: () => void;
  editingStickmanJoints?: boolean;
  onToggleEditStickmanJoints?: () => void;
  onSeekTo?: (time: number) => void;
  onStartCreateSketch?: (photo?: { name: string; src: string; width: number; height: number }) => void;
  onAddBlankStickman?: () => void;
  onAddCharacterToShot?: (payload: AddCharacterPayload) => void;
  onAttachCharacterFiles?: (files: File[], targetEntry?: CharacterLibraryEntry) => void;
  sharedCharacterAssets?: readonly ProjectAsset[];
  characterLibraryError?: string | null;
  onImportCharacterJson?: (file: File) => void;
  onEditStickmanLayerJoints?: (layerId: string) => void;
  onApplyAction?: (
    layerId: string,
    opts: {
      actionId: string;
      startMode: 'in' | 'playhead' | 'out';
      duration: number;
      intensity: number;
      easing: EasingType;
      motionBlur?: boolean;
    },
  ) => void;
  onReverseLayerKeyframes?: (layerId: string) => void;
  onCenterLayer?: (layerId: string) => void;
  onClearLayerKeyframes?: (layerId: string) => void;
  onUpdateLighting?: (patch: Partial<LightingConfig>, commit?: boolean) => void;
  onSetLightingKfValue?: (prop: LightingAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleLightingKeyframe?: (prop: LightingAnimatableProperty) => void;
  onUploadBackgroundImage?: (file: File) => void;
  onUpdateKeyframeEasing: (ref: SelectedKeyframeRef, easing: EasingType, bezier?: BezierTuple) => void;
  onDeleteKeyframe: (ref: SelectedKeyframeRef) => void;
  onChangeBackground: (bg: ProjectBackground) => void;
  onUpdateProjectMeta?: (
    patch: Partial<{
      duration: number;
      fps: number;
      name: string;
      aspectRatio: AspectRatio;
      resolution: ResolutionPreset;
    }>,
  ) => void;
  onUpdateTransition?: (layerId: string, patch: Partial<LayerTransitionConfig>) => void;
  onApplyBetweenClips?: (
    leftLayerId: string,
    rightLayerId: string,
    opts: {
      type: LayerTransitionType;
      duration: number;
      direction: TransitionDirection;
      easing: EasingType;
      intensity: number;
    },
  ) => void;
  onApplyCombinedBundle?: (
    layerId: string,
    bundle: CombinedTransitionBundle,
    overrides?: { durationScale?: number; intensity?: number },
  ) => void;
  onPreviewTransition?: (
    phase: 'in' | 'out' | 'between',
    pair?: { leftLayerId: string; rightLayerId: string },
  ) => void;
  onUpdateMask?: (layerId: string, patch: Partial<LayerMaskConfig>) => void;
  showSafeAreas?: boolean;
  onToggleSafeAreas?: () => void;
  onAlignAction?: (action: AlignAction) => void;
  onResetPosition?: () => void;
  onFitToCanvas?: () => void;
  audioSettings?: ProjectAudioSettings;
  onUpdateAudioSettings?: (patch: Partial<ProjectAudioSettings>) => void;
  onTogglePlay: () => void;
  onAddKeyframeAtPlayhead: () => void;
  onJumpKeyframe: (dir: -1 | 1) => void;
  onSplitLayer: () => void;
  onChangeTimelineViewMode: (mode: 'timeline' | 'graph') => void;
  onChangeRatio: (ratio: AspectRatio) => void;
  onOpenTimelineSettings: () => void;
  onOpenProjects: () => void;
  onNewProject: () => void;
  onSaveNow: () => void;
  onOpenShortcuts: () => void;
  onExportJson: () => void;
  showShortcutsButton?: boolean;
  showTabletKeyboardSetting?: boolean;
  tabletKeyboardPreference?: TabletKeyboardPreference;
  physicalKeyboardDetected?: boolean;
  onChangeTabletKeyboardPreference?: (next: TabletKeyboardPreference) => void;
}

export const MobilePanels: React.FC<MobilePanelsProps> = (props) => {
  const {
    activePanel,
    onSelectPanel,
    layers,
    assets,
    background,
    camera,
    projectName = 'Untitled Project',
    aspectRatio,
    resolution = '1080p',
    duration,
    fps,
    currentTime,
    isPlaying,
    timelineViewMode,
    selectedLayer,
    selectedLayerId,
    selectedLayerIds,
    selectedKeyframe,
    isEditingPath,
    textCollapsed,
    textAutoFocus,
    onToggleTextCollapse,
    onSelectLayer,
    onAddText,
    onAddShape,
    onAddDesignObject,
    onApplyTemplate,
    onAddComposition,
    onOpenPenTool,
    onEditPath,
    onAddSampleImage,
    onUploadImage,
    onUploadVideo,
    onUploadAudio,
    onToggleVisibility,
    onToggleLock,
    onMoveLayerOrder,
    onReorderLayer,
    onDuplicateLayer,
    onDeleteLayer,
    onGroupSelected,
    onUngroupSelected,
    onUpdateLayerMeta,
    onSetLayerPropValue,
    onToggleLayerKeyframe,
    onUpdateLayerContent,
    onSetCameraPropValue,
    onToggleCameraKeyframe,
    onApplyCameraMove,
    onApplyCameraPreset,
    onResetCamera,
    lighting,
    editingMotionPath = false,
    onSetEffectValue,
    onToggleEffectKeyframe,
    onUpdateEffects,
    onRemoveEffectProp,
    onSetBlendMode,
    onUpdateMotionPath,
    onToggleMotionPathProgressKf,
    onSetMotionPathProgress,
    onToggleEditMotionPath,
    editingStickmanJoints = false,
    onToggleEditStickmanJoints,
    onSeekTo,
    onStartCreateSketch,
    onAddBlankStickman,
    onAddCharacterToShot,
    onAttachCharacterFiles,
    sharedCharacterAssets,
    characterLibraryError,
    onImportCharacterJson,
    onEditStickmanLayerJoints,
    onApplyAction,
    onReverseLayerKeyframes,
    onCenterLayer,
    onClearLayerKeyframes,
    onUpdateLighting,
    onSetLightingKfValue,
    onToggleLightingKeyframe,
    onUploadBackgroundImage,
    onUpdateKeyframeEasing,
    onDeleteKeyframe,
    onChangeBackground,
    onUpdateProjectMeta,
    onUpdateTransition,
    onApplyBetweenClips,
    onApplyCombinedBundle,
    onPreviewTransition,
    onUpdateMask,
    showSafeAreas = false,
    onToggleSafeAreas,
    onAlignAction,
    onResetPosition,
    onFitToCanvas,
    audioSettings,
    onUpdateAudioSettings,
    onTogglePlay,
    onAddKeyframeAtPlayhead,
    onJumpKeyframe,
    onSplitLayer,
    onChangeTimelineViewMode,
    onChangeRatio,
    onOpenTimelineSettings,
    onOpenProjects,
    onNewProject,
    onSaveNow,
    onOpenShortcuts,
    onExportJson,
    showShortcutsButton = false,
    showTabletKeyboardSetting = false,
    tabletKeyboardPreference = 'auto',
    physicalKeyboardDetected = false,
    onChangeTabletKeyboardPreference,
  } = props;

  const [mediaQuery, setMediaQuery] = useState('');
  const [objectCategory, setObjectCategory] = useState<ObjectCategory>('all');
  const [objectQuery, setObjectQuery] = useState('');
  const [effectsSubTab, setEffectsSubTab] = useState<'effects' | 'color'>('effects');
  const [mobileDragSlot, setMobileDragSlot] = useState<{
    layerId: string;
    fromIdx: number;
    slot: number;
  } | null>(null);
  const mobileLayerRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const { keyboardInset, isKeyboardOpen } = useVisualViewport();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const shapes = moduleRegistry.getByKind('shape');
  const filteredObjects = filterObjectsCatalog(objectQuery, objectCategory);
  const q = mediaQuery.trim().toLowerCase();
  const uploadedAssets = assets.filter(
    (a) => a.source === 'upload' && (!q || a.name.toLowerCase().includes(q)),
  );
  const filteredSamples = q
    ? SAMPLE_ASSETS.filter((a) => a.name.toLowerCase().includes(q))
    : SAMPLE_ASSETS;

  const textLayers = layers.filter((l): l is TextLayer => l.type === 'text');
  const activeTextLayer: TextLayer | null =
    selectedLayer?.type === 'text'
      ? selectedLayer
      : textLayers.length > 0
        ? textLayers[textLayers.length - 1]
        : null;

  const evaluatedCam = evaluateCamera(camera, currentTime);
  const displayLayers = [...layers].reverse();

  let activeCamKf: { easing: EasingType; time: number; property: CameraAnimatableProperty } | null =
    null;
  if (selectedKeyframe?.target === 'camera') {
    const camProp = selectedKeyframe.property as CameraAnimatableProperty;
    const found = camera.keyframes[camProp]?.find((k) => k.id === selectedKeyframe.keyframeId);
    if (found) {
      activeCamKf = { easing: found.easing, time: found.time, property: camProp };
    }
  }

  const mobileBodyScrollRef = useRef<HTMLDivElement>(null);
  const hasActiveCamBar = activePanel === 'camera' && Boolean(activeCamKf && selectedKeyframe);
  useLayoutEffect(() => {
    if (!hasActiveCamBar) return;
    const scrollEl = mobileBodyScrollRef.current;
    const activeEl = document.activeElement as HTMLElement | null;
    if (!scrollEl || !activeEl || !scrollEl.contains(activeEl)) return;
    const elRect = activeEl.getBoundingClientRect();
    const containerRect = scrollEl.getBoundingClientRect();
    if (elRect.bottom > containerRect.bottom - 8) {
      scrollEl.scrollTop += elRect.bottom - (containerRect.bottom - 8);
    } else if (elRect.top < containerRect.top + 8) {
      scrollEl.scrollTop -= containerRect.top + 8 - elRect.top;
    }
  }, [hasActiveCamBar]);

  const dispatchUploadedFile = (file: File) => {
    const isAudio =
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name);
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
    if (isAudio) onUploadAudio(file);
    else if (isVideo) onUploadVideo(file);
    else onUploadImage(file);
  };

  // Position panel above virtual keyboard when open, otherwise above 56px bottom nav bar
  const sheetBottomStyle =
    isKeyboardOpen && keyboardInset > 0
      ? { bottom: `${keyboardInset}px` }
      : { bottom: 'calc(56px + env(safe-area-inset-bottom))' };

  const sheetMaxHeightClass =
    activePanel === 'text'
      ? 'max-h-[min(46dvh,calc(100dvh-136px))]'
      : activePanel === 'properties' || activePanel === 'transitions' || activePanel === 'mask'
        ? 'h-[min(56dvh,calc(100dvh-116px))] max-h-[min(56dvh,calc(100dvh-116px))]'
        : 'max-h-[min(56dvh,calc(100dvh-116px))]';

  return (
    <>
      {/* Dedicated Mobile Panel Sheet */}
      {activePanel !== null && (
        <>
          <div
            aria-hidden="true"
            onClick={() => onSelectPanel(null)}
            className="md:hidden fixed inset-0 bg-black/35 z-30"
          />
          <div
            role="dialog"
            aria-label={PANEL_TITLES[activePanel]}
            data-testid={`mobile-panel-${activePanel}`}
            style={sheetBottomStyle}
            className={`md:hidden fixed inset-x-0 z-40 ${sheetMaxHeightClass} flex flex-col bg-[#0E1422] border-t border-[#23314C] rounded-t-2xl shadow-2xl overflow-hidden pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]`}
          >
            {/* Sheet Header */}
            <div className="shrink-0 px-3.5 py-2 border-b border-[#23314C] flex items-center justify-between bg-[#121A2B]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-1 rounded-full bg-[#3B4E70]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#EEF2F7] truncate">
                  {PANEL_TITLES[activePanel]}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectPanel(null)}
                aria-label="Close panel"
                data-testid="mobile-panel-close"
                className="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Panel Body */}
            <div
              ref={mobileBodyScrollRef}
              data-testid="mobile-panel-body"
              className={
                activePanel === 'properties' || activePanel === 'templates' || activePanel === 'people'
                  ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
                  : 'flex-1 min-h-0 overflow-y-auto dc-panel-scroll pb-6'
              }
            >
              {activePanel === 'add' && (
                <div className="p-3.5 space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="mobile-add-text-btn"
                      onClick={onAddText}
                      className="min-h-[44px] px-3 rounded-xl bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-2"
                    >
                      <Type className="w-4 h-4 text-[#23E2B8]" />
                      <span>Add Text</span>
                    </button>
                    <button
                      type="button"
                      data-testid="mobile-add-pen-btn"
                      onClick={() => {
                        onSelectPanel(null);
                        onOpenPenTool();
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-2"
                    >
                      <PenTool className="w-4 h-4 text-[#23E2B8]" />
                      <span>Pen Tool</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddComposition();
                        onSelectPanel(null);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1] inline-flex items-center justify-center gap-2"
                    >
                      <FolderPlus className="w-4 h-4 text-[#38BDF8]" />
                      <span>Composition</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectPanel('media')}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1] inline-flex items-center justify-center gap-2"
                    >
                      <Upload className="w-4 h-4 text-[#F59E22]" />
                      <span>Media &amp; Upload</span>
                    </button>
                  </div>

                  <section data-testid="mobile-objects-section" className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold text-[#93A3BD]">Objects</h3>
                      <span className="text-[10px] font-mono text-[#64748B]">
                        {filteredObjects.length}
                      </span>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="Search objects"
                        value={objectQuery}
                        onChange={(e) => setObjectQuery(e.target.value)}
                        placeholder="Search shapes, arrows, icons, stickers…"
                        className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                      {OBJECT_CATEGORIES.map((cat) => {
                        const active = objectCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setObjectCategory(cat.id)}
                            className={`shrink-0 h-7 px-2.5 rounded-lg text-[11px] font-medium border ${
                              active
                                ? 'bg-[#182338] border-[#23E2B8]/70 text-[#23E2B8]'
                                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {filteredObjects.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (onAddDesignObject) {
                              onAddDesignObject(item);
                            } else if (item.shapeKind) {
                              onAddShape(item.shapeKind);
                            }
                            onSelectPanel(null);
                          }}
                          className="relative min-h-[60px] p-1.5 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] flex flex-col items-center justify-center gap-1 text-[10px] text-[#CBD5E1]"
                        >
                          <span className="absolute left-1 top-1 px-1 py-0.5 rounded bg-[#090D16]/85 border border-[#F59E22]/35 text-[7px] font-bold uppercase text-[#F59E22] leading-none pointer-events-none">
                            2D
                          </span>
                          <img
                            src={objectSvgToDataUrl(item.svg)}
                            alt={item.name}
                            className="w-7 h-7 object-contain pointer-events-none"
                            loading="lazy"
                          />
                          <span className="truncate max-w-full px-1">{item.name}</span>
                        </button>
                      ))}
                      {!objectQuery.trim() &&
                        (objectCategory === 'all' || objectCategory === 'shapes') &&
                        shapes
                          .filter(
                            (m) => !['rect', 'roundedRect', 'ellipse', 'diamond', 'star', 'ring'].includes(m.shape),
                          )
                          .map((mod) => (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => {
                                onAddShape(mod.shape);
                                onSelectPanel(null);
                              }}
                              className="min-h-[60px] rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] flex flex-col items-center justify-center gap-1 text-[10px] text-[#CBD5E1]"
                            >
                              <span style={{ color: mod.defaultFill }}>{shapeIcon(mod.shape)}</span>
                              <span className="truncate max-w-full px-1">{mod.name.split(' ')[0]}</span>
                            </button>
                          ))}
                    </div>
                  </section>
                </div>
              )}

              {activePanel === 'media' && (
                <div className="p-3.5 space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="Search media assets"
                        value={mediaQuery}
                        onChange={(e) => setMediaQuery(e.target.value)}
                        placeholder="Search imports & artwork…"
                        className="w-full h-10 pl-8 pr-3 rounded-xl bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => mediaInputRef.current?.click()}
                      className="min-h-[40px] px-3 rounded-xl bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Upload className="w-4 h-4 text-[#F59E22]" />
                      <span>Import</span>
                    </button>
                    <input
                      ref={mediaInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp4,.webm,.mov,.mp3,.wav,.ogg,.m4a"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          dispatchUploadedFile(file);
                          e.target.value = '';
                        }
                      }}
                      className="hidden"
                    />
                  </div>

                  {uploadedAssets.length > 0 && (
                    <section className="space-y-2">
                      <h3 className="text-xs font-semibold text-[#93A3BD]">Your Imports</h3>
                      <div className="grid grid-cols-2 gap-2">
                        {uploadedAssets.map((asset) => (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() => {
                              onAddSampleImage(asset);
                              onSelectPanel(null);
                            }}
                            className="rounded-xl overflow-hidden bg-[#121A2B] border border-[#23314C] text-left"
                          >
                            <div className="aspect-[16/10] bg-[#090D16] flex items-center justify-center overflow-hidden">
                              {asset.mimeType.startsWith('video/') ? (
                                <Film className="w-5 h-5 text-[#A78BFA]" />
                              ) : asset.mimeType.startsWith('audio/') ? (
                                <Music className="w-5 h-5 text-[#34D399]" />
                              ) : (
                                <img
                                  src={asset.src}
                                  alt={asset.name}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <div className="px-2 py-1.5 text-[11px] text-[#CBD5E1] truncate">
                              {asset.name}
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#93A3BD]">Built-In Artwork</h3>
                    <div className="grid grid-cols-2 gap-2">
                      {filteredSamples.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => {
                            onAddSampleImage(asset);
                            onSelectPanel(null);
                          }}
                          className="rounded-xl overflow-hidden bg-[#121A2B] border border-[#23314C] text-left"
                        >
                          <div className="aspect-[4/3] bg-[#090D16] overflow-hidden">
                            <img
                              src={asset.src}
                              alt={asset.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="px-2 py-1.5 text-[11px] text-[#CBD5E1] truncate">
                            {asset.name}
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {activePanel === 'layers' && (
                <div className="p-3 space-y-2">
                  {(selectedLayerIds.length >= 2 ||
                    layers.some(
                      (l) => l.groupId && (l.id === selectedLayerId || selectedLayerIds.includes(l.id)),
                    )) && (
                    <div className="flex items-center gap-2 pb-1">
                      {selectedLayerIds.length >= 2 && (
                        <button
                          type="button"
                          onClick={onGroupSelected}
                          className="flex-1 min-h-[40px] rounded-xl bg-[#182338] border border-[#23314C] text-xs font-medium text-[#23E2B8]"
                        >
                          Group ({selectedLayerIds.length})
                        </button>
                      )}
                      {layers.some(
                        (l) => l.groupId && (l.id === selectedLayerId || selectedLayerIds.includes(l.id)),
                      ) && (
                        <button
                          type="button"
                          onClick={onUngroupSelected}
                          className="flex-1 min-h-[40px] rounded-xl bg-[#182338] border border-[#23314C] text-xs font-medium text-[#F59E22]"
                        >
                          Ungroup
                        </button>
                      )}
                    </div>
                  )}

                  {displayLayers.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#93A3BD]">
                      No layers yet. Tap Add to create text, shapes, or media.
                    </div>
                  ) : (
                    displayLayers.map((layer, idx) => {
                      const isSel =
                        layer.id === selectedLayerId || selectedLayerIds.includes(layer.id);
                      const isMobDragged = mobileDragSlot?.layerId === layer.id;
                      const showTopLine =
                        mobileDragSlot !== null &&
                        mobileDragSlot.slot === idx &&
                        mobileDragSlot.fromIdx !== idx &&
                        mobileDragSlot.fromIdx !== idx - 1;
                      const showBottomLine =
                        mobileDragSlot !== null &&
                        idx === displayLayers.length - 1 &&
                        mobileDragSlot.slot === displayLayers.length &&
                        mobileDragSlot.fromIdx !== displayLayers.length - 1;

                      const startMobileLayerDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
                        if (!onReorderLayer) return;
                        e.stopPropagation();
                        const pointerId = e.pointerId;
                        let latestSlot = idx;
                        setMobileDragSlot({ layerId: layer.id, fromIdx: idx, slot: idx });
                        try {
                          e.currentTarget.setPointerCapture(pointerId);
                        } catch {
                          // ignore
                        }
                        const onMove = (ev: PointerEvent) => {
                          if (ev.pointerId !== pointerId) return;
                          if (ev.pointerType === 'touch' && ev.cancelable) ev.preventDefault();
                          let nextSlot = displayLayers.length;
                          for (let i = 0; i < displayLayers.length; i++) {
                            const row = mobileLayerRowRefs.current[displayLayers[i].id];
                            if (!row) continue;
                            const r = row.getBoundingClientRect();
                            if (ev.clientY < r.top + r.height * 0.5) {
                              nextSlot = i;
                              break;
                            }
                          }
                          latestSlot = nextSlot;
                          setMobileDragSlot({ layerId: layer.id, fromIdx: idx, slot: nextSlot });
                        };
                        const onUp = (ev: PointerEvent) => {
                          if (ev.pointerId !== pointerId) return;
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                          window.removeEventListener('pointercancel', onUp);
                          setMobileDragSlot(null);
                          onReorderLayer(layer.id, latestSlot);
                        };
                        window.addEventListener('pointermove', onMove, { passive: false });
                        window.addEventListener('pointerup', onUp);
                        window.addEventListener('pointercancel', onUp);
                      };

                      return (
                        <div
                          key={layer.id}
                          ref={(el) => {
                            mobileLayerRowRefs.current[layer.id] = el;
                          }}
                          className={`relative rounded-xl border px-2 py-2 flex items-center gap-1.5 ${
                            isMobDragged
                              ? 'opacity-45 bg-[#1B2A46] border-[#23E2B8]'
                              : isSel
                                ? 'bg-[#182338] border-[#23E2B8]/70'
                                : 'bg-[#121A2B] border-[#23314C]/70'
                          }`}
                        >
                          {showTopLine && (
                            <div className="absolute left-0 right-0 -top-[2px] h-[3px] bg-[#23E2B8] z-30 pointer-events-none" />
                          )}
                          {showBottomLine && (
                            <div className="absolute left-0 right-0 -bottom-[2px] h-[3px] bg-[#23E2B8] z-30 pointer-events-none" />
                          )}
                          {onReorderLayer && (
                            <button
                              type="button"
                              data-testid={`mobile-layer-handle-${layer.id}`}
                              aria-label={`Drag to reorder ${layer.name}`}
                              onPointerDown={startMobileLayerDrag}
                              className="h-9 w-7 rounded-lg inline-flex items-center justify-center text-[#64748B] hover:text-[#23E2B8] touch-none select-none shrink-0"
                            >
                              <GripVertical className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectLayer(layer.id, false)}
                            className="flex-1 min-w-0 min-h-[36px] flex items-center gap-2 text-left"
                          >
                            <span className="text-xs font-medium text-[#EEF2F7] truncate">
                              {layer.name}
                            </span>
                            <span className="text-[10px] text-[#93A3BD] capitalize shrink-0">
                              {layer.type}
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onMoveLayerOrder(layer.id, 'up')}
                              disabled={idx === 0}
                              aria-label={`Move ${layer.name} up`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-25"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onMoveLayerOrder(layer.id, 'down')}
                              disabled={idx === displayLayers.length - 1}
                              aria-label={`Move ${layer.name} down`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-25"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleVisibility(layer.id)}
                              aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD]"
                            >
                              {layer.visible ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-[#F59E22]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleLock(layer.id)}
                              aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD]"
                            >
                              {layer.locked ? (
                                <Lock className="w-3.5 h-3.5 text-[#F59E22]" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateLayer(layer.id)}
                              aria-label={`Duplicate ${layer.name}`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD]"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteLayer(layer.id)}
                              aria-label={`Delete ${layer.name}`}
                              className="h-9 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EF4444]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {activePanel === 'transitions' && (
                <div className="p-3.5 pb-10">
                  <TransitionsPanel
                    layer={selectedLayer}
                    layers={layers}
                    onUpdateTransition={(layerId, patch) => onUpdateTransition?.(layerId, patch)}
                    onApplyBetweenClips={onApplyBetweenClips}
                    onApplyCombinedBundle={onApplyCombinedBundle}
                    onPreviewTransition={(phase, pair) => {
                      onPreviewTransition?.(phase, pair);
                      onSelectPanel(null);
                    }}
                  />
                </div>
              )}

              {activePanel === 'mask' && (
                <div className="p-3.5 pb-10">
                  <MaskPanel
                    layer={selectedLayer}
                    allLayers={layers}
                    onUpdateMask={(layerId, patch) => onUpdateMask?.(layerId, patch)}
                  />
                </div>
              )}

              {activePanel === 'place' && (
                <div className="p-3.5 pb-10">
                  <PlacePanel
                    selectedLayerIds={[...selectedLayerIds]}
                    layers={layers}
                    aspectRatio={aspectRatio}
                    showSafeAreas={showSafeAreas}
                    onToggleSafeAreas={onToggleSafeAreas}
                    onAlignAction={onAlignAction ?? (() => {})}
                    onResetPosition={onResetPosition}
                    onFitToCanvas={onFitToCanvas}
                  />
                </div>
              )}

              {activePanel === 'templates' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <TemplatesPanel
                    hideHeader
                    onApplyTemplate={(tpl, mode) => {
                      onApplyTemplate?.(tpl, mode);
                      onSelectPanel(null);
                    }}
                  />
                </div>
              )}

              {activePanel === 'background' && (
                <div className="p-3.5 space-y-3" data-testid="mobile-background-panel">
                  <p className="text-[11px] text-[#93A3BD]">
                    Customize your composition backdrop with solid colors, gradients, or images.
                  </p>
                  <BackgroundControls
                    background={background}
                    assets={assets}
                    onChange={(next) => onChangeBackground(next)}
                    onUploadBackgroundImage={onUploadBackgroundImage}
                  />
                </div>
              )}

              {activePanel === 'people' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <PeoplePanel
                    hideHeader
                    stickmanLayers={layers.filter((l): l is StickmanLayer => l.type === 'stickman')}
                    assets={assets}
                    sharedAssets={sharedCharacterAssets}
                    loadingError={characterLibraryError}
                    selectedLayerId={selectedLayerId}
                    onStartCreateSketch={(photo) => {
                      onSelectPanel(null);
                      onStartCreateSketch?.(photo);
                    }}
                    onAddBlankStickman={() => {
                      onAddBlankStickman?.();
                      onSelectPanel(null);
                    }}
                    onAddCharacterToShot={(payload) => {
                      onAddCharacterToShot?.(payload);
                      onSelectPanel(null);
                    }}
                    onAttachCharacterFiles={onAttachCharacterFiles}
                    onImportCharacterJson={onImportCharacterJson}
                    onSelectLayer={(id) => {
                      onSelectLayer(id);
                      onSelectPanel('properties');
                    }}
                    onEditLayerJoints={(id) => {
                      onSelectPanel(null);
                      onEditStickmanLayerJoints?.(id);
                    }}
                  />
                </div>
              )}

              {activePanel === 'text' && (
                <div className="p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {textLayers.map((tl) => {
                        const isSel = activeTextLayer?.id === tl.id;
                        return (
                          <button
                            key={tl.id}
                            type="button"
                            onClick={() => onSelectLayer(tl.id, false)}
                            className={`h-9 px-2.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                              isSel
                                ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                                : 'bg-[#121A2B] border-[#23314C] text-[#CBD5E1]'
                            }`}
                          >
                            {tl.name}
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      data-testid="mobile-new-text-btn"
                      onClick={onAddText}
                      className="h-9 px-3 rounded-lg bg-[#182338] border border-[#23E2B8]/50 text-xs font-semibold text-[#23E2B8] inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Text</span>
                    </button>
                  </div>

                  {activeTextLayer ? (
                    <div className="space-y-4">
                      <ExpandableTextEditor
                        layer={activeTextLayer}
                        collapsed={textCollapsed}
                        autoFocus={textAutoFocus}
                        onToggleCollapse={onToggleTextCollapse}
                        onDone={() => onSelectPanel(null)}
                        onChange={(patch, commit) =>
                          onUpdateLayerContent(activeTextLayer.id, patch, commit)
                        }
                      />
                      {!textCollapsed && (
                        <div className="pt-2 border-t border-[#23314C]">
                          <TextStyleSection
                            content={activeTextLayer.content}
                            onChange={(patch, commit) =>
                              onUpdateLayerContent(
                                activeTextLayer.id,
                                patch as Record<string, unknown>,
                                commit,
                              )
                            }
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-5 text-center space-y-3">
                      <p className="text-xs text-[#93A3BD]">No text layer in this project yet.</p>
                      <button
                        type="button"
                        onClick={onAddText}
                        className="min-h-[44px] px-4 rounded-xl bg-[#23E2B8] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        Add Text to Stage
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activePanel === 'camera' && (
                <div className="p-3.5 pb-10 space-y-4">
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      data-testid="mobile-reset-camera-btn"
                      onClick={onResetCamera}
                      className="min-h-[44px] px-3 rounded-xl bg-[#182338] hover:bg-[#1F2D47] border border-[#23E2B8]/60 text-xs font-semibold text-[#23E2B8] inline-flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>Reset Camera</span>
                    </button>
                    <button
                      type="button"
                      data-testid="mobile-keyframe-camera-btn"
                      onClick={() => onToggleCameraKeyframe('z')}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#F59E22] inline-flex items-center justify-center gap-2"
                    >
                      <Diamond className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>Keyframe Camera</span>
                    </button>
                  </div>

                  {onApplyCameraMove && (
                    <CameraMovesSection
                      camera={camera}
                      duration={duration}
                      onApplyCameraMove={onApplyCameraMove}
                      compact
                    />
                  )}

                  {onApplyCameraPreset && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {CAMERA_MOTION_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onApplyCameraPreset(preset.id)}
                          className="h-9 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[11px] font-medium text-[#D6E0F0] truncate"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3.5">
                    {(
                      [
                        ['x', -8, 8, 0.1, '', 0],
                        ['y', -6, 6, 0.1, '', 0],
                        ['z', 3, 24, 0.1, '', 10.6],
                        ['rotX', -65, 65, 0.5, '°', 0],
                        ['rotY', -65, 65, 0.5, '°', 0],
                        ['roll', -180, 180, 0.5, '°', 0],
                        ['zoom', 25, 400, 1, '%', 100],
                        ['fov', 18, 95, 1, '°', 45],
                        ['perspective', 10, 200, 1, '%', 100],
                        ['targetX', -5, 5, 0.1, '', 0],
                        ['targetY', -5, 5, 0.1, '', 0],
                        ['targetZ', -6, 6, 0.1, '', 0],
                        ['focusDistance', 1, 30, 0.1, '', 10.6],
                        ['focusBlur', 0, 100, 1, '%', 0],
                        ['shake', 0, 100, 1, '%', 0],
                      ] as const
                    ).map(([prop, min, max, step, unit, def]) => {
                      const val = evaluatedCam[prop];
                      const hasKf = Boolean(camera.keyframes[prop]?.length);
                      const onKfNow = Boolean(findKeyframeAtTime(camera.keyframes[prop], currentTime));
                      return (
                        <div key={prop} className="space-y-1.5">
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-medium text-[#CBD5E1]">
                              {CAMERA_PROPERTY_LABELS[prop]}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs tabular-nums text-[#EEF2F7] min-w-[44px] text-right">
                                {step < 1 ? val.toFixed(1) : Math.round(val)}
                                {unit}
                              </span>
                              <button
                                type="button"
                                onClick={() => onToggleCameraKeyframe(prop)}
                                aria-label={`Toggle keyframe for ${CAMERA_PROPERTY_LABELS[prop]}`}
                                className={`h-8 w-8 rounded-lg inline-flex items-center justify-center ${
                                  onKfNow
                                    ? 'bg-[#F59E22]/20 text-[#F59E22]'
                                    : hasKf
                                      ? 'bg-[#23E2B8]/15 text-[#23E2B8]'
                                      : 'bg-[#121A2B] text-[#64748B]'
                                }`}
                              >
                                <Diamond className={`w-3.5 h-3.5 ${onKfNow ? 'fill-current' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onSetCameraPropValue(prop, def)}
                                aria-label={`Reset ${CAMERA_PROPERTY_LABELS[prop]}`}
                                className="h-8 w-8 rounded-lg bg-[#121A2B] inline-flex items-center justify-center text-[#93A3BD]"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <input
                            type="range"
                            aria-label={CAMERA_PROPERTY_LABELS[prop]}
                            min={min}
                            max={max}
                            step={step}
                            value={Math.min(max, Math.max(min, val))}
                            onChange={(e) => onSetCameraPropValue(prop, Number(e.target.value))}
                            className="w-full"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activePanel === 'effects' && (
                <div className="p-3.5 space-y-4">
                  {selectedLayer && selectedLayer.type !== 'audio' ? (
                    <section className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold text-[#EEF2F7]">
                          Layer Style · {selectedLayer.name}
                        </h3>
                        <label className="flex items-center gap-2 text-xs text-[#CBD5E1] min-h-[36px]">
                          <input
                            type="checkbox"
                            checked={selectedLayer.content.shadow}
                            onChange={(e) =>
                              onUpdateLayerContent(
                                selectedLayer.id,
                                { shadow: e.target.checked },
                                true,
                              )
                            }
                            className="accent-[#23E2B8] w-4 h-4"
                          />
                          <span>Drop Shadow</span>
                        </label>
                      </div>

                      {selectedLayer.type === 'shape' && (
                        <div className="grid grid-cols-2 gap-2">
                          <label className="min-h-[44px] flex items-center gap-2 px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs text-[#CBD5E1]">
                            <input
                              type="color"
                              value={selectedLayer.content.fill || '#23E2B8'}
                              onChange={(e) =>
                                onUpdateLayerContent(selectedLayer.id, { fill: e.target.value }, true)
                              }
                              className="w-5 h-5 rounded bg-transparent border-0 p-0"
                            />
                            <span>Fill Color</span>
                          </label>
                          <label className="min-h-[44px] flex items-center gap-2 px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs text-[#CBD5E1]">
                            <input
                              type="color"
                              value={selectedLayer.content.stroke || '#FFFFFF'}
                              onChange={(e) =>
                                onUpdateLayerContent(
                                  selectedLayer.id,
                                  {
                                    stroke: e.target.value,
                                    strokeWidth: Math.max(2, selectedLayer.content.strokeWidth),
                                  },
                                  true,
                                )
                              }
                              className="w-5 h-5 rounded bg-transparent border-0 p-0"
                            />
                            <span>Stroke</span>
                          </label>
                        </div>
                      )}

                      {(selectedLayer.type === 'image' || selectedLayer.type === 'video') && (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="col-span-2 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#090D16] border border-[#23314C]">
                            {(['contain', 'cover'] as const).map((fit) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() =>
                                  onUpdateLayerContent(selectedLayer.id, { fit }, true)
                                }
                                className={`h-9 rounded-lg text-xs font-medium capitalize ${
                                  selectedLayer.content.fit === fit
                                    ? 'bg-[#182338] text-[#23E2B8]'
                                    : 'text-[#93A3BD]'
                                }`}
                              >
                                {fit}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {selectedLayer.type === 'text' && (
                        <button
                          type="button"
                          onClick={() => onSelectPanel('text')}
                          className="w-full min-h-[44px] rounded-xl bg-[#182338] border border-[#23314C] text-xs font-medium text-[#23E2B8]"
                        >
                          Open Text Style &amp; Copy Editor
                        </button>
                      )}
                    </section>
                  ) : (
                    <p className="text-xs text-[#93A3BD]">
                      Select a visual layer to adjust its shadow, colors, and frame styling.
                    </p>
                  )}

                  {selectedLayer && selectedLayer.type !== 'audio' && onUpdateEffects && (
                    <section className="pt-3 border-t border-[#23314C] space-y-3">
                      <div
                        role="tablist"
                        aria-label="Effects and Color grading"
                        className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectsSubTab === 'effects'}
                          onClick={() => setEffectsSubTab('effects')}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            effectsSubTab === 'effects'
                              ? 'bg-[#182338] text-[#23E2B8]'
                              : 'text-[#93A3BD]'
                          }`}
                        >
                          Effects
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={effectsSubTab === 'color'}
                          onClick={() => setEffectsSubTab('color')}
                          className={`h-8 rounded-md text-xs font-medium transition-colors ${
                            effectsSubTab === 'color'
                              ? 'bg-[#182338] text-[#23E2B8]'
                              : 'text-[#93A3BD]'
                          }`}
                        >
                          Color
                        </button>
                      </div>
                      {effectsSubTab === 'effects' ? (
                        <EffectsSection
                          layer={selectedLayer}
                          currentTime={currentTime}
                          onSetEffectValue={(prop, value, commit) =>
                            onSetEffectValue?.(selectedLayer.id, prop, value, commit)
                          }
                          onToggleEffectKeyframe={(prop) =>
                            onToggleEffectKeyframe?.(selectedLayer.id, prop)
                          }
                          onUpdateEffects={(patch, commit) =>
                            onUpdateEffects(selectedLayer.id, patch, commit)
                          }
                          onSetBlendMode={(bm) => onSetBlendMode?.(selectedLayer.id, bm)}
                          onRemoveEffectProp={
                            onRemoveEffectProp
                              ? (prop) => onRemoveEffectProp(selectedLayer.id, prop)
                              : undefined
                          }
                        />
                      ) : (
                        <ColorAdjustmentPanel
                          layer={selectedLayer}
                          currentTime={currentTime}
                          onSetEffectValue={(prop, value, commit) =>
                            onSetEffectValue?.(selectedLayer.id, prop, value, commit)
                          }
                          onToggleEffectKeyframe={(prop) =>
                            onToggleEffectKeyframe?.(selectedLayer.id, prop)
                          }
                          onUpdateEffects={(patch, commit) =>
                            onUpdateEffects(selectedLayer.id, patch, commit)
                          }
                        />
                      )}
                    </section>
                  )}

                  {onUpdateLighting && (
                    <section className="pt-3 border-t border-[#23314C]">
                      <LightingPanel
                        lighting={lighting}
                        currentTime={currentTime}
                        onUpdateLighting={(patch, commit) => onUpdateLighting(patch, commit)}
                        onSetLightingKfValue={(prop, value, commit) =>
                          onSetLightingKfValue?.(prop, value, commit)
                        }
                        onToggleLightingKeyframe={(prop) => onToggleLightingKeyframe?.(prop)}
                      />
                    </section>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectPanel('background')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/50 text-xs font-medium text-[#CBD5E1] inline-flex items-center justify-center gap-2"
                  >
                    <Palette className="w-4 h-4 text-[#23E2B8]" />
                    <span>Open Background Settings</span>
                  </button>
                </div>
              )}

              {activePanel === 'animation' && (
                <div className="p-3.5 space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={onAddKeyframeAtPlayhead}
                      className="min-h-[44px] px-3 rounded-xl bg-[#182338] border border-[#23E2B8]/50 text-xs font-semibold text-[#23E2B8] inline-flex items-center justify-center gap-1.5"
                    >
                      <Diamond className="w-3.5 h-3.5 fill-current" />
                      <span>Keyframe @ {currentTime.toFixed(1)}s</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onChangeTimelineViewMode(
                          timelineViewMode === 'graph' ? 'timeline' : 'graph',
                        );
                        onSelectPanel(null);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5"
                    >
                      <Activity className="w-4 h-4 text-[#23E2B8]" />
                      <span>
                        {timelineViewMode === 'graph' ? 'Show Timeline' : 'Graph Editor'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpKeyframe(-1)}
                      className="min-h-[44px] rounded-xl bg-[#121A2B] border border-[#23314C] text-xs text-[#CBD5E1] inline-flex items-center justify-center gap-1"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Prev</span>
                    </button>
                    <button
                      type="button"
                      onClick={onTogglePlay}
                      className="min-h-[44px] rounded-xl bg-[#F59E22] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpKeyframe(1)}
                      className="min-h-[44px] rounded-xl bg-[#121A2B] border border-[#23314C] text-xs text-[#CBD5E1] inline-flex items-center justify-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={onSplitLayer}
                      disabled={!selectedLayer}
                      className="min-h-[44px] rounded-xl bg-[#121A2B] border border-[#23314C] text-xs text-[#CBD5E1] disabled:opacity-40 inline-flex items-center justify-center gap-1"
                    >
                      <Scissors className="w-3.5 h-3.5 text-[#F59E22]" />
                      <span>Split</span>
                    </button>
                  </div>

                  {selectedKeyframe && (
                    <section className="rounded-xl bg-[#121A2B] border border-[#F59E22]/50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#F59E22]">
                          Selected Keyframe Easing
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteKeyframe(selectedKeyframe)}
                          className="h-8 px-2.5 rounded-lg bg-[#090D16] text-xs text-[#EF4444] inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                      <select
                        aria-label="Keyframe easing preset"
                        onChange={(e) =>
                          onUpdateKeyframeEasing(selectedKeyframe, e.target.value as EasingType)
                        }
                        className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
                      >
                        {EASING_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </section>
                  )}
                  {selectedLayer && selectedLayer.type !== 'audio' && (
                    <>
                      {onUpdateMotionPath && (
                        <section className="pt-3 border-t border-[#23314C]">
                          <MotionPathSection
                            layer={selectedLayer}
                            currentTime={currentTime}
                            projectDuration={duration}
                            editingMotionPath={editingMotionPath}
                            onUpdateMotionPath={(patch, commit) =>
                              onUpdateMotionPath(selectedLayer.id, patch, commit)
                            }
                            onToggleProgressKeyframe={() =>
                              onToggleMotionPathProgressKf?.(selectedLayer.id)
                            }
                            onSetProgressValue={(v, commit) =>
                              onSetMotionPathProgress?.(selectedLayer.id, v, commit)
                            }
                            onToggleEditOnStage={() => {
                              onToggleEditMotionPath?.();
                              onSelectPanel(null);
                            }}
                          />
                        </section>
                      )}
                      {onApplyAction && (
                        <section className="pt-3 border-t border-[#23314C]">
                          <ActionsSection
                            layer={selectedLayer}
                            currentTime={currentTime}
                            onApplyAction={(opts) => onApplyAction(selectedLayer.id, opts)}
                            onReverseKeyframes={() => onReverseLayerKeyframes?.(selectedLayer.id)}
                            onCenterLayer={() => onCenterLayer?.(selectedLayer.id)}
                            onClearLayerKeyframes={() => onClearLayerKeyframes?.(selectedLayer.id)}
                          />
                        </section>
                      )}
                    </>
                  )}
                </div>
              )}

              {activePanel === 'properties' && (
                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <PropertiesPanel
                    defaultTab="transform"
                    layer={selectedLayer}
                    camera={camera}
                    lighting={lighting}
                    background={background}
                    assets={assets}
                    allLayers={layers}
                    selectedLayerIds={[...selectedLayerIds]}
                    projectName={projectName}
                    aspectRatio={aspectRatio}
                    resolution={resolution}
                    showSafeAreas={showSafeAreas}
                    onToggleSafeAreas={onToggleSafeAreas}
                    onAlignAction={onAlignAction}
                    onResetPosition={onResetPosition}
                    onFitToCanvas={onFitToCanvas}
                    onToggleVisibility={onToggleVisibility}
                    onToggleLock={onToggleLock}
                    onMoveLayerOrder={onMoveLayerOrder}
                    onReorderLayer={onReorderLayer}
                    audioSettings={audioSettings}
                    onUpdateAudioSettings={onUpdateAudioSettings}
                    onChangeBackground={onChangeBackground}
                    onUploadBackgroundImage={onUploadBackgroundImage}
                    onUpdateProjectMeta={onUpdateProjectMeta}
                    onSelectLayer={(id) => onSelectLayer(id, false)}
                    onUpdateTransition={onUpdateTransition}
                    onApplyBetweenClips={onApplyBetweenClips}
                    onApplyCombinedBundle={onApplyCombinedBundle}
                    onPreviewTransition={(phase, pair) => {
                      onPreviewTransition?.(phase, pair);
                      onSelectPanel(null);
                    }}
                    onUpdateMask={onUpdateMask}
                    editingMotionPath={editingMotionPath}
                    duration={duration}
                    fps={fps}
                    currentTime={currentTime}
                    selectedKeyframe={selectedKeyframe}
                    onUpdateLayerMeta={onUpdateLayerMeta}
                    onSetLayerPropValue={onSetLayerPropValue}
                    onToggleLayerKeyframe={onToggleLayerKeyframe}
                    onUpdateLayerContent={onUpdateLayerContent}
                    onSetEffectValue={onSetEffectValue}
                    onToggleEffectKeyframe={onToggleEffectKeyframe}
                    onUpdateEffects={onUpdateEffects}
                    onRemoveEffectProp={onRemoveEffectProp}
                    onSetBlendMode={onSetBlendMode}
                    onUpdateMotionPath={onUpdateMotionPath}
                    onToggleMotionPathProgressKf={onToggleMotionPathProgressKf}
                    onSetMotionPathProgress={onSetMotionPathProgress}
                    onToggleEditMotionPath={() => {
                      onToggleEditMotionPath?.();
                      onSelectPanel(null);
                    }}
                    onApplyAction={onApplyAction}
                    onReverseLayerKeyframes={onReverseLayerKeyframes}
                    onCenterLayer={onCenterLayer}
                    onClearLayerKeyframes={onClearLayerKeyframes}
                    onUpdateLighting={onUpdateLighting}
                    onSetLightingKfValue={onSetLightingKfValue}
                    onToggleLightingKeyframe={onToggleLightingKeyframe}
                    onSetCameraPropValue={onSetCameraPropValue}
                    onToggleCameraKeyframe={onToggleCameraKeyframe}
                    onApplyCameraMove={onApplyCameraMove}
                    onApplyCameraPreset={onApplyCameraPreset}
                    onResetCamera={onResetCamera}
                    onUpdateKeyframeEasing={onUpdateKeyframeEasing}
                    onDeleteKeyframe={onDeleteKeyframe}
                    isEditingPath={isEditingPath}
                    onEditPath={() => {
                      onSelectPanel(null);
                      onEditPath();
                    }}
                    editingStickmanJoints={editingStickmanJoints}
                    onToggleEditStickmanJoints={() => {
                      onToggleEditStickmanJoints?.();
                      onSelectPanel(null);
                    }}
                    onSeekTo={onSeekTo}
                    onExpandTextEditor={() => onSelectPanel('text')}
                  />
                </div>
              )}

              {activePanel === 'more' && (
                <div className="p-3.5 space-y-4">
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#93A3BD]">Aspect Ratio</h3>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#090D16] rounded-xl border border-[#23314C]">
                      {RATIOS.map((ratio) => {
                        const active = aspectRatio === ratio;
                        return (
                          <button
                            key={ratio}
                            type="button"
                            onClick={() => onChangeRatio(ratio)}
                            aria-pressed={active}
                            className={`h-10 rounded-lg text-xs font-medium ${
                              active
                                ? 'bg-[#182338] text-[#23E2B8]'
                                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                            }`}
                          >
                            {ASPECT_RATIO_PRESETS[ratio].shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPanel(null);
                        onOpenTimelineSettings();
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2"
                    >
                      <Settings2 className="w-4 h-4 text-[#23E2B8]" />
                      <span>Timeline Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPanel(null);
                        onOpenProjects();
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2"
                    >
                      <FolderOpen className="w-4 h-4 text-[#93A3BD]" />
                      <span>Projects</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPanel(null);
                        onNewProject();
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4 text-[#23E2B8]" />
                      <span>New Project</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSaveNow}
                      className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2"
                    >
                      <Save className="w-4 h-4 text-[#23E2B8]" />
                      <span>Save Now</span>
                    </button>
                    {showShortcutsButton && (
                      <button
                        type="button"
                        data-testid="mobile-shortcuts-btn"
                        onClick={() => {
                          onSelectPanel(null);
                          onOpenShortcuts();
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2"
                      >
                        <Keyboard className="w-4 h-4 text-[#93A3BD]" />
                        <span>Shortcuts</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPanel(null);
                        onExportJson();
                      }}
                      className={`${
                        showShortcutsButton ? '' : 'col-span-2'
                      } min-h-[44px] px-3 rounded-xl bg-[#121A2B] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2`}
                    >
                      <FileJson className="w-4 h-4 text-[#F59E22]" />
                      <span>Export JSON</span>
                    </button>
                  </div>

                  {showTabletKeyboardSetting && onChangeTabletKeyboardPreference && (
                    <section
                      data-testid="mobile-tablet-keyboard-card"
                      className="rounded-xl bg-[#121A2B] border border-[#23314C] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-semibold text-[#EEF2F7] block">
                            External Keyboard Shortcuts
                          </span>
                          <span className="text-[10px] text-[#8FA2C2]">
                            {physicalKeyboardDetected
                              ? 'Hardware keyboard detected'
                              : 'Auto-detects USB & Bluetooth keyboards'}
                          </span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={showShortcutsButton}
                          data-testid="tablet-shortcuts-toggle"
                          onClick={() =>
                            onChangeTabletKeyboardPreference(
                              showShortcutsButton ? 'disabled' : 'enabled',
                            )
                          }
                          className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                            showShortcutsButton ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                              showShortcutsButton ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#1E2B44]">
                        {(
                          [
                            { id: 'auto', label: 'Auto' },
                            { id: 'enabled', label: 'Always On' },
                            { id: 'disabled', label: 'Hidden' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeTabletKeyboardPreference(opt.id)}
                            className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                              tabletKeyboardPreference === opt.id
                                ? 'bg-[#182338] text-[#23E2B8]'
                                : 'text-[#93A3BD]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {!isInstalled && isInstallable && (
                    <button
                      type="button"
                      onClick={() => {
                        void install();
                        onSelectPanel(null);
                      }}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#182338] border border-[#23E2B8]/50 text-xs font-semibold text-[#23E2B8] inline-flex items-center justify-center gap-2"
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>Install Designocreate PWA</span>
                    </button>
                  )}
                  {!isInstalled && !isInstallable && isIOS && (
                    <p className="text-[11px] text-[#93A3BD] leading-relaxed bg-[#121A2B] border border-[#23314C] rounded-xl p-3">
                      To install on iPhone/iPad: tap Safari&apos;s <strong className="text-[#EEF2F7]">Share</strong> icon, then choose <strong className="text-[#EEF2F7]">Add to Home Screen</strong>.
                    </p>
                  )}
                </div>
              )}
            </div>

            {activePanel === 'camera' && activeCamKf && selectedKeyframe && (
              <section
                data-testid="mobile-camera-keyframe-inspector"
                className="shrink-0 border-t border-[#F59E22]/40 bg-[#121A2B] px-3.5 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F59E22] truncate">
                    {CAMERA_PROPERTY_LABELS[activeCamKf.property]} · {activeCamKf.time.toFixed(2)}s
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteKeyframe(selectedKeyframe)}
                    aria-label="Delete selected camera keyframe"
                    className="h-7 px-2 rounded-lg bg-[#090D16] text-[11px] text-[#EF4444] inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </div>
                <select
                  aria-label="Camera keyframe easing"
                  value={activeCamKf.easing}
                  onChange={(e) =>
                    onUpdateKeyframeEasing(selectedKeyframe, e.target.value as EasingType)
                  }
                  className="w-full h-8 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
                >
                  {EASING_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </section>
            )}
          </div>
        </>
      )}

      {/* Minimalist 9-Button Mobile Navigation Bar */}
      <nav
        aria-label="Mobile workspace tools"
        data-testid="mobile-bottom-nav"
        className="md:hidden shrink-0 bg-[#0E1422] border-t border-[#23314C] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] z-30"
      >
        <div className="h-14 flex items-stretch overflow-x-auto no-scrollbar">
          {MOBILE_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activePanel === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`mobile-nav-${id}`}
                aria-label={label}
                aria-pressed={active}
                onClick={() => onSelectPanel(active ? null : id)}
                className={`min-w-[54px] flex-1 h-14 px-1 flex flex-col items-center justify-center gap-1 text-[10px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'text-[#23E2B8] bg-[#182338]/70'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
