import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Camera,
  Diamond,
  RotateCcw,
  Sliders,
  Spline,
  Trash2,
} from 'lucide-react';
import { evaluateCamera, evaluateLayer, findKeyframeAtTime } from '../engine/animation';
import { EASING_OPTIONS, type BezierTuple } from '../engine/easing';
import {
  MAX_COMPOSITION_DURATION,
  formatTimecode,
  getMaxVideoTrimDuration,
} from '../engine/timelineMath';
import {
  CAMERA_PROPERTY_LABELS,
  PROPERTY_LABELS,
  type AudioLayer,
  type CameraAnimatableProperty,
  type CameraRig,
  type CompositionLayer,
  type EasingType,
  type ImageLayer,
  type Keyframe,
  type Layer,
  type LayerAnimatableProperty,
  type ShapeKind,
  type ShapeLayer,
  type TextLayer,
  type VideoEndBehavior,
  type VideoLayer,
} from '../engine/types';
import { moduleRegistry } from '../modules/registry';

export interface SelectedKeyframeRef {
  target: 'layer' | 'camera';
  layerId?: string;
  property: LayerAnimatableProperty | CameraAnimatableProperty;
  keyframeId: string;
}

interface PropertiesPanelProps {
  layer: Layer | null;
  camera: CameraRig;
  duration: number;
  fps?: number;
  currentTime: number;
  selectedKeyframe: SelectedKeyframeRef | null;
  defaultTab?: 'layer' | 'camera';
  onUpdateLayerMeta: (layerId: string, patch: Partial<Pick<Layer, 'name' | 'inPoint' | 'outPoint'>>) => void;
  onSetLayerPropValue: (layerId: string, prop: LayerAnimatableProperty, value: number) => void;
  onToggleLayerKeyframe: (layerId: string, prop: LayerAnimatableProperty) => void;
  onUpdateLayerContent: (layerId: string, patch: Record<string, unknown>, commit?: boolean) => void;
  onSetCameraPropValue: (prop: CameraAnimatableProperty, value: number) => void;
  onToggleCameraKeyframe: (prop: CameraAnimatableProperty) => void;
  onResetCamera: () => void;
  onUpdateKeyframeEasing: (ref: SelectedKeyframeRef, easing: EasingType, bezier?: BezierTuple) => void;
  onDeleteKeyframe: (ref: SelectedKeyframeRef) => void;
  isEditingPath?: boolean;
  onEditPath?: () => void;
  onExpandTextEditor?: () => void;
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
  const formatted =
    Math.abs(step) < 1 ? value.toFixed(step <= 0.05 ? 2 : 1) : Math.round(value).toString();

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#CBD5E1] font-medium truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7] min-w-[44px] text-right">
            {formatted}
            {unit}
          </span>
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
  onUpdateLayerMeta,
  onSetLayerPropValue,
  onToggleLayerKeyframe,
  onUpdateLayerContent,
  onSetCameraPropValue,
  onToggleCameraKeyframe,
  onResetCamera,
  onUpdateKeyframeEasing,
  onDeleteKeyframe,
  isEditingPath = false,
  onEditPath,
  onExpandTextEditor,
}) => {
  const [tab, setTab] = useState<'layer' | 'camera'>(defaultTab);
  const shapes = moduleRegistry.getByKind('shape');

  const evaluatedLayer = layer ? evaluateLayer(layer, currentTime) : null;
  const evaluatedCam = evaluateCamera(camera, currentTime);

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

  return (
    <aside
      aria-label="Properties inspector"
      data-testid="properties-inspector"
      className="h-full flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
    >
      <div className="px-3 pt-3 pb-2 border-b border-[#23314C] shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
          <button
            type="button"
            onClick={() => setTab('layer')}
            aria-pressed={tab === 'layer'}
            className={`h-8 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'layer'
                ? 'bg-[#182338] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Layer
          </button>
          <button
            type="button"
            onClick={() => setTab('camera')}
            aria-pressed={tab === 'camera'}
            className={`h-8 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'camera'
                ? 'bg-[#182338] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Camera
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {/* Selected Keyframe Easing Editor */}
        {activeKf && selectedKeyframe && (
          <section className="rounded-lg bg-[#121A2B] border border-[#F59E22]/45 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F59E22]">
                <Diamond className="w-3 h-3 fill-current" />
                <span>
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
                className="p-1 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] text-[#93A3BD]">Easing Curve</span>
              <select
                aria-label="Keyframe easing"
                value={activeKf.easing}
                onChange={(e) =>
                  onUpdateKeyframeEasing(selectedKeyframe, e.target.value as EasingType)
                }
                className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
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

        {tab === 'camera' ? (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#93A3BD]">2.5D Camera</h2>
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
              label={CAMERA_PROPERTY_LABELS.fov}
              value={evaluatedCam.fov}
              min={22}
              max={80}
              step={1}
              unit="°"
              defaultValue={45}
              hasKeyframes={Boolean(camera.keyframes.fov?.length)}
              onKeyframeNow={Boolean(findKeyframeAtTime(camera.keyframes.fov, currentTime))}
              onChange={(v) => onSetCameraPropValue('fov', v)}
              onToggleKeyframe={() => onToggleCameraKeyframe('fov')}
            />

            <p className="text-[11px] text-[#93A3BD] leading-relaxed pt-2 border-t border-[#23314C]">
              Click any diamond icon to keyframe camera movement at the current playhead time.
            </p>
          </section>
        ) : !layer || !evaluatedLayer ? (
          <div className="py-10 px-3 text-center space-y-2">
            <p className="text-xs font-medium text-[#EEF2F7]">No layer selected</p>
            <p className="text-[11px] text-[#93A3BD]">
              Select a layer on the preview stage, in Layers, or on the timeline to edit its transform and depth.
            </p>
          </div>
        ) : (
          <>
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

            {/* 2.5D Transform Controls (visual layers) */}
            {layer.type !== 'audio' && (
            <section className="space-y-3 pb-3 border-b border-[#23314C]">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Transform & Depth</h2>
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
                min={10}
                max={250}
                step={1}
                unit="%"
                defaultValue={100}
                disabled={layer.locked}
                hasKeyframes={Boolean(layer.keyframes.scale?.length)}
                onKeyframeNow={Boolean(findKeyframeAtTime(layer.keyframes.scale, currentTime))}
                onChange={(v) => onSetLayerPropValue(layer.id, 'scale', v)}
                onToggleKeyframe={() => onToggleLayerKeyframe(layer.id, 'scale')}
              />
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
          </>
        )}
      </div>
    </aside>
  );
};

const TextContentControls: React.FC<{
  layer: TextLayer;
  onExpandEditor?: () => void;
  onChange: (patch: Record<string, unknown>) => void;
}> = ({ layer, onExpandEditor, onChange }) => {
  const c = layer.content;
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-[#93A3BD]">Text Content</h2>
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
          onChange={(e) => onChange({ text: e.target.value })}
          className="w-full p-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8] resize-none"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Size</span>
          <input
            type="number"
            min={24}
            max={200}
            value={c.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) || 64 })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7]"
          />
        </label>
        <label className="space-y-1 block">
          <span className="text-[11px] text-[#93A3BD]">Weight</span>
          <select
            value={c.fontWeight}
            onChange={(e) => onChange({ fontWeight: e.target.value })}
            className="w-full h-8 px-2 rounded-md bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
          >
            <option value="500">Medium</option>
            <option value="600">SemiBold</option>
            <option value="700">Bold</option>
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.color}
            onChange={(e) => onChange({ color: e.target.value })}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>Text</span>
        </label>
        <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-md bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1]">
          <input
            type="color"
            value={c.backgroundColor || '#09132B'}
            onChange={(e) => onChange({ backgroundColor: e.target.value })}
            className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          />
          <span>Backing</span>
        </label>
        {c.backgroundColor && (
          <button
            type="button"
            onClick={() => onChange({ backgroundColor: '' })}
            className="h-8 px-2 rounded-md bg-[#121A2B] border border-[#23314C] text-[11px] text-[#93A3BD] hover:text-[#EEF2F7]"
          >
            Clear
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-[#23314C] rounded-md">
          {([
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
          ] as const).map(([align, Icon]) => (
            <button
              key={align}
              type="button"
              onClick={() => onChange({ align })}
              aria-label={`Align ${align}`}
              className={`h-7 w-7 rounded inline-flex items-center justify-center ${
                c.align === align
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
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
