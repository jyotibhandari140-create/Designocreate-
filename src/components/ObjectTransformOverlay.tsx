import React, { useEffect, useRef, useState } from 'react';
import { Lock, RotateCw } from 'lucide-react';
import { evaluateLayer, roundTo } from '../engine/animation';
import {
  computeResizeFromEdgeDrag,
  computeRotationFromPointer,
  computeScaleFromCornerDrag,
  type TransformHandle,
} from '../engine/transformMath';
import type { Layer } from '../engine/types';
import type { DesignocreateRenderer, LayerScreenGeometry } from '../renderer/sceneEngine';

export interface ObjectTransformPatch {
  x?: number;
  y?: number;
  scale?: number;
  rotation?: number;
  width?: number;
  height?: number;
}

interface ObjectTransformOverlayProps {
  engine: DesignocreateRenderer | null;
  layer: Layer | null;
  currentTime: number;
  stageWidth: number;
  stageHeight: number;
  stageZoom: number;
  panOffset: { x: number; y: number };
  moveEnabled: boolean;
  onTransform: (layerId: string, patch: ObjectTransformPatch, commit: boolean) => void;
  onRequestContextMenu: (clientX: number, clientY: number, layerId: string) => void;
  onResolveLayerAbove?: (clientX: number, clientY: number, baseLayerId: string) => string | null;
  onSelectLayer?: (layerId: string) => void;
  subscribeSceneSync?: (listener: () => void) => () => void;
  onEditText?: () => void;
}

interface ActiveDragSession {
  pointerId: number;
  pointerType: string;
  mode: 'move' | 'rotate' | TransformHandle;
  layerId: string;
  zDepth: number;
  startClientX: number;
  startClientY: number;
  centerClientX: number;
  centerClientY: number;
  startWorldX: number;
  startWorldY: number;
  startPointerWorldX: number;
  startPointerWorldY: number;
  startScale: number;
  startRotation: number;
  startDistancePx: number;
  startWidth: number;
  startHeight: number;
  supportsEdgeResize: boolean;
  moved: boolean;
  lastPatch: ObjectTransformPatch;
}

function getCursorForHandle(handle: TransformHandle, rotationDeg: number): string {
  const baseAngles: Record<TransformHandle, number> = {
    e: 0,
    se: 45,
    s: 90,
    sw: 135,
    w: 180,
    nw: 225,
    n: 270,
    ne: 315,
  };
  const angle = (((baseAngles[handle] + rotationDeg) % 180) + 180) % 180;
  if (angle < 22.5 || angle >= 157.5) return 'ew-resize';
  if (angle < 67.5) return 'nwse-resize';
  if (angle < 112.5) return 'ns-resize';
  return 'nesw-resize';
}

function canEdgeResizeLayer(layer: Layer): boolean {
  if (layer.type === 'image' || layer.type === 'video' || layer.type === 'composition') {
    return true;
  }
  if (layer.type === 'shape' && layer.content.shape !== 'path') {
    return true;
  }
  return false;
}

function getLayerContentSize(
  layer: Layer,
  geom: LayerScreenGeometry,
): { width: number; height: number } {
  if (
    layer.type === 'image' ||
    layer.type === 'video' ||
    layer.type === 'composition' ||
    (layer.type === 'shape' && layer.content.shape !== 'path')
  ) {
    return {
      width: Math.max(0.25, layer.content.width || geom.contentWidth),
      height: Math.max(0.25, layer.content.height || geom.contentHeight),
    };
  }
  return {
    width: Math.max(0.25, geom.contentWidth),
    height: Math.max(0.25, geom.contentHeight),
  };
}

export const ObjectTransformOverlay: React.FC<ObjectTransformOverlayProps> = ({
  engine,
  layer,
  currentTime,
  stageWidth,
  stageHeight,
  stageZoom,
  panOffset,
  moveEnabled,
  onTransform,
  onRequestContextMenu,
  onResolveLayerAbove,
  onSelectLayer,
  subscribeSceneSync,
  onEditText,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const onTransformRef = useRef(onTransform);
  const onContextMenuRef = useRef(onRequestContextMenu);
  const onResolveLayerAboveRef = useRef(onResolveLayerAbove);
  const onSelectLayerRef = useRef(onSelectLayer);
  const dragRef = useRef<ActiveDragSession | null>(null);
  const longPressTimerRef = useRef<number>(0);
  const [readout, setReadout] = useState<string | null>(null);
  const [geom, setGeom] = useState<LayerScreenGeometry | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  onTransformRef.current = onTransform;
  onContextMenuRef.current = onRequestContextMenu;
  onResolveLayerAboveRef.current = onResolveLayerAbove;
  onSelectLayerRef.current = onSelectLayer;

  // Keep projected bounding box in sync with scene, camera, layer transforms, and stage size.
  useEffect(() => {
    if (!engine || !layer || layer.type === 'audio' || !layer.visible) {
      setGeom(null);
      return;
    }
    const update = () => {
      const next = engine.getLayerScreenGeometry(layer.id, stageWidth, stageHeight);
      setGeom(next);
    };
    update();
    const unsubSync = subscribeSceneSync?.(update);
    const raf = requestAnimationFrame(update);
    return () => {
      unsubSync?.();
      cancelAnimationFrame(raf);
    };
  }, [engine, layer, currentTime, stageWidth, stageHeight, stageZoom, panOffset, subscribeSceneSync]);

  // Clean up timers & drag listeners on unmount or layer change.
  useEffect(() => {
    return () => {
      window.clearTimeout(longPressTimerRef.current);
      dragRef.current = null;
    };
  }, []);

  if (!engine || !layer || layer.type === 'audio' || !geom || !geom.visible) {
    return null;
  }

  const evalState = evaluateLayer(layer, currentTime);
  const isLocked = layer.locked;
  const supportsEdgeResize = canEdgeResizeLayer(layer);

  // Compute outward normal for rotation handle stem above top-center edge (`edges.n`).
  const topDx = geom.edges.n.x - geom.center.x;
  const topDy = geom.edges.n.y - geom.center.y;
  const topLen = Math.hypot(topDx, topDy);
  const rad = (geom.rotationDeg * Math.PI) / 180;
  const normX = topLen > 1 ? topDx / topLen : Math.sin(rad);
  const normY = topLen > 1 ? topDy / topLen : -Math.cos(rad);
  const stemLength = 28;
  const rotateHandlePos = {
    x: geom.edges.n.x + normX * stemLength,
    y: geom.edges.n.y + normY * stemLength,
  };

  const corners = geom.corners;
  const edges = geom.edges;
  const polyPoints = `${corners.nw.x},${corners.nw.y} ${corners.ne.x},${corners.ne.y} ${corners.se.x},${corners.se.y} ${corners.sw.x},${corners.sw.y}`;

  const clearLongPress = () => {
    window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = 0;
  };

  const startSession = (
    e: React.PointerEvent,
    mode: ActiveDragSession['mode'],
  ) => {
    // Only primary mouse button initiates transforms; right-click/Ctrl-click opens context menu cleanly.
    if (
      e.pointerType === 'mouse' &&
      (e.button !== 0 || (e.buttons & 2) !== 0 || (e.ctrlKey && e.button === 0))
    ) {
      return;
    }
    if (isLocked) return;
    if (mode === 'move' && !moveEnabled) return;

    if (mode === 'move') {
      const aboveId = onResolveLayerAboveRef.current?.(e.clientX, e.clientY, layer.id) ?? null;
      if (aboveId && aboveId !== layer.id) {
        // Yield cleanly to PreviewStage so clicking an overlapping frontmost object selects & drags it.
        return;
      }
    }

    const rootEl = rootRef.current;
    if (!rootEl) return;
    const rect = rootEl.getBoundingClientRect();
    const scaleX = stageWidth > 0 ? rect.width / stageWidth : 1;
    const scaleY = stageHeight > 0 ? rect.height / stageHeight : 1;

    const centerClientX = rect.left + geom.center.x * scaleX;
    const centerClientY = rect.top + geom.center.y * scaleY;

    const worldPt = engine.projectClientToZPlane(e.clientX, e.clientY, evalState.transform.z);
    if (!worldPt && (mode === 'move' || mode === 'n' || mode === 's' || mode === 'e' || mode === 'w')) {
      return;
    }

    e.stopPropagation();
    e.preventDefault();

    if (mode === 'move' && e.pointerType === 'touch') {
      clearLongPress();
      const sx = e.clientX;
      const sy = e.clientY;
      longPressTimerRef.current = window.setTimeout(() => {
        dragRef.current = null;
        setIsDragging(false);
        setReadout(null);
        onContextMenuRef.current(sx, sy, layer.id);
      }, 480);
    }

    const contentSize = getLayerContentSize(layer, geom);
    const startDistancePx = Math.max(
      8,
      Math.hypot(e.clientX - centerClientX, e.clientY - centerClientY),
    );

    const session: ActiveDragSession = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      mode,
      layerId: layer.id,
      zDepth: evalState.transform.z,
      startClientX: e.clientX,
      startClientY: e.clientY,
      centerClientX,
      centerClientY,
      startWorldX: evalState.transform.x,
      startWorldY: evalState.transform.y,
      startPointerWorldX: worldPt?.x ?? 0,
      startPointerWorldY: worldPt?.y ?? 0,
      startScale: evalState.transform.scale,
      startRotation: evalState.transform.rotation,
      startDistancePx,
      startWidth: contentSize.width,
      startHeight: contentSize.height,
      supportsEdgeResize,
      moved: false,
      lastPatch: {},
    };
    dragRef.current = session;
    setIsDragging(true);

    const handleWindowMove = (moveEvent: PointerEvent) => {
      const s = dragRef.current;
      if (!s || moveEvent.pointerId !== s.pointerId) return;
      if (moveEvent.cancelable) moveEvent.preventDefault();

      const moveDist = Math.hypot(
        moveEvent.clientX - s.startClientX,
        moveEvent.clientY - s.startClientY,
      );
      if (moveDist > 5) {
        clearLongPress();
      }
      if (s.pointerType === 'touch' && !s.moved && moveDist < 4) {
        return;
      }

      s.moved = true;

      if (s.mode === 'move') {
        const pt = engine.projectClientToZPlane(moveEvent.clientX, moveEvent.clientY, s.zDepth);
        if (!pt) return;
        const nx = roundTo(s.startWorldX + (pt.x - s.startPointerWorldX), 2);
        const ny = roundTo(s.startWorldY + (pt.y - s.startPointerWorldY), 2);
        const patch: ObjectTransformPatch = { x: nx, y: ny };
        s.lastPatch = patch;
        setReadout(`X ${nx.toFixed(2)}  Y ${ny.toFixed(2)}`);
        onTransformRef.current(s.layerId, patch, false);
        return;
      }

      if (s.mode === 'rotate') {
        const nextRot = computeRotationFromPointer({
          centerX: s.centerClientX,
          centerY: s.centerClientY,
          startPointerX: s.startClientX,
          startPointerY: s.startClientY,
          currentPointerX: moveEvent.clientX,
          currentPointerY: moveEvent.clientY,
          startRotationDeg: s.startRotation,
          snap15: moveEvent.shiftKey,
        });
        const patch: ObjectTransformPatch = { rotation: nextRot };
        s.lastPatch = patch;
        setReadout(`${nextRot.toFixed(0)}°`);
        onTransformRef.current(s.layerId, patch, false);
        return;
      }

      if (
        s.mode === 'nw' ||
        s.mode === 'ne' ||
        s.mode === 'se' ||
        s.mode === 'sw' ||
        !s.supportsEdgeResize
      ) {
        const currentDist = Math.hypot(
          moveEvent.clientX - s.centerClientX,
          moveEvent.clientY - s.centerClientY,
        );
        const nextScale = computeScaleFromCornerDrag({
          startScale: s.startScale,
          startDistance: s.startDistancePx,
          currentDistance: currentDist,
        });
        const patch: ObjectTransformPatch = { scale: nextScale };
        s.lastPatch = patch;
        setReadout(`${Math.round(nextScale)}%`);
        onTransformRef.current(s.layerId, patch, false);
        return;
      }

      // Edge resize (`n`, `e`, `s`, `w`) anchoring the opposite edge in world space
      const pt = engine.projectClientToZPlane(moveEvent.clientX, moveEvent.clientY, s.zDepth);
      if (!pt) return;
      const resized = computeResizeFromEdgeDrag({
        handle: s.mode,
        startX: s.startWorldX,
        startY: s.startWorldY,
        startWidth: s.startWidth,
        startHeight: s.startHeight,
        scalePercent: s.startScale,
        rotationDeg: s.startRotation,
        pointerDeltaWorldX: pt.x - s.startPointerWorldX,
        pointerDeltaWorldY: pt.y - s.startPointerWorldY,
      });
      const patch: ObjectTransformPatch = {
        width: resized.width,
        height: resized.height,
        x: resized.x,
        y: resized.y,
      };
      s.lastPatch = patch;
      setReadout(`${resized.width.toFixed(2)} × ${resized.height.toFixed(2)}`);
      onTransformRef.current(s.layerId, patch, false);
    };

    const finishDrag = (endEvent: PointerEvent) => {
      const s = dragRef.current;
      if (!s || endEvent.pointerId !== s.pointerId) return;
      clearLongPress();
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);

      dragRef.current = null;
      setIsDragging(false);
      setReadout(null);
      if (s.moved && Object.keys(s.lastPatch).length > 0) {
        onTransformRef.current(s.layerId, s.lastPatch, true);
      }
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    clearLongPress();
    const aboveId = onResolveLayerAboveRef.current?.(e.clientX, e.clientY, layer.id) ?? null;
    const targetId = aboveId ?? layer.id;
    if (targetId !== layer.id) {
      onSelectLayerRef.current?.(targetId);
    }
    onContextMenuRef.current(e.clientX, e.clientY, targetId);
  };

  const cornerList: Array<{ key: 'nw' | 'ne' | 'se' | 'sw'; pt: { x: number; y: number } }> = [
    { key: 'nw', pt: corners.nw },
    { key: 'ne', pt: corners.ne },
    { key: 'se', pt: corners.se },
    { key: 'sw', pt: corners.sw },
  ];

  const edgeList: Array<{ key: 'n' | 'e' | 's' | 'w'; pt: { x: number; y: number } }> = [
    { key: 'n', pt: edges.n },
    { key: 'e', pt: edges.e },
    { key: 's', pt: edges.s },
    { key: 'w', pt: edges.w },
  ];

  const strokeColor = isLocked ? '#F59E22' : '#23E2B8';

  return (
    <div
      ref={rootRef}
      data-testid="transform-bounding-box"
      data-layer-id={layer.id}
      data-layer-name={layer.name}
      data-rotation={evalState.transform.rotation.toFixed(1)}
      data-scale={evalState.transform.scale.toFixed(1)}
      data-pos-x={evalState.transform.x.toFixed(2)}
      data-pos-y={evalState.transform.y.toFixed(2)}
      data-width={getLayerContentSize(layer, geom).width.toFixed(2)}
      data-height={getLayerContentSize(layer, geom).height.toFixed(2)}
      className="pointer-events-none absolute inset-0 z-20 overflow-visible select-none"
    >
      {/* Bounding Box Outline, Stem & Interactive Move Surface */}
      <svg
        width={stageWidth}
        height={stageHeight}
        viewBox={`0 0 ${stageWidth} ${stageHeight}`}
        className="absolute inset-0 overflow-visible pointer-events-none"
      >
        {/* Interactive fill inside polygon to move ONLY the selected layer */}
        {!isLocked && moveEnabled && (
          <polygon
            points={polyPoints}
            fill="rgba(35, 226, 184, 0.001)"
            data-testid="transform-move-area"
            className={`pointer-events-auto touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-move'}`}
            onPointerDown={(e) => startSession(e, 'move')}
            onContextMenu={handleContextMenu}
            onDoubleClick={(e) => {
              if (layer.type === 'text' && onEditText) {
                e.stopPropagation();
                onEditText();
              }
            }}
          />
        )}

        {/* Crisp Selection Bounding Box Stroke */}
        <polygon
          points={polyPoints}
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.75}
          strokeDasharray={isLocked ? '5 4' : undefined}
          className="pointer-events-none"
        />

        {/* Rotation Handle Stem */}
        {!isLocked && (
          <line
            x1={edges.n.x}
            y1={edges.n.y}
            x2={rotateHandlePos.x}
            y2={rotateHandlePos.y}
            stroke={strokeColor}
            strokeWidth={1.5}
            className="pointer-events-none"
          />
        )}
      </svg>

      {/* Locked Badge */}
      {isLocked && (
        <div
          style={{ left: `${edges.n.x}px`, top: `${edges.n.y - 16}px` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full bg-[#101829]/95 border border-[#F59E22]/70 text-[10px] font-semibold text-[#F59E22] inline-flex items-center gap-1 shadow-lg"
        >
          <Lock className="w-2.5 h-2.5" />
          <span>Locked</span>
        </div>
      )}

      {/* Edge Resize Handles (n, e, s, w) - hidden on very small boxes so corners & move stay accessible */}
      {!isLocked &&
        geom.widthPx >= 42 &&
        geom.heightPx >= 42 &&
        edgeList.map(({ key, pt }) => {
          const isHorizontalEdge = key === 'n' || key === 's';
          const angle = isHorizontalEdge ? geom.rotationDeg : geom.rotationDeg + 90;
          return (
            <button
              key={key}
              type="button"
              tabIndex={-1}
              data-testid={`transform-handle-${key}`}
              aria-label={`Resize ${key.toUpperCase()} edge`}
              onPointerDown={(e) => startSession(e, key)}
              onContextMenu={handleContextMenu}
              style={{
                left: `${pt.x}px`,
                top: `${pt.y}px`,
                transform: `translate(-50%, -50%) rotate(${angle}deg)`,
                cursor: getCursorForHandle(key, geom.rotationDeg),
              }}
              className="pointer-events-auto z-10 absolute w-7 h-7 flex items-center justify-center touch-none focus:outline-none group"
            >
              <span className="block w-3.5 h-1.5 rounded-full bg-[#EEF2F7] border border-[#23E2B8] shadow-md transition-transform group-hover:scale-125 group-active:scale-125" />
            </button>
          );
        })}

      {/* Corner Scale Handles (nw, ne, se, sw) */}
      {!isLocked &&
        cornerList.map(({ key, pt }) => (
          <button
            key={key}
            type="button"
            tabIndex={-1}
            data-testid={`transform-handle-${key}`}
            aria-label={`Scale from ${key.toUpperCase()} corner`}
            onPointerDown={(e) => startSession(e, key)}
            onContextMenu={handleContextMenu}
            style={{
              left: `${pt.x}px`,
              top: `${pt.y}px`,
              transform: `translate(-50%, -50%) rotate(${geom.rotationDeg}deg)`,
              cursor: getCursorForHandle(key, geom.rotationDeg),
            }}
            className="pointer-events-auto z-20 absolute w-8 h-8 flex items-center justify-center touch-none focus:outline-none group"
          >
            <span className="block w-2.5 h-2.5 rounded-[2px] bg-[#EEF2F7] border-[1.75px] border-[#23E2B8] shadow-md transition-transform group-hover:scale-125 group-active:scale-125" />
          </button>
        ))}

      {/* Rotation Handle */}
      {!isLocked && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="transform-handle-rotate"
          aria-label="Rotate selected object"
          title="Drag to rotate (Shift snaps to 15°)"
          onPointerDown={(e) => startSession(e, 'rotate')}
          onContextMenu={handleContextMenu}
          style={{
            left: `${rotateHandlePos.x}px`,
            top: `${rotateHandlePos.y}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="pointer-events-auto z-30 absolute w-8 h-8 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none focus:outline-none group"
        >
          <span className="w-5 h-5 rounded-full bg-[#101829] border-[1.75px] border-[#23E2B8] text-[#23E2B8] shadow-lg flex items-center justify-center transition-transform group-hover:scale-110 group-active:scale-110 group-hover:bg-[#23E2B8] group-hover:text-[#090D16]">
            <RotateCw className="w-2.5 h-2.5" />
          </span>
        </button>
      )}

      {/* Live Transform Value Badge */}
      {readout && (
        <div
          style={{
            left: `${Math.max(48, Math.min(stageWidth - 48, rotateHandlePos.x))}px`,
            top: `${Math.max(18, rotateHandlePos.y - 26)}px`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-[#090D16]/95 border border-[#23E2B8]/70 font-mono text-[10px] font-semibold text-[#23E2B8] shadow-xl whitespace-nowrap tabular-nums"
        >
          {readout}
        </div>
      )}
    </div>
  );
};
