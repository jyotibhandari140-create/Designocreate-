import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Grid3X3,
  Hand,
  Maximize,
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
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { evaluateLayer, formatTimecode, getStageDimensions } from '../engine/animation';
import {
  PREVIEW_ZOOM_MIN,
  PREVIEW_ZOOM_MAX,
  PREVIEW_ZOOM_PRESETS,
  clampPanOffset,
  clampPreviewZoom,
  computeZoomTowardPoint,
  formatZoomPercentage,
  getNextZoomPreset,
} from '../engine/previewViewMath';
import {
  computePinchZoomPan,
  computeTwoFingerMidpointAndDistance,
  exceedsTouchThreshold,
  type TouchPoint,
} from '../engine/touchGestures';
import { getActiveCaption, getActiveWordIndex } from '../engine/captions';
import type { CaptionBlock, LayerMotionPath, PreviewQuality, Project, ProjectCaptions, ShapeLayer, VectorPathData } from '../engine/types';
import { DesignocreateRenderer } from '../renderer/sceneEngine';
import { ASSET_DND_MIME, type DragAssetPayload } from './LeftResourceSidebar';
import { MotionPathOverlay } from './MotionPathOverlay';
import { ObjectTransformOverlay, type ObjectTransformPatch } from './ObjectTransformOverlay';
import { StickmanJointOverlay } from './StickmanJointOverlay';
import { PenPathOverlay, type PenPathOverlayHandle } from './PenPathOverlay';
import { StageContextMenu } from './StageContextMenu';

export interface PreviewStageHandle {
  toggleGrid: () => void;
  toggleFullscreen: () => void;
  resetPan: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  zoom100: () => void;
  fitToScreen: () => void;
  resetView: () => void;
  setZoom: (zoom: number) => void;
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
  editingMotionPath?: boolean;
  onUpdateLayerMotionPath?: (layerId: string, patch: Partial<LayerMotionPath>, commit?: boolean) => void;
  onExitMotionPathEdit?: () => void;
  editingStickmanJoints?: boolean;
  onUpdateStickmanPose?: (layerId: string, nextPose: import('../engine/types').StickmanPose) => void;
  onExitStickmanJointEdit?: () => void;
  onSelectLayer: (layerId: string | null) => void;
  onDragLayerMove: (layerId: string, x: number, y: number, commit: boolean) => void;
  onTransformLayer?: (layerId: string, patch: ObjectTransformPatch, commit: boolean) => void;
  canPaste?: boolean;
  onDuplicateLayer?: (layerId: string) => void;
  onCopyLayer?: (layerId: string) => void;
  onPasteLayer?: () => void;
  onDeleteLayer?: (layerId: string) => void;
  onOpenCrop?: (layerId: string) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleLoop: () => void;
  onResetCamera: () => void;
  onEditSelectedText?: () => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  showSafeAreas?: boolean;
  onToggleSafeAreas?: () => void;
  previewQuality?: PreviewQuality;
  onChangePreviewQuality?: (quality: PreviewQuality) => void;
  toolbarMinimized?: boolean;
  onToggleToolbarMinimized?: () => void;
  onDropStageAsset?: (payload: DragAssetPayload | null, files: File[], worldX: number, worldY: number) => void;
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
  editingMotionPath = false,
  onUpdateLayerMotionPath,
  onExitMotionPathEdit,
  editingStickmanJoints = false,
  onUpdateStickmanPose,
  onExitStickmanJointEdit,
  onSelectLayer,
  onDragLayerMove,
  onTransformLayer,
  canPaste = false,
  onDuplicateLayer,
  onCopyLayer,
  onPasteLayer,
  onDeleteLayer,
  onOpenCrop,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onResetCamera,
  onEditSelectedText,
  onFullscreenChange,
  showSafeAreas = false,
  onToggleSafeAreas,
  previewQuality = 'high',
  onChangePreviewQuality,
  toolbarMinimized: controlledToolbarMinimized,
  onToggleToolbarMinimized,
  onDropStageAsset,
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
  const [showZoomMenu, setShowZoomMenu] = useState(false);
  const [internalToolbarMinimized, setInternalToolbarMinimized] = useState(false);
  const toolbarMinimized = controlledToolbarMinimized ?? internalToolbarMinimized;
  const handleToggleToolbarMinimized = useCallback(() => {
    setShowZoomMenu(false);
    if (onToggleToolbarMinimized) {
      onToggleToolbarMinimized();
    } else {
      setInternalToolbarMinimized((v) => !v);
    }
  }, [onToggleToolbarMinimized]);
  useEffect(() => {
    if (toolbarMinimized) setShowZoomMenu(false);
  }, [toolbarMinimized]);
  const [isSpaceHeld, setIsSpaceHeld] = useState(false);
  const zoomMenuRef = useRef<HTMLDivElement>(null);
  const [stageContextMenu, setStageContextMenu] = useState<{
    x: number;
    y: number;
    hitLayerId: string | null;
  } | null>(null);
  const [stageDropActive, setStageDropActive] = useState(false);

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
  const sceneSyncListenersRef = useRef<Set<() => void>>(new Set());
  const subscribeSceneSync = useCallback((listener: () => void) => {
    sceneSyncListenersRef.current.add(listener);
    return () => {
      sceneSyncListenersRef.current.delete(listener);
    };
  }, []);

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
    sceneSyncListenersRef.current.forEach((fn) => fn());
    engine.requestRender();
  }, [stageSize.width, stageSize.height]);

  // Sync project / time / selection changes
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.syncScene(project, currentTime);
    sceneSyncListenersRef.current.forEach((fn) => fn());
    engine.requestRender();
  }, [project, currentTime]);

  useEffect(() => {
    engineRef.current?.setSelectedLayerId(selectedLayerId);
  }, [selectedLayerId]);

  useEffect(() => {
    engineRef.current?.setShowGrid(showGrid);
  }, [showGrid]);

  useEffect(() => {
    engineRef.current?.setPreviewQuality(previewQuality);
  }, [engineInstance, previewQuality]);

  const selectedLayerObj = project.layers.find((l) => l.id === selectedLayerId) ?? null;
  const editingPathLayer: ShapeLayer | null =
    selectedLayerObj && selectedLayerObj.type === 'shape' && selectedLayerObj.content.shape === 'path'
      ? selectedLayerObj
      : null;
  const activeCaption = getActiveCaption(project.captions, currentTime);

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

  const resetViewportTransform = useCallback(() => {
    setPanOffset({ x: 0, y: 0 });
    setStageZoom(1);
  }, []);

  const handleZoomStep = useCallback((direction: 'in' | 'out') => {
    setStageZoom((prevZoom) => {
      const nextZoom = getNextZoomPreset(prevZoom, direction);
      setPanOffset((prevPan) =>
        clampPanOffset(prevPan, nextZoom, stageSize.width, stageSize.height),
      );
      return nextZoom;
    });
  }, [stageSize.width, stageSize.height]);

  const handleFitToScreen = useCallback(() => {
    resetViewportTransform();
  }, [resetViewportTransform]);

  const handle100PercentZoom = useCallback(() => {
    setStageZoom(1);
    setPanOffset((prevPan) =>
      clampPanOffset(prevPan, 1, stageSize.width, stageSize.height),
    );
  }, [stageSize.width, stageSize.height]);

  const handleResetView = useCallback(() => {
    resetViewportTransform();
    setStageTool('select');
  }, [resetViewportTransform]);

  const handleSelectZoomPreset = useCallback((preset: number) => {
    const nextZoom = clampPreviewZoom(preset);
    setStageZoom(nextZoom);
    setPanOffset((prevPan) =>
      clampPanOffset(prevPan, nextZoom, stageSize.width, stageSize.height),
    );
    setShowZoomMenu(false);
  }, [stageSize.width, stageSize.height]);

  useImperativeHandle(
    ref,
    () => ({
      toggleGrid: () => setShowGrid((v) => !v),
      toggleFullscreen,
      resetPan: resetViewportTransform,
      zoomIn: () => handleZoomStep('in'),
      zoomOut: () => handleZoomStep('out'),
      zoom100: handle100PercentZoom,
      fitToScreen: handleFitToScreen,
      resetView: handleResetView,
      setZoom: (zoom: number) => {
        const nextZoom = clampPreviewZoom(zoom);
        setStageZoom(nextZoom);
        setPanOffset((prevPan) =>
          clampPanOffset(prevPan, nextZoom, stageSize.width, stageSize.height),
        );
      },
      penFinishPath: () => penRef.current?.finishPath(),
      penUndoOrDeletePoint: () => penRef.current?.undoOrDeletePoint(),
      penToggleClosed: () => penRef.current?.toggleClosed(),
      penInsertPoint: () => penRef.current?.insertPoint(),
    }),
    [handleZoomStep, handleFitToScreen, handle100PercentZoom, handleResetView, resetViewportTransform, stageSize.width, stageSize.height],
  );

  // Close zoom dropdown on outside click
  useEffect(() => {
    if (!showZoomMenu) return;
    const handleOutsideClick = (e: MouseEvent | TouchEvent) => {
      if (zoomMenuRef.current && !zoomMenuRef.current.contains(e.target as Node)) {
        setShowZoomMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [showZoomMenu]);

  // Hold Spacebar for temporary Hand / Pan tool
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }
        if (!e.repeat) {
          setIsSpaceHeld(true);
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpaceHeld(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Mouse wheel zoom toward cursor
  useEffect(() => {
    const wrapper = stageWrapperRef.current;
    if (!wrapper) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = wrapper.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;

      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;

      setStageZoom((prevZoom) => {
        const nextZoom = clampPreviewZoom(prevZoom * factor);
        if (Math.abs(nextZoom - prevZoom) < 0.001) return prevZoom;

        setPanOffset((prevPan) => {
          const pointerOffsetFromCenter = {
            x: cursorX - rect.width / 2,
            y: cursorY - rect.height / 2,
          };
          const nextPan = computeZoomTowardPoint(
            pointerOffsetFromCenter,
            prevPan,
            prevZoom,
            nextZoom,
          );
          return clampPanOffset(nextPan, nextZoom, stageSize.width, stageSize.height);
        });

        return nextZoom;
      });
    };

    wrapper.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      wrapper.removeEventListener('wheel', handleWheel);
    };
  }, [stageSize.width, stageSize.height]);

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

    const isMiddleMouse = e.pointerType === 'mouse' && e.button === 1;
    const isHandMode = stageTool === 'hand' || isSpaceHeld || isMiddleMouse;

    if (isHandMode) {
      if (e.pointerType === 'mouse') {
        e.preventDefault();
      }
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

    // Never initiate selection drag on right-click, secondary-click, or non-primary clicks.
    if (
      e.pointerType === 'mouse' &&
      (e.button !== 0 || (e.buttons & 2) !== 0 || (e.ctrlKey && e.button === 0))
    ) {
      return;
    }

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
      const nextX = panDragRef.current.originX + (e.clientX - panDragRef.current.startX);
      const nextY = panDragRef.current.originY + (e.clientY - panDragRef.current.startY);
      const clamped = clampPanOffset(
        { x: nextX, y: nextY },
        stageZoom,
        stageSize.width,
        stageSize.height,
      );
      setPanOffset(clamped);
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
      {/* Docked Collapsible Preview Toolbar */}
      <div
        data-testid="preview-view-controls"
        aria-hidden={toolbarMinimized}
        className={`shrink-0 flex items-center justify-between gap-2 px-3 bg-[#0E1422] border-b transition-[height,opacity] duration-200 ease-out overflow-visible z-30 ${
          toolbarMinimized
            ? 'h-0 opacity-0 invisible pointer-events-none border-b-0 overflow-hidden'
            : 'h-10 opacity-100 visible border-[#1D2840]'
        }`}
      >
        <div className="flex items-center gap-0.5 sm:gap-1 min-w-0 text-[#93A3BD]">
          {/* Hand / Pan Tool */}
          <button
            type="button"
            data-testid="preview-hand-tool"
            onClick={() => {
              const next = stageTool === 'hand' ? 'select' : 'hand';
              setStageTool(next);
              if (next === 'hand') onChangePenMode('none');
            }}
            aria-label="Hand / Pan Tool (Spacebar or Middle Mouse drag)"
            aria-pressed={stageTool === 'hand'}
            title={tip('Hand / Pan Tool (Space or Middle-click drag)', 'tool.hand')}
            className={`h-7 w-7 rounded-lg inline-flex items-center justify-center transition-colors ${
              stageTool === 'hand'
                ? 'bg-[#23E2B8] text-[#090D16] shadow-sm'
                : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-3.5 bg-[#23314C] mx-0.5" />

          {/* Zoom Out */}
          <button
            type="button"
            data-testid="preview-zoom-out"
            onClick={() => handleZoomStep('out')}
            disabled={stageZoom <= PREVIEW_ZOOM_MIN}
            aria-label="Zoom Out"
            title="Zoom Out (−)"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          {/* Zoom Readout & Dropdown */}
          <div className="relative" ref={zoomMenuRef}>
            <button
              type="button"
              data-testid="preview-zoom-level"
              onClick={() => setShowZoomMenu((v) => !v)}
              aria-label="Zoom level presets"
              aria-expanded={showZoomMenu}
              title="Click to select zoom preset"
              className="h-7 px-1.5 sm:px-2 rounded-lg inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#EEF2F7] hover:bg-[#182338] transition-colors"
            >
              <span>{formatZoomPercentage(stageZoom)}</span>
              <ChevronDown className="w-3 h-3 text-[#64748B]" />
            </button>

            {showZoomMenu && (
              <div
                data-testid="preview-zoom-menu"
                className="absolute left-0 top-full mt-1.5 w-32 py-1 rounded-xl bg-[#0E1422] border border-[#23314C] shadow-2xl z-50 text-xs font-mono"
              >
                <button
                  type="button"
                  data-testid="preview-menu-fit"
                  onClick={() => {
                    handleFitToScreen();
                    setShowZoomMenu(false);
                  }}
                  className="w-full text-left px-3 py-1.5 text-[#23E2B8] hover:bg-[#182338] flex items-center justify-between font-sans text-xs"
                >
                  <span>Fit to Screen</span>
                </button>
                <div className="h-px bg-[#182338] my-1" />
                {PREVIEW_ZOOM_PRESETS.map((preset) => {
                  const percent = Math.round(preset * 100);
                  const isCurrent = Math.abs(stageZoom - preset) < 0.02;
                  return (
                    <button
                      key={percent}
                      type="button"
                      data-testid={`preview-menu-${percent}`}
                      onClick={() => handleSelectZoomPreset(preset)}
                      className={`w-full text-left px-3 py-1 text-xs hover:bg-[#182338] flex items-center justify-between ${
                        isCurrent ? 'text-[#23E2B8] font-bold bg-[#182338]/40' : 'text-[#CBD5E1]'
                      }`}
                    >
                      <span>{percent}%</span>
                      {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-[#23E2B8]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Zoom In */}
          <button
            type="button"
            data-testid="preview-zoom-in"
            onClick={() => handleZoomStep('in')}
            disabled={stageZoom >= PREVIEW_ZOOM_MAX}
            aria-label="Zoom In"
            title="Zoom In (+)"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-3.5 bg-[#23314C] mx-0.5" />

          {/* Fit to Screen */}
          <button
            type="button"
            data-testid="preview-fit-screen"
            onClick={handleFitToScreen}
            aria-label="Fit to Screen"
            title="Fit to Screen"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>

          {/* 100% Zoom */}
          <button
            type="button"
            data-testid="preview-zoom-100"
            onClick={handle100PercentZoom}
            aria-label="100% Zoom"
            title="100% Zoom (Actual Size)"
            className="h-7 px-1.5 rounded-lg inline-flex items-center justify-center text-[10px] font-mono font-semibold text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            100%
          </button>

          {/* Reset View */}
          <button
            type="button"
            data-testid="preview-reset-view"
            onClick={handleResetView}
            aria-label="Reset View (Zoom & Pan)"
            title="Reset View (Zoom & Pan)"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {onChangePreviewQuality && (
            <>
              <div className="w-px h-3.5 bg-[#23314C] mx-0.5" />
              <select
                data-testid="preview-quality-select"
                aria-label="Preview quality"
                title="Live stage preview resolution (does not limit export resolution)"
                value={previewQuality}
                onChange={(e) => onChangePreviewQuality(e.target.value as PreviewQuality)}
                className="h-7 px-1.5 rounded-lg bg-[#121A2B] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] focus:outline-none focus:border-[#23E2B8] cursor-pointer"
              >
                <option value="draft">Draft</option>
                <option value="balanced">Balanced</option>
                <option value="high">High</option>
                <option value="ultra">Ultra</option>
              </select>
            </>
          )}
        </div>

        {/* Right-aligned toolbar actions: Fullscreen + Minimize */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            data-testid="preview-toolbar-fullscreen"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen preview' : 'Fullscreen preview'}
            title={isFullscreen ? 'Exit fullscreen preview' : 'Fullscreen preview'}
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            data-testid="preview-toolbar-minimize"
            onClick={handleToggleToolbarMinimized}
            aria-label="Minimize preview toolbar"
            aria-expanded={!toolbarMinimized}
            title="Minimize preview toolbar"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Fitted aspect-ratio canvas area */}
      <div
        ref={stageWrapperRef}
        className={`flex-1 min-h-0 flex items-center justify-center relative overflow-hidden ${
          isFullscreen && !document.fullscreenElement ? 'fixed inset-0 z-50 bg-[#090D16]' : ''
        }`}
      >
        {toolbarMinimized && !isFullscreen && (
          <button
            type="button"
            data-testid="preview-toolbar-expand"
            onClick={handleToggleToolbarMinimized}
            aria-label="Expand preview toolbar"
            aria-expanded={false}
            title="Expand preview toolbar"
            className="absolute top-2 right-2 z-30 h-7 px-2 rounded-lg bg-[#0E1422]/90 hover:bg-[#182338] border border-[#23314C] text-[#93A3BD] hover:text-[#23E2B8] inline-flex items-center gap-1 text-[10px] font-medium shadow-lg transition-colors"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            <span>Toolbar</span>
          </button>
        )}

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
          onDragOver={(e) => {
            if (!onDropStageAsset) return;
            const hasAsset = e.dataTransfer?.types?.includes(ASSET_DND_MIME);
            const hasFiles = e.dataTransfer?.types?.includes('Files');
            if (!hasAsset && !hasFiles) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!stageDropActive) setStageDropActive(true);
          }}
          onDragLeave={() => {
            if (stageDropActive) setStageDropActive(false);
          }}
          onDrop={(e) => {
            setStageDropActive(false);
            if (!onDropStageAsset) return;
            const rawAsset = e.dataTransfer?.getData(ASSET_DND_MIME);
            const files = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
            if (!rawAsset && files.length === 0) return;
            e.preventDefault();
            e.stopPropagation();
            let payload: DragAssetPayload | null = null;
            if (rawAsset) {
              try {
                payload = JSON.parse(rawAsset) as DragAssetPayload;
              } catch {
                payload = null;
              }
            }
            const worldPt = engineRef.current?.projectClientToZPlane(e.clientX, e.clientY, 0);
            const wx = worldPt ? Number(worldPt.x.toFixed(2)) : 0;
            const wy = worldPt ? Number(worldPt.y.toFixed(2)) : 0;
            onDropStageAsset(payload, files, wx, wy);
          }}
          onContextMenu={(e) => {
            if (penMode !== 'none') return;
            e.preventDefault();
            clearTouchLongPress();
            dragStateRef.current = null;
            const hitLayerId =
              engineRef.current?.pickLayer(e.clientX, e.clientY, projectRef.current) ?? null;
            if (hitLayerId) onSelectLayerRef.current(hitLayerId);
            setStageContextMenu({ x: e.clientX, y: e.clientY, hitLayerId });
          }}
          className={`relative overflow-visible touch-none select-none ${
            stageDropActive ? 'ring-2 ring-[#23E2B8] rounded-lg' : ''
          } ${
            penMode === 'draw'
              ? 'cursor-crosshair'
              : penMode === 'edit'
                ? 'cursor-default'
                : stageTool === 'hand' || isSpaceHeld
                  ? 'cursor-grab active:cursor-grabbing'
                  : moveOnScreen
                    ? 'cursor-default'
                    : 'cursor-pointer'
          }`}
        >
          <div className="relative w-full h-full rounded-lg overflow-hidden border border-[#23314C] shadow-2xl shadow-black/60">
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

            {penMode === 'none' &&
              !webglError &&
              selectedLayerObj &&
              selectedLayerObj.motionPath &&
              (selectedLayerObj.motionPath.enabled || editingMotionPath) &&
              selectedLayerObj.motionPath.path.points.length >= 2 && (
                <MotionPathOverlay
                  engine={engineInstance}
                  layer={selectedLayerObj}
                  motionPath={selectedLayerObj.motionPath}
                  currentTime={currentTime}
                  stageWidth={stageSize.width}
                  stageHeight={stageSize.height}
                  interactive={Boolean(editingMotionPath && onUpdateLayerMotionPath)}
                  onUpdateMotionPath={(patch, commit) =>
                    onUpdateLayerMotionPath?.(selectedLayerObj.id, patch, commit)
                  }
                  onExitEdit={() => onExitMotionPathEdit?.()}
                />
              )}

            {penMode === 'none' &&
              !webglError &&
              editingStickmanJoints &&
              selectedLayerObj &&
              selectedLayerObj.type === 'stickman' &&
              onUpdateStickmanPose && (
                <StickmanJointOverlay
                  layer={selectedLayerObj}
                  currentTime={currentTime}
                  width={stageSize.width}
                  height={stageSize.height}
                  projectWorldPoint={(wx, wy, wz) =>
                    engineInstance
                      ? engineInstance.projectWorldToViewport(wx, wy, wz, stageSize.width, stageSize.height)
                      : null
                  }
                  onUpdatePose={onUpdateStickmanPose}
                  onExit={() => onExitStickmanJointEdit?.()}
                />
              )}

            {/* Broadcast Safe Area Guides */}
            {showSafeAreas && (
              <div
                data-testid="stage-safe-areas"
                className="pointer-events-none absolute inset-0 z-10"
              >
                {/* 90% Action Safe */}
                <div className="absolute inset-[5%] border border-dashed border-[#F59E22]/70 rounded-sm pointer-events-none">
                  <span className="absolute top-1 left-1.5 text-[9px] font-mono font-medium text-[#F59E22] bg-[#0E1422]/85 px-1 py-0.5 rounded shadow">
                    90% Action Safe
                  </span>
                </div>
                {/* 80% Title Safe */}
                <div className="absolute inset-[10%] border border-dashed border-[#38BDF8]/70 rounded-sm pointer-events-none">
                  <span className="absolute top-1 left-1.5 text-[9px] font-mono font-medium text-[#38BDF8] bg-[#0E1422]/85 px-1 py-0.5 rounded shadow">
                    80% Title Safe
                  </span>
                </div>
                {/* Center Crosshairs */}
                <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/15 -translate-x-1/2 pointer-events-none" />
                <div className="absolute top-1/2 left-0 right-0 h-px bg-white/15 -translate-y-1/2 pointer-events-none" />
              </div>
            )}

            {/* Live Synchronized Captions / Subtitles Overlay */}
            {project.captions?.enabled && activeCaption && (
              <div
                data-testid="stage-caption-overlay"
                className="pointer-events-none absolute left-0 right-0 flex justify-center px-4 z-20"
                style={{
                  bottom: `${project.captions.positionY ?? 14}%`,
                }}
              >
                <div
                  className="text-center font-bold tracking-wide transition-all max-w-[90%]"
                  style={{
                    fontSize: `${Math.max(14, Math.round((project.captions.fontSize ?? 28) * (stageSize.height / 540)))}px`,
                    color: project.captions.color || '#FFFFFF',
                    backgroundColor: project.captions.backgroundColor || 'rgba(9, 13, 22, 0.85)',
                    padding: `${project.captions.backgroundPadding ?? 12}px 18px`,
                    borderRadius: `${project.captions.borderRadius ?? 10}px`,
                    textShadow:
                      project.captions.stylePreset === 'clean'
                        ? '0 2px 4px rgba(0,0,0,0.8), 0 0 10px rgba(0,0,0,0.5)'
                        : project.captions.stylePreset === 'neon'
                        ? '0 0 12px rgba(35, 226, 184, 0.7)'
                        : undefined,
                    WebkitTextStroke:
                      project.captions.stylePreset === 'outline' ? '1.5px black' : undefined,
                  }}
                >
                  {project.captions.highlightActiveWord
                    ? activeCaption.text
                        .trim()
                        .split(/\s+/)
                        .filter(Boolean)
                        .map((w, idx) => {
                          const isWordActive = idx === getActiveWordIndex(activeCaption, currentTime);
                          return (
                            <span
                              key={idx}
                              className={`inline-block mr-1.5 transition-colors ${
                                isWordActive ? 'text-[#FDE047] scale-105 font-extrabold' : ''
                              }`}
                            >
                              {w}
                            </span>
                          );
                        })
                    : activeCaption.text}
                </div>
              </div>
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

          {penMode === 'none' &&
            !editingMotionPath &&
            !editingStickmanJoints &&
            stageTool === 'select' &&
            !isSpaceHeld &&
            !webglError &&
            selectedLayerObj && (
            <ObjectTransformOverlay
              engine={engineInstance}
              layer={selectedLayerObj}
              currentTime={currentTime}
              stageWidth={stageSize.width}
              stageHeight={stageSize.height}
              stageZoom={stageZoom}
              panOffset={panOffset}
              moveEnabled={moveOnScreen}
              onTransform={(id, patch, commit) => {
                if (onTransformLayer) {
                  onTransformLayer(id, patch, commit);
                } else if (typeof patch.x === 'number' && typeof patch.y === 'number') {
                  onDragLayerMoveRef.current(id, patch.x, patch.y, commit);
                }
              }}
              onRequestContextMenu={(cx, cy, layerId) => {
                clearTouchLongPress();
                dragStateRef.current = null;
                setStageContextMenu({ x: cx, y: cy, hitLayerId: layerId });
              }}
              onResolveLayerAbove={(cx, cy, baseLayerId) =>
                engineRef.current?.pickLayerAbove(cx, cy, projectRef.current, baseLayerId) ?? null
              }
              onSelectLayer={(id) => onSelectLayerRef.current(id)}
              subscribeSceneSync={subscribeSceneSync}
              onEditText={onEditSelectedText}
            />
          )}
        </div>

        {/* Stage Object & Canvas Context Menu */}
        {stageContextMenu && (
          <StageContextMenu
            x={stageContextMenu.x}
            y={stageContextMenu.y}
            hitLayer={
              stageContextMenu.hitLayerId
                ? (project.layers.find((l) => l.id === stageContextMenu.hitLayerId) ?? null)
                : null
            }
            canPaste={canPaste}
            showGrid={showGrid}
            onEditText={onEditSelectedText}
            onCrop={onOpenCrop}
            onDuplicate={onDuplicateLayer}
            onCopy={onCopyLayer}
            onPaste={onPasteLayer}
            onDelete={onDeleteLayer}
            onResetCamera={() => {
              resetViewportTransform();
              onResetCamera();
            }}
            onResetZoom={resetViewportTransform}
            onToggleGrid={() => setShowGrid((v) => !v)}
            onClose={() => setStageContextMenu(null)}
          />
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
