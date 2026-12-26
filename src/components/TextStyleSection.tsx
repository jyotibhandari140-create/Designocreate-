import React from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Sparkles,
  Strikethrough,
  Underline,
} from 'lucide-react';
import {
  TEXT_FONT_OPTIONS,
  type TextAlign,
  type TextAnimationConfig,
  type TextAnimationType,
  type TextFontFamily,
  type TextLayerContent,
  type TextTransformMode,
} from '../engine/types';

interface TextStyleSectionProps {
  content: TextLayerContent;
  onChange: (patch: Partial<TextLayerContent>, commit?: boolean) => void;
}

const DEFAULT_TEXT_ANIM: TextAnimationConfig = {
  type: 'none',
  duration: 1.2,
  delay: 0,
  stagger: 0.06,
  intensity: 1.0,
  loop: false,
};

const TEXT_ANIM_OPTIONS: { id: TextAnimationType; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'fadeByWord', label: 'Fade Words' },
  { id: 'fadeByChar', label: 'Fade Chars' },
  { id: 'slideUpChars', label: 'Slide Up Chars' },
  { id: 'slideDownChars', label: 'Slide Down Chars' },
  { id: 'zoomInChars', label: 'Zoom In Chars' },
  { id: 'wave', label: 'Wave Float' },
  { id: 'bounceChars', label: 'Bounce In' },
  { id: 'scramble', label: 'Scramble Decode' },
  { id: 'blurIn', label: 'Blur Reveal' },
];

export const TextStyleSection: React.FC<TextStyleSectionProps> = ({ content, onChange }) => {
  const anim: TextAnimationConfig = { ...DEFAULT_TEXT_ANIM, ...(content.textAnimation ?? {}) };
  const fillMode = content.fillMode ?? 'solid';

  const patchAnim = (p: Partial<TextAnimationConfig>, commit = true) => {
    onChange({ textAnimation: { ...anim, ...p } }, commit);
  };

  return (
    <div className="space-y-3" data-testid="text-style-section">
      {/* Font Family & Weight */}
      <div className="grid grid-cols-5 gap-1.5">
        <select
          data-testid="text-font-select"
          aria-label="Font family"
          value={content.fontFamily ?? 'DM Sans'}
          onChange={(e) => onChange({ fontFamily: e.target.value as TextFontFamily }, true)}
          className="col-span-3 h-8 px-2 rounded-md bg-[#101829] border border-[#23314C] text-xs text-[#EEF2F7]"
        >
          {TEXT_FONT_OPTIONS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label} · {f.category}
            </option>
          ))}
        </select>
        <select
          aria-label="Font weight"
          value={content.fontWeight}
          onChange={(e) =>
            onChange({ fontWeight: e.target.value as TextLayerContent['fontWeight'] }, true)
          }
          className="col-span-2 h-8 px-2 rounded-md bg-[#101829] border border-[#23314C] text-xs text-[#EEF2F7]"
        >
          <option value="400">Regular</option>
          <option value="500">Medium</option>
          <option value="600">Semibold</option>
          <option value="700">Bold</option>
          <option value="800">ExtraBold</option>
          <option value="900">Black</option>
        </select>
      </div>

      {/* Style & Alignment row */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#101829] border border-[#23314C]">
          <button
            type="button"
            aria-label="Toggle bold"
            aria-pressed={Number(content.fontWeight) >= 700}
            onClick={() =>
              onChange({ fontWeight: Number(content.fontWeight) >= 700 ? '400' : '700' }, true)
            }
            className={`w-7 h-6 rounded inline-flex items-center justify-center ${
              Number(content.fontWeight) >= 700
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Toggle italic"
            aria-pressed={Boolean(content.italic)}
            onClick={() => onChange({ italic: !content.italic }, true)}
            className={`w-7 h-6 rounded inline-flex items-center justify-center ${
              content.italic
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Toggle underline"
            aria-pressed={Boolean(content.underline)}
            onClick={() => onChange({ underline: !content.underline }, true)}
            className={`w-7 h-6 rounded inline-flex items-center justify-center ${
              content.underline
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Toggle strikethrough"
            aria-pressed={Boolean(content.strikethrough)}
            onClick={() => onChange({ strikethrough: !content.strikethrough }, true)}
            className={`w-7 h-6 rounded inline-flex items-center justify-center ${
              content.strikethrough
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#101829] border border-[#23314C]">
          {(
            [
              { id: 'left', icon: AlignLeft },
              { id: 'center', icon: AlignCenter },
              { id: 'right', icon: AlignRight },
              { id: 'justify', icon: AlignJustify },
            ] as { id: TextAlign; icon: React.ComponentType<{ className?: string }> }[]
          ).map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              data-testid={`text-align-${id}`}
              aria-label={`Align ${id}`}
              aria-pressed={content.align === id}
              onClick={() => onChange({ align: id }, true)}
              className={`w-7 h-6 rounded inline-flex items-center justify-center ${
                content.align === id
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </div>

      {/* Case Transform */}
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-md bg-[#101829] border border-[#23314C]">
        {(
          [
            { id: 'none', label: 'Aa' },
            { id: 'uppercase', label: 'AA' },
            { id: 'lowercase', label: 'aa' },
            { id: 'capitalize', label: 'Abc' },
          ] as { id: TextTransformMode; label: string }[]
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            aria-pressed={(content.textTransform ?? 'none') === m.id}
            onClick={() => onChange({ textTransform: m.id }, true)}
            className={`h-6 rounded text-[11px] font-semibold ${
              (content.textTransform ?? 'none') === m.id
                ? 'bg-[#1F2F4C] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Spacing Sliders */}
      <div className="space-y-2.5">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px]">
            <span className="text-[#93A3BD]">Font Size</span>
            <span className="font-mono text-[#EEF2F7]">{content.fontSize}px</span>
          </div>
          <input
            type="range"
            min={20}
            max={220}
            step={1}
            value={content.fontSize}
            onChange={(e) => onChange({ fontSize: Number(e.target.value) }, false)}
            onPointerUp={(e) =>
              onChange({ fontSize: Number((e.target as HTMLInputElement).value) }, true)
            }
            className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#93A3BD]">Tracking</span>
              <span className="font-mono text-[#EEF2F7]">{content.letterSpacing}px</span>
            </div>
            <input
              type="range"
              data-testid="text-letter-spacing"
              min={-8}
              max={40}
              step={0.5}
              value={content.letterSpacing}
              onChange={(e) => onChange({ letterSpacing: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                onChange({ letterSpacing: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#93A3BD]">Line Height</span>
              <span className="font-mono text-[#EEF2F7]">{content.lineHeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              data-testid="text-line-height"
              min={0.85}
              max={2.4}
              step={0.05}
              value={content.lineHeight}
              onChange={(e) => onChange({ lineHeight: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                onChange({ lineHeight: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Fill: Solid / Gradient */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Text Fill</span>
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-[#0E1422] border border-[#23314C]">
            {(['solid', 'gradient'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                data-testid={`text-fill-${mode}`}
                aria-pressed={fillMode === mode}
                onClick={() =>
                  onChange(
                    {
                      fillMode: mode,
                      gradientColorA: content.gradientColorA || content.color || '#FFFFFF',
                      gradientColorB: content.gradientColorB || '#23E2B8',
                      gradientAngle: content.gradientAngle ?? 90,
                    },
                    true,
                  )
                }
                className={`h-5 px-2 rounded text-[10px] font-semibold capitalize ${
                  fillMode === mode
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {fillMode === 'solid' ? (
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[#93A3BD]">Color</span>
            <input
              type="color"
              aria-label="Text color"
              value={content.color}
              onChange={(e) => onChange({ color: e.target.value }, true)}
              className="w-10 h-6 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between text-[10px] text-[#93A3BD]">
                <span>Start</span>
                <input
                  type="color"
                  aria-label="Text gradient start"
                  value={content.gradientColorA || content.color || '#FFFFFF'}
                  onChange={(e) => onChange({ gradientColorA: e.target.value }, true)}
                  className="w-8 h-6 rounded border border-[#23314C] bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between text-[10px] text-[#93A3BD]">
                <span>End</span>
                <input
                  type="color"
                  aria-label="Text gradient end"
                  value={content.gradientColorB || '#23E2B8'}
                  onChange={(e) => onChange({ gradientColorB: e.target.value }, true)}
                  className="w-8 h-6 rounded border border-[#23314C] bg-transparent cursor-pointer"
                />
              </label>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-[#93A3BD]">Gradient Angle</span>
                <span className="font-mono text-[#EEF2F7]">{content.gradientAngle ?? 90}°</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={content.gradientAngle ?? 90}
                onChange={(e) => onChange({ gradientAngle: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange({ gradientAngle: Number((e.target as HTMLInputElement).value) }, true)
                }
                className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* Outline Stroke */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Outline Stroke</span>
          <input
            type="color"
            aria-label="Text outline color"
            value={content.strokeColor || '#090D16'}
            onChange={(e) => onChange({ strokeColor: e.target.value }, true)}
            className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-[#93A3BD]">Width</span>
            <span className="font-mono text-[#EEF2F7]">{content.strokeWidth ?? 0}px</span>
          </div>
          <input
            type="range"
            data-testid="text-stroke-width"
            min={0}
            max={16}
            step={0.5}
            value={content.strokeWidth ?? 0}
            onChange={(e) =>
              onChange(
                {
                  strokeWidth: Number(e.target.value),
                  strokeColor: content.strokeColor || '#090D16',
                },
                false,
              )
            }
            onPointerUp={(e) =>
              onChange({ strokeWidth: Number((e.target as HTMLInputElement).value) }, true)
            }
            className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
          />
        </div>
      </div>

      {/* Shadow & Glow */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2.5">
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#EEF2F7] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(content.shadow)}
              onChange={(e) => onChange({ shadow: e.target.checked }, true)}
              className="accent-[#23E2B8]"
            />
            <span>Drop Shadow</span>
          </label>
          {content.shadow && (
            <input
              type="color"
              aria-label="Text shadow color"
              value={
                content.shadowColor?.startsWith('#') ? content.shadowColor : '#000000'
              }
              onChange={(e) => onChange({ shadowColor: e.target.value }, true)}
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
          )}
        </div>
        {content.shadow && (
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>Blur {content.shadowBlur ?? 18}</span>
              <input
                type="range"
                min={0}
                max={48}
                step={1}
                value={content.shadowBlur ?? 18}
                onChange={(e) => onChange({ shadowBlur: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange({ shadowBlur: Number((e.target as HTMLInputElement).value) }, true)
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>X {content.shadowOffsetX ?? 0}</span>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={content.shadowOffsetX ?? 0}
                onChange={(e) => onChange({ shadowOffsetX: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange({ shadowOffsetX: Number((e.target as HTMLInputElement).value) }, true)
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>Y {content.shadowOffsetY ?? 6}</span>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={content.shadowOffsetY ?? 6}
                onChange={(e) => onChange({ shadowOffsetY: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange({ shadowOffsetY: Number((e.target as HTMLInputElement).value) }, true)
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
          </div>
        )}

        <div className="flex items-center justify-between pt-1.5 border-t border-[#1E2B44]">
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#EEF2F7] cursor-pointer">
            <input
              type="checkbox"
              data-testid="text-glow-toggle"
              checked={Boolean(content.glowEnabled)}
              onChange={(e) =>
                onChange(
                  {
                    glowEnabled: e.target.checked,
                    glowColor: content.glowColor || '#23E2B8',
                    glowBlur: content.glowBlur ?? 24,
                  },
                  true,
                )
              }
              className="accent-[#23E2B8]"
            />
            <span>Text Glow</span>
          </label>
          {content.glowEnabled && (
            <input
              type="color"
              aria-label="Text glow color"
              value={content.glowColor || '#23E2B8'}
              onChange={(e) => onChange({ glowColor: e.target.value }, true)}
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
          )}
        </div>
        {content.glowEnabled && (
          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#93A3BD]">Glow Radius</span>
              <span className="font-mono text-[#EEF2F7]">{content.glowBlur ?? 24}px</span>
            </div>
            <input
              type="range"
              min={4}
              max={64}
              step={1}
              value={content.glowBlur ?? 24}
              onChange={(e) => onChange({ glowBlur: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                onChange({ glowBlur: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* Text Backing Box */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Backing Card</span>
          <div className="flex items-center gap-1.5">
            {content.backgroundColor && (
              <button
                type="button"
                onClick={() => onChange({ backgroundColor: '' }, true)}
                className="text-[10px] text-[#EF4444] hover:underline"
              >
                Clear
              </button>
            )}
            <input
              type="color"
              aria-label="Text backing color"
              value={content.backgroundColor || '#0E172A'}
              onChange={(e) => onChange({ backgroundColor: e.target.value }, true)}
              className="w-7 h-5 rounded border border-[#23314C] bg-transparent cursor-pointer"
            />
          </div>
        </div>
        {content.backgroundColor && (
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>Pad {content.backgroundPadding}</span>
              <input
                type="range"
                min={6}
                max={64}
                step={2}
                value={content.backgroundPadding}
                onChange={(e) => onChange({ backgroundPadding: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange(
                    { backgroundPadding: Number((e.target as HTMLInputElement).value) },
                    true,
                  )
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>Rad {content.backgroundRadius ?? 16}</span>
              <input
                type="range"
                min={0}
                max={64}
                step={2}
                value={content.backgroundRadius ?? 16}
                onChange={(e) => onChange({ backgroundRadius: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange({ backgroundRadius: Number((e.target as HTMLInputElement).value) }, true)
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
            <label className="space-y-0.5 text-[9px] text-[#93A3BD]">
              <span>Op {content.backgroundOpacity ?? 100}%</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={content.backgroundOpacity ?? 100}
                onChange={(e) => onChange({ backgroundOpacity: Number(e.target.value) }, false)}
                onPointerUp={(e) =>
                  onChange(
                    { backgroundOpacity: Number((e.target as HTMLInputElement).value) },
                    true,
                  )
                }
                className="w-full h-1 accent-[#23E2B8]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Text Animation */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2.5">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F59E22]">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Text Animation</span>
        </div>
        <select
          data-testid="text-anim-select"
          aria-label="Text animation type"
          value={anim.type}
          onChange={(e) => patchAnim({ type: e.target.value as TextAnimationType }, true)}
          className="w-full h-8 px-2 rounded bg-[#0E1422] border border-[#23314C] text-xs text-[#EEF2F7]"
        >
          {TEXT_ANIM_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        {anim.type !== 'none' && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5 text-[10px] text-[#93A3BD]">
                <span>Duration {anim.duration.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0.3}
                  max={4.0}
                  step={0.1}
                  value={anim.duration}
                  onChange={(e) => patchAnim({ duration: Number(e.target.value) }, false)}
                  onPointerUp={(e) =>
                    patchAnim({ duration: Number((e.target as HTMLInputElement).value) }, true)
                  }
                  className="w-full h-1 accent-[#F59E22]"
                />
              </label>
              <label className="space-y-0.5 text-[10px] text-[#93A3BD]">
                <span>Delay {anim.delay.toFixed(1)}s</span>
                <input
                  type="range"
                  min={0}
                  max={3.0}
                  step={0.1}
                  value={anim.delay}
                  onChange={(e) => patchAnim({ delay: Number(e.target.value) }, false)}
                  onPointerUp={(e) =>
                    patchAnim({ delay: Number((e.target as HTMLInputElement).value) }, true)
                  }
                  className="w-full h-1 accent-[#F59E22]"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5 text-[10px] text-[#93A3BD]">
                <span>Intensity {anim.intensity.toFixed(1)}x</span>
                <input
                  type="range"
                  min={0.3}
                  max={2.0}
                  step={0.1}
                  value={anim.intensity}
                  onChange={(e) => patchAnim({ intensity: Number(e.target.value) }, false)}
                  onPointerUp={(e) =>
                    patchAnim({ intensity: Number((e.target as HTMLInputElement).value) }, true)
                  }
                  className="w-full h-1 accent-[#F59E22]"
                />
              </label>
              <label className="space-y-0.5 text-[10px] text-[#93A3BD]">
                <span>Stagger {(anim.stagger ?? 0.06).toFixed(2)}s</span>
                <input
                  type="range"
                  data-testid="text-anim-stagger"
                  min={0.01}
                  max={0.22}
                  step={0.01}
                  value={anim.stagger ?? 0.06}
                  onChange={(e) => patchAnim({ stagger: Number(e.target.value) }, false)}
                  onPointerUp={(e) =>
                    patchAnim({ stagger: Number((e.target as HTMLInputElement).value) }, true)
                  }
                  className="w-full h-1 accent-[#F59E22]"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[10px] text-[#D6E0F0] cursor-pointer">
              <input
                type="checkbox"
                checked={anim.loop}
                onChange={(e) => patchAnim({ loop: e.target.checked }, true)}
                className="accent-[#F59E22]"
              />
              <span>Loop Animation</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
