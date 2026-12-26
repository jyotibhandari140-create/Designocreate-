import React, { useRef, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { clamp, evaluateTrack } from '../engine/animation';
import {
  deletePathPoint,
  movePathHandle,
  movePathPoint,
  pathToSvgD,
  samplePathPointAndTangent,
  splitPathSegment,
  togglePathClosed,
} from '../engine/pathMath';
import type { Layer, LayerMotionPath } from '../engine/types';
import type { DesignocreateRenderer } from '../renderer/sceneEngine';

interface MotionPathOverlayProps {
  engine: DesignocreateRenderer | null;
  layer: Layer;
  motionPath: LayerMotionPath;
  currentTime: number;
  stageWidth: number;
  stageHeight: number;
  interactive: boolean;
  onUpdateMotionPath: (patch: Partial<LayerMotionPath>, commit?: boolean) => void;
  onExitEdit: () => void;
}

export const MotionPathOverlay: React.FC<MotionPathOverlayProps> = ({
  engine,
  layer,
  motionPath,
  currentTime,
  stageWidth,
  stageHeight,
  interactive,
  onUpdateMotionPath,
  onExitEdit,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [selectedPointId, setSelectedPointId] = useState<string | null>(
    motionPath.path.points[0]?.id ?? null,
  );
  const dragRef = useRef<
    | { kind: 'point'; pointId: string; moved: boolean }
    | { kind: 'handle'; pointId: string; handle: 'in' | 'out'; moved: boolean }
    | null
  >(null);

  if (!engine || motionPath.path.points.length < 2) return null;
  if (!motionPath.showPath && !interactive) return null;

  const zDepth = evaluateTrack(layer.keyframes.z, currentTime, layer.transform.z);
  const worldToPx = (wx: number, wy: number) =>
    engine.projectWorldToViewport(wx, wy, zDepth, stageWidth, stageHeight);

  const clientToWorld = (clientX: number, clientY: number) =>
    engine.projectClientToZPlane(clientX, clientY, zDepth);

  const rawProgress =
    evaluateTrack(motionPath.keyframes?.progress, currentTime, motionPath.progress ?? 0) / 100;
  const speed = Math.max(0.1, motionPath.speed || 1);
  let tSample = rawProgress * speed;
  if (motionPath.loopMode === 'loop') {
    tSample = ((tSample % 1) + 1) % 1;
  } else if (motionPath.loopMode === 'pingpong') {
    const m = ((tSample % 2) + 2) % 2;
    tSample = m <= 1 ? m : 2 - m;
  } else {
    tSample = clamp(tSample, 0, 1);
  }

  const d = pathToSvgD(motionPath.path, worldToPx);
  const activeSample = samplePathPointAndTangent(motionPath.path, tSample);
  const activePx = worldToPx(activeSample.x, activeSample.y);
  const firstPt = motionPath.path.points[0];
  const lastPt = motionPath.path.points[motionPath.path.points.length - 1];
  const firstPx = worldToPx(firstPt.x, firstPt.y);
  const lastPx = worldToPx(lastPt.x, lastPt.y);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || !interactive) return;
    const wpt = clientToWorld(e.clientX, e.clientY);
    if (!wpt) return;
    drag.moved = true;

    if (drag.kind === 'point') {
      const nextPath = movePathPoint(motionPath.path, drag.pointId, wpt.x, wpt.y);
      onUpdateMotionPath({ path: nextPath }, false);
    } else {
      const anchor = motionPath.path.points.find((p) => p.id === drag.pointId);
      if (!anchor) return;
      const nextPath = movePathHandle(
        motionPath.path,
        drag.pointId,
        drag.handle,
        wpt.x - anchor.x,
        wpt.y - anchor.y,
        !e.altKey,
      );
      onUpdateMotionPath({ path: nextPath }, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      onUpdateMotionPath({ path: motionPath.path }, true);
    }
  };

  const handleAddPoint = () => {
    const idx = Math.max(
      0,
      motionPath.path.points.findIndex((p) => p.id === selectedPointId),
    );
    const maxSeg = motionPath.path.closed
      ? motionPath.path.points.length
      : Math.max(0, motionPath.path.points.length - 1);
    const segIdx = Math.min(idx, Math.max(0, maxSeg - 1));
    const { path: nextPath, newPointId } = splitPathSegment(motionPath.path, segIdx);
    onUpdateMotionPath({ path: nextPath }, true);
    if (newPointId) setSelectedPointId(newPointId);
  };

  return (
    <div
      className={`absolute inset-0 ${interactive ? 'z-25' : 'z-[14] pointer-events-none'}`}
      data-testid="motion-path-overlay"
    >
      <svg
        ref={svgRef}
        width={stageWidth}
        height={stageHeight}
        viewBox={`0 0 ${stageWidth} ${stageHeight}`}
        onPointerMove={interactive ? handlePointerMove : undefined}
        onPointerUp={interactive ? handlePointerUp : undefined}
        onPointerCancel={interactive ? handlePointerUp : undefined}
        className={`w-full h-full block ${interactive ? 'touch-none' : 'pointer-events-none'}`}
      >
        {/* Crisp dashed motion curve */}
        <path
          d={d}
          fill="none"
          stroke={interactive ? '#23E2B8' : 'rgba(35, 226, 184, 0.7)'}
          strokeWidth={interactive ? 2.2 : 1.75}
          strokeDasharray="6 5"
          pointerEvents="none"
        />

        {/* Start / End markers */}
        <circle
          cx={firstPx.x}
          cy={firstPx.y}
          r={4}
          fill="#23E2B8"
          stroke="#090D16"
          strokeWidth={1.4}
          pointerEvents="none"
        />
        {!motionPath.path.closed && (
          <circle
            cx={lastPx.x}
            cy={lastPx.y}
            r={4}
            fill="#F59E22"
            stroke="#090D16"
            strokeWidth={1.4}
            pointerEvents="none"
          />
        )}

        {/* Current progress bead */}
        <circle
          cx={activePx.x}
          cy={activePx.y}
          r={5.5}
          fill="rgba(35, 226, 184, 0.28)"
          stroke="#FFFFFF"
          strokeWidth={1.8}
          pointerEvents="none"
        />

        {/* Interactive anchor points and tangent handles */}
        {interactive &&
          motionPath.path.points.map((pt) => {
            const p = worldToPx(pt.x, pt.y);
            const hi = worldToPx(pt.x + pt.inX, pt.y + pt.inY);
            const ho = worldToPx(pt.x + pt.outX, pt.y + pt.outY);
            const isSelected = pt.id === selectedPointId;
            const hasIn = Math.hypot(pt.inX, pt.inY) > 0.03;
            const hasOut = Math.hypot(pt.outX, pt.outY) > 0.03;

            return (
              <g key={pt.id}>
                {(isSelected || hasIn) && hasIn && (
                  <g>
                    <line
                      x1={p.x}
                      y1={p.y}
                      x2={hi.x}
                      y2={hi.y}
                      stroke="#23E2B8"
                      strokeWidth={1.2}
                      strokeDasharray="3 2"
                    />
                    <circle
                      cx={hi.x}
                      cy={hi.y}
                      r={5.5}
                      fill="#090D16"
                      stroke="#23E2B8"
                      strokeWidth={1.8}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedPointId(pt.id);
                        dragRef.current = { kind: 'handle', pointId: pt.id, handle: 'in', moved: false };
                        svgRef.current?.setPointerCapture(e.pointerId);
                      }}
                    />
                  </g>
                )}
                {(isSelected || hasOut) && hasOut && (
                  <g>
                    <line
                      x1={p.x}
                      y1={p.y}
                      x2={ho.x}
                      y2={ho.y}
                      stroke="#23E2B8"
                      strokeWidth={1.2}
                      strokeDasharray="3 2"
                    />
                    <circle
                      cx={ho.x}
                      cy={ho.y}
                      r={5.5}
                      fill="#090D16"
                      stroke="#23E2B8"
                      strokeWidth={1.8}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setSelectedPointId(pt.id);
                        dragRef.current = { kind: 'handle', pointId: pt.id, handle: 'out', moved: false };
                        svgRef.current?.setPointerCapture(e.pointerId);
                      }}
                    />
                  </g>
                )}
                <rect
                  x={p.x - 6}
                  y={p.y - 6}
                  width={12}
                  height={12}
                  rx={2}
                  fill={isSelected ? '#F59E22' : '#FFFFFF'}
                  stroke="#090D16"
                  strokeWidth={1.8}
                  className="cursor-move"
                  data-testid={`motion-path-anchor-${pt.id}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedPointId(pt.id);
                    dragRef.current = { kind: 'point', pointId: pt.id, moved: false };
                    svgRef.current?.setPointerCapture(e.pointerId);
                  }}
                />
              </g>
            );
          })}
      </svg>

      {interactive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 max-w-[calc(100%-16px)] overflow-x-auto px-2.5 py-1.5 rounded-lg bg-[#0E1422]/95 border border-[#23314C] shadow-xl flex items-center gap-2 text-xs text-[#EEF2F7] whitespace-nowrap"
        >
          <span className="font-medium text-[#23E2B8]">Motion Path</span>
          <button
            type="button"
            onClick={handleAddPoint}
            className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] inline-flex items-center gap-1 text-[11px]"
          >
            <Plus className="w-3 h-3 text-[#23E2B8]" />
            <span>Add Pt</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateMotionPath({ path: togglePathClosed(motionPath.path) }, true)
            }
            className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] text-[11px]"
          >
            {motionPath.path.closed ? 'Open' : 'Close'}
          </button>
          <button
            type="button"
            disabled={!selectedPointId || motionPath.path.points.length <= 2}
            onClick={() => {
              if (!selectedPointId) return;
              const nextPath = deletePathPoint(motionPath.path, selectedPointId);
              onUpdateMotionPath({ path: nextPath }, true);
              setSelectedPointId(nextPath.points[0]?.id ?? null);
            }}
            className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] disabled:opacity-40 inline-flex items-center gap-1 text-[11px]"
          >
            <Trash2 className="w-3 h-3 text-[#EF4444]" />
            <span>Del</span>
          </button>
          {selectedPointId && (() => {
            const sp = motionPath.path.points.find((p) => p.id === selectedPointId);
            if (!sp) return null;
            const isSmooth = Math.hypot(sp.inX, sp.inY) > 0.03 || Math.hypot(sp.outX, sp.outY) > 0.03;
            return (
              <button
                type="button"
                data-testid="motion-path-point-smooth-toggle"
                onClick={() => {
                  const nextPath = {
                    ...motionPath.path,
                    points: motionPath.path.points.map((pt) =>
                      pt.id === sp.id
                        ? isSmooth
                          ? { ...pt, inX: 0, inY: 0, outX: 0, outY: 0 }
                          : { ...pt, inX: -0.75, inY: 0, outX: 0.75, outY: 0 }
                        : pt,
                    ),
                  };
                  onUpdateMotionPath({ path: nextPath }, true);
                }}
                className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] text-[11px]"
              >
                {isSmooth ? 'Corner' : 'Smooth'}
              </button>
            );
          })()}
          <button
            type="button"
            onClick={onExitEdit}
            className="h-6 px-2.5 rounded bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] font-semibold inline-flex items-center gap-1 text-[11px]"
          >
            <Check className="w-3 h-3" />
            <span>Done</span>
          </button>
        </div>
      )}
    </div>
  );
};
