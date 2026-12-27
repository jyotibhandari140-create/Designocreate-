import React from 'react';
import { Eye, EyeOff, Layers, RotateCcw, Scissors, Square, Circle } from 'lucide-react';
import {
  DEFAULT_LAYER_MASK,
  MASK_SHAPES,
  TRACK_MATTE_OPTIONS,
} from '../engine/masking';
import type { Layer, LayerMaskConfig, LayerMaskType, TrackMatteType } from '../engine/types';

interface MaskPanelProps {
  layer: Layer | null;
  allLayers?: Layer[];
  onUpdateMask: (layerId: string, patch: Partial<LayerMaskConfig>) => void;
}

export const MaskPanel: React.FC<MaskPanelProps> = ({ layer, allLayers = [], onUpdateMask }) => {
  if (!layer || layer.type === 'audio') {
    return (
      <div data-testid="mask-empty-state" className="p-6 text-center space-y-2">
        <Scissors className="w-8 h-8 text-[#64748B] mx-auto" />
        <p className="text-xs font-medium text-[#EEF2F7]">No visual layer selected</p>
        <p className="text-[11px] text-[#93A3BD] leading-relaxed">
          Select any visual layer to apply analytical shape masks, soft feathering, or track mattes.
        </p>
      </div>
    );
  }

  const mask: LayerMaskConfig = layer.mask ?? DEFAULT_LAYER_MASK;

  const handleUpdate = (patch: Partial<LayerMaskConfig>) => {
    onUpdateMask(layer.id, patch);
  };

  const handleToggleEnabled = () => {
    handleUpdate({ enabled: !mask.enabled });
  };

  const handleReset = () => {
    onUpdateMask(layer.id, { ...DEFAULT_LAYER_MASK });
  };

  const eligibleMatteLayers = allLayers.filter(
    (l) => l.id !== layer.id && l.type !== 'audio'
  );

  return (
    <div data-testid="mask-panel" className="space-y-4">
      {/* Header with Enable Switch & Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scissors className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span className="text-xs font-semibold text-[#EEF2F7]">Mask & Track Matte</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="mask-toggle-enable-btn"
            onClick={handleToggleEnabled}
            className={`h-6 px-2 rounded text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1 border ${
              mask.enabled
                ? 'bg-[#23E2B8]/15 border-[#23E2B8]/40 text-[#23E2B8]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {mask.enabled ? (
              <>
                <Eye className="w-3 h-3" />
                <span>Mask Active</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3 h-3" />
                <span>Disabled</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="mask-reset-btn"
            onClick={handleReset}
            title="Reset mask to default"
            className="h-6 w-6 rounded bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#23E2B8] flex items-center justify-center transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Main Mask Configuration */}
      <div className="space-y-3.5 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        {/* Shape Picker (always clickable so picking a shape auto-enables mask) */}
        <div>
          <label className="text-[11px] font-medium text-[#93A3BD] mb-1.5 block">Mask Shape</label>
          <div className="grid grid-cols-2 gap-1.5">
            {MASK_SHAPES.map((shape) => {
              const active = mask.enabled && mask.type === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  data-testid={`mask-shape-${shape.id}`}
                  onClick={() => handleUpdate({ type: shape.id, enabled: true })}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all text-center border whitespace-nowrap ${
                    active
                      ? 'bg-[#23E2B8]/15 border-[#23E2B8] text-[#23E2B8] shadow-sm shadow-[#23E2B8]/10'
                      : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7] hover:border-[#384869]'
                  }`}
                >
                  {shape.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`space-y-3.5 transition-opacity ${
            mask.enabled ? 'opacity-100' : 'opacity-60 pointer-events-none'
          }`}
        >
        {/* Position X / Y */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Center X</span>
              <span className="font-mono text-[#EEF2F7]">{(mask.x || 0).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-2}
              max={2}
              step={0.05}
              value={mask.x || 0}
              data-testid="mask-x-slider"
              onChange={(e) => handleUpdate({ x: parseFloat(e.target.value) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Center Y</span>
              <span className="font-mono text-[#EEF2F7]">{(mask.y || 0).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-2}
              max={2}
              step={0.05}
              value={mask.y || 0}
              data-testid="mask-y-slider"
              onChange={(e) => handleUpdate({ y: parseFloat(e.target.value) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        {/* Width / Height Scale */}
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Width</span>
              <span className="font-mono text-[#EEF2F7]">{(mask.width || 1).toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={3.0}
              step={0.05}
              value={mask.width || 1}
              data-testid="mask-width-slider"
              onChange={(e) => handleUpdate({ width: parseFloat(e.target.value) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Height</span>
              <span className="font-mono text-[#EEF2F7]">{(mask.height || 1).toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={3.0}
              step={0.05}
              value={mask.height || 1}
              data-testid="mask-height-slider"
              onChange={(e) => handleUpdate({ height: parseFloat(e.target.value) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        {/* Feathering (0-100px) */}
        <div>
          <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
            <span>Edge Feather (Softness)</span>
            <span className="font-mono text-[#EEF2F7]">{Math.round(mask.feather || 0)}px</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={mask.feather || 0}
            data-testid="mask-feather-slider"
            onChange={(e) => handleUpdate({ feather: parseFloat(e.target.value) })}
            className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
          />
        </div>

        {/* Mask Expansion (-50 to +50%) */}
        <div>
          <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
            <span>Expansion</span>
            <span className="font-mono text-[#EEF2F7]">
              {(mask.expansion || 0) > 0 ? `+${mask.expansion}` : mask.expansion || 0}%
            </span>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            value={mask.expansion || 0}
            data-testid="mask-expansion-slider"
            onChange={(e) => handleUpdate({ expansion: parseFloat(e.target.value) })}
            className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
          />
        </div>

        {/* Mask Opacity & Invert */}
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1C263A]">
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Mask Opacity</span>
              <span className="font-mono text-[#EEF2F7]">{mask.opacity ?? 100}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={mask.opacity ?? 100}
              data-testid="mask-opacity-slider"
              onChange={(e) => handleUpdate({ opacity: parseFloat(e.target.value) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
          <div className="flex items-end pb-0.5">
            <label className="flex items-center gap-2 cursor-pointer select-none text-[11px] text-[#EEF2F7]">
              <input
                type="checkbox"
                checked={mask.invert || false}
                data-testid="mask-invert-checkbox"
                onChange={(e) => handleUpdate({ invert: e.target.checked })}
                className="w-4 h-4 rounded border-[#23314C] bg-[#121A2B] text-[#23E2B8] focus:ring-0 focus:ring-offset-0 cursor-pointer"
              />
              <span>Invert Mask</span>
            </label>
          </div>
        </div>
        </div>
      </div>

      {/* ── Track Matte Section ────────────────────────────────────────── */}
      <section className="space-y-2.5 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Track Matte (Luma / Alpha)</span>
        </div>

        <div className="space-y-2">
          <div>
            <label className="text-[10px] font-medium text-[#93A3BD] block mb-1">Matte Mode</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="track-matte-none"
                onClick={() => handleUpdate({ trackMatteType: undefined })}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-medium border text-left transition-colors ${
                  !mask.trackMatteType
                    ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                    : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                No Matte (None)
              </button>
              {TRACK_MATTE_OPTIONS.map((opt) => {
                const active = mask.trackMatteType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`track-matte-${opt.id}`}
                    onClick={() => handleUpdate({ trackMatteType: opt.id })}
                    title={opt.description}
                    className={`py-1.5 px-2 rounded-lg text-[10px] font-medium border text-left transition-colors ${
                      active
                        ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                        : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {mask.trackMatteType && (
            <div>
              <label className="text-[10px] font-medium text-[#93A3BD] block mb-1">
                Source Matte Layer
              </label>
              <select
                value={mask.trackMatteLayerId || ''}
                data-testid="track-matte-layer-select"
                onChange={(e) => handleUpdate({ trackMatteLayerId: e.target.value || undefined })}
                className="w-full h-8 px-2.5 rounded-lg bg-[#121A2B] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value="">Select Matte Layer...</option>
                {eligibleMatteLayers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.type})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
