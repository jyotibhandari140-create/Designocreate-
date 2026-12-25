import React, { useState } from 'react';
import { Settings2, X } from 'lucide-react';
import {
  MAX_TIMELINE_ZOOM,
  MIN_TIMELINE_ZOOM,
  partsToSeconds,
  secondsToParts,
} from '../engine/timelineMath';

export type TrackDensity = 'standard' | 'compact';

interface TimelineSettingsModalProps {
  duration: number;
  fps: number;
  snapEnabled: boolean;
  trackDensity: TrackDensity;
  pxPerSec: number;
  onApply: (settings: {
    duration: number;
    fps: number;
    snapEnabled: boolean;
    trackDensity: TrackDensity;
    pxPerSec: number;
  }) => void;
  onFitView: () => void;
  onClose: () => void;
}

const FPS_OPTIONS = [20, 24, 25, 30, 48, 60];

export const TimelineSettingsModal: React.FC<TimelineSettingsModalProps> = ({
  duration,
  fps,
  snapEnabled,
  trackDensity,
  pxPerSec,
  onApply,
  onFitView,
  onClose,
}) => {
  const [nextFps, setNextFps] = useState<number>(fps || 30);
  const initialParts = secondsToParts(duration, fps || 30);
  const [minutes, setMinutes] = useState<number>(initialParts.minutes);
  const [seconds, setSeconds] = useState<number>(initialParts.seconds);
  const [frames, setFrames] = useState<number>(initialParts.frames);
  const [snap, setSnap] = useState<boolean>(snapEnabled);
  const [density, setDensity] = useState<TrackDensity>(trackDensity);
  const [zoom, setZoom] = useState<number>(pxPerSec);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const computedDuration = partsToSeconds(
      {
        minutes: Math.max(0, minutes),
        seconds: Math.max(0, Math.min(59, seconds)),
        frames: Math.max(0, Math.min(nextFps - 1, frames)),
      },
      nextFps,
    );
    onApply({
      duration: computedDuration,
      fps: nextFps,
      snapEnabled: snap,
      trackDensity: density,
      pxPerSec: zoom,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Timeline Settings"
      data-testid="timeline-settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-[#101829] border border-[#23314C] shadow-2xl p-5 space-y-5 text-[#EEF2F7] dc-modal-in"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-[#23E2B8]" />
            <h2 className="font-display font-semibold text-sm">Timeline Settings</h2>
          </div>
          <button
            type="button"
            aria-label="Close timeline settings"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Composition Duration */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[#CBD5E1] block">
            Composition Duration (Min : Sec : Frames)
          </span>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Minutes</span>
              <input
                type="number"
                data-testid="settings-dur-min"
                min={0}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
                className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Seconds</span>
              <input
                type="number"
                data-testid="settings-dur-sec"
                min={0}
                max={59}
                value={seconds}
                onChange={(e) =>
                  setSeconds(Math.max(0, Math.min(59, Math.floor(Number(e.target.value) || 0))))
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Frames</span>
              <input
                type="number"
                data-testid="settings-dur-frames"
                min={0}
                max={nextFps - 1}
                value={frames}
                onChange={(e) =>
                  setFrames(
                    Math.max(0, Math.min(nextFps - 1, Math.floor(Number(e.target.value) || 0))),
                  )
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
              />
            </label>
          </div>
          <p className="text-[11px] text-[#8194B2]">
            Extending composition duration never alters or retimes existing keyframes.
          </p>
        </div>

        {/* Frame Rate & Track Height */}
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <span className="text-xs font-medium text-[#CBD5E1] block">Frame Rate</span>
            <select
              data-testid="settings-fps-select"
              aria-label="Timeline frame rate"
              value={nextFps}
              onChange={(e) => {
                const f = Number(e.target.value);
                setNextFps(f);
                setFrames((prev) => Math.min(f - 1, prev));
              }}
              className="w-full h-9 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
            >
              {FPS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} fps
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[#CBD5E1] block">Track Height</span>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
              {(['standard', 'compact'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  data-testid={`settings-density-${mode}`}
                  onClick={() => setDensity(mode)}
                  className={`h-7 rounded text-[11px] font-medium capitalize transition-colors ${
                    density === mode
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Timeline Zoom */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#CBD5E1]">Timeline Zoom</span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] tabular-nums text-[#23E2B8]">
                {Math.round(zoom)} px/s
              </span>
              <button
                type="button"
                onClick={() => {
                  onFitView();
                  onClose();
                }}
                className="px-2 py-0.5 rounded bg-[#182338] hover:bg-[#223250] text-[10px] font-medium text-[#CBD5E1]"
              >
                Fit View
              </button>
            </div>
          </div>
          <input
            type="range"
            aria-label="Timeline zoom pixels per second"
            min={MIN_TIMELINE_ZOOM}
            max={MAX_TIMELINE_ZOOM}
            step={1}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full"
          />
        </div>

        {/* Snapping Toggle */}
        <label className="flex items-center justify-between p-3 rounded-xl bg-[#090D16] border border-[#23314C] cursor-pointer">
          <div>
            <span className="text-xs font-medium text-[#EEF2F7] block">Frame &amp; Playhead Snapping</span>
            <span className="text-[11px] text-[#8194B2]">
              Snap clip edges, keyframes, and playhead scrubbing to exact frames.
            </span>
          </div>
          <input
            type="checkbox"
            data-testid="settings-snap-checkbox"
            checked={snap}
            onChange={(e) => setSnap(e.target.checked)}
            className="w-4 h-4 accent-[#23E2B8]"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg bg-[#182338] hover:bg-[#223250] text-xs font-medium text-[#CBD5E1]"
          >
            Cancel
          </button>
          <button
            type="submit"
            data-testid="settings-apply-btn"
            className="h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-xs font-semibold text-[#090D16]"
          >
            Apply Settings
          </button>
        </div>
      </form>
    </div>
  );
};
