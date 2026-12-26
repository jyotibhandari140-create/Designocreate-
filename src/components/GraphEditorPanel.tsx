import React, { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Diamond, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { evaluateTrack, sortKeyframes } from '../engine/animation';
import { getBezierForEasing, OVERSHOOT_BEZIER, type BezierTuple } from '../engine/easing';
import { formatRulerTick, getAdaptiveTickStep } from '../engine/timelineMath';
import {
  CAMERA_PROPERTY_LABELS,
  PROPERTY_LABELS,
  type CameraAnimatableProperty,
  type EasingType,
  type Keyframe,
  type Layer,
  type LayerAnimatableProperty,
  type Project,
} from '../engine/types';
import type { SelectedKeyframeRef } from './PropertiesPanel';

export interface GraphEditorHandle {
  fitCurve: () => void;
  applyPresetEasing: (easing: EasingType, bezier?: BezierTuple) => boolean;
}

interface GraphEditorPanelProps {
  project: Project;
  selectedLayer: Layer | null;
  currentTime: number;
  selectedKeyframe: SelectedKeyframeRef | null;
  onSeek: (time: number) => void;
  onSelectKeyframe: (ref: SelectedKeyframeRef | null) => void;
  onToggleKeyframe: (target: 'layer' | 'camera', prop: LayerAnimatableProperty | CameraAnimatableProperty) => void;
  onUpdateKeyframePoint: (
    ref: SelectedKeyframeRef,
    newTime: number,
    newValue: number,
    commit: boolean,
  ) => void;
  onUpdateKeyframeBezier: (
    ref: SelectedKeyframeRef,
    bezier: BezierTuple,
    commit: boolean,
  ) => void;
  onUpdateKeyframeEasing: (ref: SelectedKeyframeRef, easing: EasingType, bezier?: BezierTuple) => void;
  onDeleteKeyframe: (ref: SelectedKeyframeRef) => void;
}

const LAYER_PROPS: { id: LayerAnimatableProperty; short: string }[] = [
  { id: 'x', short: 'X' },
  { id: 'y', short: 'Y' },
  { id: 'z', short: 'Z' },
  { id: 'scale', short: 'Scale' },
  { id: 'rotation', short: 'Rot' },
  { id: 'opacity', short: 'Opacity' },
];

const CAMERA_PROPS: { id: CameraAnimatableProperty; short: string }[] = [
  { id: 'x', short: 'Cam X' },
  { id: 'y', short: 'Cam Y' },
  { id: 'z', short: 'Cam Z' },
  { id: 'targetZ', short: 'Aim Z' },
  { id: 'fov', short: 'FOV' },
  { id: 'roll', short: 'Roll' },
  { id: 'shake', short: 'Shake' },
];

const PRESET_CURVES: { label: string; easing: EasingType; bezier?: BezierTuple }[] = [
  { label: 'Linear', easing: 'linear' },
  { label: 'Ease In', easing: 'easeIn' },
  { label: 'Ease Out', easing: 'easeOut' },
  { label: 'In-Out', easing: 'easeInOut' },
  { label: 'Hold', easing: 'hold' },
  { label: 'Overshoot', easing: 'bezier', bezier: OVERSHOOT_BEZIER },
];

const PAD_LEFT = 46;
const PAD_RIGHT = 18;
const PAD_TOP = 18;
const PAD_BOTTOM = 22;

export const GraphEditorPanel = forwardRef<GraphEditorHandle, GraphEditorPanelProps>(({
  project,
  selectedLayer,
  currentTime,
  selectedKeyframe,
  onSeek,
  onSelectKeyframe,
  onToggleKeyframe,
  onUpdateKeyframePoint,
  onUpdateKeyframeBezier,
  onUpdateKeyframeEasing,
  onDeleteKeyframe,
}, ref) => {
  const [target, setTarget] = useState<'layer' | 'camera'>(selectedLayer ? 'layer' : 'camera');
  const [layerProp, setLayerProp] = useState<LayerAnimatableProperty>('y');
  const [camProp, setCamProp] = useState<CameraAnimatableProperty>('z');
  const [svgBox, setSvgBox] = useState({ width: 800, height: 150 });
  const [zoomYPad, setZoomYPad] = useState(0.28);

  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<
    | {
        kind: 'scrub';
      }
    | {
        kind: 'keyframe';
        kfId: string;
        latestTime: number;
        latestValue: number;
      }
    | {
        kind: 'handle';
        segmentIndex: number;
        kfId: string;
        end: 'start' | 'end';
        t0: number;
        t1: number;
        v0: number;
        v1: number;
        baseBezier: BezierTuple;
        latestBezier: BezierTuple;
      }
    | null
  >(null);

  const effectiveTarget: 'layer' | 'camera' = selectedLayer ? target : 'camera';
  const activeProp: LayerAnimatableProperty | CameraAnimatableProperty =
    effectiveTarget === 'layer' ? layerProp : camProp;

  React.useEffect(() => {
    if (!selectedKeyframe) return;
    if (selectedKeyframe.target === 'camera') {
      const cp = selectedKeyframe.property as CameraAnimatableProperty;
      if (CAMERA_PROPS.some((p) => p.id === cp)) {
        setTarget('camera');
        setCamProp(cp);
      }
    } else if (selectedLayer && selectedKeyframe.layerId === selectedLayer.id) {
      const lp = selectedKeyframe.property as LayerAnimatableProperty;
      if (LAYER_PROPS.some((p) => p.id === lp)) {
        setTarget('layer');
        setLayerProp(lp);
      }
    }
  }, [selectedKeyframe, selectedLayer]);

  const track = useMemo<Keyframe[]>(() => {
    if (effectiveTarget === 'camera') {
      return sortKeyframes(project.camera.keyframes[camProp] ?? []);
    }
    return sortKeyframes(selectedLayer?.keyframes[layerProp] ?? []);
  }, [effectiveTarget, project.camera.keyframes, camProp, selectedLayer, layerProp]);

  const fallbackValue =
    effectiveTarget === 'camera'
      ? (project.camera[camProp] ?? 0)
      : selectedLayer?.transform[layerProp] ?? 0;

  // Measure SVG responsive size
  React.useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setSvgBox({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute Y value domain with headroom for overshoot curves
  const { minVal, maxVal } = useMemo(() => {
    const values = track.map((k) => k.value);
    if (values.length === 0) values.push(fallbackValue);

    // Include curve sample peaks so overshoot stays visible
    const samples = 80;
    for (let i = 0; i <= samples; i++) {
      values.push(evaluateTrack(track, (i / samples) * project.duration, fallbackValue));
    }

    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const span = Math.max(activeProp === 'scale' || activeProp === 'opacity' ? 20 : 1.5, hi - lo);
    lo -= span * zoomYPad;
    hi += span * zoomYPad;
    return { minVal: lo, maxVal: hi };
  }, [track, fallbackValue, project.duration, activeProp, zoomYPad]);

  const plotW = Math.max(60, svgBox.width - PAD_LEFT - PAD_RIGHT);
  const plotH = Math.max(40, svgBox.height - PAD_TOP - PAD_BOTTOM);

  const timeToX = (t: number) => PAD_LEFT + (t / Math.max(0.1, project.duration)) * plotW;
  const xToTime = (x: number) =>
    Math.max(0, Math.min(project.duration, ((x - PAD_LEFT) / plotW) * project.duration));
  const valToY = (v: number) =>
    PAD_TOP + (1 - (v - minVal) / Math.max(1e-5, maxVal - minVal)) * plotH;
  const yToVal = (y: number) =>
    minVal + (1 - (y - PAD_TOP) / plotH) * (maxVal - minVal);

  // Sampled SVG curve polyline
  const curvePathD = useMemo(() => {
    const samples = 140;
    let d = '';
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * project.duration;
      const v = evaluateTrack(track, t, fallbackValue);
      const sx = timeToX(t);
      const sy = valToY(v);
      d += i === 0 ? `M ${sx.toFixed(1)} ${sy.toFixed(1)}` : ` L ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    }
    return d;
  }, [track, fallbackValue, project.duration, svgBox, minVal, maxVal]);

  // Active segment index for tangent handle display
  const activeSegmentIndex = useMemo(() => {
    if (track.length < 2) return -1;
    if (selectedKeyframe) {
      const idx = track.findIndex((k) => k.id === selectedKeyframe.keyframeId);
      if (idx >= 0 && idx < track.length - 1) return idx;
      if (idx === track.length - 1) return idx - 1;
    }
    for (let i = 0; i < track.length - 1; i++) {
      if (currentTime >= track[i].time && currentTime <= track[i + 1].time) return i;
    }
    return 0;
  }, [track, selectedKeyframe, currentTime]);

  const activeStartKf = activeSegmentIndex >= 0 ? track[activeSegmentIndex] : null;
  const activeEndKf = activeSegmentIndex >= 0 ? track[activeSegmentIndex + 1] : null;
  const activeBezier: BezierTuple | null = activeStartKf
    ? getBezierForEasing(activeStartKf.easing, activeStartKf.bezier)
    : null;

  const makeRef = (kfId: string): SelectedKeyframeRef => ({
    target: effectiveTarget,
    ...(effectiveTarget === 'layer' && selectedLayer ? { layerId: selectedLayer.id } : {}),
    property: activeProp,
    keyframeId: kfId,
  });

  useImperativeHandle(
    ref,
    () => ({
      fitCurve: () => setZoomYPad(0.28),
      applyPresetEasing: (easing: EasingType, bezier?: BezierTuple) => {
        if (!activeStartKf) return false;
        onUpdateKeyframeEasing(makeRef(activeStartKf.id), easing, bezier);
        return true;
      },
    }),
    [activeStartKf, effectiveTarget, selectedLayer, activeProp, onUpdateKeyframeEasing],
  );

  const getLocalPointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const { x } = getLocalPointer(e);
    if (x >= PAD_LEFT) {
      dragRef.current = { kind: 'scrub' };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }
      onSeek(xToTime(x));
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { x, y } = getLocalPointer(e);

    if (drag.kind === 'scrub') {
      onSeek(xToTime(x));
      return;
    }

    if (drag.kind === 'keyframe') {
      const nextT = xToTime(x);
      const nextV = yToVal(y);
      drag.latestTime = nextT;
      drag.latestValue = nextV;
      onUpdateKeyframePoint(makeRef(drag.kfId), nextT, nextV, false);
      return;
    }

    if (drag.kind === 'handle') {
      const spanT = Math.max(0.05, drag.t1 - drag.t0);
      const spanV = drag.v1 - drag.v0;
      const safeSpanV = Math.abs(spanV) < 1e-4 ? 1 : spanV;

      const nx = Math.max(0, Math.min(1, (xToTime(x) - drag.t0) / spanT));
      const ny = Math.max(-0.8, Math.min(1.8, (yToVal(y) - drag.v0) / safeSpanV));

      const next: BezierTuple =
        drag.end === 'start'
          ? [nx, ny, drag.latestBezier[2], drag.latestBezier[3]]
          : [drag.latestBezier[0], drag.latestBezier[1], nx, ny];

      drag.latestBezier = next;
      onUpdateKeyframeBezier(makeRef(drag.kfId), next, false);
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (drag.kind === 'keyframe') {
      onUpdateKeyframePoint(makeRef(drag.kfId), drag.latestTime, drag.latestValue, true);
    } else if (drag.kind === 'handle') {
      onUpdateKeyframeBezier(makeRef(drag.kfId), drag.latestBezier, true);
    }
    dragRef.current = null;
  };

  const yTicks = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i <= 3; i++) {
      out.push(minVal + ((maxVal - minVal) * i) / 3);
    }
    return out;
  }, [minVal, maxVal]);

  const timeTickStep = useMemo(() => {
    const pxPerSec = plotW / Math.max(0.5, project.duration);
    return getAdaptiveTickStep(pxPerSec, project.duration, 78).major;
  }, [plotW, project.duration]);
  const xTicks = useMemo(() => {
    const out: number[] = [];
    const count = Math.min(40, Math.floor(project.duration / timeTickStep) + 1);
    for (let i = 0; i <= count; i++) {
      const t = Number((i * timeTickStep).toFixed(2));
      if (t <= project.duration + 0.001) out.push(t);
    }
    return out;
  }, [project.duration, timeTickStep]);

  const propLabel =
    effectiveTarget === 'camera'
      ? CAMERA_PROPERTY_LABELS[camProp]
      : PROPERTY_LABELS[layerProp];

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#090D16]" data-testid="graph-editor">
      {/* Graph Property & Easing Bar */}
      <div className="shrink-0 px-3 py-1.5 border-b border-[#1E2A42] bg-[#0B111E] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedLayer && (
            <div className="flex items-center p-0.5 rounded bg-[#090D16] border border-[#23314C]">
              <button
                type="button"
                onClick={() => setTarget('layer')}
                className={`px-2 py-0.5 text-[11px] rounded font-medium transition-colors ${
                  effectiveTarget === 'layer'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Layer
              </button>
              <button
                type="button"
                onClick={() => setTarget('camera')}
                className={`px-2 py-0.5 text-[11px] rounded font-medium transition-colors ${
                  effectiveTarget === 'camera'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Camera
              </button>
            </div>
          )}

          <div className="flex items-center gap-1">
            {effectiveTarget === 'layer'
              ? LAYER_PROPS.map((p) => {
                  const hasKeys = Boolean(selectedLayer?.keyframes[p.id]?.length);
                  const active = layerProp === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setLayerProp(p.id)}
                      className={`h-6 px-2 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#182338] text-[#EEF2F7] border border-[#23E2B8]/70'
                          : hasKeys
                            ? 'bg-[#121A2B] text-[#F59E22] border border-[#23314C] hover:border-[#F59E22]/50'
                            : 'text-[#93A3BD] hover:text-[#EEF2F7] border border-transparent'
                      }`}
                    >
                      {p.short}
                    </button>
                  );
                })
              : CAMERA_PROPS.map((p) => {
                  const hasKeys = Boolean(project.camera.keyframes[p.id]?.length);
                  const active = camProp === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setCamProp(p.id)}
                      className={`h-6 px-2 rounded text-[11px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#182338] text-[#EEF2F7] border border-[#23E2B8]/70'
                          : hasKeys
                            ? 'bg-[#121A2B] text-[#23E2B8] border border-[#23314C]'
                            : 'text-[#93A3BD] hover:text-[#EEF2F7] border border-transparent'
                      }`}
                    >
                      {p.short}
                    </button>
                  );
                })}
          </div>
        </div>

        {/* Right: Quick Curve Presets + Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {activeStartKf && activeStartKf.easing !== 'hold' && activeBezier && (
            <span className="hidden xl:inline font-mono text-[10px] tabular-nums text-[#93A3BD] mr-1.5">
              bezier({activeBezier.map((n) => n.toFixed(2)).join(', ')})
            </span>
          )}
          {activeStartKf && (
            <div className="flex items-center gap-0.5 mr-1">
              {PRESET_CURVES.map((preset) => {
                const isSelectedPreset =
                  activeStartKf.easing === preset.easing &&
                  (preset.label !== 'Overshoot' ||
                    (activeStartKf.bezier &&
                      Math.abs(activeStartKf.bezier[1] - OVERSHOOT_BEZIER[1]) < 0.05));
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onUpdateKeyframeEasing(
                        makeRef(activeStartKf.id),
                        preset.easing,
                        preset.bezier,
                      )
                    }
                    className={`h-6 px-1.5 rounded text-[10px] font-medium whitespace-nowrap transition-colors ${
                      isSelectedPreset
                        ? 'bg-[#F59E22]/20 text-[#F59E22]'
                        : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleKeyframe(effectiveTarget, activeProp)}
            aria-label={`Add or remove ${propLabel} keyframe`}
            className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[10px] font-medium text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span>Key</span>
          </button>

          {selectedKeyframe && track.some((k) => k.id === selectedKeyframe.keyframeId) && (
            <button
              type="button"
              onClick={() => onDeleteKeyframe(selectedKeyframe)}
              aria-label="Delete selected graph keyframe"
              className="h-6 w-6 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338]"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setZoomYPad(0.28)}
            aria-label="Fit graph curve"
            title="Fit view"
            className="h-6 w-6 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Value Graph */}
      <div className="flex-1 min-h-0 relative select-none">
        <svg
          ref={svgRef}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerUp}
          className="w-full h-full block cursor-crosshair touch-none"
          role="img"
          aria-label={`Interpolation graph for ${propLabel}`}
        >
          {/* Horizontal Value Grid */}
          {yTicks.map((val, i) => {
            const y = valToY(val);
            return (
              <g key={i}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={svgBox.width - PAD_RIGHT}
                  y2={y}
                  stroke="#1C2940"
                  strokeWidth={1}
                  strokeDasharray={i === 0 || i === 3 ? '0' : '3 3'}
                />
                <text
                  x={PAD_LEFT - 6}
                  y={y + 3}
                  textAnchor="end"
                  fill="#8194B2"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {Math.abs(val) >= 10 ? val.toFixed(0) : val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Vertical Time Grid */}
          {xTicks.map((t) => {
            const x = timeToX(t);
            return (
              <g key={t}>
                <line
                  x1={x}
                  y1={PAD_TOP}
                  x2={x}
                  y2={svgBox.height - PAD_BOTTOM}
                  stroke="#162135"
                  strokeWidth={1}
                />
                <text
                  x={x}
                  y={svgBox.height - 6}
                  textAnchor="middle"
                  fill="#8194B2"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatRulerTick(t)}
                </text>
              </g>
            );
          })}

          {/* Main Value Interpolation Curve */}
          <path
            d={curvePathD}
            fill="none"
            stroke={effectiveTarget === 'camera' ? '#23E2B8' : '#F59E22'}
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Interactive Bezier Tangent Handles for Active Segment */}
          {activeStartKf &&
            activeEndKf &&
            activeBezier &&
            activeStartKf.easing !== 'hold' &&
            (() => {
              const t0 = activeStartKf.time;
              const t1 = activeEndKf.time;
              const v0 = activeStartKf.value;
              const v1 = activeEndKf.value;
              const spanT = t1 - t0;
              const spanV = Math.abs(v1 - v0) < 1e-4 ? 1 : v1 - v0;

              const sx = timeToX(t0);
              const sy = valToY(v0);
              const ex = timeToX(t1);
              const ey = valToY(v1);

              const h1x = timeToX(t0 + activeBezier[0] * spanT);
              const h1y = valToY(v0 + activeBezier[1] * spanV);
              const h2x = timeToX(t0 + activeBezier[2] * spanT);
              const h2y = valToY(v0 + activeBezier[3] * spanV);

              return (
                <g>
                  <line
                    x1={sx}
                    y1={sy}
                    x2={h1x}
                    y2={h1y}
                    stroke="#23E2B8"
                    strokeWidth={1.3}
                    strokeDasharray="3 2"
                  />
                  <line
                    x1={ex}
                    y1={ey}
                    x2={h2x}
                    y2={h2y}
                    stroke="#23E2B8"
                    strokeWidth={1.3}
                    strokeDasharray="3 2"
                  />
                  <circle
                    cx={h1x}
                    cy={h1y}
                    r={5.5}
                    fill="#090D16"
                    stroke="#23E2B8"
                    strokeWidth={2}
                    className="cursor-grab active:cursor-grabbing touch-none"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectKeyframe(makeRef(activeStartKf.id));
                      dragRef.current = {
                        kind: 'handle',
                        segmentIndex: activeSegmentIndex,
                        kfId: activeStartKf.id,
                        end: 'start',
                        t0,
                        t1,
                        v0,
                        v1,
                        baseBezier: activeBezier,
                        latestBezier: activeBezier,
                      };
                      try {
                        svgRef.current?.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                  />
                  <circle
                    cx={h2x}
                    cy={h2y}
                    r={5.5}
                    fill="#090D16"
                    stroke="#23E2B8"
                    strokeWidth={2}
                    className="cursor-grab active:cursor-grabbing touch-none"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectKeyframe(makeRef(activeStartKf.id));
                      dragRef.current = {
                        kind: 'handle',
                        segmentIndex: activeSegmentIndex,
                        kfId: activeStartKf.id,
                        end: 'end',
                        t0,
                        t1,
                        v0,
                        v1,
                        baseBezier: activeBezier,
                        latestBezier: activeBezier,
                      };
                      try {
                        svgRef.current?.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                    }}
                  />
                </g>
              );
            })()}

          {/* Draggable Keyframe Anchor Diamonds */}
          {track.map((kf) => {
            const cx = timeToX(kf.time);
            const cy = valToY(kf.value);
            const isSelected = selectedKeyframe?.keyframeId === kf.id;
            return (
              <g
                key={kf.id}
                transform={`translate(${cx}, ${cy})`}
                className="cursor-move touch-none"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectKeyframe(makeRef(kf.id));
                  dragRef.current = {
                    kind: 'keyframe',
                    kfId: kf.id,
                    latestTime: kf.time,
                    latestValue: kf.value,
                  };
                  try {
                    svgRef.current?.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
              >
                <rect
                  x={-5.5}
                  y={-5.5}
                  width={11}
                  height={11}
                  transform="rotate(45)"
                  fill={isSelected ? '#FFFFFF' : effectiveTarget === 'camera' ? '#23E2B8' : '#F59E22'}
                  stroke={isSelected ? '#F59E22' : '#090D16'}
                  strokeWidth={1.8}
                />
              </g>
            );
          })}

          {/* Synchronized Vertical Playhead */}
          <line
            x1={timeToX(currentTime)}
            y1={PAD_TOP - 4}
            x2={timeToX(currentTime)}
            y2={svgBox.height - PAD_BOTTOM}
            stroke="#F59E22"
            strokeWidth={1.5}
            pointerEvents="none"
          />
          <rect
            x={timeToX(currentTime) - 4}
            y={PAD_TOP - 8}
            width={8}
            height={8}
            transform={`rotate(45 ${timeToX(currentTime)} ${PAD_TOP - 4})`}
            fill="#F59E22"
            pointerEvents="none"
          />
        </svg>

        {track.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="px-3 py-1.5 rounded-lg bg-[#0E1422]/90 border border-[#23314C] text-xs text-[#93A3BD] flex items-center gap-1.5">
              <Diamond className="w-3 h-3 text-[#F59E22]" />
              <span>Click + Key to start animating {propLabel}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
GraphEditorPanel.displayName = 'GraphEditorPanel';
