import React from 'react';
import {
  Diamond,
  FlipHorizontal2,
  PersonStanding,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_STICKMAN_POSE,
  STICKMAN_ANIMATION_PRESETS,
  buildPoseAnimationKeyframes,
  clonePose,
  evaluateStickmanPose,
  mirrorPoseHorizontally,
  removePoseKeyframe,
  upsertPoseKeyframe,
  type StickmanPresetId,
} from '../engine/stickman';
import type { StickmanLayer, StickmanLayerContent } from '../engine/types';

interface StickmanControlsProps {
  layer: StickmanLayer;
  currentTime: number;
  duration: number;
  isEditingJoints: boolean;
  onToggleEditJoints: () => void;
  onSeekTo?: (time: number) => void;
  onChange: (patch: Partial<StickmanLayerContent>, commit?: boolean) => void;
}

export const StickmanControls: React.FC<StickmanControlsProps> = ({
  layer,
  currentTime,
  duration,
  isEditingJoints,
  onToggleEditJoints,
  onSeekTo,
  onChange,
}) => {
  const c = layer.content;
  const activePose = evaluateStickmanPose(c, currentTime);
  const keyframes = c.poseKeyframes ?? [];

  const handleRecordKeyframe = () => {
    const next = upsertPoseKeyframe(keyframes, currentTime, activePose, 'easeInOut', duration);
    onChange({ poseKeyframes: next, pose: clonePose(activePose) }, true);
  };

  const handleApplyPreset = (preset: StickmanPresetId) => {
    const next = buildPoseAnimationKeyframes(activePose, preset, currentTime, duration);
    onChange({ poseKeyframes: next }, true);
  };

  const handleMirror = () => {
    const mirrored = mirrorPoseHorizontally(activePose);
    const nextKfs =
      keyframes.length > 0
        ? upsertPoseKeyframe(keyframes, currentTime, mirrored, 'easeInOut', duration)
        : keyframes;
    onChange({ pose: mirrored, poseKeyframes: nextKfs }, true);
  };

  const handleResetBase = () => {
    const base = c.basePose ? clonePose(c.basePose) : clonePose(DEFAULT_STICKMAN_POSE);
    onChange({ pose: base, poseKeyframes: [] }, true);
  };

  return (
    <section
      data-testid="stickman-controls"
      className="space-y-3 pt-3 border-t border-[#23314C]"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <PersonStanding className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#93A3BD]">
            Stickman Pose
          </span>
        </div>
        <span className="text-[10px] font-mono text-[#64748B]">
          {c.role === 'photo-overlay' ? 'Photo Rig' : 'Character'}
        </span>
      </div>

      {/* Edit Joints on Stage */}
      <button
        type="button"
        data-testid="stickman-edit-joints-btn"
        onClick={onToggleEditJoints}
        className={`w-full h-8 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
          isEditingJoints
            ? 'bg-[#23E2B8] text-[#090D16]'
            : 'bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/50 text-[#23E2B8]'
        }`}
      >
        <PersonStanding className="w-3.5 h-3.5" />
        {isEditingJoints ? 'Done Editing Joints' : 'Edit Joints on Stage'}
      </button>

      {/* Pose Keyframing */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="stickman-record-kf-btn"
          onClick={handleRecordKeyframe}
          className="flex-1 h-7 rounded-md bg-[#F59E22]/15 hover:bg-[#F59E22]/25 border border-[#F59E22]/50 text-[#F59E22] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
        >
          <Diamond className="w-3 h-3 fill-current" />
          Keyframe Pose
        </button>
        <button
          type="button"
          onClick={handleMirror}
          title="Mirror pose horizontally"
          className="h-7 px-2 rounded-md border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-[10px] font-medium inline-flex items-center gap-1"
        >
          <FlipHorizontal2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={handleResetBase}
          title="Reset to original detected pose"
          className="h-7 px-2 rounded-md border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-[10px] font-medium inline-flex items-center gap-1"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Animation Presets */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-semibold text-[#93A3BD]">Pose Animations</div>
        <div className="grid grid-cols-3 gap-1.5">
          {STICKMAN_ANIMATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`stickman-preset-${preset.id}`}
              onClick={() => handleApplyPreset(preset.id)}
              title={preset.description}
              className="h-7 rounded-md border border-[#23314C] bg-[#141E33] hover:border-[#23E2B8]/60 hover:text-[#23E2B8] text-[10px] font-semibold text-[#CBD5E1] transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Keyframe list */}
      {keyframes.length > 0 && (
        <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2 space-y-1 max-h-28 overflow-y-auto">
          <div className="text-[10px] font-semibold text-[#93A3BD] mb-1">
            Pose Keyframes ({keyframes.length})
          </div>
          {keyframes.map((kf) => (
            <div
              key={kf.id}
              className="flex items-center justify-between gap-2 text-[10px] px-1.5 py-0.5 rounded hover:bg-[#141E33]"
            >
              <button
                type="button"
                onClick={() => onSeekTo?.(kf.time)}
                className="font-mono text-[#23E2B8] hover:underline"
              >
                {kf.time.toFixed(2)}s
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange({ poseKeyframes: removePoseKeyframe(keyframes, kf.id) }, true)
                }
                aria-label={`Delete pose keyframe at ${kf.time.toFixed(2)}s`}
                className="text-[#64748B] hover:text-[#F87171]"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Appearance Controls */}
      <div className="space-y-2 pt-2 border-t border-[#1E2B44]">
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[10px] text-[#93A3BD]">
            <span>Skeleton Color</span>
            <input
              type="color"
              value={c.strokeColor}
              onChange={(e) => onChange({ strokeColor: e.target.value })}
              className="w-full h-7 rounded cursor-pointer bg-transparent"
            />
          </label>
          <label className="space-y-1 text-[10px] text-[#93A3BD]">
            <span>Joint Color</span>
            <input
              type="color"
              value={c.jointColor}
              onChange={(e) => onChange({ jointColor: e.target.value })}
              className="w-full h-7 rounded cursor-pointer bg-transparent"
            />
          </label>
        </div>

        <label className="block space-y-1">
          <div className="flex justify-between text-[10px] text-[#93A3BD]">
            <span>Stroke Width</span>
            <span className="font-mono">{c.strokeWidth}px</span>
          </div>
          <input
            type="range"
            min={2}
            max={20}
            value={c.strokeWidth}
            onChange={(e) => onChange({ strokeWidth: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between text-[10px] text-[#93A3BD]">
            <span>Head Size</span>
            <span className="font-mono">{c.headRadius}px</span>
          </div>
          <input
            type="range"
            min={12}
            max={60}
            value={c.headRadius}
            onChange={(e) => onChange({ headRadius: Number(e.target.value) })}
            className="w-full"
          />
        </label>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => onChange({ showJoints: !c.showJoints }, true)}
            className={`h-7 rounded border font-semibold ${
              c.showJoints
                ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                : 'border-[#23314C] bg-[#141E33] text-[#93A3BD]'
            }`}
          >
            Joints {c.showJoints ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ headFilled: !c.headFilled }, true)}
            className={`h-7 rounded border font-semibold ${
              c.headFilled
                ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                : 'border-[#23314C] bg-[#141E33] text-[#93A3BD]'
            }`}
          >
            {c.headFilled ? 'Filled Head' : 'Outline Head'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ showLabels: !c.showLabels }, true)}
            className={`h-7 rounded border font-semibold ${
              c.showLabels
                ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                : 'border-[#23314C] bg-[#141E33] text-[#93A3BD]'
            }`}
          >
            Labels {c.showLabels ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => onChange({ shadow: !c.shadow }, true)}
            className={`h-7 rounded border font-semibold ${
              c.shadow
                ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                : 'border-[#23314C] bg-[#141E33] text-[#93A3BD]'
            }`}
          >
            Shadow {c.shadow ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </section>
  );
};
