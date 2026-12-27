import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Clapperboard } from 'lucide-react';
import { CAMERA_MOVES, type ApplyCameraMoveOptions } from '../engine/cameraMoves';
import type {
  CameraMoveDirection,
  CameraMoveId,
  CameraRig,
} from '../engine/types';

interface CameraMovesSectionProps {
  camera: CameraRig;
  duration: number;
  onApplyCameraMove: (moveId: CameraMoveId, options?: ApplyCameraMoveOptions) => void;
  compact?: boolean;
}

const DIRECTION_OPTIONS: { id: CameraMoveDirection; label: string }[] = [
  { id: 'in', label: 'In' },
  { id: 'out', label: 'Out' },
  { id: 'up', label: 'Up' },
  { id: 'down', label: 'Down' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
];

export const CameraMovesSection: React.FC<CameraMovesSectionProps> = ({
  camera,
  duration,
  onApplyCameraMove,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(true);
  const safeDur = Math.max(0.5, Number(duration.toFixed(2)) || 6);

  const activeMove = camera.cameraMove;
  const activeMoveId: CameraMoveId = activeMove?.moveId ?? 'none';
  const activeDef = useMemo(
    () => CAMERA_MOVES.find((m) => m.id === activeMoveId) ?? CAMERA_MOVES[0],
    [activeMoveId],
  );

  const currentDirection: CameraMoveDirection =
    activeMove?.direction ?? activeDef.defaultDirection;
  const currentIntensity = activeMove?.intensity ?? 1;
  const currentSpeed = activeMove?.speed ?? 1;
  const currentStart = Math.max(0, Math.min(safeDur - 0.25, activeMove?.startTime ?? 0));
  const currentEnd = Math.max(
    currentStart + 0.25,
    Math.min(safeDur, activeMove?.endTime ?? safeDur),
  );

  const reApplyWith = (patch: Partial<ApplyCameraMoveOptions>) => {
    if (activeMoveId === 'none') return;
    const isSpeedChange = patch.speed !== undefined && patch.endTime === undefined;
    onApplyCameraMove(activeMoveId, {
      direction: patch.direction ?? currentDirection,
      intensity: patch.intensity ?? currentIntensity,
      speed: patch.speed ?? currentSpeed,
      startTime: patch.startTime ?? currentStart,
      // Let applyCameraMove recompute End (s) from Speed when the user adjusts Speed
      endTime: isSpeedChange ? undefined : (patch.endTime ?? currentEnd),
    });
  };

  return (
    <div
      className="rounded-lg bg-[#101829] border border-[#23314C] overflow-hidden"
      data-testid="camera-moves-section"
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-[#152036] transition-colors"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Clapperboard className="w-3.5 h-3.5 text-[#23E2B8] shrink-0" />
          <span className="text-[11px] font-semibold text-[#EEF2F7] truncate">
            Camera Moves ({CAMERA_MOVES.length})
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-medium text-[#23E2B8] max-w-[110px] truncate">
            {activeDef.label}
          </span>
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-[#93A3BD]" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-[#93A3BD]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="px-2.5 pb-2.5 pt-1 space-y-2.5 border-t border-[#1E2B44]">
          <div
            className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2'} gap-1 max-h-56 overflow-y-auto overscroll-contain touch-pan-y pr-0.5`}
            role="listbox"
            aria-label="Camera move presets"
          >
            {CAMERA_MOVES.map((move) => {
              const isSelected = move.id === activeMoveId;
              return (
                <button
                  key={move.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`cam-move-${move.id}`}
                  title={move.description}
                  onClick={() =>
                    onApplyCameraMove(move.id, {
                      direction: move.defaultDirection,
                      intensity: currentIntensity,
                      speed: currentSpeed,
                      startTime: currentStart,
                      endTime: undefined,
                    })
                  }
                  className={`min-h-[30px] px-2 py-1 rounded-md border text-[10px] font-medium text-left leading-tight transition-colors ${
                    isSelected
                      ? 'bg-[#23E2B8]/15 border-[#23E2B8] text-[#23E2B8]'
                      : 'bg-[#121A2B] border-[#23314C] text-[#D6E0F0] hover:border-[#23E2B8]/60 hover:text-[#EEF2F7]'
                  }`}
                >
                  {move.label}
                </button>
              );
            })}
          </div>

          {activeMoveId !== 'none' && (
            <div
              className="p-2 rounded-md bg-[#090D16] border border-[#1E2B44] space-y-2"
              data-testid="camera-move-params"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[#CBD5E1] truncate">
                  {activeDef.label}
                </span>
                <button
                  type="button"
                  data-testid="cam-move-clear-btn"
                  onClick={() => onApplyCameraMove('none')}
                  className="text-[10px] font-medium text-[#93A3BD] hover:text-[#EF4444] transition-colors shrink-0"
                >
                  Clear Move
                </button>
              </div>
              <p className="text-[10px] text-[#8194B2] leading-snug">
                {activeDef.description}
              </p>

              {activeDef.supportsDirection && (() => {
                const allowed = activeDef.supportedDirections;
                const dirs = allowed
                  ? DIRECTION_OPTIONS.filter((d) => allowed.includes(d.id))
                  : DIRECTION_OPTIONS;
                return (
                  <div className="space-y-1">
                    <span className="text-[10px] text-[#93A3BD] block">Direction</span>
                    <div
                      className={`grid gap-1 ${
                        dirs.length <= 2 ? 'grid-cols-2' : dirs.length <= 4 ? 'grid-cols-4' : 'grid-cols-6'
                      }`}
                    >
                      {dirs.map((dir) => (
                        <button
                          key={dir.id}
                          type="button"
                          data-testid={`cam-move-dir-${dir.id}`}
                          aria-pressed={currentDirection === dir.id}
                          onClick={() => reApplyWith({ direction: dir.id })}
                          className={`h-6 rounded text-[10px] font-medium border transition-colors ${
                            currentDirection === dir.id
                              ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                              : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                          }`}
                        >
                          {dir.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5 block">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#93A3BD]">Intensity</span>
                    <span className="font-mono text-[#EEF2F7] tabular-nums">
                      {currentIntensity.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="cam-move-intensity"
                    aria-label="Camera move intensity"
                    min={0.25}
                    max={2}
                    step={0.05}
                    value={currentIntensity}
                    onChange={(e) => reApplyWith({ intensity: Number(e.target.value) })}
                    className="w-full h-1.5"
                  />
                </label>

                <label className="space-y-0.5 block">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#93A3BD]">Speed</span>
                    <span className="font-mono text-[#EEF2F7] tabular-nums">
                      {currentSpeed.toFixed(2)}×
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid="cam-move-speed"
                    aria-label="Camera move speed"
                    min={0.25}
                    max={3}
                    step={0.05}
                    value={currentSpeed}
                    onChange={(e) => reApplyWith({ speed: Number(e.target.value) })}
                    className="w-full h-1.5"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5 block">
                  <span className="text-[10px] text-[#93A3BD]">Start (s)</span>
                  <input
                    type="number"
                    data-testid="cam-move-start"
                    aria-label="Camera move start time in seconds"
                    min={0}
                    max={Math.max(0, Number((currentEnd - 0.25).toFixed(2)))}
                    step={0.1}
                    value={Number(currentStart.toFixed(2))}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const nextStart = Math.max(0, Math.min(currentEnd - 0.25, raw));
                      reApplyWith({ startTime: nextStart });
                    }}
                    className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] font-mono text-[11px] tabular-nums text-[#EEF2F7]"
                  />
                </label>
                <label className="space-y-0.5 block">
                  <span className="text-[10px] text-[#93A3BD]">End (s)</span>
                  <input
                    type="number"
                    data-testid="cam-move-end"
                    aria-label="Camera move end time in seconds"
                    min={Math.min(safeDur, Number((currentStart + 0.25).toFixed(2)))}
                    max={safeDur}
                    step={0.1}
                    value={Number(currentEnd.toFixed(2))}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      if (!Number.isFinite(raw)) return;
                      const nextEnd = Math.max(currentStart + 0.25, Math.min(safeDur, raw));
                      reApplyWith({ endTime: nextEnd });
                    }}
                    className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] font-mono text-[11px] tabular-nums text-[#EEF2F7]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
