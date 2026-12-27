import React from 'react';
import { Diamond, RotateCcw, Sun } from 'lucide-react';
import { LIGHTING_PRESETS } from '../engine/actions';
import {
  DEFAULT_LIGHTING_CONFIG,
  evaluateLighting,
  findKeyframeAtTime,
  roundTo,
} from '../engine/animation';
import type { LightingAnimatableProperty, LightingConfig } from '../engine/types';

interface LightingPanelProps {
  lighting: LightingConfig | undefined;
  currentTime: number;
  onUpdateLighting: (patch: Partial<LightingConfig>, commit?: boolean) => void;
  onSetLightingKfValue: (
    prop: LightingAnimatableProperty,
    value: number,
    commit?: boolean,
  ) => void;
  onToggleLightingKeyframe: (prop: LightingAnimatableProperty) => void;
  onOpenShadows?: () => void;
}

export const LightingPanel: React.FC<LightingPanelProps> = ({
  lighting,
  currentTime,
  onUpdateLighting,
  onSetLightingKfValue,
  onToggleLightingKeyframe,
  onOpenShadows,
}) => {
  const cfg = evaluateLighting(lighting, currentTime);

  const renderKfSlider = (
    prop: LightingAnimatableProperty,
    label: string,
    min: number,
    max: number,
    step: number,
    suffix = '',
  ) => {
    const val = cfg[prop];
    const track = lighting?.keyframes?.[prop];
    const hasAnyKf = Boolean(track && track.length > 0);
    const onKf = Boolean(findKeyframeAtTime(track, currentTime));
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-[#93A3BD]">{label}</span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7]">
              {roundTo(val, 2)}
              {suffix}
            </span>
            <button
              type="button"
              data-testid={`light-kf-${prop}`}
              aria-label={`${onKf ? 'Remove' : 'Add'} ${label} keyframe`}
              aria-pressed={onKf}
              onClick={() => onToggleLightingKeyframe(prop)}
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
          data-testid={`light-slider-${prop}`}
          min={min}
          max={max}
          step={step}
          value={val}
          aria-label={label}
          onChange={(e) => onSetLightingKfValue(prop, Number(e.target.value), false)}
          onPointerUp={(e) =>
            onSetLightingKfValue(prop, Number((e.target as HTMLInputElement).value), true)
          }
          className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#F59E22] cursor-pointer"
        />
      </div>
    );
  };

  const renderPlainSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    suffix: string,
    onChange: (v: number, commit: boolean) => void,
  ) => (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-[#93A3BD]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7]">
          {roundTo(value, step < 1 ? 1 : 0)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value), false)}
        onPointerUp={(e) => onChange(Number((e.target as HTMLInputElement).value), true)}
        className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
      />
    </div>
  );

  return (
    <div className="space-y-4" data-testid="lighting-panel">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93A3BD]">
          <Sun className="w-3.5 h-3.5 text-[#F59E22]" />
          <span>2.5D Lighting Rig</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="lighting-enabled-toggle"
            aria-pressed={cfg.enabled}
            onClick={() => onUpdateLighting({ enabled: !cfg.enabled }, true)}
            className={`h-6 px-2 rounded text-[10px] font-semibold border transition-colors ${
              cfg.enabled
                ? 'bg-[#23E2B8]/15 border-[#23E2B8]/50 text-[#23E2B8]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
            }`}
          >
            {cfg.enabled ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            data-testid="lighting-reset-btn"
            onClick={() => onUpdateLighting({ ...DEFAULT_LIGHTING_CONFIG, keyframes: {} }, true)}
            className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-[#93A3BD]">Lighting Presets</span>
        <div className="grid grid-cols-3 gap-1.5">
          {LIGHTING_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`lighting-preset-${preset.id}`}
              aria-pressed={cfg.preset === preset.id}
              onClick={() =>
                onUpdateLighting({ ...preset.config, preset: preset.id, enabled: true }, true)
              }
              className={`h-7 px-2 rounded-md border text-[11px] font-medium transition-colors ${
                cfg.preset === preset.id
                  ? 'bg-[#F59E22]/15 border-[#F59E22] text-[#F59E22]'
                  : 'bg-[#121A2B] border-[#23314C] text-[#D6E0F0] hover:border-[#23E2B8]/60'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Exposure & Ambient */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3">
        {renderKfSlider('exposure', 'Scene Exposure', 0.5, 2.0, 0.02, 'x')}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1E2B44]">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Ambient Fill</span>
          <input
            type="color"
            aria-label="Ambient light color"
            value={cfg.ambientColor}
            onChange={(e) =>
              onUpdateLighting({ ambientColor: e.target.value, preset: 'custom' }, true)
            }
            className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
          />
        </div>
        {renderKfSlider('ambientIntensity', 'Ambient Intensity', 0, 2.0, 0.02, '')}
      </div>

      {/* Key Light */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Key Light</span>
          <div className="flex items-center gap-1.5">
            <div className="flex rounded bg-[#0E1422] border border-[#23314C] p-0.5 text-[9px] font-semibold">
              <button
                type="button"
                data-testid="key-mode-angles"
                aria-pressed={!cfg.useKeyPosition}
                onClick={() =>
                  onUpdateLighting({ useKeyPosition: false, preset: 'custom' }, true)
                }
                className={`px-1.5 py-0.5 rounded ${
                  !cfg.useKeyPosition
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Angles
              </button>
              <button
                type="button"
                data-testid="key-mode-position"
                aria-pressed={Boolean(cfg.useKeyPosition)}
                onClick={() =>
                  onUpdateLighting({ useKeyPosition: true, preset: 'custom' }, true)
                }
                className={`px-1.5 py-0.5 rounded ${
                  cfg.useKeyPosition
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                3D Pos
              </button>
            </div>
            <input
              type="color"
              aria-label="Key light color"
              value={cfg.keyColor}
              onChange={(e) =>
                onUpdateLighting({ keyColor: e.target.value, preset: 'custom' }, true)
              }
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
          </div>
        </div>
        {renderKfSlider('keyIntensity', 'Key Intensity', 0, 2.2, 0.02, '')}
        {!cfg.useKeyPosition ? (
          <>
            {renderKfSlider('keyAngleX', 'Key Angle X', -85, 85, 1, '°')}
            {renderKfSlider('keyAngleY', 'Key Angle Y', -85, 85, 1, '°')}
          </>
        ) : (
          <>
            {renderPlainSlider('Key Pos X', cfg.keyPosX, -20, 20, 0.5, '', (v, commit) =>
              onUpdateLighting({ keyPosX: v, preset: 'custom' }, commit),
            )}
            {renderPlainSlider('Key Pos Y', cfg.keyPosY, -20, 20, 0.5, '', (v, commit) =>
              onUpdateLighting({ keyPosY: v, preset: 'custom' }, commit),
            )}
            {renderPlainSlider('Key Pos Z', cfg.keyPosZ, 0.5, 25, 0.5, '', (v, commit) =>
              onUpdateLighting({ keyPosZ: v, preset: 'custom' }, commit),
            )}
          </>
        )}
      </div>

      {/* Rim Light */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Rim Highlight</span>
          <input
            type="color"
            aria-label="Rim light color"
            value={cfg.rimColor}
            onChange={(e) =>
              onUpdateLighting({ rimColor: e.target.value, preset: 'custom' }, true)
            }
            className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
          />
        </div>
        {renderKfSlider('rimIntensity', 'Rim Intensity', 0, 2.0, 0.02, '')}
        {renderPlainSlider('Rim Direction', cfg.rimAngle, -180, 180, 2, '°', (v, commit) =>
          onUpdateLighting({ rimAngle: v, preset: 'custom' }, commit),
        )}
      </div>

      {/* Spotlight */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Stage Spotlight</span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label="Spotlight color"
              value={cfg.spotlightColor}
              onChange={(e) =>
                onUpdateLighting({ spotlightColor: e.target.value, preset: 'custom' }, true)
              }
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
            <button
              type="button"
              data-testid="spotlight-toggle"
              aria-pressed={cfg.spotlightEnabled}
              onClick={() =>
                onUpdateLighting(
                  { spotlightEnabled: !cfg.spotlightEnabled, preset: 'custom' },
                  true,
                )
              }
              className={`h-6 px-2 rounded text-[10px] font-semibold border ${
                cfg.spotlightEnabled
                  ? 'bg-[#F59E22] border-[#F59E22] text-[#090D16]'
                  : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
              }`}
            >
              {cfg.spotlightEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
        {cfg.spotlightEnabled && (
          <>
            {renderKfSlider('spotlightIntensity', 'Spot Intensity', 0, 2.2, 0.02, '')}
            {renderKfSlider('spotlightX', 'Spot X', -10, 10, 0.1, '')}
            {renderKfSlider('spotlightY', 'Spot Y', -6, 6, 0.1, '')}
            {renderPlainSlider('Spot Z', cfg.spotlightZ, 1, 20, 0.2, '', (v, commit) =>
              onUpdateLighting({ spotlightZ: v, preset: 'custom' }, commit),
            )}
            {renderPlainSlider('Spot Radius', cfg.spotlightRadius, 2, 18, 0.2, '', (v, commit) =>
              onUpdateLighting({ spotlightRadius: v, preset: 'custom' }, commit),
            )}
            {renderPlainSlider('Spot Softness', cfg.spotlightSoftness, 0, 100, 1, '%', (v, commit) =>
              onUpdateLighting({ spotlightSoftness: v, preset: 'custom' }, commit),
            )}
          </>
        )}
      </div>

      {/* Cast Shadows */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3" data-testid="lighting-shadows-card">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Cast Shadows</span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label="Shadow color"
              value={cfg.shadowColor}
              onChange={(e) =>
                onUpdateLighting({ shadowColor: e.target.value, preset: 'custom' }, true)
              }
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
            <button
              type="button"
              data-testid="shadow-toggle"
              aria-pressed={cfg.shadowEnabled}
              onClick={() =>
                onUpdateLighting(
                  { shadowEnabled: !cfg.shadowEnabled, preset: 'custom' },
                  true,
                )
              }
              className={`h-6 px-2 rounded text-[10px] font-semibold border ${
                cfg.shadowEnabled
                  ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                  : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
              }`}
            >
              {cfg.shadowEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
        {cfg.shadowEnabled && !onOpenShadows && (
          <>
            {renderKfSlider('shadowIntensity', 'Shadow Opacity', 0, 100, 1, '%')}
            {renderKfSlider('shadowBlur', 'Shadow Softness', 0, 100, 1, '%')}
            {renderKfSlider('shadowDistance', 'Shadow Distance', 0, 100, 1, '%')}
            {renderKfSlider('shadowAngle', 'Shadow Angle', 0, 360, 1, '°')}
            {renderKfSlider('shadowSize', 'Shadow Size', 50, 200, 1, '%')}
          </>
        )}
        {onOpenShadows && (
          <button
            type="button"
            data-testid="lighting-open-shadows-btn"
            onClick={onOpenShadows}
            className="w-full h-7 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/50 text-[10px] font-medium text-[#23E2B8] transition-colors"
          >
            Open Shadows Tab (Color, Angle, Size &amp; Blur)
          </button>
        )}
      </div>
    </div>
  );
};
