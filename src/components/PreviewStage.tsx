import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  Hand,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  PenTool,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Spline,
  Type,
  ZoomIn,
} from 'lucide-react';
import { evaluateLayer, formatTimecode, getStageDimensions } from '../engine/animation';
import {
  computePinchZoomPan,
  computeTwoFingerMidpointAndDistance,
  exceedsTouchThreshold,
  type TouchPoint,
} from '../engine/touchGestures';
import type { Project, ShapeLayer, VectorPathData } from '../engine/types';
import { DesignocreateRenderer } from '../renderer/sceneEngine';
import { PenPathOverlay, type PenPathOverlayHandle } from './PenPathOverlay';

export interface PreviewStageHandle {
  toggleGrid: () => void;
  toggleFullscreen: () => void;
  resetPan: () => void;
  penFinishPath: () => void;
  penUndoOrDeletePoint: () => void;
  penToggleClosed: () => void;
  penInsertPoint: () => void;
}

interface PreviewStageProps {
  project: Project;
  currentTime: number;
  isPlaying: boolean;
  isLooping: boolean;
  selectedLayerId: string | null;
  penMode: 'none' | 'draw' | 'edit';
  stageTool?: 'select' | 'hand';
  onChangeStageTool?: (tool: 'select' | 'hand') => void;
  onChangePenMode: (mode: 'none' | 'draw' | 'edit') => void;
  onFinishDrawPath: (worldPath: VectorPathData) => void;
  onUpdateLayerPath: (layerId: string, nextPath: VectorPathData, commit: boolean) => void;
  onSelectLayer: (layerId: string | null) => void;
  onDragLayerMove: (layerId: string, x: number, y: number, commit: boolean) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleLoop: () => void;
  onResetCamera: () => void;
  onEditSelectedText?: () => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  captureThumbnailRef?: React.MutableRefObject<(() => string | null) | null>;
  getTooltip?: (label: string, shortcutId: string) => string;
}

export const PreviewStage = forwardRef<PreviewStageHandle, PreviewStageProps>(({
  project,
  currentTime,
  isPlaying,
  isLooping,
  selectedLayerId,
  penMode,
  stageTool: controlledStageTool,
  onChangeStageTool,
  onChangePenMode,
  onFinishDrawPath,
  onUpdateLayerPath,
  onSelectLayer,
  onDragLayerMove,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onResetCamera,
  onEditSelectedText,
  onFullscreenChange,
  captureThumbnailRef,
  getTooltip,
}, ref) => {
  const stageWrapperRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const penRef = useRef<PenPathOverlayHandle>(null);
  const engineRef = useRef<DesignocreateRenderer | null>(null);
  const [engineInstance, setEngineInstance] = useState<DesignocreateRenderer | null>(null);

  const projectRef = useRef(project);
  const timeRef = useRef(currentTime);
  const selectedRef = useRef(selectedLayerId);
  const onSelectLayerRef = useRef(onSelectLayer);
  const onDragLayerMoveRef = useRef(onDragLayerMove);

  const [internalTool, setInternalTool] = useState<'select' | 'hand'>('select');
  const stageTool = controlledStageTool ?? internalTool;
  const setStageTool = (next: 'select' | 'hand') => {
    setInternalTool(next);
    onChangeStageTool?.(next);
  };
  const [showGrid, setShowGrid] = useState(false);
  const [moveOnScreen, setMoveOnScreen] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [stageZoom, setStageZoom] = useState(1);
  const [stageContextMenu, setStageContextMenu] = useState<{
    x: number;
    y: number;
    hitLayerId: string | null;
  } | null>(null);

  const panDragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const activeTouchPointersRef = useRef<Map<number, TouchPoint>>(new Map());
  const pinchStartRef = useRef<{
    startZoom: number;
    startPanX: number;
    startPanY: number;
    startMidX: number;
    startMidY: number;
    startDistance: number;
  } | null>(null);
  const touchLongPressTimerRef = useRef<number>(0);
  const touchStartPointRef = useRef<TouchPoint | null>(null);

  const tip = (label: string, id: string) => (getTooltip ? getTooltip(label, id) : label);
  const [stageSize, setStageSize] = useState({ width: 640, height: 360 });
  const [isMobileTransport, setIsMobileTransport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [isTightTransport, setIsTightTransport] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const dragStateRef = useRef<{
    layerId: string;
    zDepth: number;
    offsetX: number;
    offsetY: number;
    startClientX: number;
    startClientY: number;
    pointerType: string;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  projectRef.current = project;
  timeRef.current = currentTime;
  selectedRef.current = selectedLayerId;
  onSelectLayerRef.current = onSelectLayer;
  onDragLayerMoveRef.current = onDragLayerMove;

  const dims = getStageDimensions(project.aspectRatio);
  const targetAspect = dims.width / dims.height;

  // Measure available viewport area and fit aspect ratio without stretching
  useEffect(() => {
    const wrapper = stageWrapperRef.current;
    if (!wrapper) return;

    const updateSize = () => {
      const rect = wrapper.getBoundingClientRect();
      setIsMobileTransport(typeof window !== 'undefined' && window.innerWidth < 768);
      setIsTightTransport(rect.width < 500);
      const padX = rect.width < 480 ? 12 : 24;
      const padY = rect.height < 260 ? 8 : 16;
      const maxW = Math.max(120, rect.width - padX);
      const maxH = Math.max(100, rect.height - padY);

      let w = maxW;
      let h = w / targetAspect;
      if (h > maxH) {
        h = maxH;
        w = h * targetAspect;
      }
      setStageSize({ width: Math.floor(w), height: Math.floor(h) });
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(wrapper);
    return () => ro.disconnect();
  }, [targetAspect]);

  // Mount Three.js renderer once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let engine: DesignocreateRenderer | null = null;
    try {
      engine = new DesignocreateRenderer({
        container: mount,
      });
      engineRef.current = engine;
      setEngineInstance(engine);
      if (captureThumbnailRef) {
        captureThumbnailRef.current = () => engineRef.current?.captureThumbnail(384) ?? null;
      }

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        setWebglError('Graphics context paused. Reload the page to restore 2.5D preview.');
      };
      const handleContextRestored = () => {
        setWebglError(null);
        engine?.requestRender();
      };
      engine.canvas.addEventListener('webglcontextlost', handleContextLost);
      engine.canvas.addEventListener('webglcontextrestored', handleContextRestored);

      engine.syncScene(projectRef.current, timeRef.current);
      engine.setSelectedLayerId(selectedRef.current);
      engine.requestRender();

      return () => {
        engine?.canvas.removeEventListener('webglcontextlost', handleContextLost);
        engine?.canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        engine?.dispose();
        engineRef.current = null;
        setEngineInstance(null);
        if (captureThumbnailRef) {
          captureThumbnailRef.current = null;
        }
      };
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'Unable to initialize WebGL 2.5D preview.',
      );
      return undefined;
    }
  }, []);

  useEffect(() => {
    return () => {
      window.clearTimeout(touchLongPressTimerRef.current);
    };
  }, []);

  // Resize WebGL renderer when fitted stage changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSize(stageSize.width, stageSize.height);
    engine.syncScene(projectRef.current, timeRef.current);
    engine.requestRender();
  }, [stageSize.width, stageSize.height]);

  // Sync project / time / selection changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncScene(project, currentTime);
    engine.requestRender();
  }, [project, currentTime]);

  useEffect(() => {
    engineRef.current?.setSelectedLayerId(selectedLayerId);
  }, [selectedLayerId]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  const selectedLayerObj = project.layers.find((l) => l.id === selectedLayerId) ?? null;
  const editingPathLayer: ShapeLayer | null =
    selectedLayerObj && selectedLayerObj.type === 'shape' && selectedLayerObj.content.shape === 'path'
      ? selectedLayerObj
      : null;

  const toggleFullscreen = () => {
    const el = stageWrapperRef.current;
    if (!el) {
      setIsFullscreen((v) => {
        const next = !v;
        onFullscreenChange?.(next);
        return next;
      });
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {
        setIsFullscreen(false);
        onFullscreenChange?.(false);
      });
      setIsFullscreen(false);
      onFullscreenChange?.(false);
    } else if (el.requestFullscreen && window.innerWidth >= 1024) {
      el.requestFullscreen()
        .then(() => {
          setIsFullscreen(true);
          onFullscreenChange?.(true);
        })
        .catch(() => {
          setIsFullscreen((v) => {
            const next = !v;
            onFullscreenChange?.(next);
            return next;
          });
        });
    } else {
      // On mobile/touch devices, toggle clean theater preview mode directly
      setIsFullscreen((v) => {
        const next = !v;
        onFullscreenChange?.(next);
        return next;
      });
    }
  };

  useEffect(() => {
    const onFsChange = () => {
      const next = Boolean(document.fullscreenElement);
      setIsFullscreen(next);
      onFullscreenChange?.(next);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [onFullscreenChange]);

  const resetViewportTransform = () => {
    setPanOffset({ x: 0, y: 0 });
    setStageZoom(1);
  };

  useImperativeHandle(
    ref,
    () => ({
      toggleGrid: () => setShowGrid((v) => !v),
      toggleFullscreen,
      resetPan: resetViewportTransform,
      penFinishPath: () => penRef.current?.finishPath(),
      penUndoOrDeletePoint: () => penRef.current?.undoOrDeletePoint(),
      penToggleClosed: () => penRef.current?.toggleClosed(),
      penInsertPoint: () => penRef.current?.insertPoint(),
    }),
    [],
  );

  const clearTouchLongPress = () => {
    window.clearTimeout(touchLongPressTimerRef.current);
    touchLongPressTimerRef.current = 0;
  };

  const beginTwoFingerPinchIfReady = () => {
    const pts = Array.from(activeTouchPointersRef.current.values());
    if (pts.length < 2) {
      pinchStartRef.current = null;
      return;
    }
    // Cancel single-finger drag or long-press when second finger joins
    dragStateRef.current = null;
    panDragRef.current = null;
    clearTouchLongPress();

    const { midX, midY, distance } = computeTwoFingerMidpointAndDistance(pts[0], pts[1]);
    pinchStartRef.current = {
      startZoom: stageZoom,
      startPanX: panOffset.x,
      startPanY: panOffset.y,
      startMidX: midX,
      startMidY: midY,
      startDistance: distance,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stageContextMenu) setStageContextMenu(null);
    if (penMode !== 'none') return;

    if (e.pointerType === 'touch') {
      activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchPointersRef.current.size >= 2) {
        beginTwoFingerPinchIfReady();
        return;
      }
      touchStartPointRef.current = { x: e.clientX, y: e.clientY };
      clearTouchLongPress();
      const startClientX = e.clientX;
      const startClientY = e.clientY;
      touchLongPressTimerRef.current = window.setTimeout(() => {
        dragStateRef.current = null;
        const hitLayerId =
          engineRef.current?.pickLayer(startClientX, startClientY, projectRef.current) ?? null;
        if (hitLayerId) {
          onSelectLayerRef.current(hitLayerId);
        }
        setStageContextMenu({
          x: startClientX,
          y: startClientY,
          hitLayerId,
        });
      }, 480);
    }

    if (stageTool === 'hand') {
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        originX: panOffset.x,
        originY: panOffset.y,
      };
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic pointer capture failure
      }
      return;
    }

    const engine = engineRef.current;
    if (!engine) return;

    const hitId = engine.pickLayer(e.clientX, e.clientY, projectRef.current);
    if (!hitId) {
      onSelectLayerRef.current(null);
      return;
    }

    onSelectLayerRef.current(hitId);
    if (!moveOnScreen) return;

    const layer = projectRef.current.layers.find((l) => l.id === hitId);
    if (!layer || layer.locked) return;

    const evalState = evaluateLayer(layer, timeRef.current);
    const pt = engine.projectClientToZPlane(e.clientX, e.clientY, evalState.transform.z);
    if (!pt) return;

    dragStateRef.current = {
      layerId: hitId,
      zDepth: evalState.transform.z,
      offsetX: evalState.transform.x - pt.x,
      offsetY: evalState.transform.y - pt.y,
      startClientX: e.clientX,
      startClientY: e.clientY,
      pointerType: e.pointerType,
      lastX: evalState.transform.x,
      lastY: evalState.transform.y,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointer capture failure
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      if (activeTouchPointersRef.current.has(e.pointerId)) {
        activeTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (
        touchStartPointRef.current &&
        exceedsTouchThreshold(
          touchStartPointRef.current.x,
          touchStartPointRef.current.y,
          e.clientX,
          e.clientY,
          6,
        )
      ) {
        clearTouchLongPress();
      }
      if (activeTouchPointersRef.current.size >= 2 && pinchStartRef.current) {
        const pts = Array.from(activeTouchPointersRef.current.values());
        const { midX, midY, distance } = computeTwoFingerMidpointAndDistance(pts[0], pts[1]);
        const next = computePinchZoomPan({
          ...pinchStartRef.current,
          currentMidX: midX,
          currentMidY: midY,
          currentDistance: distance,
        });
        setStageZoom(next.zoom);
        setPanOffset({ x: next.panX, y: next.panY });
        return;
      }
    }

    if (panDragRef.current) {
      setPanOffset({
        x: panDragRef.current.originX + (e.clientX - panDragRef.current.startX),
        y: panDragRef.current.originY + (e.clientY - panDragRef.current.startY),
      });
      return;
    }

    const drag = dragStateRef.current;
    const engine = engineRef.current;
    if (!drag || !engine) return;

    if (
      drag.pointerType === 'touch' &&
      !drag.moved &&
      !exceedsTouchThreshold(drag.startClientX, drag.startClientY, e.clientX, e.clientY, 5)
    ) {
      return;
    }

    const pt = engine.projectClientToZPlane(e.clientX, e.clientY, drag.zDepth);
    if (!pt) return;

    const nx = Number((pt.x + drag.offsetX).toFixed(2));
    const ny = Number((pt.y + drag.offsetY).toFixed(2));
    drag.lastX = nx;
    drag.lastY = ny;
    drag.moved = true;
    onDragLayerMoveRef.current(drag.layerId, nx, ny, false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      clearTouchLongPress();
      activeTouchPointersRef.current.delete(e.pointerId);
      if (activeTouchPointersRef.current.size < 2) {
        pinchStartRef.current = null;
      }
      if (activeTouchPointersRef.current.size === 0) {
        touchStartPointRef.current = null;
      }
    }

    const drag = dragStateRef.current;
    if (panDragRef.current) {
      panDragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      onDragLayerMoveRef.current(drag.layerId, drag.lastX, drag.lastY, true);
    }
    dragStateRef.current = null;
  };

  const stepFrame = (dir: -1 | 1) => {
    const step = 1 / (project.fps || 30);
    onSeek(Math.max(0, Math.min(project.duration, currentTime + dir * step)));
  };

  const hasViewportTransform =
    panOffset.x !== 0 || panOffset.y !== 0 || Math.abs(stageZoom - 1) > 0.01;

  return (
    <main
      aria-label="2.5D Preview stage"
      className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#090D16] overflow-hidden"
    >
      {/* Fitted aspect-ratio canvas area */}
      <div
        ref={stageWrapperRef}
        className={`flex-1 min-h-0 flex items-center justify-center relative overflow-hidden ${
          isFullscreen && !document.fullscreenElement ? 'fixed inset-0 z-50 bg-[#090D16]' : ''
        }`}
      >
        {isFullscreen && !document.fullscreenElement && (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Exit fullscreen preview"
            data-testid="exit-theater-preview-btn"
            className="absolute top-3 right-3 z-50 h-10 px-3 rounded-xl bg-[#121A2B]/90 border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center gap-1.5 shadow-xl"
          >
            <Minimize2 className="w-4 h-4 text-[#23E2B8]" />
            <span>Exit Preview</span>
          </button>
        )}

        <div
          data-testid="preview-frame"
          data-ratio={project.aspectRatio}
          data-time={currentTime.toFixed(2)}
          data-zoom={stageZoom.toFixed(2)}
          data-pan-x={Math.round(panOffset.x)}
          data-pan-y={Math.round(panOffset.y)}
          style={{
            width: `${stageSize.width}px`,
            height: `${stageSize.height}px`,
            transform: hasViewportTransform
              ? `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${stageZoom})`
              : undefined,
            transformOrigin: 'center center',
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onContextMenu={(e) => {
            if (penMode !== 'none') return;
            e.preventDefault();
            const hitLayerId =
              engineRef.current?.pickLayer(e.clientX, e.clientY, projectRef.current) ?? null;
            if (hitLayerId) onSelectLayerRef.current(hitLayerId);
            setStageContextMenu({ x: e.clientX, y: e.clientY, hitLayerId });
          }}
          className={`relative rounded-lg overflow-hidden border border-[#23314C] shadow-2xl shadow-black/60 touch-none select-none ${
            penMode === 'draw'
              ? 'cursor-crosshair'
              : penMode === 'edit'
                ? 'cursor-default'
                : stageTool === 'hand'
                  ? 'cursor-grab active:cursor-grabbing'
                  : moveOnScreen
                    ? 'cursor-default'
                    : 'cursor-pointer'
          }`}
        >
          <div ref={canvasMountRef} data-testid="stage-canvas-mount" className="w-full h-full" />

          {project.layers.length === 0 && penMode === 'none' && !webglError && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
              <div className="px-4 py-2.5 rounded-xl bg-[#0E1422]/80 border border-[#23314C] text-xs text-[#93A3BD]">
                Empty canvas · Tap <span className="text-[#23E2B8] font-semibold">Add</span> to add text, shapes, paths, or media
              </div>
            </div>
          )}

          {penMode !== 'none' && !webglError && (
            <PenPathOverlay
              ref={penRef}
              mode={penMode}
              engine={engineInstance}
              stageWidth={stageSize.width}
              stageHeight={stageSize.height}
              currentTime={currentTime}
              editingLayer={editingPathLayer}
              onFinishDraw={onFinishDrawPath}
              onCancelDraw={() => onChangePenMode('none')}
              onUpdateLayerPath={onUpdateLayerPath}
              onExitEdit={() => onChangePenMode('none')}
            />
          )}

          {webglError && (
            <div className="absolute inset-0 bg-[#0E1422] flex items-center justify-center p-6 text-center">
              <div className="max-w-xs space-y-2">
                <p className="text-sm font-medium text-[#EEF2F7]">Preview unavailable</p>
                <p className="text-xs text-[#93A3BD]">{webglError}</p>
              </div>
            </div>
          )}
        </div>

        {/* Stage Long-Press / Context Menu */}
        {stageContextMenu && (
          <div
            role="menu"
            data-testid="stage-context-menu"
            style={{
              left: `${Math.min(
                typeof window !== 'undefined' ? window.innerWidth - 196 : stageContextMenu.x,
                Math.max(12, stageContextMenu.x - 80),
              )}px`,
              top: `${Math.min(
                typeof window !== 'undefined' ? window.innerHeight - 180 : stageContextMenu.y,
                Math.max(12, stageContextMenu.y - 20),
              )}px`,
            }}
            className="fixed z-50 w-44 rounded-xl bg-[#101829]/95 border border-[#23314C] shadow-2xl p-1.5 space-y-1 text-xs text-[#EEF2F7]"
          >
            {selectedLayerObj?.type === 'text' && onEditSelectedText && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setStageContextMenu(null);
                  onEditSelectedText();
                }}
                className="w-full min-h-[36px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2 text-left text-[#23E2B8]"
              >
                <Type className="w-3.5 h-3.5" />
                <span>Edit Text</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setStageContextMenu(null);
                resetViewportTransform();
                onResetCamera();
              }}
              className="w-full min-h-[36px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2 text-left"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span>Reset Camera</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setStageContextMenu(null);
                resetViewportTransform();
              }}
              className="w-full min-h-[36px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2 text-left"
            >
              <ZoomIn className="w-3.5 h-3.5 text-[#93A3BD]" />
              <span>Reset View Zoom</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setStageContextMenu(null);
                setShowGrid((v) => !v);
              }}
              className="w-full min-h-[36px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2 text-left"
            >
              <Grid3X3 className="w-3.5 h-3.5 text-[#93A3BD]" />
              <span>{showGrid ? 'Hide Grid' : 'Show Grid'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Transport Controls Bar: full desktop controls >= 768px; compact on mobile < 768px */}
      <div className="shrink-0 h-11 md:h-12 px-2 md:px-3 bg-[#0E1422] border-t border-[#23314C] flex items-center justify-between gap-1 md:gap-2 min-w-0">
        {/* Timecode */}
        <div className="flex items-center gap-1.5 font-mono text-[11px] sm:text-xs tabular-nums shrink-0">
          <span className="text-[#F59E22] font-medium" data-testid="timecode-display">
            {formatTimecode(currentTime, project.fps)}
          </span>
          {!isMobileTransport && !isTightTransport && (
            <>
              <span className="text-[#475569]">/</span>
              <span className="text-[#93A3BD]">{project.duration.toFixed(1)}s</span>
            </>
          )}
        </div>

        {/* Center Playback Controls */}
        <div className="flex items-center gap-0.5 xl:gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSeek(0)}
            aria-label="Jump to start"
            title={tip('Go to First Frame', 'timeline.firstFrame')}
            className={`h-8 rounded-md inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors ${
              isTightTransport ? 'w-7' : 'w-8'
            }`}
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          {!isMobileTransport && (
            <button
              type="button"
              onClick={() => stepFrame(-1)}
              aria-label="Previous frame"
              title={tip('Previous Frame', 'timeline.prevFrame')}
              className={`h-8 rounded-md inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            title={tip(isPlaying ? 'Pause' : 'Play', 'timeline.playPause')}
            className="h-8 w-8 md:h-9 md:w-9 mx-0.5 md:mx-1 rounded-full bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] inline-flex items-center justify-center transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 md:w-4 md:h-4 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 md:w-4 md:h-4 fill-current ml-0.5" />
            )}
          </button>
          {!isMobileTransport && (
            <button
              type="button"
              onClick={() => stepFrame(1)}
              aria-label="Next frame"
              title={tip('Next Frame', 'timeline.nextFrame')}
              className={`h-8 rounded-md inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              }`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onSeek(project.duration)}
            aria-label="Jump to end"
            title={tip('Go to Last Frame', 'timeline.lastFrame')}
            className={`h-8 rounded-md inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors ${
              isTightTransport ? 'w-7' : 'w-8'
            }`}
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Toggle loop playback"
            aria-pressed={isLooping}
            title={tip('Toggle Loop Playback', 'preview.toggleLoop')}
            className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
              isTightTransport ? 'w-7' : 'w-8'
            } ${
              isLooping
                ? 'bg-[#182338] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Stage Toggles */}
        <div className="flex items-center gap-0.5 xl:gap-1 shrink-0">
          {!isMobileTransport && (
            <button
              type="button"
              onClick={() => {
                setStageTool('hand');
                onChangePenMode('none');
              }}
              aria-label="Hand tool — pan preview"
              aria-pressed={stageTool === 'hand' && penMode === 'none'}
              title={tip('Hand / Pan Tool', 'tool.hand')}
              className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              } ${
                stageTool === 'hand' && penMode === 'none'
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setStageTool('select');
              onChangePenMode(penMode === 'draw' ? 'none' : 'draw');
            }}
            aria-label="Pen tool — draw vector path"
            aria-pressed={penMode === 'draw'}
            title={tip('Pen Tool', 'tool.pen')}
            className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
              isTightTransport ? 'w-7' : 'w-8'
            } ${
              penMode === 'draw'
                ? 'bg-[#23E2B8] text-[#090D16]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
          </button>
          {editingPathLayer && (
            <button
              type="button"
              onClick={() => onChangePenMode(penMode === 'edit' ? 'none' : 'edit')}
              aria-label="Edit selected vector path points"
              aria-pressed={penMode === 'edit'}
              title="Edit Path Points"
              className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              } ${
                penMode === 'edit'
                  ? 'bg-[#F59E22] text-[#090D16]'
                  : 'text-[#F59E22] bg-[#182338]/70 hover:bg-[#182338]'
              }`}
            >
              <Spline className="w-3.5 h-3.5" />
            </button>
          )}
          {!isMobileTransport && (
            <button
              type="button"
              onClick={() => {
                setStageTool('select');
                setMoveOnScreen((v) => !v);
              }}
              aria-label="Toggle move layers on preview"
              aria-pressed={moveOnScreen && stageTool === 'select'}
              title={tip('Selection / Move Tool', 'tool.select')}
              className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              } ${
                moveOnScreen && stageTool === 'select'
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            aria-label="Toggle alignment grid"
            aria-pressed={showGrid}
            title={tip('Toggle Alignment Grid', 'preview.toggleGrid')}
            className={`h-8 rounded-md inline-flex items-center justify-center transition-colors ${
              isTightTransport ? 'w-7' : 'w-8'
            } ${
              showGrid
                ? 'bg-[#182338] text-[#23E2B8]'
                : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="stage-reset-camera"
            onClick={() => {
              resetViewportTransform();
              onResetCamera();
            }}
            aria-label="Reset camera framing"
            title={tip('Reset Camera Framing', 'camera.reset')}
            className={`h-8 rounded-md inline-flex items-center justify-center gap-1 bg-[#121A2B] border border-[#23314C] text-[#23E2B8] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors shrink-0 ${
              isMobileTransport || isTightTransport ? 'px-1.5' : 'px-2'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            {!isMobileTransport && !isTightTransport && (
              <span className="text-[11px] font-medium">Reset</span>
            )}
          </button>
          {!isMobileTransport && (
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen preview' : 'Fullscreen preview'}
              aria-pressed={isFullscreen}
              title={tip('Fullscreen Preview', 'preview.fullscreen')}
              className={`h-8 rounded-md inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors ${
                isTightTransport ? 'w-7' : 'w-8'
              }`}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>
    </main>
  );
});
PreviewStage.displayName = 'PreviewStage';
