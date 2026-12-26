import React from 'react';
import { Play, RotateCcw, Sparkles } from 'lucide-react';
import {
  DEFAULT_LAYER_TRANSITION,
  TRANSITION_PRESETS,
  type TransitionPreset,
} from '../engine/transitions';
import type { EasingType, Layer, LayerTransitionConfig, LayerTransitionType } from '../engine/types';
import { EASING_OPTIONS } from '../engine/easing';

interface TransitionsPanelProps {
  layer: Layer | null;
  onUpdateTransition: (layerId: string, patch: Partial<LayerTransitionConfig>) => void;
  onPreviewTransition?: (phase: 'in' | 'out') => void;
}

export const TransitionsPanel: React.FC<TransitionsPanelProps> = ({
  layer,
  onUpdateTransition,
  onPreviewTransition,
}) => {
  if (!layer || layer.type === 'audio') {
    return (
      <div data-testid="transitions-empty-state" className="p-6 text-center space-y-2">
        <Sparkles className="w-8 h-8 text-[#64748B] mx-auto" />
        <p className="text-xs font-medium text-[#EEF2F7]">No visual layer selected</p>
        <p className="text-[11px] text-[#93A3BD] leading-relaxed">
          Select any text, shape, image, video, or composition layer to configure in and out transitions.
        </p>
      </div>
    );
  }

  const trans = layer.transition ?? DEFAULT_LAYER_TRANSITION;

  const handleSetInType = (type: LayerTransitionType) => {
    onUpdateTransition(layer.id, { inType: type });
  };

  const handleSetOutType = (type: LayerTransitionType) => {
    onUpdateTransition(layer.id, { outType: type });
  };

  const handleReset = () => {
    onUpdateTransition(layer.id, { ...DEFAULT_LAYER_TRANSITION });
  };

  return (
    <div data-testid="transitions-panel" className="space-y-4">
      {/* Header & Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Sparkles className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Transitions · {layer.name}</span>
        </div>
        <button
          type="button"
          data-testid="transitions-reset-btn"
          onClick={handleReset}
          aria-label="Reset layer transitions"
          className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#23E2B8] inline-flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* ── Entrance Transition (In) ────────────────────────────────────────── */}
      <section className="space-y-2.5 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#23E2B8]">
            Entrance Transition (In)
          </span>
          {onPreviewTransition && trans.inType !== 'none' && (
            <button
              type="button"
              onClick={() => onPreviewTransition('in')}
              className="text-[10px] text-[#23E2B8] hover:underline inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>Preview In</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1 no-scrollbar">
          {TRANSITION_PRESETS.map((p) => {
            const active = trans.inType === p.id;
            return (
              <button
                key={`in-${p.id}`}
                type="button"
                data-testid={`trans-in-${p.id}`}
                onClick={() => handleSetInType(p.id)}
                title={p.description}
                className={`h-11 px-1.5 rounded-lg border text-left flex flex-col justify-center transition-colors ${
                  active
                    ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                    : 'bg-[#121A2B] border-[#23314C] text-[#CBD5E1] hover:border-[#334155]'
                }`}
              >
                <span className="text-[10px] font-semibold truncate leading-tight">{p.label}</span>
                <span className="text-[8px] text-[#64748B] truncate">{p.category}</span>
              </button>
            );
          })}
        </div>

        {trans.inType !== 'none' && (
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1E2B44]">
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">In Duration</span>
              <div className="flex items-center gap-1">
                <input
                  type="range"
                  min={0.1}
                  max={2.5}
                  step={0.05}
                  value={trans.inDuration}
                  onChange={(e) =>
                    onUpdateTransition(layer.id, { inDuration: Number(e.target.value) })
                  }
                  className="w-full"
                />
                <span className="font-mono text-[10px] tabular-nums text-[#EEF2F7] min-w-[32px] text-right">
                  {trans.inDuration.toFixed(2)}s
                </span>
              </div>
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Easing</span>
              <select
                value={trans.inEasing}
                onChange={(e) =>
                  onUpdateTransition(layer.id, { inEasing: e.target.value as EasingType })
                }
                className="w-full h-7 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#EEF2F7]"
              >
                {EASING_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      {/* ── Exit Transition (Out) ─────────────────────────────────────────── */}
      <section className="space-y-2.5 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F59E22]">
            Exit Transition (Out)
          </span>
          {onPreviewTransition && trans.outType !== 'none' && (
            <button
              type="button"
              onClick={() => onPreviewTransition('out')}
              className="text-[10px] text-[#F59E22] hover:underline inline-flex items-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>Preview Out</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1 no-scrollbar">
          {TRANSITION_PRESETS.map((p) => {
            const active = trans.outType === p.id;
            return (
              <button
                key={`out-${p.id}`}
                type="button"
                data-testid={`trans-out-${p.id}`}
                onClick={() => handleSetOutType(p.id)}
                title={p.description}
                className={`h-11 px-1.5 rounded-lg border text-left flex flex-col justify-center transition-colors ${
                  active
                    ? 'bg-[#182338] border-[#F59E22] text-[#F59E22]'
                    : 'bg-[#121A2B] border-[#23314C] text-[#CBD5E1] hover:border-[#334155]'
                }`}
              >
                <span className="text-[10px] font-semibold truncate leading-tight">{p.label}</span>
                <span className="text-[8px] text-[#64748B] truncate">{p.category}</span>
              </button>
            );
          })}
        </div>

        {trans.outType !== 'none' && (
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1E2B44]">
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Out Duration</span>
              <div className="flex items-center gap-1">
                <input
                  type="range"
                  min={0.1}
                  max={2.5}
                  step={0.05}
                  value={trans.outDuration}
                  onChange={(e) =>
                    onUpdateTransition(layer.id, { outDuration: Number(e.target.value) })
                  }
                  className="w-full"
                />
                <span className="font-mono text-[10px] tabular-nums text-[#EEF2F7] min-w-[32px] text-right">
                  {trans.outDuration.toFixed(2)}s
                </span>
              </div>
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Easing</span>
              <select
                value={trans.outEasing}
                onChange={(e) =>
                  onUpdateTransition(layer.id, { outEasing: e.target.value as EasingType })
                }
                className="w-full h-7 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#EEF2F7]"
              >
                {EASING_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>
    </div>
  );
};
