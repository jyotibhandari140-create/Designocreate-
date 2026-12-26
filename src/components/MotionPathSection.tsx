import React from 'react';
import { ArrowLeftRight, Diamond, Eye, EyeOff, Play, Spline, Trash2 } from 'lucide-react';
import { evaluateTrack, findKeyframeAtTime, roundTo, upsertKeyframe } from '../engine/animation';
import {
  MOTION_PATH_PRESETS,
  createMotionPathPreset,
  reversePath,
  togglePathClosed,
  type MotionPathPresetId,
} from '../engine/pathMath';
import type { Layer, LayerMotionPath, MotionPathLoopMode } from '../engine/types';

interface MotionPathSectionProps {
  layer: Layer;
  currentTime: number;
  projectDuration: number;
  editingMotionPath: boolean;
  onUpdateMotionPath: (patch: Partial<LayerMotionPath> | null, commit?: boolean) => void;
  onToggleProgressKeyframe: () => void;
  onSetProgressValue: (value: number, commit?: boolean) => void;
  onToggleEditOnStage: () => void;
}

export const MotionPathSection: React.FC<MotionPathSectionProps> = ({
  layer,
  currentTime,
  projectDuration,
  editingMotionPath,
  onUpdateMotionPath,
  onToggleProgressKeyframe,
  onSetProgressValue,
  onToggleEditOnStage,
}) => {
  const mp = layer.motionPath;
  const hasPath = Boolean(mp && mp.path && mp.path.points.length >= 2);
  const progress = mp
    ? evaluateTrack(mp.keyframes?.progress, currentTime, mp.progress ?? 0)
    : 0;
  const onProgressKf = Boolean(findKeyframeAtTime(mp?.keyframes?.progress, currentTime));

  const applyPreset = (id: MotionPathPresetId) => {
    const path = createMotionPathPreset(id);
    const t0 = layer.inPoint;
    const t1 = Math.min(projectDuration, Math.max(t0 + 0.5, layer.outPoint));
    const keys = upsertKeyframe(
      upsertKeyframe([], t0, 0, 'easeInOut', projectDuration),
      t1,
      100,
      'easeInOut',
      projectDuration,
    );
    onUpdateMotionPath(
      {
        enabled: true,
        path,
        progress: 0,
        autoOrient: mp?.autoOrient ?? false,
        orientOffset: mp?.orientOffset ?? 0,
        loopMode: id === 'orbit' || id === 'infinity' ? 'loop' : mp?.loopMode ?? 'once',
        speed: mp?.speed ?? 1,
        showPath: true,
        keyframes: { progress: keys },
      },
      true,
    );
  };

  const animateFullPath = () => {
    if (!mp) return;
    const t0 = layer.inPoint;
    const t1 = Math.min(projectDuration, Math.max(t0 + 0.5, layer.outPoint));
    const keys = upsertKeyframe(
      upsertKeyframe([], t0, 0, 'easeInOut', projectDuration),
      t1,
      100,
      'easeInOut',
      projectDuration,
    );
    onUpdateMotionPath({ enabled: true, keyframes: { progress: keys } }, true);
  };

  return (
    <div className="space-y-3" data-testid="motion-path-section">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93A3BD]">
          <Spline className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Motion Path</span>
        </div>
        {hasPath && mp && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onUpdateMotionPath({ showPath: !mp.showPath }, true)}
              title={mp.showPath ? 'Hide path curve' : 'Show path curve'}
              className="h-6 w-6 rounded inline-flex items-center justify-center bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]"
            >
              {mp.showPath ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            </button>
            <button
              type="button"
              data-testid="motion-path-toggle"
              aria-pressed={mp.enabled}
              onClick={() => onUpdateMotionPath({ enabled: !mp.enabled }, true)}
              className={`h-6 px-2 rounded text-[10px] font-semibold border ${
                mp.enabled
                  ? 'bg-[#23E2B8]/15 border-[#23E2B8]/60 text-[#23E2B8]'
                  : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
              }`}
            >
              {mp.enabled ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              data-testid="motion-path-clear"
              aria-label="Clear motion path"
              onClick={() => onUpdateMotionPath(null, true)}
              className="h-6 w-6 rounded inline-flex items-center justify-center bg-[#121A2B] border border-[#23314C] text-[#EF4444]/80 hover:text-[#EF4444]"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1.5">
        {MOTION_PATH_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            data-testid={`path-preset-${preset.id}`}
            onClick={() => applyPreset(preset.id)}
            className="h-7 px-1.5 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/70 hover:text-[#23E2B8] text-[10px] font-medium text-[#D6E0F0] transition-colors truncate"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {hasPath && mp && (
        <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-3">
          {/* Edit on Stage & Animate */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="motion-path-edit-btn"
              aria-pressed={editingMotionPath}
              onClick={onToggleEditOnStage}
              className={`h-7 px-2 rounded-md text-[11px] font-semibold border transition-colors ${
                editingMotionPath
                  ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                  : 'bg-[#121A2B] border-[#23314C] text-[#23E2B8] hover:bg-[#182338]'
              }`}
            >
              {editingMotionPath ? 'Done Editing' : 'Edit on Stage'}
            </button>
            <button
              type="button"
              data-testid="motion-path-animate-btn"
              onClick={animateFullPath}
              className="h-7 px-2 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#F59E22]/70 text-[#F59E22] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
            >
              <Play className="w-3 h-3" />
              <span>0% → 100%</span>
            </button>
          </div>

          {/* Progress Slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#93A3BD]">Progress</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] tabular-nums text-[#EEF2F7]">
                  {roundTo(progress, 0)}%
                </span>
                <button
                  type="button"
                  data-testid="motion-path-progress-kf"
                  aria-pressed={onProgressKf}
                  aria-label="Toggle motion path progress keyframe"
                  onClick={onToggleProgressKeyframe}
                  className={`w-6 h-6 rounded inline-flex items-center justify-center ${
                    onProgressKf
                      ? 'text-[#F59E22] bg-[#F59E22]/15'
                      : 'text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338]'
                  }`}
                >
                  <Diamond className={`w-3 h-3 ${onProgressKf ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
            <input
              type="range"
              data-testid="motion-path-progress-slider"
              min={0}
              max={100}
              step={1}
              value={progress}
              onChange={(e) => onSetProgressValue(Number(e.target.value), false)}
              onPointerUp={(e) =>
                onSetProgressValue(Number((e.target as HTMLInputElement).value), true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>

          {/* Loop mode & Speed */}
          <div className="space-y-1.5">
            <span className="text-[11px] text-[#93A3BD]">Loop Mode</span>
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0E1422] border border-[#23314C]">
              {(['once', 'loop', 'pingpong'] as MotionPathLoopMode[]).map((lm) => (
                <button
                  key={lm}
                  type="button"
                  aria-pressed={mp.loopMode === lm}
                  onClick={() => onUpdateMotionPath({ loopMode: lm }, true)}
                  className={`h-6 rounded text-[10px] font-semibold capitalize ${
                    mp.loopMode === lm
                      ? 'bg-[#23E2B8] text-[#090D16]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {lm === 'pingpong' ? 'Ping-Pong' : lm}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#93A3BD]">Speed</span>
              <span className="font-mono text-[11px] text-[#EEF2F7]">{roundTo(mp.speed, 2)}x</span>
            </div>
            <input
              type="range"
              min={0.25}
              max={3.5}
              step={0.05}
              value={mp.speed}
              onChange={(e) => onUpdateMotionPath({ speed: Number(e.target.value) }, false)}
              onPointerUp={(e) =>
                onUpdateMotionPath({ speed: Number((e.target as HTMLInputElement).value) }, true)
              }
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
            />
          </div>

          {/* Auto-Orient & Path Utilities */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1E2B44]">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#D6E0F0] cursor-pointer">
              <input
                type="checkbox"
                checked={mp.autoOrient}
                onChange={(e) => onUpdateMotionPath({ autoOrient: e.target.checked }, true)}
                className="accent-[#23E2B8]"
              />
              <span>Auto-Orient</span>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateMotionPath({ path: reversePath(mp.path) }, true)}
                className="h-6 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Rev</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateMotionPath({ path: togglePathClosed(mp.path) }, true)}
                className="h-6 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7]"
              >
                {mp.path.closed ? 'Open' : 'Close'}
              </button>
            </div>
          </div>

          {/* Bezier Curve & Anchor Controls */}
          <div className="space-y-1.5 pt-1 border-t border-[#1E2B44]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-[#93A3BD]">
                Curve Points ({mp.path.points.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="motion-path-smooth-all"
                  onClick={() => {
                    const pts = mp.path.points;
                    const nextPts = pts.map((pt, i) => {
                      const prev = pts[(i - 1 + pts.length) % pts.length];
                      const next = pts[(i + 1) % pts.length];
                      const dx = (next.x - prev.x) * 0.25;
                      const dy = (next.y - prev.y) * 0.25;
                      return {
                        ...pt,
                        inX: roundTo(-dx, 2),
                        inY: roundTo(-dy, 2),
                        outX: roundTo(dx, 2),
                        outY: roundTo(dy, 2),
                      };
                    });
                    onUpdateMotionPath({ path: { ...mp.path, points: nextPts } }, true);
                  }}
                  className="h-5 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#23E2B8] hover:bg-[#182338]"
                >
                  Smooth
                </button>
                <button
                  type="button"
                  data-testid="motion-path-linear-all"
                  onClick={() => {
                    const nextPts = mp.path.points.map((pt) => ({
                      ...pt,
                      inX: 0,
                      inY: 0,
                      outX: 0,
                      outY: 0,
                    }));
                    onUpdateMotionPath({ path: { ...mp.path, points: nextPts } }, true);
                  }}
                  className="h-5 px-1.5 rounded bg-[#121A2B] border border-[#23314C] text-[9px] text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                >
                  Corner
                </button>
              </div>
            </div>
            <div className="max-h-24 overflow-y-auto space-y-1 pr-0.5">
              {mp.path.points.map((pt, idx) => (
                <div key={pt.id} className="grid grid-cols-5 gap-1 items-center text-[10px]">
                  <span className="text-[#93A3BD] font-mono">P{idx + 1}</span>
                  <input
                    type="number"
                    step={0.2}
                    aria-label={`Point ${idx + 1} X`}
                    value={roundTo(pt.x, 2)}
                    onChange={(e) => {
                      const vx = Number(e.target.value);
                      if (!Number.isFinite(vx)) return;
                      onUpdateMotionPath(
                        {
                          path: {
                            ...mp.path,
                            points: mp.path.points.map((p) => (p.id === pt.id ? { ...p, x: vx } : p)),
                          },
                        },
                        true,
                      );
                    }}
                    className="col-span-2 h-6 px-1.5 rounded bg-[#0E1422] border border-[#23314C] text-[#EEF2F7] font-mono"
                  />
                  <input
                    type="number"
                    step={0.2}
                    aria-label={`Point ${idx + 1} Y`}
                    value={roundTo(pt.y, 2)}
                    onChange={(e) => {
                      const vy = Number(e.target.value);
                      if (!Number.isFinite(vy)) return;
                      onUpdateMotionPath(
                        {
                          path: {
                            ...mp.path,
                            points: mp.path.points.map((p) => (p.id === pt.id ? { ...p, y: vy } : p)),
                          },
                        },
                        true,
                      );
                    }}
                    className="col-span-2 h-6 px-1.5 rounded bg-[#0E1422] border border-[#23314C] text-[#EEF2F7] font-mono"
                  />
                </div>
              ))}
            </div>
          </div>

          {mp.autoOrient && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#93A3BD]">Orient Offset</span>
                <span className="font-mono text-[11px] text-[#EEF2F7]">
                  {roundTo(mp.orientOffset, 0)}°
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={mp.orientOffset}
                onChange={(e) =>
                  onUpdateMotionPath({ orientOffset: Number(e.target.value) }, false)
                }
                onPointerUp={(e) =>
                  onUpdateMotionPath(
                    { orientOffset: Number((e.target as HTMLInputElement).value) },
                    true,
                  )
                }
                className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#23E2B8] cursor-pointer"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
