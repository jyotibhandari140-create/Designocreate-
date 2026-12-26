import React from 'react';
import { Diamond, Palette, RotateCcw } from 'lucide-react';
import { evaluateLayerEffects, findKeyframeAtTime, roundTo } from '../engine/animation';
import {
  COLOR_GRADE_PRESETS,
  DEFAULT_COLOR_WHEEL,
  resetColorGradingPatch,
} from '../engine/colorGrading';
import type {
  EffectAnimatableProperty,
  Layer,
  LayerEffects,
} from '../engine/types';
import { ColorWheelControl } from './ColorWheelControl';

interface ColorAdjustmentPanelProps {
  layer: Layer;
  currentTime: number;
  onSetEffectValue: (prop: EffectAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleEffectKeyframe: (prop: EffectAnimatableProperty) => void;
  onUpdateEffects: (patch: Partial<LayerEffects>, commit?: boolean) => void;
}

interface GradeSliderDef {
  prop: EffectAnimatableProperty;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  suffix: string;
}

const COLOR_SLIDERS: readonly GradeSliderDef[] = [
  { prop: 'brightness', label: 'Brightness', min: 0, max: 200, step: 1, defaultVal: 100, suffix: '%' },
  { prop: 'contrast', label: 'Contrast', min: 0, max: 200, step: 1, defaultVal: 100, suffix: '%' },
  { prop: 'exposure', label: 'Exposure', min: -100, max: 100, step: 1, defaultVal: 0, suffix: '' },
  { prop: 'saturate', label: 'Saturation', min: 0, max: 250, step: 1, defaultVal: 100, suffix: '%' },
  { prop: 'vibrance', label: 'Vibrance', min: -100, max: 100, step: 1, defaultVal: 0, suffix: '' },
  { prop: 'temperature', label: 'Temperature', min: -100, max: 100, step: 1, defaultVal: 0, suffix: '' },
  { prop: 'tint', label: 'Tint', min: -100, max: 100, step: 1, defaultVal: 0, suffix: '' },
  { prop: 'hueRotate', label: 'Hue', min: -180, max: 180, step: 1, defaultVal: 0, suffix: '°' },
];

export const ColorAdjustmentPanel: React.FC<ColorAdjustmentPanelProps> = ({
  layer,
  currentTime,
  onSetEffectValue,
  onToggleEffectKeyframe,
  onUpdateEffects,
}) => {
  const evaluated = evaluateLayerEffects(layer, currentTime);

  const handleResetAll = () => {
    onUpdateEffects(resetColorGradingPatch(), true);
  };

  return (
    <div data-testid="color-adjustment-panel" className="space-y-4">
      {/* Header + Reset to Original */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93A3BD]">
          <Palette className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Color Adjustment</span>
        </div>
        <button
          type="button"
          data-testid="color-reset-btn"
          onClick={handleResetAll}
          className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] font-medium text-[#93A3BD] hover:text-[#23E2B8] hover:border-[#23E2B8]/50 inline-flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset to Original</span>
        </button>
      </div>

      {/* Color Grading Look Presets */}
      <div className="grid grid-cols-2 gap-1.5">
        {COLOR_GRADE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            data-testid={`color-preset-${preset.id}`}
            onClick={() => onUpdateEffects({ ...resetColorGradingPatch(), ...preset.patch }, true)}
            className="h-7 px-2 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/60 hover:text-[#23E2B8] text-[10px] font-medium text-[#D6E0F0] transition-colors truncate"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* 3 Professional Color Wheels: Shadows / Midtones / Highlights */}
      <section className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
          Color Wheels (Lift · Gamma · Gain)
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <ColorWheelControl
            label="Shadows"
            size={66}
            testIdPrefix="color-wheel-shadows"
            value={evaluated.shadowsWheel ?? DEFAULT_COLOR_WHEEL}
            onChange={(next, commit) => onUpdateEffects({ shadowsWheel: next }, commit)}
          />
          <ColorWheelControl
            label="Midtones"
            size={66}
            testIdPrefix="color-wheel-midtones"
            value={evaluated.midtonesWheel ?? DEFAULT_COLOR_WHEEL}
            onChange={(next, commit) => onUpdateEffects({ midtonesWheel: next }, commit)}
          />
          <ColorWheelControl
            label="Highlights"
            size={66}
            testIdPrefix="color-wheel-highlights"
            value={evaluated.highlightsWheel ?? DEFAULT_COLOR_WHEEL}
            onChange={(next, commit) => onUpdateEffects({ highlightsWheel: next }, commit)}
          />
        </div>
      </section>

      {/* 8 Real-Time Color Adjustment Sliders */}
      <section className="space-y-3 pt-1 border-t border-[#1E2B44]">
        {COLOR_SLIDERS.map((s) => {
          const val = Number(evaluated[s.prop] ?? s.defaultVal);
          const track = layer.effectKeyframes?.[s.prop];
          const hasAnyKf = Boolean(track && track.length > 0);
          const onKf = Boolean(findKeyframeAtTime(track, currentTime));
          return (
            <div key={s.prop} className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#CBD5E1] truncate">{s.label}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7] min-w-[40px] text-right">
                    {roundTo(val, 0)}
                    {s.suffix}
                  </span>
                  <button
                    type="button"
                    data-testid={`color-kf-${s.prop}`}
                    onClick={() => onToggleEffectKeyframe(s.prop)}
                    aria-label={`${onKf ? 'Remove' : 'Add'} ${s.label} keyframe`}
                    aria-pressed={onKf}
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
                data-testid={`color-slider-${s.prop}`}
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
      </section>

      <p className="text-[10px] text-[#64748B] leading-relaxed">
        Applied non-destructively in real time on the GPU. Original media stays preserved.
      </p>
    </div>
  );
};
