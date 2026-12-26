import React, { useRef } from 'react';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { BACKGROUND_PRESETS } from '../engine/actions';
import type { ProjectAsset, ProjectBackground } from '../engine/types';

interface BackgroundControlsProps {
  background: ProjectBackground;
  assets: ProjectAsset[];
  onChange: (next: ProjectBackground, commit?: boolean) => void;
  onUploadBackgroundImage?: (file: File) => void;
}

export const BackgroundControls: React.FC<BackgroundControlsProps> = ({
  background,
  assets,
  onChange,
  onUploadBackgroundImage,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const imageAssets = assets.filter((a) => a.mimeType.startsWith('image/'));

  const patch = (partial: Partial<ProjectBackground>, commit = true) => {
    onChange({ ...background, ...partial }, commit);
  };

  return (
    <div className="space-y-3" data-testid="background-controls">
      {/* Mode selector */}
      <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#101829] border border-[#23314C]">
        {(['gradient', 'radial', 'solid', 'image'] as ProjectBackground['type'][]).map((mode) => (
          <button
            key={mode}
            type="button"
            data-testid={`bg-mode-${mode}`}
            aria-pressed={background.type === mode}
            onClick={() => patch({ type: mode })}
            className={`h-7 rounded-md text-[10px] font-semibold capitalize transition-colors ${
              background.type === mode
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {/* Curated Presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {BACKGROUND_PRESETS.map((preset) => {
          const previewBg =
            preset.bg.type === 'solid'
              ? preset.bg.colorA
              : preset.bg.type === 'radial'
                ? `radial-gradient(circle, ${preset.bg.colorA}, ${preset.bg.colorB})`
                : preset.bg.colorC
                  ? `linear-gradient(${preset.bg.angle}deg, ${preset.bg.colorA}, ${preset.bg.colorB}, ${preset.bg.colorC})`
                  : `linear-gradient(${preset.bg.angle}deg, ${preset.bg.colorA}, ${preset.bg.colorB})`;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`bg-preset-${preset.id}`}
              title={preset.label}
              onClick={() => onChange({ ...preset.bg }, true)}
              style={{ background: previewBg }}
              className="h-8 rounded-md border border-[#23314C] hover:border-[#23E2B8] transition-all relative overflow-hidden"
            >
              <span className="sr-only">{preset.label}</span>
            </button>
          );
        })}
      </div>

      {/* Color Pickers */}
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-1 text-[10px] text-[#93A3BD]">
          <span>{background.type === 'solid' ? 'Color' : 'Color A'}</span>
          <input
            type="color"
            aria-label="Background color A"
            value={background.colorA}
            onChange={(e) => patch({ colorA: e.target.value })}
            className="w-full h-7 rounded bg-[#101829] border border-[#23314C] cursor-pointer"
          />
        </label>
        {background.type !== 'solid' && background.type !== 'image' && (
          <>
            <label className="space-y-1 text-[10px] text-[#93A3BD]">
              <span>Color B</span>
              <input
                type="color"
                aria-label="Background color B"
                value={background.colorB}
                onChange={(e) => patch({ colorB: e.target.value })}
                className="w-full h-7 rounded bg-[#101829] border border-[#23314C] cursor-pointer"
              />
            </label>
            <label className="space-y-1 text-[10px] text-[#93A3BD]">
              <span className="flex items-center justify-between">
                <span>Color C</span>
                {background.colorC && (
                  <button
                    type="button"
                    onClick={() => patch({ colorC: '' })}
                    className="text-[#EF4444] text-[9px] hover:underline"
                  >
                    off
                  </button>
                )}
              </span>
              <input
                type="color"
                aria-label="Background color C"
                value={background.colorC || background.colorB}
                onChange={(e) => patch({ colorC: e.target.value })}
                className="w-full h-7 rounded bg-[#101829] border border-[#23314C] cursor-pointer"
              />
            </label>
          </>
        )}
      </div>

      {/* Gradient Angle */}
      {background.type === 'gradient' && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#93A3BD]">Gradient Angle</span>
            <span className="font-mono text-[#EEF2F7]">{background.angle ?? 135}°</span>
          </div>
          <input
            type="range"
            min={0}
            max={360}
            step={5}
            value={background.angle ?? 135}
            onChange={(e) => patch({ angle: Number(e.target.value) }, false)}
            onPointerUp={(e) => patch({ angle: Number((e.target as HTMLInputElement).value) }, true)}
            className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
          />
        </div>
      )}

      {/* Image Background Controls */}
      {background.type === 'image' && (
        <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2.5">
          {onUploadBackgroundImage && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadBackgroundImage(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                data-testid="bg-upload-image-btn"
                onClick={() => fileRef.current?.click()}
                className="w-full h-8 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[11px] font-medium text-[#23E2B8] inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Background Image</span>
              </button>
            </>
          )}

          {imageAssets.length > 0 && (
            <div className="space-y-1">
              <span className="text-[10px] text-[#93A3BD] inline-flex items-center gap-1">
                <ImageIcon className="w-3 h-3" />
                <span>Project Images</span>
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {imageAssets.slice(0, 8).map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => patch({ type: 'image', imageSrc: asset.src })}
                    className={`h-10 rounded overflow-hidden border ${
                      background.imageSrc === asset.src
                        ? 'border-[#23E2B8]'
                        : 'border-[#23314C] hover:border-[#93A3BD]'
                    }`}
                  >
                    <img
                      src={asset.src}
                      alt={asset.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            {(['cover', 'contain'] as const).map((fit) => (
              <button
                key={fit}
                type="button"
                aria-pressed={(background.imageFit ?? 'cover') === fit}
                onClick={() => patch({ imageFit: fit })}
                className={`h-7 rounded text-[10px] font-semibold capitalize border ${
                  (background.imageFit ?? 'cover') === fit
                    ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                    : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                }`}
              >
                {fit}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#93A3BD]">Image Opacity</span>
              <span className="font-mono text-[#EEF2F7]">{background.imageOpacity ?? 100}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={background.imageOpacity ?? 100}
              onChange={(e) => patch({ imageOpacity: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                patch({ imageOpacity: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[10px]">
              <span className="text-[#93A3BD]">Background Blur</span>
              <span className="font-mono text-[#EEF2F7]">{background.imageBlur ?? 0}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={background.imageBlur ?? 0}
              onChange={(e) => patch({ imageBlur: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                patch({ imageBlur: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px]">
              <span className="text-[#93A3BD]">Color Overlay</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label="Background overlay color"
                  value={background.overlayColor || '#071126'}
                  onChange={(e) => patch({ overlayColor: e.target.value })}
                  className="w-5 h-4 rounded border border-[#23314C] bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[#EEF2F7]">{background.overlayOpacity ?? 0}%</span>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              step={1}
              value={background.overlayOpacity ?? 0}
              onChange={(e) => patch({ overlayOpacity: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                patch({ overlayOpacity: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Stage Vignette */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#93A3BD]">Stage Vignette</span>
          <span className="font-mono text-[#EEF2F7]">{background.vignette ?? 0}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={background.vignette ?? 0}
          onChange={(e) => patch({ vignette: Number(e.target.value) }, false)}
          onPointerUp={(e) =>
            patch({ vignette: Number((e.target as HTMLInputElement).value) }, true)
          }
          className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
        />
      </div>
    </div>
  );
};
