import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Check, Plus, Trash2, Undo2, X } from 'lucide-react';
import { evaluateLayer } from '../engine/animation';
import {
  createPathPoint,
  deletePathPoint,
  movePathHandle,
  movePathPoint,
  pathToSvgD,
  splitPathSegment,
  togglePathClosed,
} from '../engine/pathMath';
import type { PathPoint, ShapeLayer, VectorPathData } from '../engine/types';
import type { DesignocreateRenderer } from '../renderer/sceneEngine';

export interface PenPathOverlayHandle {
  finishPath: () => void;
  undoOrDeletePoint: () => void;
  toggleClosed: () => void;
  insertPoint: () => void;
}

interface PenPathOverlayProps {
  mode: 'draw' | 'edit';
  engine: DesignocreateRenderer | null;
  stageWidth: number;
  stageHeight: number;
  currentTime: number;
  editingLayer: ShapeLayer | null;
  onFinishDraw: (worldPath: VectorPathData) => void;
  onCancelDraw: () => void;
  onUpdateLayerPath: (layerId: string, nextPath: VectorPathData, commit: boolean) => void;
  onExitEdit: () => void;
}

const DRAW_Z = 2.2;

export const PenPathOverlay = forwardRef<PenPathOverlayHandle, PenPathOverlayProps>(({
  mode,
  engine,
  stageWidth,
  stageHeight,
  currentTime,
  editingLayer,
  onFinishDraw,
  onCancelDraw,
  onUpdateLayerPath,
  onExitEdit,
}, ref) => {
  const svgRef = useRef<SVGSVGElement>(null);

  // Draw mode state (world coordinates on z = DRAW_Z)
  const [drawPoints, setDrawPoints] = useState<PathPoint[]>([]);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const [hoverCloseFirst, setHoverCloseFirst] = useState(false);
  const activeDrawDragRef = useRef<{ pointId: string; originX: number; originY: number } | null>(
    null,
  );

  // Edit mode state
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const activeEditDragRef = useRef<
    | { kind: 'point'; pointId: string; moved: boolean }
    | { kind: 'handle'; pointId: string; handle: 'in' | 'out'; mirror: boolean; moved: boolean }
    | null
  >(null);

  const editPath = editingLayer?.content.pathData ?? null;
  const evalTransform = editingLayer ? evaluateLayer(editingLayer, currentTime).transform : null;

  // Reset draw state whenever entering draw mode
  useEffect(() => {
    if (mode === 'draw') {
      setDrawPoints([]);
      setHoverWorld(null);
      setHoverCloseFirst(false);
    } else if (editPath && editPath.points.length > 0 && !selectedPointId) {
      setSelectedPointId(editPath.points[0].id);
    }
  }, [mode]);

  // Expose imperative actions invoked by the centralized shortcut manager
  useImperativeHandle(
    ref,
    () => ({
      finishPath: () => {
        if (mode === 'draw' && drawPoints.length >= 2) {
          onFinishDraw({ closed: drawPoints.length >= 3, points: drawPoints });
        } else if (mode === 'edit') {
          onExitEdit();
        }
      },
      undoOrDeletePoint: () => {
        if (mode === 'draw') {
          setDrawPoints((pts) => pts.slice(0, -1));
        } else if (
          mode === 'edit' &&
          editingLayer &&
          editPath &&
          selectedPointId &&
          editPath.points.length > 2
        ) {
          const next = deletePathPoint(editPath, selectedPointId);
          onUpdateLayerPath(editingLayer.id, next, true);
          setSelectedPointId(next.points[0]?.id ?? null);
        }
      },
      toggleClosed: () => {
        if (mode === 'edit' && editingLayer && editPath) {
          onUpdateLayerPath(editingLayer.id, togglePathClosed(editPath), true);
        }
      },
      insertPoint: () => {
        if (mode === 'edit' && editingLayer && editPath) {
          const idx = Math.max(0, editPath.points.findIndex((p) => p.id === selectedPointId));
          const maxSeg = editPath.closed ? editPath.points.length : Math.max(0, editPath.points.length - 1);
          const segIdx = Math.min(idx, Math.max(0, maxSeg - 1));
          const { path: next, newPointId } = splitPathSegment(editPath, segIdx);
          onUpdateLayerPath(editingLayer.id, next, true);
          if (newPointId) setSelectedPointId(newPointId);
        }
      },
    }),
    [mode, drawPoints, editingLayer, editPath, selectedPointId, onFinishDraw, onExitEdit, onUpdateLayerPath],
  );

  if (!engine) return null;

  // Map helpers for Draw mode (world on DRAW_Z <-> screen px)
  const worldToPx = (wx: number, wy: number, wz = DRAW_Z) =>
    engine.projectWorldToViewport(wx, wy, wz, stageWidth, stageHeight);

  const clientToWorld = (clientX: number, clientY: number, wz = DRAW_Z) =>
    engine.projectClientToZPlane(clientX, clientY, wz);

  // Map helpers for Edit mode (layer-local <-> world <-> screen px)
  const localToWorld = (lx: number, ly: number) => {
    if (!evalTransform) return { x: lx, y: ly, z: DRAW_Z };
    const rad = (evalTransform.rotation * Math.PI) / 180;
    const s = evalTransform.scale / 100;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: evalTransform.x + (lx * cos - ly * sin) * s,
      y: evalTransform.y + (lx * sin + ly * cos) * s,
      z: evalTransform.z,
    };
  };

  const worldToLocal = (wx: number, wy: number) => {
    if (!evalTransform) return { x: wx, y: wy };
    const rad = (-evalTransform.rotation * Math.PI) / 180;
    const s = Math.max(0.05, evalTransform.scale / 100);
    const dx = wx - evalTransform.x;
    const dy = wy - evalTransform.y;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: (dx * cos - dy * sin) / s,
      y: (dx * sin + dy * cos) / s,
    };
  };

  const localToPx = (lx: number, ly: number) => {
    const w = localToWorld(lx, ly);
    return worldToPx(w.x, w.y, w.z);
  };

  // --- Draw mode handlers ---
  const handleDrawPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.stopPropagation();
    const wpt = clientToWorld(e.clientX, e.clientY, DRAW_Z);
    if (!wpt) return;

    // Close path if clicking near first point when >= 3 anchors exist
    if (drawPoints.length >= 3) {
      const firstPx = worldToPx(drawPoints[0].x, drawPoints[0].y, DRAW_Z);
      const curPx = worldToPx(wpt.x, wpt.y, DRAW_Z);
      if (Math.hypot(firstPx.x - curPx.x, firstPx.y - curPx.y) < 16) {
        onFinishDraw({ closed: true, points: drawPoints });
        return;
      }
    }

    const pt = createPathPoint(wpt.x, wpt.y);
    setDrawPoints((prev) => [...prev, pt]);
    activeDrawDragRef.current = { pointId: pt.id, originX: wpt.x, originY: wpt.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDrawPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const wpt = clientToWorld(e.clientX, e.clientY, DRAW_Z);
    if (!wpt) return;
    setHoverWorld(wpt);

    if (drawPoints.length >= 3) {
      const firstPx = worldToPx(drawPoints[0].x, drawPoints[0].y, DRAW_Z);
      const curPx = worldToPx(wpt.x, wpt.y, DRAW_Z);
      setHoverCloseFirst(Math.hypot(firstPx.x - curPx.x, firstPx.y - curPx.y) < 16);
    } else {
      setHoverCloseFirst(false);
    }

    const drag = activeDrawDragRef.current;
    if (!drag) return;
    const dx = wpt.x - drag.originX;
    const dy = wpt.y - drag.originY;
    setDrawPoints((prev) =>
      prev.map((p) =>
        p.id === drag.pointId
          ? { ...p, outX: dx, outY: dy, inX: -dx, inY: -dy }
          : p,
      ),
    );
  };

  const handleDrawPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    activeDrawDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // --- Edit mode handlers ---
  const handleEditPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = activeEditDragRef.current;
    if (!drag || !editingLayer || !editPath || !evalTransform) return;
    const wpt = clientToWorld(e.clientX, e.clientY, evalTransform.z);
    if (!wpt) return;
    const local = worldToLocal(wpt.x, wpt.y);

    if (drag.kind === 'point') {
      drag.moved = true;
      const next = movePathPoint(editPath, drag.pointId, local.x, local.y);
      onUpdateLayerPath(editingLayer.id, next, false);
    } else {
      const anchor = editPath.points.find((p) => p.id === drag.pointId);
      if (!anchor) return;
      drag.moved = true;
      const next = movePathHandle(
        editPath,
        drag.pointId,
        drag.handle,
        local.x - anchor.x,
        local.y - anchor.y,
        drag.mirror && !e.altKey,
      );
      onUpdateLayerPath(editingLayer.id, next, false);
    }
  };

  const handleEditPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = activeEditDragRef.current;
    if (!drag || !editingLayer || !editPath) return;
    activeEditDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      onUpdateLayerPath(editingLayer.id, editPath, true);
    }
  };

  const handleInsertPoint = () => {
    if (!editingLayer || !editPath) return;
    const idx = Math.max(0, editPath.points.findIndex((p) => p.id === selectedPointId));
    const maxSeg = editPath.closed ? editPath.points.length : Math.max(0, editPath.points.length - 1);
    const segIdx = Math.min(idx, Math.max(0, maxSeg - 1));
    const { path: next, newPointId } = splitPathSegment(editPath, segIdx);
    onUpdateLayerPath(editingLayer.id, next, true);
    if (newPointId) setSelectedPointId(newPointId);
  };

  // Compute preview stroke path D
  const drawPathD =
    drawPoints.length >= 2
      ? pathToSvgD({ closed: false, points: drawPoints }, (x, y) => worldToPx(x, y, DRAW_Z))
      : '';

  const editPathD =
    editPath && editPath.points.length >= 2
      ? pathToSvgD(editPath, (x, y) => localToPx(x, y))
      : '';

  // Rubber-band line from last anchor to cursor
  let rubberBandD = '';
  if (mode === 'draw' && drawPoints.length > 0 && hoverWorld) {
    const last = drawPoints[drawPoints.length - 1];
    const p0 = worldToPx(last.x, last.y, DRAW_Z);
    const c1 = worldToPx(last.x + last.outX, last.y + last.outY, DRAW_Z);
    const p1 = hoverCloseFirst
      ? worldToPx(drawPoints[0].x, drawPoints[0].y, DRAW_Z)
      : worldToPx(hoverWorld.x, hoverWorld.y, DRAW_Z);
    rubberBandD = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} Q ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }

  return (
    <div
      className="absolute inset-0 z-20"
      data-testid={mode === 'draw' ? 'pen-draw-overlay' : 'path-edit-overlay'}
    >
      {/* Interactive SVG Vector Canvas */}
      <svg
        ref={svgRef}
        width={stageWidth}
        height={stageHeight}
        viewBox={`0 0 ${stageWidth} ${stageHeight}`}
        onPointerDown={mode === 'draw' ? handleDrawPointerDown : (e) => e.stopPropagation()}
        onPointerMove={mode === 'draw' ? handleDrawPointerMove : handleEditPointerMove}
        onPointerUp={mode === 'draw' ? handleDrawPointerUp : handleEditPointerUp}
        onPointerCancel={mode === 'draw' ? handleDrawPointerUp : handleEditPointerUp}
        className={`w-full h-full block touch-none ${
          mode === 'draw' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        {/* DRAW MODE */}
        {mode === 'draw' && (
          <>
            {drawPathD && (
              <path
                d={drawPathD}
                fill="rgba(35, 226, 184, 0.14)"
                stroke="#23E2B8"
                strokeWidth={2}
                strokeLinecap="round"
              />
            )}
            {rubberBandD && (
              <path
                d={rubberBandD}
                fill="none"
                stroke="#F59E22"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                pointerEvents="none"
              />
            )}
            {drawPoints.map((pt, i) => {
              const p = worldToPx(pt.x, pt.y, DRAW_Z);
              const hi = worldToPx(pt.x + pt.inX, pt.y + pt.inY, DRAW_Z);
              const ho = worldToPx(pt.x + pt.outX, pt.y + pt.outY, DRAW_Z);
              const hasIn = Math.hypot(pt.inX, pt.inY) > 0.02;
              const hasOut = Math.hypot(pt.outX, pt.outY) > 0.02;
              const isFirst = i === 0;
              return (
                <g key={pt.id} pointerEvents="none">
                  {hasIn && (
                    <>
                      <line x1={p.x} y1={p.y} x2={hi.x} y2={hi.y} stroke="#23E2B8" strokeWidth={1.2} />
                      <circle cx={hi.x} cy={hi.y} r={3.5} fill="#090D16" stroke="#23E2B8" strokeWidth={1.5} />
                    </>
                  )}
                  {hasOut && (
                    <>
                      <line x1={p.x} y1={p.y} x2={ho.x} y2={ho.y} stroke="#23E2B8" strokeWidth={1.2} />
                      <circle cx={ho.x} cy={ho.y} r={3.5} fill="#090D16" stroke="#23E2B8" strokeWidth={1.5} />
                    </>
                  )}
                  {isFirst && hoverCloseFirst && (
                    <circle cx={p.x} cy={p.y} r={11} fill="rgba(35,226,184,0.22)" stroke="#23E2B8" strokeWidth={1.5} />
                  )}
                  <rect
                    x={p.x - 4.5}
                    y={p.y - 4.5}
                    width={9}
                    height={9}
                    fill={isFirst ? '#23E2B8' : '#FFFFFF'}
                    stroke="#090D16"
                    strokeWidth={1.6}
                  />
                </g>
              );
            })}
          </>
        )}

        {/* EDIT MODE */}
        {mode === 'edit' && editPath && (
          <>
            {editPathD && (
              <path
                d={editPathD}
                fill="none"
                stroke="#23E2B8"
                strokeWidth={1.8}
                strokeDasharray="0"
                pointerEvents="none"
              />
            )}
            {editPath.points.map((pt) => {
              const p = localToPx(pt.x, pt.y);
              const hi = localToPx(pt.x + pt.inX, pt.y + pt.inY);
              const ho = localToPx(pt.x + pt.outX, pt.y + pt.outY);
              const isSelected = pt.id === selectedPointId;
              const showHandles = isSelected || Math.hypot(pt.inX, pt.inY) > 0.05 || Math.hypot(pt.outX, pt.outY) > 0.05;

              // If selected point has zero handles, show small draggable stubs offset gently? Only draw real handles so clicking stays clean!
              const hasIn = Math.hypot(pt.inX, pt.inY) > 0.03;
              const hasOut = Math.hypot(pt.outX, pt.outY) > 0.03;

              return (
                <g key={pt.id}>
                  {showHandles && hasIn && (
                    <g>
                      <line x1={p.x} y1={p.y} x2={hi.x} y2={hi.y} stroke="#23E2B8" strokeWidth={1.2} strokeDasharray="3 2" />
                      <circle
                        cx={hi.x}
                        cy={hi.y}
                        r={5}
                        fill="#090D16"
                        stroke="#23E2B8"
                        strokeWidth={1.8}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedPointId(pt.id);
                          activeEditDragRef.current = {
                            kind: 'handle',
                            pointId: pt.id,
                            handle: 'in',
                            mirror: true,
                            moved: false,
                          };
                          svgRef.current?.setPointerCapture(e.pointerId);
                        }}
                      />
                    </g>
                  )}
                  {showHandles && hasOut && (
                    <g>
                      <line x1={p.x} y1={p.y} x2={ho.x} y2={ho.y} stroke="#23E2B8" strokeWidth={1.2} strokeDasharray="3 2" />
                      <circle
                        cx={ho.x}
                        cy={ho.y}
                        r={5}
                        fill="#090D16"
                        stroke="#23E2B8"
                        strokeWidth={1.8}
                        className="cursor-grab active:cursor-grabbing"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedPointId(pt.id);
                          activeEditDragRef.current = {
                            kind: 'handle',
                            pointId: pt.id,
                            handle: 'out',
                            mirror: true,
                            moved: false,
                          };
                          svgRef.current?.setPointerCapture(e.pointerId);
                        }}
                      />
                    </g>
                  )}
                  <rect
                    x={p.x - 5.5}
                    y={p.y - 5.5}
                    width={11}
                    height={11}
                    fill={isSelected ? '#F59E22' : '#FFFFFF'}
                    stroke="#090D16"
                    strokeWidth={1.8}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedPointId(pt.id);
                      activeEditDragRef.current = { kind: 'point', pointId: pt.id, moved: false };
                      svgRef.current?.setPointerCapture(e.pointerId);
                    }}
                  />
                </g>
              );
            })}
          </>
        )}
      </svg>

      {/* Compact Floating Vector Toolbar inside Preview */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-3 left-1/2 -translate-x-1/2 max-w-[calc(100%-16px)] overflow-x-auto px-2.5 py-1.5 rounded-lg bg-[#0E1422]/95 border border-[#23314C] shadow-xl flex items-center gap-2 text-xs text-[#EEF2F7] whitespace-nowrap"
      >
        {mode === 'draw' ? (
          <>
            <span className="font-medium text-[#23E2B8]">
              Pen · {drawPoints.length} pt{drawPoints.length === 1 ? '' : 's'}
            </span>
            <span className="hidden sm:inline text-[11px] text-[#93A3BD]">
              Click to plot · Drag for curves
            </span>
            <button
              type="button"
              disabled={drawPoints.length === 0}
              onClick={() => setDrawPoints((p) => p.slice(0, -1))}
              aria-label="Undo last point"
              className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] disabled:opacity-40 inline-flex items-center gap-1 text-[11px]"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={drawPoints.length < 2}
              onClick={() => onFinishDraw({ closed: false, points: drawPoints })}
              className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] disabled:opacity-40 text-[11px]"
            >
              Open Path
            </button>
            <button
              type="button"
              disabled={drawPoints.length < 3}
              onClick={() => onFinishDraw({ closed: true, points: drawPoints })}
              className="h-6 px-2.5 rounded bg-[#23E2B8] hover:bg-[#3CEBC4] disabled:opacity-40 text-[#090D16] font-semibold inline-flex items-center gap-1 text-[11px]"
            >
              <Check className="w-3 h-3" />
              <span>Close Shape</span>
            </button>
            <button
              type="button"
              onClick={onCancelDraw}
              aria-label="Cancel pen drawing"
              className="h-6 w-6 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          editingLayer &&
          editPath && (
            <>
              <span className="font-medium text-[#F59E22]">Edit Path</span>
              <button
                type="button"
                onClick={handleInsertPoint}
                className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] inline-flex items-center gap-1 text-[11px]"
              >
                <Plus className="w-3 h-3 text-[#23E2B8]" />
                <span>Add Pt</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateLayerPath(editingLayer.id, togglePathClosed(editPath), true)
                }
                className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] text-[11px]"
              >
                {editPath.closed ? 'Open' : 'Close'}
              </button>
              <button
                type="button"
                disabled={!selectedPointId || editPath.points.length <= 2}
                onClick={() => {
                  if (!selectedPointId) return;
                  const next = deletePathPoint(editPath, selectedPointId);
                  onUpdateLayerPath(editingLayer.id, next, true);
                  setSelectedPointId(next.points[0]?.id ?? null);
                }}
                aria-label="Delete selected path point"
                className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] disabled:opacity-40 inline-flex items-center gap-1 text-[11px]"
              >
                <Trash2 className="w-3 h-3 text-[#EF4444]" />
                <span>Del</span>
              </button>
              {selectedPointId && (() => {
                const sp = editPath.points.find((p) => p.id === selectedPointId);
                if (!sp) return null;
                const isSmooth = Math.hypot(sp.inX, sp.inY) > 0.03 || Math.hypot(sp.outX, sp.outY) > 0.03;
                return (
                  <button
                    type="button"
                    onClick={() => {
                      const next: VectorPathData = {
                        ...editPath,
                        points: editPath.points.map((p) =>
                          p.id === sp.id
                            ? isSmooth
                              ? { ...p, inX: 0, inY: 0, outX: 0, outY: 0 }
                              : { ...p, inX: -0.65, inY: 0, outX: 0.65, outY: 0 }
                            : p,
                        ),
                      };
                      onUpdateLayerPath(editingLayer.id, next, true);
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
            </>
          )
        )}
      </div>
    </div>
  );
});
PenPathOverlay.displayName = 'PenPathOverlay';
