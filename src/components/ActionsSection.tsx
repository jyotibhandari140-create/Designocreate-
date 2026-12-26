import React, { useState } from 'react';
import { AlignCenter, ArrowLeftRight, Trash2, Zap } from 'lucide-react';
import { ANIMATION_ACTIONS, type ActionCategory } from '../engine/actions';
import type { EasingType, Layer } from '../engine/types';

interface ActionsSectionProps {
  layer: Layer;
  currentTime: number;
  onApplyAction: (opts: {
    actionId: string;
    startMode: 'in' | 'playhead' | 'out';
    duration: number;
    intensity: number;
    easing: EasingType;
    motionBlur?: boolean;
  }) => void;
  onReverseKeyframes: () => void;
  onCenterLayer: () => void;
  onClearLayerKeyframes: () => void;
}

export const ActionsSection: React.FC<ActionsSectionProps> = ({
  layer,
  onApplyAction,
  onReverseKeyframes,
  onCenterLayer,
  onClearLayerKeyframes,
}) => {
  const [category, setCategory] = useState<ActionCategory>('entrance');
  const [duration, setDuration] = useState(0.9);
  const [intensity, setIntensity] = useState(1.0);
  const [easing, setEasing] = useState<EasingType>('easeInOut');
  const [startMode, setStartMode] = useState<'in' | 'playhead' | 'out'>('playhead');
  const [motionBlur, setMotionBlur] = useState(false);

  const items = ANIMATION_ACTIONS.filter((a) => a.category === category);
  const hasAnyKeys =
    Object.values(layer.keyframes).some((t) => t && t.length > 0) ||
    Object.values(layer.effectKeyframes ?? {}).some((t) => t && t.length > 0);

  return (
    <div className="space-y-3" data-testid="actions-section">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#93A3BD]">
        <Zap className="w-3.5 h-3.5 text-[#F59E22]" />
        <span>Animation Actions</span>
      </div>

      {/* Category tabs */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#101829] border border-[#23314C]">
        {(['entrance', 'emphasis', 'exit'] as ActionCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            data-testid={`action-cat-${cat}`}
            aria-pressed={category === cat}
            onClick={() => {
              setCategory(cat);
              setStartMode(cat === 'entrance' ? 'in' : cat === 'exit' ? 'out' : 'playhead');
            }}
            className={`h-7 rounded-md text-[10px] font-semibold capitalize transition-colors ${
              category === cat
                ? 'bg-[#F59E22] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Tuning controls */}
      <div className="p-2.5 rounded-lg bg-[#101829] border border-[#23314C] space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-[#93A3BD]">
              <span>Duration</span>
              <span className="font-mono text-[#EEF2F7]">{duration.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={3.5}
              step={0.1}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#F59E22] cursor-pointer"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] text-[#93A3BD]">
              <span>Intensity</span>
              <span className="font-mono text-[#EEF2F7]">{intensity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
              className="w-full h-1.5 rounded-lg appearance-none bg-[#1E2B44] accent-[#F59E22] cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Action start timing"
            value={startMode}
            onChange={(e) => setStartMode(e.target.value as 'in' | 'playhead' | 'out')}
            className="h-7 px-2 rounded bg-[#0E1422] border border-[#23314C] text-[10px] text-[#EEF2F7]"
          >
            <option value="in">At In Point</option>
            <option value="playhead">At Playhead</option>
            <option value="out">Before Out</option>
          </select>
          <select
            aria-label="Action easing"
            value={easing}
            onChange={(e) => setEasing(e.target.value as EasingType)}
            className="h-7 px-2 rounded bg-[#0E1422] border border-[#23314C] text-[10px] text-[#EEF2F7]"
          >
            <option value="easeInOut">Ease In/Out</option>
            <option value="easeOut">Ease Out</option>
            <option value="easeIn">Ease In</option>
            <option value="bezier">Smooth Bezier</option>
            <option value="hold">Hold / Step</option>
            <option value="linear">Linear</option>
          </select>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[10px] text-[#D6E0F0] cursor-pointer pt-0.5">
          <input
            type="checkbox"
            data-testid="action-motion-blur-toggle"
            checked={motionBlur}
            onChange={(e) => setMotionBlur(e.target.checked)}
            className="accent-[#23E2B8]"
          />
          <span>Add Motion Blur Trail</span>
        </label>
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-3 gap-1.5">
        {items.map((action) => (
          <button
            key={action.id}
            type="button"
            data-testid={`action-btn-${action.id}`}
            title={action.description}
            onClick={() =>
              onApplyAction({ actionId: action.id, startMode, duration, intensity, easing, motionBlur })
            }
            className="h-8 px-1.5 rounded-md bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[10px] font-medium text-[#EEF2F7] transition-colors truncate"
          >
            {action.label}
          </button>
        ))}
      </div>

      {/* Quick utility actions */}
      <div className="grid grid-cols-3 gap-1.5 pt-1">
        <button
          type="button"
          onClick={onCenterLayer}
          className="h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center justify-center gap-1"
        >
          <AlignCenter className="w-3 h-3" />
          <span>Center</span>
        </button>
        <button
          type="button"
          disabled={!hasAnyKeys}
          onClick={onReverseKeyframes}
          className="h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] disabled:opacity-40 text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center justify-center gap-1"
        >
          <ArrowLeftRight className="w-3 h-3" />
          <span>Reverse</span>
        </button>
        <button
          type="button"
          disabled={!hasAnyKeys}
          onClick={onClearLayerKeyframes}
          className="h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] disabled:opacity-40 text-[10px] text-[#EF4444]/85 inline-flex items-center justify-center gap-1"
        >
          <Trash2 className="w-3 h-3" />
          <span>Clear Keys</span>
        </button>
      </div>
    </div>
  );
};
