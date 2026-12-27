import React from 'react';
import { Diamond, Eclipse, RotateCcw } from 'lucide-react';
import {
  DEFAULT_LIGHTING_CONFIG,
  evaluateLighting,
  findKeyframeAtTime,
  roundTo,
} from '../engine/animation';
import type { LightingAnimatableProperty, LightingConfig } from '../engine/types';

interface ShadowsPanelProps {
  lighting: LightingConfig | undefined;
  currentTime: number;
  onUpdateLighting: (patch: Partial<LightingConfig>, commit?: boolean) => void;
  onSetLightingKfValue: (
    prop: LightingAnimatableProperty,
    value: number,
    commit?: boolean,
  ) => void;
  onToggleLightingKeyframe: (prop: LightingAnimatableProperty) => void;
}

const ANGLE_PRESETS = [
  { label: 'Bottom', angle: 90 },
  { label: 'Right-Dn', angle: 45 },
  { label: 'Left-Dn', angle: 135 },
  { label: 'Top-Lt', angle: 225 },
] as const;

export const ShadowsPanel: React.FC<ShadowsPanelProps> = ({
  lighting,
  currentTime,
  onUpdateLighting,
  onSetLightingKfValue,
  onToggleLightingKeyframe,
}) => {
  const cfg = evaluateLighting(lighting, currentTime);

  const handleResetShadows = () => {
    const nextKfs = { ...(lighting?.keyframes ?? {}) };
    delete nextKfs.shadowIntensity;
    delete nextKfs.shadowBlur;
    delete nextKfs.shadowDistance;
    delete nextKfs.shadowAngle;
    delete nextKfs.shadowSize;
    onUpdateLighting(
      {
        shadowEnabled: false,
        shadowColor: DEFAULT_LIGHTING_CONFIG.shadowColor ?? '#050811',
        shadowIntensity: DEFAULT_LIGHTING_CONFIG.shadowIntensity ?? 48,
        shadowBlur: DEFAULT_LIGHTING_CONFIG.shadowBlur ?? 35,
        shadowDistance: DEFAULT_LIGHTING_CONFIG.shadowDistance ?? 45,
        shadowAngle: DEFAULT_LIGHTING_CONFIG.shadowAngle ?? 135,
        shadowSize: DEFAULT_LIGHTING_CONFIG.shadowSize ?? 100,
        useCustomShadowAngle: true,
        keyframes: nextKfs,
      },
      true,
    );
  };

  const renderKfSlider = (
    prop: LightingAnimatableProperty,
    label: string,
    min: number,
    max: number,
    step: number,
    suffix: string,
    defaultValue: number,
    testId: string,
  ) => {
    const val = cfg[prop];
    const track = lighting?.keyframes?.[prop];
    const hasAnyKf = Boolean(track && track.length > 0);
    const onKf = Boolean(findKeyframeAtTime(track, currentTime));
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#CBD5E1]">{label}</span>
          <div className="flex items-center gap-1">
            <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7] min-w-[40px] text-right">
              {roundTo(val, 0)}
              {suffix}
            </span>
            <button
              type="button"
              data-testid={`${testId}-kf`}
              aria-label={`${onKf ? 'Remove' : 'Add'} ${label} keyframe`}
              aria-pressed={onKf}
              onClick={() => onToggleLightingKeyframe(prop)}
              className={`w-6 h-6 rounded inline-flex items-center justify-center transition-colors ${
                onKf
                  ? 'text-[#F59E22] bg-[#F59E22]/15'
                  : hasAnyKf
                    ? 'text-[#F59E22]/70 hover:bg-[#182338]'
                    : 'text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338]'
              }`}
            >
              <Diamond className={`w-3 h-3 ${onKf ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              aria-label={`Reset ${label}`}
              title={`Reset to ${defaultValue}${suffix}`}
              onClick={() => onSetLightingKfValue(prop, defaultValue, true)}
              className="w-6 h-6 rounded inline-flex items-center justify-center text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </div>
        <input
          type="range"
          data-testid={testId}
          min={min}
          max={max}
          step={step}
          value={val}
          aria-label={label}
          onChange={(e) => onSetLightingKfValue(prop, Number(e.target.value), false)}
          onPointerUp={(e) =>
            onSetLightingKfValue(prop, Number((e.target as HTMLInputElement).value), true)
          }
          onKeyUp={(e) =>
            onSetLightingKfValue(prop, Number((e.target as HTMLInputElement).value), true)
          }
          className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
        />
      </div>
    );
  };

  return (
    <section data-testid="prop-section-shadows" className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Eclipse className="w-3.5 h-3.5 text-[#23E2B8]" />
          <h2 className="text-xs font-semibold text-[#93A3BD]">Shadows</h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="shadows-enabled-toggle"
            aria-pressed={cfg.shadowEnabled}
            onClick={() =>
              onUpdateLighting(
                { shadowEnabled: !cfg.shadowEnabled, preset: 'custom' },
                true,
              )
            }
            className={`h-6 px-2.5 rounded text-[10px] font-semibold border transition-colors ${
              cfg.shadowEnabled
                ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {cfg.shadowEnabled ? 'Enabled' : 'Disabled'}
          </button>
          <button
            type="button"
            data-testid="shadows-reset-btn"
            onClick={handleResetShadows}
            title="Reset shadow controls"
            aria-label="Reset shadow controls"
            className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Shadow Color */}
      <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-medium text-[#EEF2F7] block">Shadow Color</span>
          <span className="text-[10px] font-mono text-[#8194B2] uppercase">{cfg.shadowColor}</span>
        </div>
        <input
          type="color"
          data-testid="shadows-color-input"
          aria-label="Shadow color"
          value={cfg.shadowColor}
          onChange={(e) =>
            onUpdateLighting({ shadowColor: e.target.value, preset: 'custom' }, true)
          }
          className="w-9 h-7 rounded border border-[#23314C] bg-transparent cursor-pointer"
        />
      </div>

      {/* Core Shadow Parameters */}
      <div
        className={`p-3 rounded-xl bg-[#090D16] border border-[#23314C] space-y-3.5 transition-opacity ${
          cfg.shadowEnabled ? 'opacity-100' : 'opacity-65'
        }`}
      >
        {renderKfSlider(
          'shadowIntensity',
          'Opacity',
          0,
          100,
          1,
          '%',
          DEFAULT_LIGHTING_CONFIG.shadowIntensity ?? 48,
          'shadows-opacity-slider',
        )}
        {renderKfSlider(
          'shadowBlur',
          'Blur / Softness',
          0,
          100,
          1,
          '%',
          DEFAULT_LIGHTING_CONFIG.shadowBlur ?? 35,
          'shadows-blur-slider',
        )}
        {renderKfSlider(
          'shadowDistance',
          'Distance',
          0,
          100,
          1,
          '%',
          DEFAULT_LIGHTING_CONFIG.shadowDistance ?? 45,
          'shadows-distance-slider',
        )}
        {renderKfSlider(
          'shadowSize',
          'Size',
          50,
          200,
          1,
          '%',
          DEFAULT_LIGHTING_CONFIG.shadowSize ?? 100,
          'shadows-size-slider',
        )}
      </div>

      {/* Angle / Direction */}
      <div
        className={`p-3 rounded-xl bg-[#090D16] border border-[#23314C] space-y-3 transition-opacity ${
          cfg.shadowEnabled ? 'opacity-100' : 'opacity-65'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Angle / Direction</span>
          <div className="flex rounded bg-[#121A2B] border border-[#23314C] p-0.5 text-[9px] font-semibold">
            <button
              type="button"
              data-testid="shadows-mode-custom"
              aria-pressed={cfg.useCustomShadowAngle}
              onClick={() =>
                onUpdateLighting({ useCustomShadowAngle: true, preset: 'custom' }, true)
              }
              className={`px-1.5 py-0.5 rounded ${
                cfg.useCustomShadowAngle
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              Custom
            </button>
            <button
              type="button"
              data-testid="shadows-mode-keylight"
              aria-pressed={!cfg.useCustomShadowAngle}
              onClick={() =>
                onUpdateLighting({ useCustomShadowAngle: false, preset: 'custom' }, true)
              }
              className={`px-1.5 py-0.5 rounded ${
                !cfg.useCustomShadowAngle
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              Key Light
            </button>
          </div>
        </div>

        {cfg.useCustomShadowAngle ? (
          <>
            {renderKfSlider(
              'shadowAngle',
              'Angle',
              0,
              360,
              1,
              '°',
              DEFAULT_LIGHTING_CONFIG.shadowAngle ?? 135,
              'shadows-angle-slider',
            )}
            <div className="grid grid-cols-4 gap-1">
              {ANGLE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onSetLightingKfValue('shadowAngle', preset.angle, true)}
                  className={`h-6 rounded text-[9px] font-medium border transition-colors ${
                    Math.abs(cfg.shadowAngle - preset.angle) < 1
                      ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                      : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="text-[10px] text-[#8194B2] leading-relaxed">
            Cast shadow direction follows the active Key Light direction from the Light tab.
          </p>
        )}
      </div>

      <p className="text-[10px] text-[#64748B] leading-relaxed">
        Shadows render in real time behind visual layers based on 2.5D depth. Click any diamond to animate over time.
      </p>
    </section>
  );
};
