import React from 'react';
import { Diamond, RotateCcw, Sparkles } from 'lucide-react';
import { EFFECT_PRESETS } from '../engine/actions';
import {
  DEFAULT_LAYER_EFFECTS,
  evaluateLayerEffects,
  findKeyframeAtTime,
  roundTo,
} from '../engine/animation';
import type {
  EffectAnimatableProperty,
  Layer,
  LayerEffects,
} from '../engine/types';

interface EffectsSectionProps {
  layer: Layer;
  currentTime: number;
  onSetEffectValue: (prop: EffectAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleEffectKeyframe: (prop: EffectAnimatableProperty) => void;
  onUpdateEffects: (patch: Partial<LayerEffects>, commit?: boolean) => void;
  onSetBlendMode: (blendMode: NonNullable<Layer['blendMode']>) => void;
}

const BLEND_MODES: { id: NonNullable<Layer['blendMode']>; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'screen', label: 'Screen' },
  { id: 'multiply', label: 'Multiply' },
  { id: 'additive', label: 'Add' },
];

interface EffectSliderDef {
  prop: EffectAnimatableProperty;
  label: string;
  min: number;
  max: number;
  step: number;
  suffix: string;
}

const EFFECT_SLIDERS: EffectSliderDef[] = [
  { prop: 'blur', label: 'Blur', min: 0, max: 24, step: 0.5, suffix: 'px' },
  { prop: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, suffix: '%' },
  { prop: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, suffix: '%' },
  { prop: 'saturate', label: 'Saturation', min: 0, max: 250, step: 1, suffix: '%' },
  { prop: 'hueRotate', label: 'Hue Shift', min: -180, max: 180, step: 1, suffix: '°' },
  { prop: 'glow', label: 'Glow Halo', min: 0, max: 100, step: 1, suffix: '%' },
  { prop: 'vignette', label: 'Vignette', min: 0, max: 100, step: 1, suffix: '%' },
  { prop: 'grayscale', label: 'Grayscale', min: 0, max: 100, step: 1, suffix: '%' },
  { prop: 'sepia', label: 'Sepia', min: 0, max: 100, step: 1, suffix: '%' },
  { prop: 'invert', label: 'Invert', min: 0, max: 100, step: 1, suffix: '%' },
];

export const EffectsSection: React.FC<EffectsSectionProps> = ({
  layer,
  currentTime,
  onSetEffectValue,
  onToggleEffectKeyframe,
  onUpdateEffects,
  onSetBlendMode,
}) => {
  const evaluated = evaluateLayerEffects(layer, currentTime);
  const currentBlend = layer.blendMode ?? 'normal';

  return (
    <div className="space-y-4" data-testid="effects-section">
      {/* Header & Quick Reset */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93A3BD]">
          <Sparkles className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Visual Effects</span>
        </div>
        <button
          type="button"
          data-testid="effects-reset-btn"
          onClick={() => onUpdateEffects({ ...DEFAULT_LAYER_EFFECTS }, true)}
          className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] font-medium text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Look Presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-[#93A3BD]">Presets</span>
        <div className="grid grid-cols-4 gap-1.5">
          {EFFECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`effect-preset-${preset.id}`}
              onClick={() =>
                onUpdateEffects({ ...DEFAULT_LAYER_EFFECTS, ...preset.effects }, true)
              }
              className="h-7 px-1.5 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/70 hover:text-[#23E2B8] text-[10px] font-medium text-[#D6E0F0] transition-colors truncate"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Blend Mode */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-[#93A3BD]">Blend Mode</span>
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#101829] border border-[#23314C]">
          {BLEND_MODES.map((bm) => (
            <button
              key={bm.id}
              type="button"
              data-testid={`blend-mode-${bm.id}`}
              aria-pressed={currentBlend === bm.id}
              onClick={() => onSetBlendMode(bm.id)}
              className={`h-7 rounded-md text-[10px] font-semibold transition-colors ${
                currentBlend === bm.id
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {bm.label}
            </button>
          ))}
        </div>
      </div>

      {/* Glow Color Swatch */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#101829] border border-[#23314C]">
        <span className="text-[11px] text-[#93A3BD]">Glow Tint</span>
        <div className="flex items-center gap-1.5">
          {['#23E2B8', '#F59E22', '#38BDF8', '#A78BFA', '#F43F5E', '#FFFFFF'].map((swatch) => (
            <button
              key={swatch}
              type="button"
              aria-label={`Set glow tint ${swatch}`}
              onClick={() => onUpdateEffects({ glowColor: swatch }, true)}
              style={{ backgroundColor: swatch }}
              className={`w-4 h-4 rounded-full border ${
                evaluated.glowColor.toLowerCase() === swatch.toLowerCase()
                  ? 'border-white scale-110'
                  : 'border-[#23314C]'
              }`}
            />
          ))}
          <input
            type="color"
            aria-label="Custom glow tint"
            value={evaluated.glowColor}
            onChange={(e) => onUpdateEffects({ glowColor: e.target.value }, true)}
            className="w-6 h-5 rounded cursor-pointer bg-transparent border border-[#23314C]"
          />
        </div>
      </div>

      {/* Keyframeable Effect Sliders */}
      <div className="space-y-3">
        {EFFECT_SLIDERS.map((s) => {
          const val = evaluated[s.prop];
          const track = layer.effectKeyframes?.[s.prop];
          const hasAnyKf = Boolean(track && track.length > 0);
          const onKf = Boolean(findKeyframeAtTime(track, currentTime));
          return (
            <div key={s.prop} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#93A3BD] truncate">{s.label}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7] min-w-[44px] text-right">
                    {roundTo(val ?? 0, s.step < 1 ? 1 : 0)}
                    {s.suffix}
                  </span>
                  <button
                    type="button"
                    data-testid={`fx-kf-${s.prop}`}
                    onClick={() => onToggleEffectKeyframe(s.prop)}
                    aria-label={`${onKf ? 'Remove' : 'Add'} ${s.label} keyframe`}
                    aria-pressed={onKf}
                    title={onKf ? 'Remove keyframe' : 'Add keyframe'}
                    className={`w-6 h-6 rounded inline-flex items-center justify-center transition-colors ${
                      onKf
                        ? 'text-[#F59E22] bg-[#F59E22]/15'
                        : hasAnyKf
                          ? 'text-[#F59E22]/60 hover:bg-[#182338]'
                          : 'text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338]'
                    }`}
                  >
                    <Diamond className={`w-3 h-3 ${onKf ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
              <input
                type="range"
                data-testid={`fx-slider-${s.prop}`}
                min={s.min}
                max={s.max}
                step={s.step}
                value={val}
                aria-label={s.label}
                onChange={(e) => onSetEffectValue(s.prop, Number(e.target.value), false)}
                onPointerUp={(e) =>
                  onSetEffectValue(s.prop, Number((e.target as HTMLInputElement).value), true)
                }
                onKeyUp={(e) =>
                  onSetEffectValue(s.prop, Number((e.target as HTMLInputElement).value), true)
                }
                className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
