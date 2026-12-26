import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop as CropIcon, RotateCcw, X } from 'lucide-react';
import { resolveVideoSampleTime } from '../engine/timelineMath';
import {
  computeCenteredAspectCrop,
  computeCroppedWorldSize,
  isFullCrop,
  normalizeCropRect,
  updateCropRectByHandle,
  type CropHandle,
} from '../engine/transformMath';
import type { ImageLayer, MediaCrop, VideoLayer } from '../engine/types';

interface CropModalProps {
  layer: ImageLayer | VideoLayer;
  currentTime: number;
  onApply: (crop: MediaCrop | undefined, size: { width: number; height: number }) => void;
  onCancel: () => void;
}

const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '9:16', label: '9:16', ratio: 9 / 16 },
];

export const CropModal: React.FC<CropModalProps> = ({
  layer,
  currentTime,
  onApply,
  onCancel,
}) => {
  const mediaWrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [crop, setCrop] = useState<MediaCrop>(() => normalizeCropRect(layer.content.crop));
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 16, h: 9 });
  const [activePreset, setActivePreset] = useState<string>('free');
  const [mediaLoaded, setMediaLoaded] = useState(false);

  const dragRef = useRef<{
    pointerId: number;
    handle: CropHandle;
    startClientX: number;
    startClientY: number;
    startCrop: MediaCrop;
    boxWidth: number;
    boxHeight: number;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  useEffect(() => {
    if (layer.type !== 'video') return;
    const el = videoRef.current;
    if (!el) return;
    const sample = resolveVideoSampleTime(layer, currentTime);
    const seek = () => {
      try {
        el.currentTime = Math.max(0, Math.min(el.duration || layer.content.sourceDuration, sample.sourceTime));
      } catch {
        // Ignore seek failure
      }
    };
    if (el.readyState >= 1) seek();
    else el.addEventListener('loadedmetadata', seek, { once: true });
  }, [layer, currentTime]);

  const startDrag = (e: React.PointerEvent, handle: CropHandle) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const wrap = mediaWrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    e.preventDefault();
    e.stopPropagation();

    dragRef.current = {
      pointerId: e.pointerId,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
      boxWidth: rect.width,
      boxHeight: rect.height,
    };

    const handleMove = (mv: PointerEvent) => {
      const s = dragRef.current;
      if (!s || mv.pointerId !== s.pointerId) return;
      if (mv.cancelable) mv.preventDefault();
      const dxNorm = (mv.clientX - s.startClientX) / s.boxWidth;
      const dyNorm = (mv.clientY - s.startClientY) / s.boxHeight;
      const next = updateCropRectByHandle({
        startCrop: s.startCrop,
        handle: s.handle,
        dxNorm,
        dyNorm,
      });
      setCrop(next);
      if (s.handle !== 'move') {
        setActivePreset('free');
      }
    };

    const handleEnd = (ev: PointerEvent) => {
      const s = dragRef.current;
      if (!s || ev.pointerId !== s.pointerId) return;
      dragRef.current = null;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
  };

  const handleSelectPreset = (presetId: string, ratio: number | null) => {
    setActivePreset(presetId);
    if (ratio === null) {
      return;
    }
    setCrop(computeCenteredAspectCrop(naturalSize.w, naturalSize.h, ratio));
  };

  const handleReset = () => {
    setActivePreset('free');
    setCrop({ x: 0, y: 0, width: 1, height: 1 });
  };

  const handleConfirm = () => {
    const normalized = normalizeCropRect(crop);
    const nextSize = computeCroppedWorldSize({
      naturalWidth: naturalSize.w,
      naturalHeight: naturalSize.h,
      crop: normalized,
      currentWidth: layer.content.width,
      currentHeight: layer.content.height,
    });
    onApply(isFullCrop(normalized) ? undefined : normalized, nextSize);
  };

  const croppedPxW = Math.max(1, Math.round(naturalSize.w * crop.width));
  const croppedPxH = Math.max(1, Math.round(naturalSize.h * crop.height));

  const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

  const handles: Array<{
    key: Exclude<CropHandle, 'move'>;
    style: React.CSSProperties;
    cursor: string;
    isCorner: boolean;
  }> = [
    { key: 'nw', style: { left: '0%', top: '0%' }, cursor: 'nwse-resize', isCorner: true },
    { key: 'ne', style: { left: '100%', top: '0%' }, cursor: 'nesw-resize', isCorner: true },
    { key: 'se', style: { left: '100%', top: '100%' }, cursor: 'nwse-resize', isCorner: true },
    { key: 'sw', style: { left: '0%', top: '100%' }, cursor: 'nesw-resize', isCorner: true },
    { key: 'n', style: { left: '50%', top: '0%' }, cursor: 'ns-resize', isCorner: false },
    { key: 's', style: { left: '50%', top: '100%' }, cursor: 'ns-resize', isCorner: false },
    { key: 'w', style: { left: '0%', top: '50%' }, cursor: 'ew-resize', isCorner: false },
    { key: 'e', style: { left: '100%', top: '50%' }, cursor: 'ew-resize', isCorner: false },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop media"
      data-testid="crop-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#101829] border border-[#23314C] shadow-2xl overflow-hidden dc-modal-in">
        {/* Header */}
        <div className="shrink-0 px-4 py-3 border-b border-[#23314C] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <CropIcon className="w-4 h-4 text-[#23E2B8] shrink-0" />
            <h2 className="font-display font-semibold text-sm text-[#EEF2F7] truncate">
              Crop · {layer.name}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close crop dialog"
            onClick={onCancel}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Crop Canvas */}
        <div className="flex-1 min-h-[220px] bg-[#070B14] p-4 sm:p-6 flex items-center justify-center overflow-hidden">
          <div
            ref={mediaWrapRef}
            data-testid="crop-media-frame"
            data-crop-x={crop.x.toFixed(3)}
            data-crop-y={crop.y.toFixed(3)}
            data-crop-w={crop.width.toFixed(3)}
            data-crop-h={crop.height.toFixed(3)}
            className="relative inline-block max-w-full max-h-[54dvh] select-none touch-none"
          >
            {layer.type === 'image' ? (
              <img
                src={layer.content.src}
                alt={layer.name}
                draggable={false}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
                    setMediaLoaded(true);
                  }
                }}
                className="block max-w-full max-h-[54dvh] w-auto h-auto object-contain rounded-sm pointer-events-none"
              />
            ) : (
              <video
                ref={videoRef}
                src={layer.content.src}
                muted
                playsInline
                preload="auto"
                crossOrigin="anonymous"
                onLoadedData={(e) => {
                  const vid = e.currentTarget;
                  if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                    setNaturalSize({ w: vid.videoWidth, h: vid.videoHeight });
                    setMediaLoaded(true);
                  }
                }}
                className="block max-w-full max-h-[54dvh] w-auto h-auto object-contain rounded-sm pointer-events-none"
              />
            )}

            {/* Dark Exterior Scrims (4 non-overlapping bands) */}
            <div
              className="pointer-events-none absolute left-0 right-0 top-0 bg-black/60"
              style={{ height: pct(crop.y) }}
            />
            <div
              className="pointer-events-none absolute left-0 right-0 bottom-0 bg-black/60"
              style={{ height: pct(Math.max(0, 1 - crop.y - crop.height)) }}
            />
            <div
              className="pointer-events-none absolute left-0 bg-black/60"
              style={{ top: pct(crop.y), height: pct(crop.height), width: pct(crop.x) }}
            />
            <div
              className="pointer-events-none absolute right-0 bg-black/60"
              style={{
                top: pct(crop.y),
                height: pct(crop.height),
                width: pct(Math.max(0, 1 - crop.x - crop.width)),
              }}
            />

            {/* Active Crop Window */}
            <div
              data-testid="crop-selection-box"
              style={{
                left: pct(crop.x),
                top: pct(crop.y),
                width: pct(crop.width),
                height: pct(crop.height),
              }}
              onPointerDown={(e) => startDrag(e, 'move')}
              className="absolute border-[1.75px] border-[#23E2B8] cursor-move touch-none shadow-[0_0_0_1px_rgba(9,13,22,0.75)]"
            >
              {/* Rule-of-thirds guides */}
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
                <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
                <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
                <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
              </div>

              {/* Corner & Edge Handles */}
              {handles.map(({ key, style, cursor, isCorner }) => (
                <button
                  key={key}
                  type="button"
                  tabIndex={-1}
                  data-testid={`crop-handle-${key}`}
                  aria-label={`Adjust crop ${key.toUpperCase()}`}
                  onPointerDown={(e) => startDrag(e, key)}
                  style={{
                    ...style,
                    transform: 'translate(-50%, -50%)',
                    cursor,
                  }}
                  className="absolute w-7 h-7 flex items-center justify-center touch-none focus:outline-none group"
                >
                  {isCorner ? (
                    <span className="block w-3 h-3 rounded-[2px] bg-[#EEF2F7] border-[1.75px] border-[#23E2B8] shadow-md group-hover:scale-125 transition-transform" />
                  ) : (
                    <span
                      className={`block rounded-full bg-[#EEF2F7] border border-[#23E2B8] shadow-md group-hover:scale-125 transition-transform ${
                        key === 'n' || key === 's' ? 'w-5 h-1.5' : 'w-1.5 h-5'
                      }`}
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Presets & Readout */}
        <div className="shrink-0 px-4 py-2.5 bg-[#0E1422] border-t border-[#23314C] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {ASPECT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`crop-preset-${preset.id}`}
                onClick={() => handleSelectPreset(preset.id, preset.ratio)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                  activePreset === preset.id
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'bg-[#182338] text-[#CBD5E1] hover:bg-[#223250]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="font-mono text-[11px] text-[#93A3BD] tabular-nums">
            {mediaLoaded
              ? `${croppedPxW} × ${croppedPxH} px`
              : `${Math.round(crop.width * 100)}% × ${Math.round(crop.height * 100)}%`}
          </div>
        </div>

        {/* Footer Controls */}
        <div className="shrink-0 px-4 py-3 border-t border-[#23314C] bg-[#101829] flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="crop-reset-btn"
            onClick={handleReset}
            className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="crop-cancel-btn"
              onClick={onCancel}
              className="h-9 px-3.5 rounded-lg bg-[#182338] hover:bg-[#223250] text-xs font-medium text-[#CBD5E1] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="crop-apply-btn"
              onClick={handleConfirm}
              className="h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-xs font-semibold text-[#090D16] inline-flex items-center gap-1.5 transition-colors"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
