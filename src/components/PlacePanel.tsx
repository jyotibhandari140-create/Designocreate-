import React from 'react';
import {
  AlignHorizontalDistributeCenter,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalDistributeCenter,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Compass,
  FlipHorizontal,
  FlipVertical,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { AlignAction } from '../engine/alignMath';
import type { AspectRatio, Layer } from '../engine/types';

interface PlacePanelProps {
  selectedLayerIds: string[];
  layers: Layer[];
  aspectRatio: AspectRatio;
  showSafeAreas?: boolean;
  onToggleSafeAreas?: () => void;
  onAlignAction: (action: AlignAction) => void;
  onResetPosition?: () => void;
  onFitToCanvas?: () => void;
}

export const PlacePanel: React.FC<PlacePanelProps> = ({
  selectedLayerIds,
  layers,
  aspectRatio,
  showSafeAreas = false,
  onToggleSafeAreas,
  onAlignAction,
  onResetPosition,
  onFitToCanvas,
}) => {
  const selectedCount = selectedLayerIds.length;
  const isMulti = selectedCount > 1;

  return (
    <div data-testid="place-panel" className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Compass className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Place & Alignment</span>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#121A2B] text-[#93A3BD] border border-[#23314C]">
          {selectedCount === 0
            ? 'No layer selected'
            : isMulti
            ? `${selectedCount} layers selected`
            : 'Single layer (Canvas mode)'}
        </span>
      </div>

      {/* Align Grid */}
      <section className="space-y-2 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#EEF2F7]">
            {isMulti ? 'Align Relative to Selection' : 'Align Relative to Canvas'}
          </span>
          <span className="text-[9px] uppercase tracking-wider text-[#64748B] font-mono">
            {aspectRatio}
          </span>
        </div>

        {/* Horizontal Alignment */}
        <div>
          <span className="text-[10px] text-[#93A3BD] block mb-1">Horizontal</span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="align-left-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('left')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignHorizontalJustifyStart className="w-3.5 h-3.5" />
              <span>Left</span>
            </button>
            <button
              type="button"
              data-testid="align-center-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('center')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" />
              <span>Center</span>
            </button>
            <button
              type="button"
              data-testid="align-right-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('right')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignHorizontalJustifyEnd className="w-3.5 h-3.5" />
              <span>Right</span>
            </button>
          </div>
        </div>

        {/* Vertical Alignment */}
        <div className="pt-1">
          <span className="text-[10px] text-[#93A3BD] block mb-1">Vertical</span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-testid="align-top-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('top')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignVerticalJustifyStart className="w-3.5 h-3.5" />
              <span>Top</span>
            </button>
            <button
              type="button"
              data-testid="align-middle-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('middle')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
              <span>Middle</span>
            </button>
            <button
              type="button"
              data-testid="align-bottom-btn"
              disabled={selectedCount === 0}
              onClick={() => onAlignAction('bottom')}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] hover:text-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <AlignVerticalJustifyEnd className="w-3.5 h-3.5" />
              <span>Bottom</span>
            </button>
          </div>
        </div>
      </section>

      {/* Distribution (enabled for 3+ layers) */}
      <section className="space-y-2 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#EEF2F7]">Distribute Spacing</span>
          <span className="text-[10px] text-[#93A3BD]">Requires 3+ layers</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="distribute-h-btn"
            disabled={selectedCount < 3}
            onClick={() => onAlignAction('distributeH')}
            className="h-8 px-2.5 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#38BDF8] hover:text-[#38BDF8] text-[#EEF2F7] disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
          >
            <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
            <span>Distribute Horizontally</span>
          </button>
          <button
            type="button"
            data-testid="distribute-v-btn"
            disabled={selectedCount < 3}
            onClick={() => onAlignAction('distributeV')}
            className="h-8 px-2.5 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#38BDF8] hover:text-[#38BDF8] text-[#EEF2F7] disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
          >
            <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
            <span>Distribute Vertically</span>
          </button>
        </div>
      </section>

      {/* Quick Transform & Stage Helpers */}
      <section className="space-y-2 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <span className="text-[11px] font-medium text-[#EEF2F7] block">Quick Transform</span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="flip-h-btn"
            disabled={selectedCount === 0}
            onClick={() => onAlignAction('flipH')}
            className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
          >
            <FlipHorizontal className="w-3.5 h-3.5" />
            <span>Flip Horizontal</span>
          </button>
          <button
            type="button"
            data-testid="flip-v-btn"
            disabled={selectedCount === 0}
            onClick={() => onAlignAction('flipV')}
            className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
          >
            <FlipVertical className="w-3.5 h-3.5" />
            <span>Flip Vertical</span>
          </button>
          {onResetPosition && (
            <button
              type="button"
              data-testid="center-stage-btn"
              disabled={selectedCount === 0}
              onClick={onResetPosition}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <Move className="w-3.5 h-3.5" />
              <span>Center Stage</span>
            </button>
          )}
          {onFitToCanvas && (
            <button
              type="button"
              data-testid="fit-canvas-btn"
              disabled={selectedCount === 0}
              onClick={onFitToCanvas}
              className="h-8 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-[#EEF2F7] disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 text-[11px] font-medium transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fit Canvas</span>
            </button>
          )}
        </div>
      </section>

      {/* Broadcast Safe Area Guides Overlay */}
      {onToggleSafeAreas && (
        <section className="p-3 rounded-xl bg-[#090D16] border border-[#23314C] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#F59E22]" />
            <div>
              <span className="text-[11px] font-medium text-[#EEF2F7] block">
                Broadcast Safe Guides
              </span>
              <span className="text-[10px] text-[#93A3BD]">
                90% Action Safe · 80% Title Safe
              </span>
            </div>
          </div>
          <button
            type="button"
            data-testid="toggle-safe-areas-btn"
            onClick={onToggleSafeAreas}
            className={`h-7 px-2.5 rounded-lg text-[10px] font-medium border transition-colors ${
              showSafeAreas
                ? 'bg-[#F59E22]/15 border-[#F59E22] text-[#F59E22]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {showSafeAreas ? 'Visible' : 'Hidden'}
          </button>
        </section>
      )}
    </div>
  );
};
