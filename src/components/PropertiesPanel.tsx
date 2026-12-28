import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  Blend,
  Camera,
  Compass,
  Diamond,
  Eclipse,
  Eye,
  EyeOff,
  Layers,
  Lock,
  RotateCcw,
  Scissors,
  Settings2,
  ShieldAlert,
  Shuffle,
  Sliders,
  Sparkles,
  Spline,
  Sun,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AlignAction } from '../engine/alignMath';
import { BackgroundControls } from './BackgroundControls';
import { CAMERA_MOTION_PRESETS } from '../engine/actions';
import {
  DEFAULT_WORLD_SETTINGS,
  evaluateCamera,
  evaluateLayer,
  findKeyframeAtTime,
  focalLengthMmToFov,
  fovToFocalLengthMm,
} from '../engine/animation';
import { buildDepthMapDataUrl } from '../engine/depthMap';
import { EASING_OPTIONS, type BezierTuple } from '../engine/easing';
import {
  MAX_COMPOSITION_DURATION,
  formatTimecode,
  getMaxVideoTrimDuration,
} from '../engine/timelineMath';
import { getTransitionPresetMeta, type CombinedTransitionBundle } from '../engine/transitions';
import {
  ASPECT_RATIO_PRESETS,
  CAMERA_PROPERTY_LABELS,
  PROPERTY_LABELS,
  RESOLUTION_OPTIONS,
  getResolutionDimensions,
  type AspectRatio,
  type AudioLayer,
  type CameraAnimatableProperty,
  type CameraRig,
  type CameraState,
  type CompositionLayer,
  type DirectorShot,
  type EasingType,
  type EffectAnimatableProperty,
  type ImageLayer,
  type Keyframe,
  type Layer,
  type LayerAnimatableProperty,
  type LayerDepth25DConfig,
  type LayerEffects,
  type LayerMaskConfig,
  type LayerMaterialConfig,
  type LayerMotionPath,
  type LayerTransitionConfig,
  type LayerTransitionType,
  type LightingAnimatableProperty,
  type LightingConfig,
  type ProjectAsset,
  type ProjectAudioSettings,
  type ProjectBackground,
  type ResolutionPreset,
  type ShapeKind,
  type ShapeLayer,
  type TextLayer,
  type TransitionDirection,
  type VideoEndBehavior,
  type VideoLayer,
  type WorldSettings,
} from '../engine/types';
import { moduleRegistry } from '../modules/registry';
import { ActionsSection } from './ActionsSection';
import { CameraMovesSection } from './CameraMovesSection';
import { ColorAdjustmentPanel } from './ColorAdjustmentPanel';
import { EffectsSection } from './EffectsSection';
import { LightingPanel } from './LightingPanel';
import { MaskPanel } from './MaskPanel';
import { MotionPathSection } from './MotionPathSection';
import { PlacePanel } from './PlacePanel';
import { ShadowsPanel } from './ShadowsPanel';
import { StickmanControls } from './StickmanControls';
import { TextStyleSection } from './TextStyleSection';
import { TransitionsPanel } from './TransitionsPanel';
import type { ApplyCameraMoveOptions } from '../engine/cameraMoves';
import type { CameraMoveId } from '../engine/types';

export interface SelectedKeyframeRef {
  target: 'layer' | 'camera';
  layerId?: string;
  property: LayerAnimatableProperty | CameraAnimatableProperty;
  keyframeId: string;
}

export type PropertiesTabId =
  | 'transform'
  | 'animation'
  | 'mask'
  | 'fx'
  | 'trans'
  | 'blending'
  | 'advanced'
  | 'camera'
  | 'place'
  | 'world'
  | 'adjust'
  | 'items'
  | 'shadows'
  | 'light';

interface PropertiesPanelProps {
  layer: Layer | null;
  camera: CameraRig;
  duration: number;
  fps?: number;
  currentTime: number;
  selectedKeyframe: SelectedKeyframeRef | null;
  defaultTab?: PropertiesTabId | 'layer';
  lighting?: LightingConfig;
  background?: ProjectBackground;
  assets?: ProjectAsset[];
  editingMotionPath?: boolean;
  allLayers?: Layer[];
  selectedLayerIds?: string[];
  projectName?: string;
  aspectRatio?: AspectRatio;
  resolution?: ResolutionPreset;
  showSafeAreas?: boolean;
  onToggleSafeAreas?: () => void;
  onAlignAction?: (action: AlignAction) => void;
  onResetPosition?: () => void;
  onFitToCanvas?: () => void;
  onToggleVisibility?: (layerId: string) => void;
  onToggleLock?: (layerId: string) => void;
  onMoveLayerOrder?: (layerId: string, dir: 'up' | 'down') => void;
  onReorderLayer?: (layerId: string, targetDisplaySlot: number) => void;
  audioSettings?: ProjectAudioSettings;
  onUpdateAudioSettings?: (patch: Partial<ProjectAudioSettings>) => void;
  onChangeBackground?: (bg: ProjectBackground, commit?: boolean) => void;
  onUploadBackgroundImage?: (file: File) => void;
  onUpdateProjectMeta?: (
    patch: Partial<{
      duration: number;
      fps: number;
      name: string;
      aspectRatio: AspectRatio;
      resolution: ResolutionPreset;
    }>,
  ) => void;
  onSelectLayer?: (layerId: string) => void;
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
  onUpdateMask?: (layerId: string, patch: Partial<LayerMaskConfig>) => void;
  onPreviewTransition?: (
    phase: 'in' | 'out' | 'between',
    pair?: { leftLayerId: string; rightLayerId: string },
  ) => void;
  onUpdateLayerMeta: (layerId: string, patch: Partial<Pick<Layer, 'name' | 'inPoint' | 'outPoint'>>) => void;
  onSetLayerPropValue: (layerId: string, prop: LayerAnimatableProperty, value: number) => void;
  onToggleLayerKeyframe: (layerId: string, prop: LayerAnimatableProperty) => void;
  onUpdateLayerContent: (layerId: string, patch: Record<string, unknown>, commit?: boolean) => void;
  onSetEffectValue?: (layerId: string, prop: EffectAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleEffectKeyframe?: (layerId: string, prop: EffectAnimatableProperty) => void;
  onUpdateEffects?: (layerId: string, patch: Partial<LayerEffects>, commit?: boolean) => void;
  onRemoveEffectProp?: (layerId: string, prop: EffectAnimatableProperty) => void;
  onSetBlendMode?: (layerId: string, mode: NonNullable<Layer['blendMode']>) => void;
  onUpdateMotionPath?: (layerId: string, patch: Partial<LayerMotionPath> | null, commit?: boolean) => void;
  onToggleMotionPathProgressKf?: (layerId: string) => void;
  onSetMotionPathProgress?: (layerId: string, value: number, commit?: boolean) => void;
  onToggleEditMotionPath?: () => void;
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
  onSetCameraPropValue: (prop: CameraAnimatableProperty, value: number) => void;
  onToggleCameraKeyframe: (prop: CameraAnimatableProperty) => void;
  onApplyCameraMove?: (moveId: CameraMoveId, options?: ApplyCameraMoveOptions) => void;
  onApplyCameraPreset?: (presetId: string) => void;
  onResetCamera: () => void;
  onUpdateKeyframeEasing: (ref: SelectedKeyframeRef, easing: EasingType, bezier?: BezierTuple) => void;
  onDeleteKeyframe: (ref: SelectedKeyframeRef) => void;
  isEditingPath?: boolean;
  onEditPath?: () => void;
  editingStickmanJoints?: boolean;
  onToggleEditStickmanJoints?: () => void;
  onSeekTo?: (time: number) => void;
  onExpandTextEditor?: () => void;
  requestedTab?: { tab: PropertiesTabId; nonce: number } | null;
  world?: WorldSettings;
  onUpdateWorld?: (patch: Partial<WorldSettings>, commit?: boolean) => void;
  shots?: DirectorShot[];
  activeShotId?: string | null;
  activeSceneName?: string | null;
  activeSelectionScope?: 'scene' | 'shot';
  isMultiScene?: boolean;
  isMultiShot?: boolean;
  effectiveCamera?: Required<CameraState>;
  onSelectShot?: (shotId: string) => void;
  onUpdateShot?: (shotId: string, patch: Partial<DirectorShot>) => void;
  onCaptureCameraToShot?: (shotId: string) => void;
  onPreviewShot?: (shot: DirectorShot) => void;
  onUpdateLayerExtra?: (
    layerId: string,
    patch: Partial<Pick<Layer, 'rotationX' | 'rotationY' | 'parentId' | 'depth25D' | 'material'>>,
    commit?: boolean,
  ) => void;
  onNudgeCameraStep?: (patch: Partial<CameraState>) => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue: number;
  hasKeyframes: boolean;
  onKeyframeNow: boolean;
  disabled?: boolean;
  onChange: (value: number) => void;
  onToggleKeyframe: () => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  defaultValue,
  hasKeyframes,
  onKeyframeNow,
  disabled,
  onChange,
  onToggleKeyframe,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');

  const formatted =
    Math.abs(step) < 1 ? value.toFixed(step <= 0.05 ? 2 : 1) : Math.round(value).toString();

  const handleStartEdit = () => {
    if (disabled) return;
    setEditText(formatted);
    setIsEditing(true);
  };

  const handleCommitEdit = () => {
    setIsEditing(false);
    const parsed = parseFloat(editText);
    if (!isNaN(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      onChange(clamped);
    }
  };

  const testIdKey = label.toLowerCase().replace(/[^a-z0-9]/g, '-');

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#CBD5E1] font-medium truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {isEditing ? (
            <input
              type="number"
              data-testid={`prop-input-${testIdKey}`}
              autoFocus
              step={step}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              onBlur={handleCommitEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCommitEdit();
                if (e.key === 'Escape') setIsEditing(false);
              }}
              className="w-14 h-5 px-1 py-0 text-right font-mono text-[11px] bg-[#090D16] border border-[#23E2B8] rounded text-[#EEF2F7] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              data-testid={`prop-readout-${testIdKey}`}
              onClick={handleStartEdit}
              disabled={disabled}
              title={`Click to type exact ${label} value`}
              className="font-mono text-[11px] tabular-nums text-[#EEF2F7] min-w-[44px] text-right px-1 py-0.5 rounded hover:bg-[#182338] transition-colors cursor-text"
            >
              {formatted}
              {unit}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleKeyframe}
            disabled={disabled}
            aria-label={
              onKeyframeNow
                ? `Remove keyframe for ${label}`
                : `Add keyframe for ${label}`
            }
            title={
              onKeyframeNow
                ? 'Remove keyframe at playhead'
                : hasKeyframes
                  ? 'Add keyframe at playhead (track animated)'
                  : 'Add keyframe at playhead'
            }
            className={`w-6 h-6 rounded inline-flex items-center justify-center transition-colors disabled:opacity-40 ${
              onKeyframeNow
                ? 'bg-[#F59E22]/20 text-[#F59E22]'
                : hasKeyframes
                  ? 'bg-[#23E2B8]/15 text-[#23E2B8] hover:bg-[#23E2B8]/25'
                  : 'text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338]'
            }`}
          >
            <Diamond
              className={`w-3.5 h-3.5 ${onKeyframeNow ? 'fill-current' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={() => onChange(defaultValue)}
            disabled={disabled}
            aria-label={`Reset ${label}`}
            title={`Reset to ${defaultValue}${unit}`}
            className="w-6 h-6 rounded inline-flex items-center justify-center text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-40 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </div>
  );
};

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  layer,
  camera,
  duration,
  fps = 30,
  currentTime,
  selectedKeyframe,
  defaultTab = 'layer',
  lighting,
  background,
  assets = [],
  editingMotionPath = false,
  onChangeBackground,
  onUploadBackgroundImage,
  onUpdateProjectMeta,
  onSelectLayer,
  onUpdateLayerMeta,
  onSetLayerPropValue,
  onToggleLayerKeyframe,
  onUpdateLayerContent,
  onSetEffectValue,
  onToggleEffectKeyframe,
  onUpdateEffects,
  onRemoveEffectProp,
  onSetBlendMode,
  onUpdateMotionPath,
  onToggleMotionPathProgressKf,
  onSetMotionPathProgress,
  onToggleEditMotionPath,
  onApplyAction,
  onReverseLayerKeyframes,
  onCenterLayer,
  onClearLayerKeyframes,
  onUpdateLighting,
  onSetLightingKfValue,
  onToggleLightingKeyframe,
  onSetCameraPropValue,
  onToggleCameraKeyframe,
  onApplyCameraMove,
  onApplyCameraPreset,
  onResetCamera,
  onUpdateKeyframeEasing,
  onDeleteKeyframe,
  isEditingPath = false,
  onEditPath,
  editingStickmanJoints = false,
  onToggleEditStickmanJoints,
  onSeekTo,
  onExpandTextEditor,
  allLayers = [],
  selectedLayerIds,
  projectName = 'Untitled Project',
  aspectRatio = '16:9',
  resolution = '1080p',
  showSafeAreas = false,
  onToggleSafeAreas,
  onAlignAction,
  onResetPosition,
  onFitToCanvas,
  onToggleVisibility,
  onToggleLock,
  onMoveLayerOrder,
  onReorderLayer,
  audioSettings,
  onUpdateAudioSettings,
  onUpdateTransition,
  onApplyBetweenClips,
  onApplyCombinedBundle,
  onUpdateMask,
  onPreviewTransition,
  requestedTab,
  world,
  onUpdateWorld,
  shots = [],
  activeShotId,
  activeSceneName,
  activeSelectionScope,
  isMultiScene = false,
  isMultiShot = false,
  effectiveCamera,
  onSelectShot,
  onUpdateShot,
  onCaptureCameraToShot,
  onPreviewShot,
  onUpdateLayerExtra,
  onNudgeCameraStep,
}) => {
  const [tab, setTab] = useState<PropertiesTabId>(() =>
    defaultTab === 'layer' ? 'transform' : defaultTab,
  );
  const [fxSubTab, setFxSubTab] = useState<'effects' | 'color'>('effects');
  const [generatingDepth, setGeneratingDepth] = useState(false);
  const shapes = moduleRegistry.getByKind('shape');

  React.useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
    }
  }, [requestedTab]);

  const evaluatedLayer = layer ? evaluateLayer(layer, currentTime) : null;
  const evaluatedCam = effectiveCamera ?? evaluateCamera(camera, currentTime);
  const activeWorld: WorldSettings = { ...DEFAULT_WORLD_SETTINGS, ...(world ?? {}) };
  const activeShot =
    (activeShotId ? shots.find((sh) => sh.id === activeShotId) : undefined) ??
    shots.find((sh, idx) => {
      const start = sh.startTime;
      const end = sh.startTime + sh.duration;
      return idx === shots.length - 1
        ? currentTime >= start - 1e-4 && currentTime <= end + 1e-4
        : currentTime >= start - 1e-4 && currentTime < end - 1e-4;
    }) ??
    shots[0] ??
    null;

  const isSelectedGroup = tab === 'transform' || tab === 'mask' || tab === 'items';
  const isAdjustmentsGroup =
    tab === 'fx' || tab === 'animation' || tab === 'trans' || tab === 'blending' || tab === 'advanced';
  const isWorldGroup = tab === 'world' || tab === 'light' || tab === 'shadows';
  const resolvedSelectedIds =
    selectedLayerIds && selectedLayerIds.length > 0
      ? selectedLayerIds
      : layer
        ? [layer.id]
        : [];
  const exportDimensions = getResolutionDimensions(aspectRatio, resolution);

  // Resolve active keyframe object for easing inspector
  let activeKf: Keyframe | null = null;
  if (selectedKeyframe) {
    if (selectedKeyframe.target === 'camera') {
      const track = camera.keyframes[selectedKeyframe.property as CameraAnimatableProperty];
      activeKf = track?.find((k) => k.id === selectedKeyframe.keyframeId) ?? null;
    } else if (layer && selectedKeyframe.layerId === layer.id) {
      const track = layer.keyframes[selectedKeyframe.property as LayerAnimatableProperty];
      activeKf = track?.find((k) => k.id === selectedKeyframe.keyframeId) ?? null;
    }
  }

  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const hasActiveKf = Boolean(activeKf && selectedKeyframe);
  useLayoutEffect(() => {
    if (!hasActiveKf) return;
    const scrollEl = scrollBodyRef.current;
    const activeEl = document.activeElement as HTMLElement | null;
    if (!scrollEl || !activeEl || !scrollEl.contains(activeEl)) return;
    const elRect = activeEl.getBoundingClientRect();
    const containerRect = scrollEl.getBoundingClientRect();
    if (elRect.bottom > containerRect.bottom - 8) {
      scrollEl.scrollTop += elRect.bottom - (containerRect.bottom - 8);
    } else if (elRect.top < containerRect.top + 8) {
      scrollEl.scrollTop -= containerRect.top + 8 - elRect.top;
    }
  }, [hasActiveKf]);

  return (
    <aside
      aria-label="Properties inspector"
      data-testid="properties-inspector"
      className="h-full min-h-0 flex-1 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
    >
      <div className="px-2 pt-2 pb-1.5 border-b border-[#23314C] shrink-0 space-y-1">
        {/* Primary 6-Group Professional Inspector Strip */}
        <div
          role="tablist"
          aria-label="Properties sections"
          className="space-y-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]"
        >
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'transform', label: 'Selected Object', active: isSelectedGroup, testId: 'prop-tab-transform' },
                { id: 'camera', label: 'Camera', active: tab === 'camera', testId: 'prop-tab-camera' },
                { id: 'place', label: 'Background', active: tab === 'place', testId: 'prop-tab-place' },
                { id: 'world', label: 'World', active: isWorldGroup, testId: 'prop-tab-world' },
                { id: 'fx', label: 'Adjustments', active: isAdjustmentsGroup, testId: 'prop-tab-fx' },
                { id: 'adjust', label: 'Shot', active: tab === 'adjust', testId: 'prop-tab-adjust' },
              ] as const
            ).map((grp) => (
              <button
                key={grp.id}
                type="button"
                role="tab"
                data-testid={grp.testId}
                onClick={() => setTab(grp.id)}
                aria-selected={grp.active}
                className={`h-7 px-1.5 rounded text-[10px] font-semibold truncate transition-colors ${
                  grp.active
                    ? 'bg-[#182338] text-[#23E2B8] ring-1 ring-inset ring-[#23E2B8]/40'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#11192A]'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          {/* Contextual Sub-Tabs */}
          {isSelectedGroup && (
            <div className="grid grid-cols-3 gap-0.5 pt-0.5 border-t border-[#1C2740]">
              {(
                [
                  { id: 'transform', label: 'Transform', icon: Sliders },
                  { id: 'mask', label: 'Mask', icon: Scissors },
                  { id: 'items', label: 'Shot Items', icon: Layers },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={id === 'transform' ? 'prop-tab-selected-sub' : `prop-tab-${id}`}
                  onClick={() => setTab(id)}
                  aria-selected={tab === id}
                  className={`h-6 px-1 rounded text-[9.5px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    tab === id
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#8194B2] hover:text-[#EEF2F7] hover:bg-[#11192A]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          )}

          {isWorldGroup && (
            <div className="grid grid-cols-3 gap-0.5 pt-0.5 border-t border-[#1C2740]">
              {(
                [
                  { id: 'world', label: 'World Depth', icon: Compass },
                  { id: 'light', label: 'Lighting', icon: Sun },
                  { id: 'shadows', label: 'Shadows', icon: Eclipse },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={id === 'world' ? 'prop-tab-world-depth' : `prop-tab-${id}`}
                  onClick={() => setTab(id)}
                  aria-selected={tab === id}
                  className={`h-6 px-1 rounded text-[9.5px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                    tab === id
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#8194B2] hover:text-[#EEF2F7] hover:bg-[#11192A]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          )}

          {isAdjustmentsGroup && (
            <div className="grid grid-cols-5 gap-0.5 pt-0.5 border-t border-[#1C2740]">
              {(
                [
                  { id: 'fx', label: 'FX', icon: Sparkles, testId: 'prop-tab-fx-sub' },
                  { id: 'animation', label: 'Anim', icon: Activity, testId: 'prop-tab-animation' },
                  { id: 'trans', label: 'Trans', icon: Shuffle, testId: 'prop-tab-trans' },
                  { id: 'blending', label: 'Blend', icon: Blend, testId: 'prop-tab-blending' },
                  { id: 'advanced', label: 'Adv', icon: Settings2, testId: 'prop-tab-advanced' },
                ] as const
              ).map(({ id, label, icon: Icon, testId }) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  data-testid={testId}
                  onClick={() => setTab(id)}
                  aria-selected={tab === id}
                  className={`h-6 px-0.5 rounded text-[9.5px] font-medium inline-flex items-center justify-center gap-0.5 whitespace-nowrap transition-colors ${
                    tab === id
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#8194B2] hover:text-[#EEF2F7] hover:bg-[#11192A]'
                  }`}
                >
                  <Icon className="w-2.5 h-2.5 shrink-0 hidden sm:inline" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        ref={scrollBodyRef}
        data-testid="properties-scroll-body"
        className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-10 space-y-5"
      >

        {tab === 'trans' ? (
          <TransitionsPanel
            layer={layer}
            layers={allLayers}
            onUpdateTransition={(layerId, patch) => onUpdateTransition?.(layerId, patch)}
            onApplyBetweenClips={onApplyBetweenClips}
            onApplyCombinedBundle={onApplyCombinedBundle}
            onPreviewTransition={onPreviewTransition}
          />
        ) : tab === 'mask' ? (
          <MaskPanel
            layer={layer}
            allLayers={allLayers}
            onUpdateMask={(layerId, patch) => onUpdateMask?.(layerId, patch)}
          />
        ) : tab === 'items' ? (
          <section data-testid="prop-section-items" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#93A3BD]">
                Shot Items &amp; Elements ({allLayers.length})
              </h2>
              {layer && (
                <span className="text-[10px] font-mono text-[#23E2B8] truncate max-w-[110px]">
                  {layer.name}
                </span>
              )}
            </div>

            {allLayers.length === 0 ? (
              <div className="py-8 px-3 rounded-xl bg-[#090D16] border border-[#23314C] text-center space-y-1.5">
                <p className="text-xs font-medium text-[#EEF2F7]">No items in this shot yet</p>
                <p className="text-[11px] text-[#64748B]">
                  Add media, objects, text, or people to see and inspect shot items here.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {[...allLayers].reverse().map((item) => {
                  const isSelected =
                    item.id === layer?.id || resolvedSelectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      data-testid={`prop-item-row-${item.id}`}
                      className={`rounded-lg border transition-colors ${
                        isSelected
                          ? 'bg-[#182338] border-[#23E2B8]/70 text-[#EEF2F7]'
                          : 'bg-[#121A2B] border-[#23314C] hover:border-[#23E2B8]/45 text-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 p-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectLayer?.(item.id)}
                          className="flex-1 min-w-0 text-left px-1 py-0.5 rounded"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-medium truncate">{item.name}</span>
                            <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-[#090D16] text-[#93A3BD] capitalize shrink-0">
                              {item.type}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-[#8194B2]">
                            <span>
                              {item.inPoint.toFixed(1)}s – {item.outPoint.toFixed(1)}s
                            </span>
                            {item.type !== 'audio' && (
                              <span>· Z {item.transform.z.toFixed(1)}</span>
                            )}
                          </div>
                        </button>
                        {onToggleVisibility && (
                          <button
                            type="button"
                            onClick={() => onToggleVisibility(item.id)}
                            aria-label={item.visible ? `Hide ${item.name}` : `Show ${item.name}`}
                            title={item.visible ? 'Hide item' : 'Show item'}
                            className="w-7 h-7 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16] shrink-0"
                          >
                            {item.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5 text-[#F59E22]" />
                            )}
                          </button>
                        )}
                        {onToggleLock && (
                          <button
                            type="button"
                            onClick={() => onToggleLock(item.id)}
                            aria-label={item.locked ? `Unlock ${item.name}` : `Lock ${item.name}`}
                            title={item.locked ? 'Unlock item' : 'Lock item'}
                            className="w-7 h-7 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16] shrink-0"
                          >
                            {item.locked ? (
                              <Lock className="w-3.5 h-3.5 text-[#F59E22]" />
                            ) : (
                              <Unlock className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {layer && evaluatedLayer && (
              <div
                data-testid="prop-selected-item-card"
                className="p-3 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#EEF2F7] truncate">
                    Selected: {layer.name}
                  </span>
                  <span className="text-[10px] font-mono text-[#23E2B8] capitalize shrink-0">
                    {layer.type}
                  </span>
                </div>
                {layer.type !== 'audio' && (
                  <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-[#93A3BD]">
                    <div className="px-2 py-1 rounded bg-[#121A2B] border border-[#1E2B44]">
                      <span className="block text-[9px] text-[#64748B]">Pos</span>
                      <span className="text-[#EEF2F7]">
                        {evaluatedLayer.transform.x.toFixed(1)}, {evaluatedLayer.transform.y.toFixed(1)}
                      </span>
                    </div>
                    <div className="px-2 py-1 rounded bg-[#121A2B] border border-[#1E2B44]">
                      <span className="block text-[9px] text-[#64748B]">Scale</span>
                      <span className="text-[#EEF2F7]">
                        {Math.round(evaluatedLayer.transform.scale)}%
                      </span>
                    </div>
                    <div className="px-2 py-1 rounded bg-[#121A2B] border border-[#1E2B44]">
                      <span className="block text-[9px] text-[#64748B]">Opacity</span>
                      <span className="text-[#EEF2F7]">
                        {Math.round(evaluatedLayer.transform.opacity)}%
                      </span>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    data-testid="items-open-layer-btn"
                    onClick={() => setTab('transform')}
                    className="h-7 px-2 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/40 text-[10px] font-medium text-[#23E2B8] transition-colors"
                  >
                    Transform &amp; Content
                  </button>
                  {layer.type !== 'audio' && (
                    <button
                      type="button"
                      data-testid="items-open-place-btn"
                      onClick={() => setTab('place')}
                      className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] transition-colors"
                    >
                      Place &amp; Align
                    </button>
                  )}
                  {layer.type !== 'audio' && (
                    <button
                      type="button"
                      data-testid="items-open-fx-btn"
                      onClick={() => setTab('fx')}
                      className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] transition-colors"
                    >
                      Effects
                    </button>
                  )}
                  {layer.type !== 'audio' && (
                    <button
                      type="button"
                      data-testid="items-open-trans-btn"
                      onClick={() => setTab('trans')}
                      className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] transition-colors"
                    >
                      Transitions
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : tab === 'place' ? (
          <section data-testid="prop-section-place" className="space-y-4">
            <div className="space-y-2 pb-3 border-b border-[#23314C]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#93A3BD]">Environment &amp; Background</h2>
                {(isMultiScene || isMultiShot) && (
                  <span
                    data-testid="prop-background-scope-badge"
                    className="px-1.5 py-0.5 rounded bg-[#182338] border border-[#2A3B5E] text-[9px] font-semibold uppercase tracking-wider text-[#F59E22] shrink-0"
                  >
                    {activeSelectionScope === 'scene' && isMultiScene
                      ? activeSceneName || 'Scene'
                      : isMultiShot && activeShot
                        ? activeShot.name
                        : activeSceneName || 'Project'}
                  </span>
                )}
              </div>
              <BackgroundControls
                background={
                  background ?? { type: 'gradient', colorA: '#0E1422', colorB: '#1E2B44', angle: 135 }
                }
                assets={assets}
                onChange={(bg, commit) => onChangeBackground?.(bg, commit)}
                onUploadBackgroundImage={onUploadBackgroundImage}
              />
            </div>

            {onAlignAction && (
              <div className="space-y-2 pb-3 border-b border-[#23314C]">
                <PlacePanel
                  selectedLayerIds={resolvedSelectedIds}
                  layers={allLayers}
                  aspectRatio={aspectRatio}
                  showSafeAreas={showSafeAreas}
                  onToggleSafeAreas={onToggleSafeAreas}
                  onAlignAction={onAlignAction}
                  onResetPosition={onResetPosition}
                  onFitToCanvas={onFitToCanvas}
                />
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#93A3BD]">Composition Framing</h3>
                <span className="text-[10px] font-mono text-[#8194B2]">
                  {exportDimensions.width} × {exportDimensions.height}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
                {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    data-testid={`place-ratio-${ratio}`}
                    aria-pressed={aspectRatio === ratio}
                    onClick={() => onUpdateProjectMeta?.({ aspectRatio: ratio })}
                    className={`h-7 rounded text-[11px] font-medium transition-colors ${
                      aspectRatio === ratio
                        ? 'bg-[#182338] text-[#23E2B8]'
                        : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                    }`}
                  >
                    {ASPECT_RATIO_PRESETS[ratio].shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </section>
        ) : tab === 'adjust' ? (
          <section data-testid="prop-section-adjust" className="space-y-4">
            <h2 className="text-xs font-semibold text-[#93A3BD]">Active Shot &amp; Composition</h2>

            {/* Shot Breakdown & Camera Framing Override */}
            {shots.length > 0 && activeShot && (
              <div
                data-testid="active-shot-card"
                className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#23E2B8]">Current Shot</span>
                  <span className="text-[10px] font-mono text-[#8194B2]">
                    {activeShot.startTime.toFixed(1)}s – {(activeShot.startTime + activeShot.duration).toFixed(1)}s
                  </span>
                </div>
                <select
                  data-testid="shot-selector"
                  aria-label="Select shot"
                  value={activeShot.id}
                  onChange={(e) => onSelectShot?.(e.target.value)}
                  className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[11px] text-[#EEF2F7]"
                >
                  {shots.map((sh) => (
                    <option key={sh.id} value={sh.id}>
                      {sh.name} ({sh.duration.toFixed(1)}s)
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#93A3BD]">Shot Name</span>
                    <input
                      type="text"
                      value={activeShot.name}
                      onChange={(e) => onUpdateShot?.(activeShot.id, { name: e.target.value })}
                      className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[11px] text-[#EEF2F7]"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <span className="text-[10px] text-[#93A3BD]">Duration (s)</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={activeShot.duration}
                      onChange={(e) =>
                        onUpdateShot?.(activeShot.id, { duration: Math.max(0.5, Number(e.target.value) || 1) })
                      }
                      className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[11px] font-mono text-[#EEF2F7]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {onCaptureCameraToShot && (
                    <button
                      type="button"
                      data-testid="shot-capture-camera-btn"
                      onClick={() => onCaptureCameraToShot(activeShot.id)}
                      className="h-7 px-2 rounded bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/40 text-[10px] font-medium text-[#23E2B8]"
                    >
                      {activeShot.cameraOverride ? 'Update Framing' : 'Capture Camera'}
                    </button>
                  )}
                  {onPreviewShot && (
                    <button
                      type="button"
                      data-testid="shot-preview-btn"
                      onClick={() => onPreviewShot(activeShot)}
                      className="h-7 px-2 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1]"
                    >
                      Play Shot
                    </button>
                  )}
                </div>
                {activeShot.cameraOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateShot?.(activeShot.id, { cameraOverride: undefined })}
                    className="w-full h-6 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7]"
                  >
                    Clear Shot Camera Override
                  </button>
                )}
              </div>
            )}

            <h3 className="text-[11px] font-semibold text-[#93A3BD]">Project Composition</h3>

            <div className="space-y-3 pb-3 border-b border-[#23314C]">
              <label className="block space-y-1">
                <span className="text-[11px] text-[#93A3BD]">Shot Name</span>
                <input
                  type="text"
                  data-testid="adjust-shot-name"
                  aria-label="Shot name"
                  value={projectName}
                  onChange={(e) => onUpdateProjectMeta?.({ name: e.target.value })}
                  className="w-full h-8 px-2.5 rounded-md bg-[#090D16] border border-[#23314C] text-xs font-medium text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                />
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#93A3BD]">Shot Duration (s)</span>
                  <span className="text-[10px] font-mono tabular-nums text-[#23E2B8]">
                    {formatTimecode(duration, fps)}
                  </span>
                </div>
                <input
                  type="number"
                  data-testid="adjust-shot-duration"
                  aria-label="Shot duration in seconds"
                  min={1}
                  max={MAX_COMPOSITION_DURATION}
                  step={0.5}
                  value={duration}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isFinite(val) && onUpdateProjectMeta) {
                      onUpdateProjectMeta({
                        duration: Math.max(1, Math.min(MAX_COMPOSITION_DURATION, val)),
                      });
                    }
                  }}
                  className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs font-mono tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                />
                <div className="grid grid-cols-5 gap-1">
                  {[5, 10, 15, 30, 60].map((presetSec) => (
                    <button
                      key={presetSec}
                      type="button"
                      data-testid={`adjust-duration-preset-${presetSec}`}
                      onClick={() => onUpdateProjectMeta?.({ duration: presetSec })}
                      className={`h-6 rounded text-[10px] font-mono border transition-colors ${
                        Math.abs(duration - presetSec) < 0.05
                          ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                          : 'bg-[#090D16] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                      }`}
                    >
                      {presetSec}s
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[#8194B2]">
                  Changing shot duration preserves all existing keyframes cleanly.
                </p>
              </div>
            </div>

            <div className="space-y-3 pb-3 border-b border-[#23314C]">
              <div className="space-y-1.5">
                <span className="text-[11px] text-[#93A3BD] block">Composition Framing</span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
                  {(['16:9', '9:16', '1:1'] as AspectRatio[]).map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      data-testid={`adjust-ratio-${ratio}`}
                      aria-pressed={aspectRatio === ratio}
                      onClick={() => onUpdateProjectMeta?.({ aspectRatio: ratio })}
                      className={`h-7 rounded text-[11px] font-medium transition-colors ${
                        aspectRatio === ratio
                          ? 'bg-[#182338] text-[#23E2B8]'
                          : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                      }`}
                    >
                      {ASPECT_RATIO_PRESETS[ratio].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[#93A3BD]">Resolution</span>
                  <span
                    data-testid="adjust-resolution-dims"
                    className="text-[10px] font-mono tabular-nums text-[#23E2B8]"
                  >
                    {exportDimensions.width} × {exportDimensions.height} px
                  </span>
                </div>
                <select
                  data-testid="adjust-shot-resolution"
                  aria-label="Shot resolution"
                  value={resolution}
                  onChange={(e) =>
                    onUpdateProjectMeta?.({ resolution: e.target.value as ResolutionPreset })
                  }
                  className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                >
                  {RESOLUTION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-[#93A3BD]">Frame Rate (FPS)</span>
                <select
                  data-testid="adjust-shot-fps"
                  aria-label="Shot frame rate"
                  value={fps}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (onUpdateProjectMeta) {
                      onUpdateProjectMeta({ fps: val });
                    }
                  }}
                  className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                >
                  <option value={20}>20 fps (Compact)</option>
                  <option value={24}>24 fps (Cinematic)</option>
                  <option value={25}>25 fps (PAL)</option>
                  <option value={30}>30 fps (Standard)</option>
                  <option value={48}>48 fps (High Frame)</option>
                  <option value={60}>60 fps (Smooth Motion)</option>
                </select>
              </label>
            </div>

            <div className="space-y-2.5">
              {onToggleSafeAreas && (
                <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="w-4 h-4 text-[#F59E22] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-[#EEF2F7] block">
                        Safe Framing Guides
                      </span>
                      <span className="text-[10px] text-[#8194B2] block truncate">
                        Action 90% · Title 80%
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="adjust-safe-areas-btn"
                    onClick={onToggleSafeAreas}
                    className={`h-7 px-2.5 rounded-md text-[10px] font-medium border shrink-0 transition-colors ${
                      showSafeAreas
                        ? 'bg-[#F59E22]/15 border-[#F59E22] text-[#F59E22]'
                        : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                    }`}
                  >
                    {showSafeAreas ? 'On' : 'Off'}
                  </button>
                </div>
              )}

              {audioSettings && onUpdateAudioSettings && (
                <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#EEF2F7] inline-flex items-center gap-1.5">
                      {audioSettings.masterMuted ? (
                        <VolumeX className="w-3.5 h-3.5 text-[#EF4444]" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#23E2B8]" />
                      )}
                      <span>Master Shot Audio</span>
                    </span>
                    <button
                      type="button"
                      data-testid="adjust-master-mute-btn"
                      onClick={() =>
                        onUpdateAudioSettings({ masterMuted: !audioSettings.masterMuted })
                      }
                      className={`h-6 px-2 rounded text-[10px] font-medium border ${
                        audioSettings.masterMuted
                          ? 'bg-[#EF4444]/15 border-[#EF4444]/60 text-[#EF4444]'
                          : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                      }`}
                    >
                      {audioSettings.masterMuted ? 'Muted' : `${audioSettings.masterVolume}%`}
                    </button>
                  </div>
                  <input
                    type="range"
                    aria-label="Master shot volume"
                    min={0}
                    max={100}
                    step={1}
                    value={audioSettings.masterVolume}
                    disabled={audioSettings.masterMuted}
                    onChange={(e) =>
                      onUpdateAudioSettings({ masterVolume: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              )}

              {onSeekTo && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSeekTo(0)}
                    className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1]"
                  >
                    Playhead to Start
                  </button>
                  <button
                    type="button"
                    onClick={() => onSeekTo(duration)}
                    className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1]"
                  >
                    Playhead to End
                  </button>
                </div>
              )}
            </div>
          </section>
        ) : tab === 'world' ? (
          <section data-testid="prop-section-world" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#93A3BD]">World Depth &amp; Atmosphere</h2>
              <button
                type="button"
                onClick={() => onUpdateWorld?.({ ...DEFAULT_WORLD_SETTINGS }, true)}
                className="text-[10px] text-[#23E2B8] hover:underline"
              >
                Reset World
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">Parallax Strength</span>
                  <span className="font-mono text-[#23E2B8]">{Math.round(activeWorld.parallaxStrength)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Parallax strength"
                  min={0}
                  max={200}
                  step={5}
                  value={activeWorld.parallaxStrength}
                  onChange={(e) =>
                    onUpdateWorld?.({ parallaxStrength: Number(e.target.value) }, false)
                  }
                  onPointerUp={(e) =>
                    onUpdateWorld?.(
                      { parallaxStrength: Number((e.target as HTMLInputElement).value) },
                      true,
                    )
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">Depth Fog</span>
                  <span className="font-mono text-[#23E2B8]">{Math.round(activeWorld.depthFog)}%</span>
                </div>
                <input
                  type="range"
                  aria-label="Depth fog intensity"
                  data-testid="world-depth-fog-slider"
                  min={0}
                  max={100}
                  step={1}
                  value={activeWorld.depthFog}
                  onChange={(e) => onUpdateWorld?.({ depthFog: Number(e.target.value) }, false)}
                  onPointerUp={(e) =>
                    onUpdateWorld?.(
                      { depthFog: Number((e.target as HTMLInputElement).value) },
                      true,
                    )
                  }
                  className="w-full"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#CBD5E1]">Fog Horizon Color</span>
                <input
                  type="color"
                  aria-label="Depth fog color"
                  value={activeWorld.depthFogColor}
                  onChange={(e) => onUpdateWorld?.({ depthFogColor: e.target.value }, true)}
                  className="w-7 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#93A3BD]">Near Plane Z</span>
                  <input
                    type="number"
                    min={-30}
                    max={0}
                    step={0.5}
                    value={activeWorld.depthNear}
                    onChange={(e) =>
                      onUpdateWorld?.({ depthNear: Number(e.target.value) }, true)
                    }
                    className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] font-mono text-[11px] text-[#EEF2F7]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-[#93A3BD]">Far Plane Z</span>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    step={0.5}
                    value={activeWorld.depthFar}
                    onChange={(e) =>
                      onUpdateWorld?.({ depthFar: Number(e.target.value) }, true)
                    }
                    className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] font-mono text-[11px] text-[#EEF2F7]"
                  />
                </label>
              </div>
            </div>

            <div className="pt-2 border-t border-[#23314C]">
              <LightingPanel
                lighting={lighting}
                currentTime={currentTime}
                onUpdateLighting={(patch, commit) => onUpdateLighting?.(patch, commit)}
                onSetLightingKfValue={(prop, value, commit) =>
                  onSetLightingKfValue?.(prop, value, commit)
                }
                onToggleLightingKeyframe={(prop) => onToggleLightingKeyframe?.(prop)}
                onOpenShadows={() => setTab('shadows')}
              />
            </div>
          </section>
        ) : tab === 'shadows' ? (
          <ShadowsPanel
            lighting={lighting}
            currentTime={currentTime}
            onUpdateLighting={(patch, commit) => onUpdateLighting?.(patch, commit)}
            onSetLightingKfValue={(prop, value, commit) =>
              onSetLightingKfValue?.(prop, value, commit)
            }
            onToggleLightingKeyframe={(prop) => onToggleLightingKeyframe?.(prop)}
          />
        ) : tab === 'light' ? (
          <LightingPanel
            lighting={lighting}
            currentTime={currentTime}
            onUpdateLighting={(patch, commit) => onUpdateLighting?.(patch, commit)}
            onSetLightingKfValue={(prop, value, commit) =>
              onSetLightingKfValue?.(prop, value, commit)
            }
            onToggleLightingKeyframe={(prop) => onToggleLightingKeyframe?.(prop)}
            onOpenShadows={() => setTab('shadows')}
          />
        ) : tab === 'fx' ? (
          !layer || layer.type === 'audio' ? (
            <div className="py-10 px-3 text-center space-y-2">
              <p className="text-xs font-medium text-[#EEF2F7]">No visual layer selected</p>
              <p className="text-[11px] text-[#93A3BD]">
                Select a text, shape, image, video, or composition layer to apply real-time GPU visual effects and color grading.
              </p>
            </div>
          ) : (
            <div data-testid="prop-section-effects" className="space-y-3">
              <div
                role="tablist"
                aria-label="FX and Color tools"
                className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="fx-subtab-effects"
                  aria-selected={fxSubTab === 'effects'}
                  onClick={() => setFxSubTab('effects')}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                    fxSubTab === 'effects'
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  Effects
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="fx-subtab-color"
                  aria-selected={fxSubTab === 'color'}
                  onClick={() => setFxSubTab('color')}
                  className={`h-7 rounded-md text-[11px] font-medium transition-colors ${
                    fxSubTab === 'color'
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  Color
                </button>
              </div>
              {fxSubTab === 'effects' ? (
                <EffectsSection
                  layer={layer}
                  currentTime={currentTime}
                  showBlendMode={false}
                  onSetEffectValue={(prop, value, commit) =>
                    onSetEffectValue?.(layer.id, prop, value, commit)
                  }
                  onToggleEffectKeyframe={(prop) => onToggleEffectKeyframe?.(layer.id, prop)}
                  onUpdateEffects={(patch, commit) => onUpdateEffects?.(layer.id, patch, commit)}
                  onSetBlendMode={(bm) => onSetBlendMode?.(layer.id, bm)}
                  onRemoveEffectProp={
                    onRemoveEffectProp
                      ? (prop) => onRemoveEffectProp(layer.id, prop)
                      : undefined
                  }
                />
              ) : (
                <ColorAdjustmentPanel
                  layer={layer}
                  currentTime={currentTime}
                  onSetEffectValue={(prop, value, commit) =>
                    onSetEffectValue?.(layer.id, prop, value, commit)
                  }
                  onToggleEffectKeyframe={(prop) => onToggleEffectKeyframe?.(layer.id, prop)}
                  onUpdateEffects={(patch, commit) => onUpdateEffects?.(layer.id, patch, commit)}
                />
              )}
            </div>
          )
        ) : tab === 'camera' ? (
          <section data-testid="prop-section-camera" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xs font-semibold text-[#93A3BD] truncate">2.5D Camera</h2>
                {(isMultiScene || isMultiShot) && activeShot && (
                  <span
                    data-testid="prop-camera-scope-badge"
                    className="px-1.5 py-0.5 rounded bg-[#182338] border border-[#2A3B5E] text-[9px] font-semibold uppercase tracking-wider text-[#38BDF8] shrink-0"
                  >
                    {activeShot.name}
                  </span>
                )}
              </div>
              <button
                type="button"
                data-testid="prop-reset-camera-btn"
                onClick={onResetCamera}
                className="h-8 px-2.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] text-[#23E2B8] font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Camera</span>
              </button>
            </div>

            {onApplyCameraMove && (
              <CameraMovesSection
                camera={camera}
                duration={duration}
                onApplyCameraMove={onApplyCameraMove}
              />
            )}

            {onApplyCameraPreset && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-[#93A3BD]">Quick Presets</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {CAMERA_MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`cam-preset-${preset.id}`}
                      onClick={() => onApplyCameraPreset(preset.id)}
                      className="h-7 px-1.5 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/70 hover:text-[#23E2B8] text-[10px] font-medium text-[#D6E0F0] transition-colors truncate"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-1 border-t border-[#23314C]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                Position &amp; Rotation
              </span>
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.x}
                value={evaluatedCam.x}
                min={-8}
                max={8}
                step={0.1}
                unit=""
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.x?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.x, currentTime))}
                onChange={(v) => onSetCameraPropValue('x', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('x')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.y}
                value={evaluatedCam.y}
                min={-6}
                max={6}
                step={0.1}
                unit=""
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.y?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.y, currentTime))}
                onChange={(v) => onSetCameraPropValue('y', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('y')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.z}
                value={evaluatedCam.z}
                min={3}
                max={24}
                step={0.1}
                unit=""
                defaultValue={10.6}
                hasKeyframes={Boolean(camera.keyframes.z?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.z, currentTime))}
                onChange={(v) => onSetCameraPropValue('z', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('z')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.rotX}
                value={evaluatedCam.rotX}
                min={-65}
                max={65}
                step={0.5}
                unit="°"
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.rotX?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.rotX, currentTime))}
                onChange={(v) => onSetCameraPropValue('rotX', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('rotX')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.rotY}
                value={evaluatedCam.rotY}
                min={-65}
                max={65}
                step={0.5}
                unit="°"
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.rotY?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.rotY, currentTime))}
                onChange={(v) => onSetCameraPropValue('rotY', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('rotY')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.roll}
                value={evaluatedCam.roll}
                min={-180}
                max={180}
                step={0.5}
                unit="°"
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.roll?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.roll, currentTime))}
                onChange={(v) => onSetCameraPropValue('roll', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('roll')}
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#23314C]">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                  Lens, Focal Length &amp; Framing
                </span>
                <span
                  data-testid="camera-focal-mm-readout"
                  className="text-[10px] font-mono text-[#23E2B8]"
                >
                  {fovToFocalLengthMm(evaluatedCam.fov)} mm
                </span>
              </div>

              {/* Focal Length (mm) <-> FOV Bidirectional Control */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#CBD5E1]">Focal Length</span>
                  <span className="font-mono text-[#EEF2F7]">
                    {fovToFocalLengthMm(evaluatedCam.fov)} mm (FOV {Math.round(evaluatedCam.fov)}°)
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="camera-focal-mm-slider"
                  aria-label="Camera focal length in millimeters"
                  min={14}
                  max={135}
                  step={1}
                  value={Math.min(135, Math.max(14, Math.round(fovToFocalLengthMm(evaluatedCam.fov))))}
                  onChange={(e) => onSetCameraPropValue('fov', focalLengthMmToFov(Number(e.target.value)))}
                  className="w-full"
                />
              </div>

              {/* Quick Pan / Tilt / Dolly / Orbit Step Controls */}
              {onNudgeCameraStep && (
                <div className="grid grid-cols-4 gap-1" data-testid="camera-quick-rig-controls">
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ x: camera.x - 0.5, targetX: camera.targetX - 0.5 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#CBD5E1]"
                  >
                    Pan L
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ x: camera.x + 0.5, targetX: camera.targetX + 0.5 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#CBD5E1]"
                  >
                    Pan R
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ rotX: (camera.rotX ?? 0) + 4 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#CBD5E1]"
                  >
                    Tilt +
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ rotX: (camera.rotX ?? 0) - 4 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#CBD5E1]"
                  >
                    Tilt −
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ z: Math.max(3, camera.z - 0.8) })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#23E2B8]"
                  >
                    Dolly In
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ z: Math.min(24, camera.z + 0.8) })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#CBD5E1]"
                  >
                    Dolly Out
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ rotY: (camera.rotY ?? 0) - 5 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#F59E22]"
                  >
                    Orbit L
                  </button>
                  <button
                    type="button"
                    onClick={() => onNudgeCameraStep({ rotY: (camera.rotY ?? 0) + 5 })}
                    className="h-6 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[9.5px] text-[#F59E22]"
                  >
                    Orbit R
                  </button>
                </div>
              )}

              <SliderRow
                label={CAMERA_PROPERTY_LABELS.zoom}
                value={evaluatedCam.zoom}
                min={25}
                max={400}
                step={1}
                unit="%"
                defaultValue={100}
                hasKeyframes={Boolean(camera.keyframes.zoom?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.zoom, currentTime))}
                onChange={(v) => onSetCameraPropValue('zoom', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('zoom')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.fov}
                value={evaluatedCam.fov}
                min={18}
                max={95}
                step={1}
                unit="°"
                defaultValue={45}
                hasKeyframes={Boolean(camera.keyframes.fov?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.fov, currentTime))}
                onChange={(v) => onSetCameraPropValue('fov', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('fov')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.perspective}
                value={evaluatedCam.perspective}
                min={10}
                max={200}
                step={1}
                unit="%"
                defaultValue={100}
                hasKeyframes={Boolean(camera.keyframes.perspective?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.perspective, currentTime))}
                onChange={(v) => onSetCameraPropValue('perspective', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('perspective')}
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#23314C]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                Look At &amp; Depth Focus
              </span>
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.targetX}
                value={evaluatedCam.targetX}
                min={-5}
                max={5}
                step={0.1}
                unit=""
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.targetX?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.targetX, currentTime))}
                onChange={(v) => onSetCameraPropValue('targetX', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('targetX')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.targetY}
                value={evaluatedCam.targetY}
                min={-5}
                max={5}
                step={0.1}
                unit=""
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.targetY?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.targetY, currentTime))}
                onChange={(v) => onSetCameraPropValue('targetY', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('targetY')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.targetZ}
                value={evaluatedCam.targetZ}
                min={-6}
                max={6}
                step={0.1}
                unit=""
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.targetZ?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.targetZ, currentTime))}
                onChange={(v) => onSetCameraPropValue('targetZ', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('targetZ')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.focusDistance}
                value={evaluatedCam.focusDistance}
                min={1}
                max={30}
                step={0.1}
                unit=""
                defaultValue={10.6}
                hasKeyframes={Boolean(camera.keyframes.focusDistance?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.focusDistance, currentTime))}
                onChange={(v) => onSetCameraPropValue('focusDistance', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('focusDistance')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.focusBlur}
                value={evaluatedCam.focusBlur}
                min={0}
                max={100}
                step={1}
                unit="%"
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.focusBlur?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.focusBlur, currentTime))}
                onChange={(v) => onSetCameraPropValue('focusBlur', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('focusBlur')}
              />
              <SliderRow
                label={CAMERA_PROPERTY_LABELS.shake}
                value={evaluatedCam.shake}
                min={0}
                max={100}
                step={1}
                unit="%"
                defaultValue={0}
                hasKeyframes={Boolean(camera.keyframes.shake?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.shake, currentTime))}
                onChange={(v) => onSetCameraPropValue('shake', v)}
                onToggleKeyframe={() => onToggleCameraKeyframe('shake')}
              />
            </div>

            <p className="text-[11px] text-[#93A3BD] leading-relaxed pt-2 border-t border-[#23314C]">
              Click any diamond icon to keyframe camera movement at the current playhead time.
            </p>
          </section>
        ) : !layer || !evaluatedLayer ? (
          <div className="py-10 px-3 text-center space-y-2">
            <p className="text-xs font-medium text-[#EEF2F7]">No layer selected</p>
            <p className="text-[11px] text-[#93A3BD]">
              Select a layer on the preview stage, in Layers, or on the timeline to inspect its properties.
            </p>
          </div>
        ) : tab === 'animation' ? (
          <section data-testid="prop-section-animation" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Animation &amp; Motion</h2>
              <span className="text-[10px] font-mono text-[#23E2B8] truncate max-w-[120px]">
                {layer.name}
              </span>
            </div>
            {layer.type === 'audio' ? (
              <div className="p-3 rounded-xl bg-[#090D16] border border-[#23314C] text-[11px] text-[#93A3BD]">
                Audio timing and trim live in Transform; drag the audio clip directly on the timeline.
              </div>
            ) : (
              <>
                {onUpdateMotionPath && (
                  <MotionPathSection
                    layer={layer}
                    currentTime={currentTime}
                    projectDuration={duration}
                    editingMotionPath={editingMotionPath}
                    onUpdateMotionPath={(patch, commit) =>
                      onUpdateMotionPath(layer.id, patch, commit)
                    }
                    onToggleProgressKeyframe={() => onToggleMotionPathProgressKf?.(layer.id)}
                    onSetProgressValue={(v, commit) =>
                      onSetMotionPathProgress?.(layer.id, v, commit)
                    }
                    onToggleEditOnStage={() => onToggleEditMotionPath?.()}
                  />
                )}
                {onApplyAction && (
                  <section className="pt-3 border-t border-[#23314C]">
                    <ActionsSection
                      layer={layer}
                      currentTime={currentTime}
                      onApplyAction={(opts) => onApplyAction(layer.id, opts)}
                      onReverseKeyframes={() => onReverseLayerKeyframes?.(layer.id)}
                      onCenterLayer={() => onCenterLayer?.(layer.id)}
                      onClearLayerKeyframes={() => onClearLayerKeyframes?.(layer.id)}
                    />
                  </section>
                )}
              </>
            )}
          </section>
        ) : tab === 'blending' ? (
          <section data-testid="prop-section-blending" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Blending &amp; Compositing</h2>
              <span className="text-[10px] font-mono text-[#23E2B8] truncate max-w-[120px]">
                {layer.name}
              </span>
            </div>
            {layer.type === 'audio' ? (
              <div className="p-3 rounded-xl bg-[#090D16] border border-[#23314C] text-[11px] text-[#93A3BD]">
                Blending modes apply to visual layers only.
              </div>
            ) : (
              <>
                <SliderRow
                  label={PROPERTY_LABELS.opacity}
                  value={evaluatedLayer.transform.opacity}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  defaultValue={100}
                  disabled={layer.locked}
                  hasKeyframes={Boolean(layer.keyframes.opacity?.length)}
                  onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.opacity, currentTime))}
                  onChange={(v) => onSetLayerPropValue(layer.id, 'opacity', v)}
                  onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'opacity')}
                />

                <div className="space-y-1.5 pt-2 border-t border-[#23314C]">
                  <span className="text-[11px] text-[#93A3BD] block">Blend Mode</span>
                  <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#090D16] border border-[#23314C]">
                    {(
                      [
                        { id: 'normal', label: 'Normal' },
                        { id: 'screen', label: 'Screen' },
                        { id: 'multiply', label: 'Multiply' },
                        { id: 'additive', label: 'Add' },
                      ] as const
                    ).map((bm) => {
                      const active = (layer.blendMode ?? 'normal') === bm.id;
                      return (
                        <button
                          key={bm.id}
                          type="button"
                          data-testid={`blend-mode-${bm.id}`}
                          aria-pressed={active}
                          onClick={() => onSetBlendMode?.(layer.id, bm.id)}
                          className={`h-7 rounded-md text-[10px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#23E2B8] text-[#090D16]'
                              : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                          }`}
                        >
                          {bm.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#090D16] border border-[#23314C]">
                  <span className="text-xs text-[#CBD5E1]">Drop Shadow</span>
                  <input
                    type="checkbox"
                    aria-label="Layer drop shadow"
                    checked={Boolean(layer.content.shadow)}
                    onChange={(e) =>
                      onUpdateLayerContent(layer.id, { shadow: e.target.checked }, true)
                    }
                    className="accent-[#23E2B8] w-4 h-4 cursor-pointer"
                  />
                </div>
              </>
            )}
          </section>
        ) : tab === 'advanced' ? (
          <section data-testid="prop-section-advanced" className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Advanced Layer Inspector</h2>
              <span className="text-[10px] font-mono text-[#23E2B8] capitalize">{layer.type}</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[#93A3BD]">Layer ID</span>
                <span className="font-mono text-[#EEF2F7] text-[10px]">{layer.id}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#93A3BD]">Stacking Order</span>
                <span className="font-mono text-[#23E2B8] text-[10px]">
                  {Math.max(1, allLayers.findIndex((l) => l.id === layer.id) + 1)} /{' '}
                  {Math.max(1, allLayers.length)} (top = front)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#182338]">
                {onToggleVisibility && (
                  <button
                    type="button"
                    data-testid="adv-toggle-visible-btn"
                    onClick={() => onToggleVisibility(layer.id)}
                    className="flex-1 h-7 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#CBD5E1] inline-flex items-center justify-center gap-1"
                  >
                    {layer.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3 text-[#F59E22]" />}
                    <span>{layer.visible ? 'Visible' : 'Hidden'}</span>
                  </button>
                )}
                {onToggleLock && (
                  <button
                    type="button"
                    data-testid="adv-toggle-lock-btn"
                    onClick={() => onToggleLock(layer.id)}
                    className="flex-1 h-7 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#CBD5E1] inline-flex items-center justify-center gap-1"
                  >
                    {layer.locked ? <Lock className="w-3 h-3 text-[#F59E22]" /> : <Unlock className="w-3 h-3" />}
                    <span>{layer.locked ? 'Locked' : 'Unlocked'}</span>
                  </button>
                )}
              </div>
              {(onReorderLayer || onMoveLayerOrder) && allLayers.length > 1 && (
                <div className="grid grid-cols-4 gap-1 pt-1 border-t border-[#182338]">
                  <button
                    type="button"
                    data-testid="adv-move-top-btn"
                    onClick={() => onReorderLayer?.(layer.id, 0)}
                    className="h-6 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#CBD5E1] hover:text-[#23E2B8]"
                  >
                    To Front
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayerOrder?.(layer.id, 'up')}
                    className="h-6 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#CBD5E1] hover:text-[#23E2B8]"
                  >
                    Forward
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoveLayerOrder?.(layer.id, 'down')}
                    className="h-6 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#CBD5E1] hover:text-[#23E2B8]"
                  >
                    Backward
                  </button>
                  <button
                    type="button"
                    data-testid="adv-move-bottom-btn"
                    onClick={() => onReorderLayer?.(layer.id, allLayers.length)}
                    className="h-6 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#CBD5E1] hover:text-[#23E2B8]"
                  >
                    To Back
                  </button>
                </div>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-1.5 text-[10px]">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                Layer Pipeline Diagnostics
              </span>
              <div className="flex justify-between text-[#CBD5E1]">
                <span>Transform Keyframes</span>
                <span className="font-mono text-[#F59E22]">
                  {Object.values(layer.keyframes).reduce((s, t) => s + (t?.length ?? 0), 0)}
                </span>
              </div>
              <div className="flex justify-between text-[#CBD5E1]">
                <span>Mask</span>
                <span className="font-mono text-[#23E2B8]">
                  {layer.mask?.enabled ? `${layer.mask.type}` : 'Off'}
                </span>
              </div>
              <div className="flex justify-between text-[#CBD5E1]">
                <span>In Transition</span>
                <span className="font-mono text-[#23E2B8]">
                  {layer.transition?.inType && layer.transition.inType !== 'none'
                    ? getTransitionPresetMeta(layer.transition.inType).label
                    : 'None'}
                </span>
              </div>
              <div className="flex justify-between text-[#CBD5E1]">
                <span>Out Transition</span>
                <span className="font-mono text-[#F59E22]">
                  {layer.transition?.outType && layer.transition.outType !== 'none'
                    ? getTransitionPresetMeta(layer.transition.outType).label
                    : 'None'}
                </span>
              </div>
              <div className="flex justify-between text-[#CBD5E1]">
                <span>Blend Mode</span>
                <span className="font-mono uppercase">{layer.blendMode ?? 'normal'}</span>
              </div>
            </div>
          </section>
        ) : (
          <div data-testid="prop-section-transform" className="space-y-4">
            {/* Layer Name & Visibility Range */}
            <section className="space-y-2.5 pb-3 border-b border-[#23314C]">
              <label className="block space-y-1">
                <span className="text-[11px] text-[#93A3BD]">Layer Name</span>
                <input
                  type="text"
                  aria-label="Layer name"
                  value={layer.name}
                  disabled={layer.locked}
                  onChange={(e) => onUpdateLayerMeta(layer.id, { name: e.target.value })}
                  className="w-full h-8 px-2.5 rounded-md bg-[#090D16] border border-[#23314C] text-xs font-medium text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8] disabled:opacity-50"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#93A3BD]">In (s)</span>
                  <input
                    type="number"
                    data-testid="prop-clip-in"
                    aria-label="Clip in point in seconds"
                    min={0}
                    max={Math.max(0, layer.outPoint - 0.1)}
                    step={0.1}
                    value={Number(layer.inPoint.toFixed(2))}
                    disabled={layer.locked}
                    onChange={(e) =>
                      onUpdateLayerMeta(layer.id, {
                        inPoint: Math.max(
                          0,
                          Math.min(layer.outPoint - 0.1, Number(e.target.value) || 0),
                        ),
                      })
                    }
                    className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#93A3BD]">Out (s)</span>
                  <input
                    type="number"
                    data-testid="prop-clip-out"
                    aria-label="Clip out point in seconds"
                    min={layer.inPoint + 0.1}
                    max={MAX_COMPOSITION_DURATION}
                    step={0.1}
                    value={Number(layer.outPoint.toFixed(2))}
                    disabled={layer.locked}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const maxOut =
                        layer.type === 'video' && layer.content.endBehavior === 'trim'
                          ? layer.inPoint + getMaxVideoTrimDuration(layer.content)
                          : MAX_COMPOSITION_DURATION;
                      onUpdateLayerMeta(layer.id, {
                        outPoint: Math.min(maxOut, Math.max(layer.inPoint + 0.1, raw)),
                      });
                    }}
                    className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between text-[11px] px-2 py-1 rounded-md bg-[#090D16] border border-[#23314C]">
                <span className="text-[#93A3BD]">Clip Duration</span>
                <span
                  data-testid="prop-clip-duration"
                  className="font-mono tabular-nums text-[#23E2B8] font-medium"
                >
                  {(layer.outPoint - layer.inPoint).toFixed(2)}s ·{' '}
                  {formatTimecode(layer.outPoint - layer.inPoint, fps)}
                </span>
              </div>
              {layer.outPoint > duration + 0.01 && (
                <p className="text-[10px] text-[#F59E22]">
                  Extends past composition end ({duration.toFixed(1)}s).
                </p>
              )}
            </section>

            {/* 2.5D Transform Controls (visual layers — cleanly separated from Blending/Animation/Effects/Masks) */}
            {layer.type !== 'audio' && (
            <section className="space-y-3 pb-3 border-b border-[#23314C]">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Transform &amp; Depth</h2>
              <SliderRow
                label={PROPERTY_LABELS.x}
                value={evaluatedLayer.transform.x}
                min={-10}
                max={10}
                step={0.05}
                unit=""
                defaultValue={0}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.x?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.x, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'x', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'x')}
              />
              <SliderRow
                label={PROPERTY_LABELS.y}
                value={evaluatedLayer.transform.y}
                min={-8}
                max={8}
                step={0.05}
                unit=""
                defaultValue={0}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.y?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.y, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'y', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'y')}
              />
              <SliderRow
                label={PROPERTY_LABELS.z}
                value={evaluatedLayer.transform.z}
                min={-8}
                max={5}
                step={0.05}
                unit=""
                defaultValue={0}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.z?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.z, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'z', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'z')}
              />
              <SliderRow
                label={PROPERTY_LABELS.scale}
                value={evaluatedLayer.transform.scale}
                min={1}
                max={500}
                step={1}
                unit="%"
                defaultValue={100}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.scale?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.scale, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'scale', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'scale')}
              />
              {/* Quick Scale Presets for Oversized Media */}
              <div className="flex items-center gap-1 pt-0.5" data-testid="scale-quick-presets">
                <span className="text-[10px] text-[#64748B] mr-0.5">Quick:</span>
                {[25, 50, 75, 100].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    data-testid={`scale-preset-${preset}`}
                    disabled={layer.locked}
                    onClick={() => onSetLayerPropValue(layer.id, 'scale', preset)}
                    className={`h-5 px-1.5 rounded text-[10px] font-mono transition-colors ${
                      Math.round(evaluatedLayer.transform.scale) === preset
                        ? 'bg-[#23E2B8]/20 border border-[#23E2B8]/40 text-[#23E2B8]'
                        : 'bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                    }`}
                  >
                    {preset}%
                  </button>
                ))}
                {onFitToCanvas && (
                  <button
                    type="button"
                    data-testid="scale-fit-canvas"
                    disabled={layer.locked}
                    onClick={() => onFitToCanvas()}
                    title="Fit media to canvas dimensions"
                    className="h-5 px-1.5 ml-auto rounded text-[10px] font-medium bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[#23E2B8] hover:text-[#23E2B8]/80 transition-colors"
                  >
                    Fit
                  </button>
                )}
              </div>
              <SliderRow
                label={PROPERTY_LABELS.rotation}
                value={evaluatedLayer.transform.rotation}
                min={-180}
                max={180}
                step={1}
                unit="°"
                defaultValue={0}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.rotation?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.rotation, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'rotation', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'rotation')}
              />

              {/* 2.5D Plane Tilt (Rotation X & Rotation Y) */}
              {onUpdateLayerExtra && (
                <div className="pt-2 border-t border-[#1C2740] space-y-2.5" data-testid="prop-25d-tilt-section">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD]">
                      2.5D Plane Tilt
                    </span>
                    <button
                      type="button"
                      disabled={layer.locked}
                      onClick={() => onUpdateLayerExtra(layer.id, { rotationX: 0, rotationY: 0 }, true)}
                      className="text-[10px] text-[#23E2B8] hover:underline disabled:opacity-40"
                    >
                      Reset Tilt
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#CBD5E1]">Tilt X (Pitch)</span>
                      <span className="font-mono text-[#EEF2F7]">{Math.round(layer.rotationX ?? 0)}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label="2.5D Tilt X"
                      data-testid="prop-rotation-x-slider"
                      min={-65}
                      max={65}
                      step={1}
                      disabled={layer.locked}
                      value={layer.rotationX ?? 0}
                      onChange={(e) =>
                        onUpdateLayerExtra(layer.id, { rotationX: Number(e.target.value) }, false)
                      }
                      onPointerUp={(e) =>
                        onUpdateLayerExtra(
                          layer.id,
                          { rotationX: Number((e.target as HTMLInputElement).value) },
                          true,
                        )
                      }
                      className="w-full"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#CBD5E1]">Tilt Y (Yaw)</span>
                      <span className="font-mono text-[#EEF2F7]">{Math.round(layer.rotationY ?? 0)}°</span>
                    </div>
                    <input
                      type="range"
                      aria-label="2.5D Tilt Y"
                      data-testid="prop-rotation-y-slider"
                      min={-65}
                      max={65}
                      step={1}
                      disabled={layer.locked}
                      value={layer.rotationY ?? 0}
                      onChange={(e) =>
                        onUpdateLayerExtra(layer.id, { rotationY: Number(e.target.value) }, false)
                      }
                      onPointerUp={(e) =>
                        onUpdateLayerExtra(
                          layer.id,
                          { rotationY: Number((e.target as HTMLInputElement).value) },
                          true,
                        )
                      }
                      className="w-full"
                    />
                  </div>
                </div>
              )}

              {/* Parent-Child Layer Hierarchy */}
              {onUpdateLayerExtra && (
                <div className="pt-2 border-t border-[#1C2740] space-y-1.5" data-testid="prop-hierarchy-section">
                  <label className="block space-y-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                      Parent Layer (Follow Transform)
                    </span>
                    <select
                      data-testid="prop-parent-select"
                      aria-label="Parent layer"
                      disabled={layer.locked}
                      value={layer.parentId ?? ''}
                      onChange={(e) =>
                        onUpdateLayerExtra(
                          layer.id,
                          { parentId: e.target.value ? e.target.value : null },
                          true,
                        )
                      }
                      className="w-full h-7 px-2 rounded bg-[#090D16] border border-[#23314C] text-[11px] text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                    >
                      <option value="">None (World Space)</option>
                      {allLayers
                        .filter((cand) => {
                          if (cand.id === layer.id || cand.type === 'audio') return false;
                          // Prevent parent cycle
                          let cur: Layer | undefined = cand;
                          const seen = new Set<string>([layer.id]);
                          while (cur?.parentId) {
                            if (seen.has(cur.parentId)) return false;
                            seen.add(cur.parentId);
                            cur = allLayers.find((x) => x.id === cur?.parentId);
                          }
                          return true;
                        })
                        .map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
              )}

              {/* 2.5D Depth Map Relief (True Shader Height Displacement on Flat Media) */}
              {onUpdateLayerExtra && (
                <div className="pt-2 border-t border-[#1C2740] space-y-2" data-testid="prop-depth25d-section">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD]">
                      2.5D Depth Relief
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#EEF2F7] cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid="prop-depth25d-toggle"
                        disabled={layer.locked}
                        checked={Boolean(layer.depth25D?.enabled)}
                        onChange={(e) => {
                          const prevDepth: LayerDepth25DConfig = layer.depth25D ?? {
                            enabled: false,
                            mode: 'depthMap',
                            depthIntensity: 65,
                            nearPlane: -4,
                            farPlane: 4,
                            displacementBias: 0,
                          };
                          onUpdateLayerExtra(
                            layer.id,
                            { depth25D: { ...prevDepth, enabled: e.target.checked } },
                            true,
                          );
                        }}
                        className="accent-[#23E2B8]"
                      />
                      <span>Enable</span>
                    </label>
                  </div>

                  {layer.depth25D?.enabled && (
                    <div className="space-y-2 p-2 rounded-lg bg-[#090D16] border border-[#23314C]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#CBD5E1]">Relief Strength</span>
                          <span className="font-mono text-[#23E2B8]">
                            {Math.round(layer.depth25D.depthIntensity)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label="2.5D depth relief strength"
                          data-testid="prop-depth25d-intensity"
                          min={0}
                          max={200}
                          step={5}
                          disabled={layer.locked}
                          value={layer.depth25D.depthIntensity}
                          onChange={(e) =>
                            onUpdateLayerExtra(
                              layer.id,
                              {
                                depth25D: {
                                  ...layer.depth25D!,
                                  depthIntensity: Number(e.target.value),
                                },
                              },
                              false,
                            )
                          }
                          onPointerUp={(e) =>
                            onUpdateLayerExtra(
                              layer.id,
                              {
                                depth25D: {
                                  ...layer.depth25D!,
                                  depthIntensity: Number((e.target as HTMLInputElement).value),
                                },
                              },
                              true,
                            )
                          }
                          className="w-full"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[#CBD5E1]">Height Bias</span>
                          <span className="font-mono text-[#EEF2F7]">
                            {layer.depth25D.displacementBias.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          aria-label="2.5D displacement bias"
                          min={-0.6}
                          max={0.6}
                          step={0.05}
                          disabled={layer.locked}
                          value={layer.depth25D.displacementBias}
                          onChange={(e) =>
                            onUpdateLayerExtra(
                              layer.id,
                              {
                                depth25D: {
                                  ...layer.depth25D!,
                                  displacementBias: Number(e.target.value),
                                },
                              },
                              false,
                            )
                          }
                          onPointerUp={(e) =>
                            onUpdateLayerExtra(
                              layer.id,
                              {
                                depth25D: {
                                  ...layer.depth25D!,
                                  displacementBias: Number((e.target as HTMLInputElement).value),
                                },
                              },
                              true,
                            )
                          }
                          className="w-full"
                        />
                      </div>

                      {layer.type === 'image' && (
                        <button
                          type="button"
                          data-testid="generate-depth-map-btn"
                          disabled={generatingDepth || layer.locked}
                          onClick={async () => {
                            setGeneratingDepth(true);
                            try {
                              const depthMapSrc = await buildDepthMapDataUrl(layer.content.src, {
                                bias: layer.depth25D?.displacementBias ?? 0,
                              });
                              if (depthMapSrc) {
                                onUpdateLayerExtra(
                                  layer.id,
                                  {
                                    depth25D: {
                                      ...layer.depth25D!,
                                      enabled: true,
                                      mode: 'depthMap',
                                      depthMapSrc,
                                    },
                                  },
                                  true,
                                );
                              }
                            } finally {
                              setGeneratingDepth(false);
                            }
                          }}
                          className="w-full h-7 rounded bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/40 text-[10px] font-semibold text-[#23E2B8] disabled:opacity-50"
                        >
                          {generatingDepth
                            ? 'Computing 2.5D Relief Map...'
                            : layer.depth25D.depthMapSrc
                              ? 'Regenerate 2.5D Relief Map'
                              : 'Generate 2.5D Relief Map'}
                        </button>
                      )}
                      <p className="text-[9.5px] text-[#8194B2] leading-snug">
                        Displaces front surface depth on tilted/moving cameras (2.5D relief, not full 360° geometry).
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Surface Materials */}
              {onUpdateLayerExtra && (
                <div className="pt-2 border-t border-[#1C2740] space-y-2" data-testid="prop-materials-section">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#93A3BD] block">
                    Surface Material &amp; Lighting Response
                  </span>
                  {(() => {
                    const mat: LayerMaterialConfig = layer.material ?? {
                      lightingResponse: 100,
                      roughness: 50,
                      specular: 25,
                      shadowCast: true,
                      shadowReceive: true,
                    };
                    return (
                      <div className="space-y-2 p-2 rounded-lg bg-[#090D16] border border-[#23314C]">
                        <div className="space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span className="text-[#CBD5E1]">Light Response</span>
                            <span className="font-mono text-[#EEF2F7]">{Math.round(mat.lightingResponse)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={200}
                            step={5}
                            value={mat.lightingResponse}
                            onChange={(e) =>
                              onUpdateLayerExtra(
                                layer.id,
                                { material: { ...mat, lightingResponse: Number(e.target.value) } },
                                false,
                              )
                            }
                            onPointerUp={(e) =>
                              onUpdateLayerExtra(
                                layer.id,
                                {
                                  material: {
                                    ...mat,
                                    lightingResponse: Number((e.target as HTMLInputElement).value),
                                  },
                                },
                                true,
                              )
                            }
                            className="w-full"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[#CBD5E1]">Roughness</span>
                              <span className="font-mono text-[#EEF2F7]">{Math.round(mat.roughness)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={mat.roughness}
                              onChange={(e) =>
                                onUpdateLayerExtra(
                                  layer.id,
                                  { material: { ...mat, roughness: Number(e.target.value) } },
                                  false,
                                )
                              }
                              onPointerUp={(e) =>
                                onUpdateLayerExtra(
                                  layer.id,
                                  {
                                    material: {
                                      ...mat,
                                      roughness: Number((e.target as HTMLInputElement).value),
                                    },
                                  },
                                  true,
                                )
                              }
                              className="w-full"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-[#CBD5E1]">Specular</span>
                              <span className="font-mono text-[#EEF2F7]">{Math.round(mat.specular)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={mat.specular}
                              onChange={(e) =>
                                onUpdateLayerExtra(
                                  layer.id,
                                  { material: { ...mat, specular: Number(e.target.value) } },
                                  false,
                                )
                              }
                              onPointerUp={(e) =>
                                onUpdateLayerExtra(
                                  layer.id,
                                  {
                                    material: {
                                      ...mat,
                                      specular: Number((e.target as HTMLInputElement).value),
                                    },
                                  },
                                  true,
                                )
                              }
                              className="w-full"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </section>
            )}

            {/* Content-specific controls */}
            {layer.type === 'text' && (
              <TextContentControls
                layer={layer}
                onExpandEditor={onExpandTextEditor}
                onChange={(patch) => onUpdateLayerContent(layer.id, patch)}
              />
            )}
            {layer.type === 'shape' && (
              <ShapeContentControls
                layer={layer}
                shapes={shapes.map((s) => ({ id: s.shape, name: s.name }))}
                isEditingPath={isEditingPath}
                onEditPath={onEditPath}
                onChange={(patch) => onUpdateLayerContent(layer.id, patch)}
              />
            )}
            {layer.type === 'image' && (
              <ImageContentControls
                layer={layer}
                onChange={(patch) => onUpdateLayerContent(layer.id, patch)}
              />
            )}
            {layer.type === 'video' && (
              <VideoContentControls
                layer={layer}
                onChange={(patch, commit) => onUpdateLayerContent(layer.id, patch, commit)}
                onUpdateOutPoint={(outPoint) => onUpdateLayerMeta(layer.id, { outPoint })}
              />
            )}
            {layer.type === 'audio' && (
              <AudioContentControls
                layer={layer}
                onChange={(patch, commit) => onUpdateLayerContent(layer.id, patch, commit)}
              />
            )}
            {layer.type === 'composition' && (
              <CompositionContentControls
                layer={layer}
                onChange={(patch, commit) => onUpdateLayerContent(layer.id, patch, commit)}
              />
            )}
            {layer.type === 'stickman' && (
              <StickmanControls
                layer={layer}
                currentTime={currentTime}
                duration={duration}
                isEditingJoints={editingStickmanJoints}
                onToggleEditJoints={() => onToggleEditStickmanJoints?.()}
                onSeekTo={onSeekTo}
                onChange={(patch, commit) => onUpdateLayerContent(layer.id, patch, commit)}
              />
            )}
          </div>
        )}
      </div>

      {/* Selected Keyframe Easing Docked Bar (outside scroll container so adding keyframes never shifts sliders) */}
      {activeKf && selectedKeyframe && (
        <section
          data-testid="selected-keyframe-inspector"
          className="shrink-0 border-t border-[#F59E22]/40 bg-[#121A2B] px-3 py-2 space-y-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F59E22] min-w-0">
              <Diamond className="w-3 h-3 fill-current shrink-0" />
              <span className="truncate">
                {selectedKeyframe.target === 'camera'
                  ? CAMERA_PROPERTY_LABELS[selectedKeyframe.property as CameraAnimatableProperty]
                  : PROPERTY_LABELS[selectedKeyframe.property as LayerAnimatableProperty]}{' '}
                · {activeKf.time.toFixed(2)}s
              </span>
            </div>
            <button
              type="button"
              onClick={() => onDeleteKeyframe(selectedKeyframe)}
              aria-label="Delete selected keyframe"
              className="p-1 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338] shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <label className="flex items-center gap-2">
            <span className="text-[11px] text-[#93A3BD] shrink-0">Easing</span>
            <select
              aria-label="Keyframe easing"
              value={activeKf.easing}
              onChange={(e) =>
                onUpdateKeyframeEasing(selectedKeyframe, e.target.value as EasingType)
              }
              className="flex-1 min-w-0 h-7 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
            >
              {EASING_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </section>
      )}
    </aside>
  );
};

const TextContentControls: React.FC<{
  layer: TextLayer;
  onExpandEditor?: () => void;
  onChange: (patch: Record<string, unknown>, commit?: boolean) => void;
}> = ({ layer, onExpandEditor, onChange }) => {
  const c = layer.content;
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-[#93A3BD]">Text & Typography</h2>
        {onExpandEditor && (
          <button
            type="button"
            onClick={onExpandEditor}
            className="h-7 px-2 rounded-md bg-[#182338] border border-[#23E2B8]/40 text-[11px] font-medium text-[#23E2B8]"
          >
            Expand Editor
          </button>
        )}
      </div>
      <label className="block space-y-1">
        <span className="text-[11px] text-[#93A3BD]">Copy</span>
        <textarea
          rows={2}
          aria-label="Text layer copy"
          value={c.text}
          disabled={layer.locked}
          onFocus={() => onExpandEditor?.()}
          onChange={(e) => onChange({ text: e.target.value }, true)}
          className="w-full p-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8] resize-none"
        />
      </label>
      <TextStyleSection
        content={c}
        onChange={(patch, commit) => onChange(patch as Record<string, unknown>, commit)}
      />
    </section>
  );
};

const ShapeContentControls: React.FC<{
  layer: ShapeLayer;
  shapes: { id: ShapeKind; name: string }[];
  isEditingPath?: boolean;
  onEditPath?: () => void;
  onChange: (patch: Record<string, unknown>) => void;
}> = ({ layer, shapes, isEditingPath = false, onEditPath, onChange }) => {
  const c = layer.content;
  const isCustomPath = c.shape === 'path';
  const pointCount = c.pathData?.points.length ?? 0;

  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold text-[#93A3BD]">
        {isCustomPath ? 'Vector Path' : 'Shape Style'}
      </h2>

      {isCustomPath ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[#93A3BD] px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C]">
            <span>Custom Bezier Path</span>
            <span className="font-mono tabular-nums text-[#EEF2F7]">
              {pointCount} pt{pointCount === 1 ? '' : 's'}
            </span>
          </div>
          {onEditPath && (
            <button
              type="button"
              onClick={onEditPath}
              className={`w-full h-8 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 border transition-colors ${
                isEditingPath
                  ? 'bg-[#F59E22] text-[#090D16] border-[#F59E22]'
                  : 'bg-[#182338] hover:bg-[#223250] text-[#F59E22] border-[#23314C]'
              }`}
            >
              <Spline className="w-3.5 h-3.5" />
              <span>{isEditingPath ? 'Done Editing Path' : 'Edit Path Points'}</span>
            </button>
          )}
        </div>
      ) : (
        <label className="block space-y-1">
          <span className="text-[11px] text-[#93A3BD]">Shape</span>
          <select
            value={c.shape}
            onChange={(e) => onChange({ shape: e.target.value })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
          >
            {shapes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="flex items-center gap-2">
        <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.fill || '#23E2B8'}
            onChange={(e) => onChange({ fill: e.target.value })}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>{c.fill ? 'Fill' : 'No Fill'}</span>
        </label>
        <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.stroke || '#FFFFFF'}
            onChange={(e) => onChange({ stroke: e.target.value, strokeWidth: Math.max(2, c.strokeWidth) })}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>Stroke</span>
        </label>
      </div>

      {isCustomPath && c.fill && (
        <button
          type="button"
          onClick={() => onChange({ fill: '', stroke: c.stroke || '#FFFFFF', strokeWidth: Math.max(3, c.strokeWidth) })}
          className="h-7 px-2.5 rounded-md bg-[#121A2B] border border-[#23314C] text-[11px] text-[#93A3BD] hover:text-[#EEF2F7]"
        >
          Clear Fill (Stroke Only)
        </button>
      )}

      {!isCustomPath && (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 block">
            <span className="text-[11px] text-[#93A3BD]">Width</span>
            <input
              type="number"
              min={0.5}
              max={16}
              step={0.1}
              value={c.width}
              onChange={(e) => onChange({ width: Math.max(0.5, Number(e.target.value) || 2) })}
              className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
            />
          </label>
          <label className="space-y-1 block">
            <span className="text-[11px] text-[#93A3BD]">Height</span>
            <input
              type="number"
              min={0.5}
              max={16}
              step={0.1}
              value={c.height}
              onChange={(e) => onChange({ height: Math.max(0.5, Number(e.target.value) || 2) })}
              className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 items-end">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Stroke px</span>
          <input
            type="number"
            min={0}
            max={24}
            step={1}
            value={c.strokeWidth}
            onChange={(e) => onChange({ strokeWidth: Math.max(0, Number(e.target.value) || 0) })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="flex items-center gap-2 text-xs text-[#CBD5E1] h-8 cursor-pointer">
          <input
            type="checkbox"
            checked={c.shadow}
            onChange={(e) => onChange({ shadow: e.target.checked })}
            className="accent-[#23E2B8]"
          />
          <span>Shadow</span>
        </label>
      </div>
    </section>
  );
};

const ImageContentControls: React.FC<{
  layer: ImageLayer;
  onChange: (patch: Record<string, unknown>) => void;
}> = ({ layer, onChange }) => {
  const c = layer.content;
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-semibold text-[#93A3BD]">Image Frame</h2>
      {c.originalSrc && c.originalSrc !== c.src && (
        <div className="rounded-lg border border-[#F59E22]/35 bg-[#F59E22]/10 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#FDE68A]">Photo Pose Modified</span>
            <span className="text-[9px] font-mono uppercase text-[#F59E22]">2D Warp</span>
          </div>
          <button
            type="button"
            data-testid="image-reset-original-pose-btn"
            onClick={() => onChange({ src: c.originalSrc, poseWarp: undefined })}
            className="w-full h-7 rounded-md border border-[#F59E22]/50 bg-[#0B101C] hover:bg-[#182338] text-[#FDE68A] text-[11px] font-semibold transition-colors"
          >
            Reset to Original Photo
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
        {(['contain', 'cover'] as const).map((fit) => (
          <button
            key={fit}
            type="button"
            onClick={() => onChange({ fit })}
            className={`h-7 rounded text-[11px] font-medium capitalize ${
              c.fit === fit
                ? 'bg-[#182338] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {fit}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Radius</span>
          <input
            type="number"
            min={0}
            max={64}
            value={c.borderRadius}
            onChange={(e) => onChange({ borderRadius: Math.max(0, Number(e.target.value) || 0) })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Border</span>
          <input
            type="number"
            min={0}
            max={24}
            value={c.borderWidth}
            onChange={(e) => onChange({ borderWidth: Math.max(0, Number(e.target.value) || 0) })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.borderColor}
            onChange={(e) => onChange({ borderColor: e.target.value })}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>Frame</span>
        </label>
        <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={c.shadow}
            onChange={(e) => onChange({ shadow: e.target.checked })}
            className="accent-[#23E2B8]"
          />
          <span>Shadow</span>
        </label>
      </div>
    </section>
  );
};

const SPEED_PRESETS = [0.5, 1, 1.5, 2];

const END_BEHAVIOR_OPTIONS: { id: VideoEndBehavior; label: string }[] = [
  { id: 'trim', label: 'Trim' },
  { id: 'loop', label: 'Loop Video' },
  { id: 'freeze', label: 'Freeze Frame' },
];

const VideoContentControls: React.FC<{
  layer: VideoLayer;
  onChange: (patch: Record<string, unknown>, commit?: boolean) => void;
  onUpdateOutPoint: (outPoint: number) => void;
}> = ({ layer, onChange, onUpdateOutPoint }) => {
  const c = layer.content;
  const maxTrimDur = getMaxVideoTrimDuration(c);

  const handleSpeedChange = (nextSpeed: number, commit = false) => {
    const safeSpeed = Math.max(0.25, Math.min(4, Number(nextSpeed.toFixed(2))));
    onChange({ playbackRate: safeSpeed }, commit);
    if (c.endBehavior === 'trim') {
      const nextLen = (c.trimEnd - c.trimStart) / safeSpeed;
      onUpdateOutPoint(Number((layer.inPoint + Math.max(0.1, nextLen)).toFixed(3)));
    }
  };

  return (
    <section className="space-y-3.5" data-testid="video-properties-section">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold text-[#A78BFA]">Video Playback</h2>
        <span className="font-mono text-[10px] tabular-nums text-[#93A3BD]">
          Source {c.sourceDuration.toFixed(2)}s
        </span>
      </div>

      {/* Trim Start / End within original source duration */}
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Trim Start (s)</span>
          <input
            type="number"
            data-testid="video-trim-start"
            min={0}
            max={Math.max(0, c.trimEnd - 0.1)}
            step={0.1}
            value={Number(c.trimStart.toFixed(2))}
            onChange={(e) => {
              const nextStart = Math.max(
                0,
                Math.min(c.trimEnd - 0.1, Number(e.target.value) || 0),
              );
              onChange({ trimStart: Number(nextStart.toFixed(3)) }, true);
            }}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Trim End (s)</span>
          <input
            type="number"
            data-testid="video-trim-end"
            min={Math.min(c.sourceDuration, c.trimStart + 0.1)}
            max={c.sourceDuration}
            step={0.1}
            value={Number(c.trimEnd.toFixed(2))}
            onChange={(e) => {
              const nextEnd = Math.max(
                c.trimStart + 0.1,
                Math.min(c.sourceDuration, Number(e.target.value) || c.sourceDuration),
              );
              onChange({ trimEnd: Number(nextEnd.toFixed(3)) }, true);
            }}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
      </div>

      {/* End Behavior when clip exceeds source duration */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-[#93A3BD] block">When Clip Exceeds Source</span>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
          {END_BEHAVIOR_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`video-end-${opt.id}`}
              aria-pressed={c.endBehavior === opt.id}
              onClick={() => onChange({ endBehavior: opt.id }, true)}
              className={`h-7 px-1 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                c.endBehavior === opt.id
                  ? 'bg-[#312456] text-[#EDE9FE] border border-[#A78BFA]/70'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] border border-transparent'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-[#8194B2] leading-snug">
          {c.endBehavior === 'trim'
            ? `Trimmed span plays for ${maxTrimDur.toFixed(2)}s at ${c.playbackRate.toFixed(2)}×.`
            : c.endBehavior === 'loop'
              ? 'Repeats the trimmed range continuously for any clip duration.'
              : 'Holds the last trimmed frame cleanly when the clip extends longer.'}
        </p>
      </div>

      {/* Playback Speed */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#CBD5E1] font-medium">Playback Speed</span>
          <span
            data-testid="video-speed-readout"
            className="font-mono text-[11px] tabular-nums text-[#23E2B8]"
          >
            {c.playbackRate.toFixed(2)}×
          </span>
        </div>
        <input
          type="range"
          aria-label="Video playback speed"
          data-testid="video-speed-slider"
          min={0.25}
          max={4}
          step={0.05}
          value={c.playbackRate}
          onChange={(e) => handleSpeedChange(Number(e.target.value), false)}
          onPointerUp={(e) => handleSpeedChange(Number((e.target as HTMLInputElement).value), true)}
          className="w-full"
        />
        <div className="grid grid-cols-4 gap-1">
          {SPEED_PRESETS.map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => handleSpeedChange(spd, true)}
              className={`h-6 rounded text-[10px] font-mono border transition-colors ${
                Math.abs(c.playbackRate - spd) < 0.02
                  ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                  : 'bg-[#090D16] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {spd}×
            </button>
          ))}
        </div>
      </div>

      {/* Video Frame Styling */}
      <div className="pt-2 border-t border-[#23314C] space-y-2.5">
        <h3 className="text-[11px] font-semibold text-[#93A3BD]">Frame Style</h3>
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
          {(['contain', 'cover'] as const).map((fit) => (
            <button
              key={fit}
              type="button"
              onClick={() => onChange({ fit }, true)}
              className={`h-7 rounded text-[11px] font-medium capitalize ${
                c.fit === fit
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {fit}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={c.muted}
              onChange={(e) => onChange({ muted: e.target.checked }, true)}
              className="accent-[#A78BFA]"
            />
            <span>Muted</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={c.shadow}
              onChange={(e) => onChange({ shadow: e.target.checked }, true)}
              className="accent-[#23E2B8]"
            />
            <span>Shadow</span>
          </label>
        </div>
      </div>
    </section>
  );
};

const AudioContentControls: React.FC<{
  layer: AudioLayer;
  onChange: (patch: Record<string, unknown>, commit?: boolean) => void;
}> = ({ layer, onChange }) => {
  const c = layer.content;
  return (
    <section className="space-y-3.5" data-testid="audio-properties-section">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold text-[#34D399]">Audio Track</h2>
        <span className="font-mono text-[10px] tabular-nums text-[#93A3BD]">
          Source {c.sourceDuration.toFixed(2)}s
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#CBD5E1] font-medium">Volume</span>
          <span className="font-mono text-[11px] tabular-nums text-[#34D399]">
            {c.muted ? 'Muted' : `${Math.round(c.volume)}%`}
          </span>
        </div>
        <input
          type="range"
          aria-label="Audio volume"
          min={0}
          max={100}
          step={1}
          value={c.volume}
          onChange={(e) => onChange({ volume: Number(e.target.value) }, false)}
          onPointerUp={(e) =>
            onChange({ volume: Number((e.target as HTMLInputElement).value) }, true)
          }
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Trim Start (s)</span>
          <input
            type="number"
            min={0}
            max={Math.max(0, c.trimEnd - 0.1)}
            step={0.1}
            value={Number(c.trimStart.toFixed(2))}
            onChange={(e) => {
              const nextStart = Math.max(
                0,
                Math.min(c.trimEnd - 0.1, Number(e.target.value) || 0),
              );
              onChange({ trimStart: Number(nextStart.toFixed(3)) }, true);
            }}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Trim End (s)</span>
          <input
            type="number"
            min={Math.min(c.sourceDuration, c.trimStart + 0.1)}
            max={c.sourceDuration}
            step={0.1}
            value={Number(c.trimEnd.toFixed(2))}
            onChange={(e) => {
              const nextEnd = Math.max(
                c.trimStart + 0.1,
                Math.min(c.sourceDuration, Number(e.target.value) || c.sourceDuration),
              );
              onChange({ trimEnd: Number(nextEnd.toFixed(3)) }, true);
            }}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
      </div>

      <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
        <input
          type="checkbox"
          checked={c.muted}
          onChange={(e) => onChange({ muted: e.target.checked }, true)}
          className="accent-[#34D399]"
        />
        <span>Mute Audio Track</span>
      </label>
    </section>
  );
};

const CompositionContentControls: React.FC<{
  layer: CompositionLayer;
  onChange: (patch: Record<string, unknown>, commit?: boolean) => void;
}> = ({ layer, onChange }) => {
  const c = layer.content;
  return (
    <section className="space-y-3" data-testid="composition-properties-section">
      <h2 className="text-xs font-semibold text-[#38BDF8]">Sub-Composition</h2>
      <label className="block space-y-1">
        <span className="text-[11px] text-[#93A3BD]">Subtitle / Label</span>
        <input
          type="text"
          value={c.subtitle}
          onChange={(e) => onChange({ subtitle: e.target.value }, false)}
          className="w-full h-8 px-2.5 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#38BDF8]"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Width</span>
          <input
            type="number"
            min={0.8}
            max={16}
            step={0.1}
            value={c.width}
            onChange={(e) => onChange({ width: Math.max(0.8, Number(e.target.value) || 4) }, true)}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Height</span>
          <input
            type="number"
            min={0.8}
            max={16}
            step={0.1}
            value={c.height}
            onChange={(e) => onChange({ height: Math.max(0.8, Number(e.target.value) || 2.5) }, true)}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.accentColor}
            onChange={(e) => onChange({ accentColor: e.target.value }, true)}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>Accent</span>
        </label>
        <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
          <input
            type="checkbox"
            checked={c.shadow}
            onChange={(e) => onChange({ shadow: e.target.checked }, true)}
            className="accent-[#38BDF8]"
          />
          <span>Shadow</span>
        </label>
      </div>
    </section>
  );
};
