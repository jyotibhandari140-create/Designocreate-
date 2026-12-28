import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  GripHorizontal,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EASING_OPTIONS } from '../engine/easing';
import { findAdjacentClipPairs } from '../engine/layerOps';
import {
  COMBINED_TRANSITION_BUNDLES,
  DEFAULT_LAYER_TRANSITION,
  DIRECTION_LABELS,
  TRANSITION_CATEGORIES,
  TRANSITION_DND_MIME,
  filterTransitionsByCategory,
  getTransitionPresetMeta,
  normalizeTransitionTypeAndDirection,
  setActiveTransitionDragPayload,
  type CombinedTransitionBundle,
  type TransitionDropPayload,
  type TransitionPreset,
} from '../engine/transitions';
import type {
  EasingType,
  Layer,
  LayerTransitionConfig,
  LayerTransitionType,
  TransitionCategoryId,
  TransitionDirection,
} from '../engine/types';

interface TransitionsPanelProps {
  layer: Layer | null;
  layers?: readonly Layer[];
  onUpdateTransition: (layerId: string, patch: Partial<LayerTransitionConfig>) => void;
  onApplyBetweenClips?: (
    leftLayerId: string,
    rightLayerId: string,
    opts: {
      type: LayerTransitionType;
      duration: number;
      direction: TransitionDirection;
      easing: EasingType;
      intensity: number;
    },
  ) => void;
  onApplyCombinedBundle?: (
    layerId: string,
    bundle: CombinedTransitionBundle,
    overrides?: { durationScale?: number; intensity?: number },
  ) => void;
  onPreviewTransition?: (
    phase: 'in' | 'out' | 'between',
    pair?: { leftLayerId: string; rightLayerId: string },
  ) => void;
}

const TransitionSvgPreview: React.FC<{ id: LayerTransitionType; active: boolean }> = ({
  id,
  active,
}) => {
  const stroke = active ? '#23E2B8' : '#93A3BD';
  const accent = active ? '#F59E22' : '#475569';
  switch (id) {
    case 'none':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="11" height="14" rx="1.5" fill="none" stroke={stroke} strokeWidth="1.5" />
          <rect x="15" y="3" width="11" height="14" rx="1.5" fill={accent} fillOpacity="0.45" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'fade':
    case 'crossDissolve':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="14" height="14" rx="2" fill={stroke} fillOpacity="0.35" />
          <rect x="12" y="3" width="14" height="14" rx="2" fill={accent} fillOpacity="0.55" stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case 'wipe':
    case 'reveal':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="24" height="14" rx="2" fill="none" stroke={stroke} strokeWidth="1.4" />
          <polygon points="3,4 17,4 12,16 3,16" fill={stroke} fillOpacity="0.5" />
          <line x1="17" y1="3" x2="12" y2="17" stroke={accent} strokeWidth="1.8" />
        </svg>
      );
    case 'slide':
    case 'push':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="4" width="10" height="12" rx="1.5" fill={accent} fillOpacity="0.45" stroke={stroke} strokeWidth="1.3" />
          <path d="M14 10h10M20 6l4 4-4 4" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'zoomIn':
    case 'zoomOut':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="3" y="2" width="22" height="16" rx="2" fill="none" stroke={stroke} strokeOpacity="0.45" strokeWidth="1.2" />
          <rect x="8" y="6" width="12" height="8" rx="1.5" fill={accent} fillOpacity="0.4" stroke={stroke} strokeWidth="1.6" />
        </svg>
      );
    case 'spin':
    case 'wipeRadial':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <path d="M14 3a7 7 0 1 1-6.1 3.6" fill="none" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <polygon points="8,3 11,8 5,8" fill={accent} />
        </svg>
      );
    case 'blur':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <circle cx="10" cy="10" r="5" fill={stroke} fillOpacity="0.3" />
          <circle cx="15" cy="10" r="5" fill={accent} fillOpacity="0.4" />
          <circle cx="19" cy="10" r="3.5" fill={stroke} fillOpacity="0.7" />
        </svg>
      );
    case 'flash':
    case 'lightLeak':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <circle cx="14" cy="10" r="6" fill={accent} fillOpacity="0.45" />
          <path d="M14 2v16M6 10h16M8.5 4.5l11 11M19.5 4.5l-11 11" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'split':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="9" height="14" rx="1.5" fill={stroke} fillOpacity="0.5" />
          <rect x="17" y="3" width="9" height="14" rx="1.5" fill={stroke} fillOpacity="0.5" />
          <line x1="14" y1="2" x2="14" y2="18" stroke={accent} strokeWidth="1.6" strokeDasharray="2 2" />
        </svg>
      );
    case 'glitch':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="4" y="3" width="16" height="3.5" rx="1" fill={stroke} />
          <rect x="9" y="8.2" width="16" height="3.5" rx="1" fill={accent} />
          <rect x="3" y="13.5" width="14" height="3.5" rx="1" fill={stroke} fillOpacity="0.7" />
        </svg>
      );
    case 'iris':
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <rect x="2" y="3" width="24" height="14" rx="2" fill={stroke} fillOpacity="0.2" stroke={stroke} strokeWidth="1.2" />
          <circle cx="14" cy="10" r="4.5" fill={accent} fillOpacity="0.55" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
          <circle cx="7" cy="7" r="2" fill={stroke} />
          <circle cx="14" cy="6" r="1.5" fill={accent} />
          <circle cx="12" cy="13" r="2" fill={stroke} />
          <circle cx="20" cy="11" r="2.2" fill={accent} />
        </svg>
      );
  }
};

export const TransitionsPanel: React.FC<TransitionsPanelProps> = ({
  layer,
  layers = [],
  onUpdateTransition,
  onApplyBetweenClips,
  onApplyCombinedBundle,
  onPreviewTransition,
}) => {
  const [category, setCategory] = useState<TransitionCategoryId>('in');
  const [targetPhase, setTargetPhase] = useState<'in' | 'out'>('in');
  const [searchQuery, setSearchQuery] = useState('');
  const [betweenPairKey, setBetweenPairKey] = useState<string>('');
  const [betweenDuration, setBetweenDuration] = useState(0.65);
  const [betweenDirection, setBetweenDirection] = useState<TransitionDirection>('left');
  const [betweenEasing, setBetweenEasing] = useState<EasingType>('easeInOut');
  const [betweenIntensity, setBetweenIntensity] = useState(80);
  const [betweenSelectedType, setBetweenSelectedType] =
    useState<LayerTransitionType>('crossDissolve');

  const visualLayers = useMemo(() => layers.filter((l) => l.type !== 'audio'), [layers]);
  const adjacentPairs = useMemo(() => findAdjacentClipPairs(visualLayers), [visualLayers]);

  const activePair = useMemo(() => {
    if (adjacentPairs.length === 0) return null;
    if (betweenPairKey) {
      const matched = adjacentPairs.find(
        (p) => `${p.leftLayer.id}__${p.rightLayer.id}` === betweenPairKey,
      );
      if (matched) return matched;
    }
    if (layer) {
      const related = adjacentPairs.find(
        (p) => p.leftLayer.id === layer.id || p.rightLayer.id === layer.id,
      );
      if (related) return related;
    }
    return adjacentPairs[0];
  }, [adjacentPairs, betweenPairKey, layer]);

  const effectivePhase: 'in' | 'out' =
    category === 'in' ? 'in' : category === 'out' ? 'out' : targetPhase;

  const presets = useMemo(
    () => (category === 'combined' ? [] : filterTransitionsByCategory(category, searchQuery)),
    [category, searchQuery],
  );

  const filteredCombinedBundles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return COMBINED_TRANSITION_BUNDLES;
    return COMBINED_TRANSITION_BUNDLES.filter(
      (b) => b.label.toLowerCase().includes(q) || b.description.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const trans = layer?.transition ?? DEFAULT_LAYER_TRANSITION;
  const activeType =
    effectivePhase === 'in' ? trans.inType : trans.outType;
  const { canonicalType: activeCanonicalType, direction: activeDirection } =
    normalizeTransitionTypeAndDirection(
      activeType,
      effectivePhase === 'in' ? trans.inDirection : trans.outDirection,
    );
  const activeDuration = effectivePhase === 'in' ? trans.inDuration : trans.outDuration;
  const activeEasing = effectivePhase === 'in' ? trans.inEasing : trans.outEasing;
  const activeIntensity =
    effectivePhase === 'in' ? (trans.inIntensity ?? 75) : (trans.outIntensity ?? 75);

  const currentMeta = getTransitionPresetMeta(
    category === 'between' ? betweenSelectedType : activeCanonicalType,
  );

  const applyPresetToLayer = (preset: TransitionPreset, phaseOverride?: 'in' | 'out') => {
    const phase = phaseOverride ?? effectivePhase;
    if (category === 'between') {
      setBetweenSelectedType(preset.id);
      setBetweenDirection(preset.defaultDirection);
      setBetweenDuration(preset.defaultDuration);
      if (activePair && onApplyBetweenClips) {
        onApplyBetweenClips(activePair.leftLayer.id, activePair.rightLayer.id, {
          type: preset.id,
          duration: preset.defaultDuration,
          direction: preset.defaultDirection,
          easing: betweenEasing,
          intensity: betweenIntensity,
        });
      }
      return;
    }

    if (!layer || layer.type === 'audio') return;
    if (phase === 'in') {
      onUpdateTransition(layer.id, {
        inType: preset.id,
        inDirection: preset.defaultDirection,
        inDuration: preset.id === 'none' ? trans.inDuration : preset.defaultDuration,
      });
    } else {
      onUpdateTransition(layer.id, {
        outType: preset.id,
        outDirection: preset.defaultDirection,
        outDuration: preset.id === 'none' ? trans.outDuration : preset.defaultDuration,
      });
    }
  };

  const handleDragStartPreset = (
    e: React.DragEvent<HTMLDivElement>,
    preset: TransitionPreset,
  ) => {
    const mode: TransitionDropPayload['mode'] =
      category === 'between' ? 'between' : effectivePhase;
    const payload: TransitionDropPayload = {
      type: preset.id,
      mode,
      duration: preset.defaultDuration,
      direction: preset.defaultDirection,
      easing: mode === 'out' ? 'easeIn' : 'easeOut',
      intensity: 80,
    };
    setActiveTransitionDragPayload(payload);
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(TRANSITION_DND_MIME, JSON.stringify(payload));
  };

  const handleDragStartBundle = (
    e: React.DragEvent<HTMLDivElement>,
    bundle: CombinedTransitionBundle,
  ) => {
    const payload: TransitionDropPayload = {
      type: bundle.inType,
      mode: 'combined',
      duration: bundle.inDuration,
      direction: bundle.inDirection,
      easing: bundle.inEasing,
      intensity: bundle.intensity,
      outType: bundle.outType,
      outDirection: bundle.outDirection,
      outDuration: bundle.outDuration,
      outEasing: bundle.outEasing,
    };
    setActiveTransitionDragPayload(payload);
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(TRANSITION_DND_MIME, JSON.stringify(payload));
  };

  const hasVisualLayer = Boolean(layer && layer.type !== 'audio');

  return (
    <div data-testid="transitions-panel" className="space-y-3.5">
      {/* Header & Global Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7] min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#23E2B8] shrink-0" />
          <span className="truncate">
            {hasVisualLayer ? `Transitions · ${layer?.name}` : 'Transitions Library'}
          </span>
        </div>
        {hasVisualLayer && layer && (
          <button
            type="button"
            data-testid="transitions-reset-btn"
            onClick={() => onUpdateTransition(layer.id, { ...DEFAULT_LAYER_TRANSITION })}
            aria-label="Reset layer transitions"
            className="h-6 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#23E2B8] inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Active In/Out Summary Chips on Selected Layer */}
      {hasVisualLayer && layer && (
        <div className="p-2 rounded-lg bg-[#090D16] border border-[#23314C] space-y-1.5">
          <div className="flex items-center justify-between gap-1 text-[10px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-[#23E2B8]/15 text-[#23E2B8] font-mono">
                IN
              </span>
              <span className="text-[#EEF2F7] font-medium truncate">
                {trans.inType === 'none'
                  ? 'None'
                  : `${getTransitionPresetMeta(trans.inType).label} (${trans.inDuration.toFixed(1)}s)`}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {trans.inType !== 'none' && onPreviewTransition && (
                <button
                  type="button"
                  data-testid="transitions-preview-in-btn"
                  onClick={() => onPreviewTransition('in')}
                  aria-label="Preview In transition"
                  className="p-1 rounded text-[#23E2B8] hover:bg-[#182338]"
                >
                  <Play className="w-3 h-3" />
                </button>
              )}
              {trans.inType !== 'none' && (
                <button
                  type="button"
                  data-testid="transitions-remove-in-btn"
                  onClick={() => onUpdateTransition(layer.id, { inType: 'none' })}
                  aria-label="Remove In transition"
                  className="p-1 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between gap-1 text-[10px] pt-1 border-t border-[#182338]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="px-1.5 py-0.5 rounded bg-[#F59E22]/15 text-[#F59E22] font-mono">
                OUT
              </span>
              <span className="text-[#EEF2F7] font-medium truncate">
                {trans.outType === 'none'
                  ? 'None'
                  : `${getTransitionPresetMeta(trans.outType).label} (${trans.outDuration.toFixed(1)}s)`}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {trans.outType !== 'none' && onPreviewTransition && (
                <button
                  type="button"
                  data-testid="transitions-preview-out-btn"
                  onClick={() => onPreviewTransition('out')}
                  aria-label="Preview Out transition"
                  className="p-1 rounded text-[#F59E22] hover:bg-[#182338]"
                >
                  <Play className="w-3 h-3" />
                </button>
              )}
              {trans.outType !== 'none' && (
                <button
                  type="button"
                  data-testid="transitions-remove-out-btn"
                  onClick={() => onUpdateTransition(layer.id, { outType: 'none' })}
                  aria-label="Remove Out transition"
                  className="p-1 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search Transitions */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          data-testid="transitions-search-input"
          aria-label="Search transitions"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search fade, dissolve, wipe, glitch…"
          className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
        />
      </div>

      {/* 6 Dedicated Categories */}
      <div
        role="tablist"
        aria-label="Transition categories"
        className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]"
      >
        {TRANSITION_CATEGORIES.map((cat) => {
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              data-testid={`trans-cat-${cat.id}`}
              aria-selected={active}
              title={cat.description}
              onClick={() => {
                setCategory(cat.id);
                if (cat.id === 'in') setTargetPhase('in');
                else if (cat.id === 'out') setTargetPhase('out');
              }}
              className={`h-7 px-1 rounded text-[10px] font-medium whitespace-nowrap truncate transition-colors ${
                active
                  ? 'bg-[#182338] text-[#23E2B8] ring-1 ring-inset ring-[#23E2B8]/40'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {cat.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Phase Target Switch for Camera & Motion / Creative */}
      {(category === 'cameraMotion' || category === 'creative') && (
        <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#090D16] border border-[#23314C]">
          <span className="text-[10px] text-[#93A3BD]">Apply To</span>
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-[#121A2B]">
            <button
              type="button"
              data-testid="trans-phase-in-btn"
              onClick={() => setTargetPhase('in')}
              className={`h-6 px-2.5 rounded text-[10px] font-semibold ${
                effectivePhase === 'in'
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              Entrance (In)
            </button>
            <button
              type="button"
              data-testid="trans-phase-out-btn"
              onClick={() => setTargetPhase('out')}
              className={`h-6 px-2.5 rounded text-[10px] font-semibold ${
                effectivePhase === 'out'
                  ? 'bg-[#F59E22] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              Exit (Out)
            </button>
          </div>
        </div>
      )}

      {/* Between Clips Selector */}
      {category === 'between' && (
        <div className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#23E2B8] inline-flex items-center gap-1">
              <ArrowRightLeft className="w-3 h-3" />
              <span>Bridge Two Clips</span>
            </span>
            {activePair && onPreviewTransition && (
              <button
                type="button"
                data-testid="transitions-preview-between-btn"
                onClick={() =>
                  onPreviewTransition('between', {
                    leftLayerId: activePair.leftLayer.id,
                    rightLayerId: activePair.rightLayer.id,
                  })
                }
                className="text-[10px] text-[#23E2B8] hover:underline inline-flex items-center gap-1"
              >
                <Play className="w-3 h-3" />
                <span>Preview Cut</span>
              </button>
            )}
          </div>
          {adjacentPairs.length === 0 ? (
            <p className="text-[11px] text-[#8194B2] leading-snug">
              Add at least two visual layers on the timeline to bridge transitions between clips.
            </p>
          ) : (
            <>
              <select
                data-testid="between-pair-select"
                aria-label="Clip pair for between transition"
                value={
                  activePair
                    ? `${activePair.leftLayer.id}__${activePair.rightLayer.id}`
                    : ''
                }
                onChange={(e) => setBetweenPairKey(e.target.value)}
                className="w-full h-8 px-2 rounded-md bg-[#121A2B] border border-[#23314C] text-[11px] text-[#EEF2F7]"
              >
                {adjacentPairs.map((pair) => {
                  const key = `${pair.leftLayer.id}__${pair.rightLayer.id}`;
                  return (
                    <option key={key} value={key}>
                      {pair.leftLayer.name} → {pair.rightLayer.name} (
                      {pair.boundaryTime.toFixed(1)}s)
                    </option>
                  );
                })}
              </select>
              {activePair && onApplyBetweenClips && (
                <button
                  type="button"
                  data-testid="apply-between-clips-btn"
                  onClick={() =>
                    onApplyBetweenClips(activePair.leftLayer.id, activePair.rightLayer.id, {
                      type: betweenSelectedType,
                      duration: betweenDuration,
                      direction: betweenDirection,
                      easing: betweenEasing,
                      intensity: betweenIntensity,
                    })
                  }
                  className="w-full h-8 rounded-lg bg-[#23E2B8] hover:bg-[#1ccaa5] text-[#090D16] text-xs font-semibold transition-colors"
                >
                  Apply {getTransitionPresetMeta(betweenSelectedType).label} Between Clips
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Combined In + Out Bundles */}
      {category === 'combined' ? (
        <div className="space-y-1.5">
          {filteredCombinedBundles.map((bundle) => {
            const active =
              hasVisualLayer &&
              trans.inType === bundle.inType &&
              trans.outType === bundle.outType;
            return (
              <div
                key={bundle.id}
                draggable
                onDragStart={(e) => handleDragStartBundle(e, bundle)}
                onDragEnd={() => setActiveTransitionDragPayload(null)}
                className={`rounded-lg border p-2 transition-colors ${
                  active
                    ? 'bg-[#182338] border-[#23E2B8]'
                    : 'bg-[#090D16] border-[#23314C] hover:border-[#23E2B8]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    data-testid={`trans-bundle-${bundle.id}`}
                    disabled={!hasVisualLayer}
                    onClick={() => {
                      if (!layer || !hasVisualLayer) return;
                      if (onApplyCombinedBundle) {
                        onApplyCombinedBundle(layer.id, bundle);
                      } else {
                        onUpdateTransition(layer.id, {
                          inType: bundle.inType,
                          inDirection: bundle.inDirection,
                          inDuration: bundle.inDuration,
                          inEasing: bundle.inEasing,
                          inIntensity: bundle.intensity,
                          outType: bundle.outType,
                          outDirection: bundle.outDirection,
                          outDuration: bundle.outDuration,
                          outEasing: bundle.outEasing,
                          outIntensity: bundle.intensity,
                        });
                      }
                    }}
                    className="flex-1 text-left disabled:opacity-45"
                  >
                    <div className="text-[11px] font-semibold text-[#EEF2F7]">{bundle.label}</div>
                    <div className="text-[10px] text-[#8194B2] leading-snug mt-0.5">
                      {bundle.description}
                    </div>
                  </button>
                  <GripHorizontal
                    className="w-3.5 h-3.5 text-[#5E708F] shrink-0 mt-0.5 cursor-grab"
                    aria-hidden="true"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Transition Presets Grid (supports Click & HTML5 Drag onto Timeline Clip) */
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] text-[#8194B2]">
            <span>
              {TRANSITION_CATEGORIES.find((c) => c.id === category)?.label} ({presets.length})
            </span>
            <span>Click or drag to clip</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto dc-panel-scroll pr-0.5">
            {presets.map((p) => {
              const isSelected =
                category === 'between'
                  ? betweenSelectedType === p.id
                  : hasVisualLayer && activeCanonicalType === p.id;
              return (
                <div
                  key={`${category}-${p.id}`}
                  draggable={p.id !== 'none'}
                  onDragStart={(e) => handleDragStartPreset(e, p)}
                  onDragEnd={() => setActiveTransitionDragPayload(null)}
                  className={`rounded-lg border transition-colors ${
                    isSelected
                      ? effectivePhase === 'out' && category !== 'between'
                        ? 'bg-[#182338] border-[#F59E22] text-[#F59E22]'
                        : 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                      : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#334155]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={
                      category === 'between'
                        ? `trans-between-${p.id}`
                        : `trans-${effectivePhase}-${p.id}`
                    }
                    disabled={category !== 'between' && !hasVisualLayer}
                    onClick={() => applyPresetToLayer(p)}
                    title={p.description}
                    className="w-full p-2 text-left flex items-center gap-2 disabled:opacity-45"
                  >
                    <TransitionSvgPreview id={p.id} active={isSelected} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold truncate leading-tight">
                        {p.label}
                      </div>
                      <div className="text-[9px] text-[#64748B] truncate">{p.category}</div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Duration, Direction, Intensity & Easing Controls */}
      {(category === 'between' || (hasVisualLayer && layer && activeCanonicalType !== 'none')) &&
        category !== 'combined' && (
          <section className="p-2.5 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#EEF2F7]">
              <span>
                {category === 'between'
                  ? `Between: ${currentMeta.label}`
                  : `${effectivePhase === 'in' ? 'In' : 'Out'}: ${currentMeta.label}`}
              </span>
              {category !== 'between' && onPreviewTransition && (
                <button
                  type="button"
                  onClick={() => onPreviewTransition(effectivePhase)}
                  className="text-[10px] text-[#23E2B8] hover:underline inline-flex items-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              )}
            </div>

            {/* Duration Slider */}
            <label className="space-y-1 block">
              <div className="flex items-center justify-between text-[10px] text-[#93A3BD]">
                <span>Duration</span>
                <span
                  data-testid="transition-duration-readout"
                  className="font-mono tabular-nums text-[#EEF2F7]"
                >
                  {(category === 'between' ? betweenDuration : activeDuration).toFixed(2)}s
                </span>
              </div>
              <input
                type="range"
                data-testid="transition-duration-slider"
                aria-label="Transition duration"
                min={0.1}
                max={2.5}
                step={0.05}
                value={category === 'between' ? betweenDuration : activeDuration}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (category === 'between') {
                    setBetweenDuration(val);
                  } else if (layer) {
                    onUpdateTransition(
                      layer.id,
                      effectivePhase === 'in' ? { inDuration: val } : { outDuration: val },
                    );
                  }
                }}
                className="w-full"
              />
            </label>

            {/* Direction Selector */}
            {currentMeta.directions.length > 0 && (
              <div className="space-y-1">
                <span className="text-[10px] text-[#93A3BD] block">Direction</span>
                <div className="grid grid-cols-4 gap-1">
                  {currentMeta.directions.map((dir) => {
                    const selected =
                      (category === 'between' ? betweenDirection : activeDirection) === dir;
                    return (
                      <button
                        key={dir}
                        type="button"
                        data-testid={`transition-dir-${dir}`}
                        aria-pressed={selected}
                        onClick={() => {
                          if (category === 'between') {
                            setBetweenDirection(dir);
                          } else if (layer) {
                            onUpdateTransition(
                              layer.id,
                              effectivePhase === 'in' ? { inDirection: dir } : { outDirection: dir },
                            );
                          }
                        }}
                        className={`h-6 px-1 rounded text-[10px] font-medium border truncate ${
                          selected
                            ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                            : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                        }`}
                      >
                        {DIRECTION_LABELS[dir]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Intensity Slider */}
            {currentMeta.supportsIntensity && (
              <label className="space-y-1 block">
                <div className="flex items-center justify-between text-[10px] text-[#93A3BD]">
                  <span>Intensity</span>
                  <span className="font-mono tabular-nums text-[#EEF2F7]">
                    {Math.round(category === 'between' ? betweenIntensity : activeIntensity)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="transition-intensity-slider"
                  aria-label="Transition intensity"
                  min={15}
                  max={150}
                  step={5}
                  value={category === 'between' ? betweenIntensity : activeIntensity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (category === 'between') {
                      setBetweenIntensity(val);
                    } else if (layer) {
                      onUpdateTransition(
                        layer.id,
                        effectivePhase === 'in' ? { inIntensity: val } : { outIntensity: val },
                      );
                    }
                  }}
                  className="w-full"
                />
              </label>
            )}

            {/* Easing Select */}
            <label className="space-y-1 block">
              <span className="text-[10px] text-[#93A3BD]">Easing Curve</span>
              <select
                data-testid="transition-easing-select"
                aria-label="Transition easing"
                value={category === 'between' ? betweenEasing : activeEasing}
                onChange={(e) => {
                  const val = e.target.value as EasingType;
                  if (category === 'between') {
                    setBetweenEasing(val);
                  } else if (layer) {
                    onUpdateTransition(
                      layer.id,
                      effectivePhase === 'in' ? { inEasing: val } : { outEasing: val },
                    );
                  }
                }}
                className="w-full h-7 px-2 rounded bg-[#121A2B] border border-[#23314C] text-[11px] text-[#EEF2F7]"
              >
                {EASING_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </section>
        )}

      {!hasVisualLayer && category !== 'between' && (
        <p className="text-[11px] text-[#8194B2] text-center px-2">
          Select a visual layer on the stage or drag any transition card onto a timeline clip.
        </p>
      )}
    </div>
  );
};
