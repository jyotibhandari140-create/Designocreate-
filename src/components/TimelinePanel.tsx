import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Camera,
  Clapperboard,
  Diamond,
  Eye,
  EyeOff,
  Film,
  Layers,
  Lock,
  Magnet,
  Mic,
  Minus,
  Music,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import { countProjectKeyframes } from '../engine/animation';
import { ensureProjectDirectorData } from '../engine/director';
import { EASING_OPTIONS, type BezierTuple } from '../engine/easing';
import { getRepresentativeTimeForRange, getRepresentativeTimeForScene } from '../engine/thumbnails';
import { getCachedRangeThumbnail } from '../renderer/thumbnailGenerator';
import {
  MAX_TIMELINE_ZOOM,
  MIN_TIMELINE_ZOOM,
  clientXToTimelineTime,
  computeClipDragPatch,
  computeFitPxPerSec,
  computeKeyframeDragTime,
  computeScrubAutoScrollDelta,
  computeTimelinePinchZoom,
  formatDurationCompact,
  formatRulerTick,
  formatTimecode,
  getAdaptiveTickStep,
  getMaxVideoTrimDuration,
  partsToSeconds,
  secondsToParts,
  snapTimeToFrame,
  type ClipDragPatch,
} from '../engine/timelineMath';
import { computeTwoFingerMidpointAndDistance, exceedsTouchThreshold } from '../engine/touchGestures';
import {
  ensureProjectTracks,
  isLayerEffectiveLocked,
  isTrackCompatibleWithLayer,
} from '../engine/tracks';
import {
  TRANSITION_DND_MIME,
  getActiveTransitionDragPayload,
  getTransitionPresetMeta,
  type TransitionDropPayload,
} from '../engine/transitions';
import type {
  CameraAnimatableProperty,
  DirectorScene,
  DirectorShot,
  EasingType,
  Layer,
  LayerAnimatableProperty,
  Project,
  TimelineTrack,
} from '../engine/types';
import { GraphEditorPanel, type GraphEditorHandle } from './GraphEditorPanel';
import { ASSET_DND_MIME, type DragAssetPayload } from './LeftResourceSidebar';
import type { SelectedKeyframeRef } from './PropertiesPanel';
import {
  TimelineContextMenu,
  type TimelineContextMenuState,
  type TimelineMenuAction,
} from './TimelineContextMenu';
import { TimelineSettingsModal, type TrackDensity } from './TimelineSettingsModal';

export interface TimelinePanelHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitView: () => void;
  fitGraphCurve: () => void;
  applyGraphEasing: (easing: EasingType, bezier?: BezierTuple) => boolean;
  closeContextMenu: () => void;
  openSettings: () => void;
}

interface TimelinePanelProps {
  project: Project;
  currentTime: number;
  selectedLayerId: string | null;
  selectedLayerIds?: readonly string[];
  selectedLayer: Layer | null;
  selectedKeyframe: SelectedKeyframeRef | null;
  canPaste?: boolean;
  canPasteAttributes?: boolean;
  tracks?: TimelineTrack[];
  scenes?: DirectorScene[];
  shots?: DirectorShot[];
  activeSceneId?: string | null;
  activeShotId?: string | null;
  activeSelectionScope?: 'scene' | 'shot';
  onSeek: (time: number) => void;
  onSelectLayer: (layerId: string | null, multi?: boolean) => void;
  onSelectKeyframe: (ref: SelectedKeyframeRef | null) => void;
  onToggleKeyframe: (
    target: 'layer' | 'camera',
    prop: LayerAnimatableProperty | CameraAnimatableProperty,
  ) => void;
  onMoveKeyframe: (ref: SelectedKeyframeRef, newTime: number, commit: boolean) => void;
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
  onDeleteKeyframe: (ref: SelectedKeyframeRef) => void;
  onUpdateKeyframeEasing: (
    ref: SelectedKeyframeRef,
    easing: EasingType,
    bezier?: BezierTuple,
  ) => void;
  onUpdateClipRange: (layerId: string, patch: ClipDragPatch, commit: boolean) => void;
  onReorderLayer?: (layerId: string, targetDisplaySlot: number) => void;
  onMoveClipToTrack?: (
    layerId: string,
    targetTrackId: string,
    nextInPoint?: number,
    commit?: boolean,
  ) => void;
  onAddTrack?: (kind: TimelineTrack['kind']) => void;
  onDeleteTrack?: (trackId: string) => void;
  onRenameTrack?: (trackId: string, name: string) => void;
  onReorderTrack?: (trackId: string, targetIndex: number) => void;
  onToggleTrackFlag?: (trackId: string, flag: 'locked' | 'visible' | 'muted' | 'solo') => void;
  onSelectSceneOrShot?: (
    startTime: number,
    endTime: number,
    sceneId?: string,
    shotId?: string,
    kind?: 'scene' | 'shot',
  ) => void;
  onDropAssetOnTimeline?: (
    payload: DragAssetPayload | null,
    files: File[],
    dropTime: number,
    trackId?: string,
  ) => void;
  onDropTransitionOnClip?: (
    layerId: string,
    payload: TransitionDropPayload,
    zone?: 'in' | 'out' | 'full',
  ) => void;
  onAddKeyframeAtPlayhead: () => void;
  onSplitLayer?: () => void;
  onChangeDuration: (duration: number) => void;
  onChangeFps?: (fps: number) => void;
  onContextAction?: (action: TimelineMenuAction, clickedTime: number, layerId?: string) => void;
  viewMode?: 'timeline' | 'graph';
  onChangeViewMode?: (mode: 'timeline' | 'graph') => void;
  getTooltip?: (label: string, shortcutId: string) => string;
}

interface ActiveClipDrag {
  pointerId: number;
  layerId: string;
  baseLayer: Layer;
  handle: 'left' | 'right' | 'move';
  pointerType: string;
  touchDragActivated: boolean;
  startClientX: number;
  startClientY: number;
  startScrollLeft: number;
  baseDuration: number;
  latestPatch: ClipDragPatch;
  changed: boolean;
}

interface DragTooltipState {
  layerName: string;
  duration: number;
  inPoint: number;
  outPoint: number;
  badge?: string;
  screenX: number;
  screenY: number;
}

interface TrackDropHighlight {
  trackId: string;
  trackName: string;
  compatible: boolean;
  reason?: string;
}

export const TimelinePanel = forwardRef<TimelinePanelHandle, TimelinePanelProps>(
  (
    {
      project,
      currentTime,
      selectedLayerId,
      selectedLayerIds,
      selectedLayer,
      selectedKeyframe,
      canPaste = false,
      canPasteAttributes = false,
      tracks: propTracks,
      scenes: propScenes,
      shots: propShots,
      activeSceneId,
      activeShotId,
      activeSelectionScope,
      onSeek,
      onSelectLayer,
      onSelectKeyframe,
      onToggleKeyframe,
      onMoveKeyframe,
      onUpdateKeyframePoint,
      onUpdateKeyframeBezier,
      onDeleteKeyframe,
      onUpdateKeyframeEasing,
      onUpdateClipRange,
      onReorderLayer,
      onMoveClipToTrack,
      onAddTrack,
      onDeleteTrack,
      onRenameTrack,
      onReorderTrack,
      onToggleTrackFlag,
      onSelectSceneOrShot,
      onDropAssetOnTimeline,
      onDropTransitionOnClip,
      onAddKeyframeAtPlayhead,
      onSplitLayer,
      onChangeDuration,
      onChangeFps,
      onContextAction,
      viewMode: controlledViewMode,
      onChangeViewMode,
      getTooltip,
    },
    ref,
  ) => {
    const fps = project.fps || 30;
    const [internalViewMode, setInternalViewMode] = useState<'timeline' | 'graph'>('timeline');
    const viewMode = controlledViewMode ?? internalViewMode;
    const setViewMode = (mode: 'timeline' | 'graph') => {
      setInternalViewMode(mode);
      onChangeViewMode?.(mode);
    };

    const [pxPerSec, setPxPerSec] = useState(96);
    const [snapEnabled, setSnapEnabled] = useState(true);
    const [trackDensity, setTrackDensity] = useState<TrackDensity>('standard');
    const [dragTooltip, setDragTooltip] = useState<DragTooltipState | null>(null);
    const [contextMenu, setContextMenu] = useState<TimelineContextMenuState | null>(null);
    const [settingsModalOpen, setSettingsModalOpen] = useState(false);
    const [isMiddlePanning, setIsMiddlePanning] = useState(false);
    const [isTouchDragging, setIsTouchDragging] = useState(false);
    const [trackDropHighlight, setTrackDropHighlight] = useState<TrackDropHighlight | null>(null);
    const [assetDropPreview, setAssetDropPreview] = useState<{ trackId: string; time: number } | null>(null);
    const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
    const [editingTrackName, setEditingTrackName] = useState('');
    const [transitionDropHighlight, setTransitionDropHighlight] = useState<{
      layerId: string;
      zone: 'in' | 'out' | 'full';
    } | null>(null);
    const [labelColW, setLabelColW] = useState(() =>
      typeof window !== 'undefined' && window.innerWidth < 640 ? 116 : 172,
    );

    useEffect(() => {
      const mq = window.matchMedia('(min-width: 640px)');
      const update = () => setLabelColW(mq.matches ? 172 : 116);
      update();
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }, []);

    const scrollRef = useRef<HTMLDivElement>(null);
    const graphRef = useRef<GraphEditorHandle>(null);
    const scrubStateRef = useRef<{ pointerId: number } | null>(null);
    const clipDragRef = useRef<ActiveClipDrag | null>(null);
    const trackDropRef = useRef<TrackDropHighlight | null>(null);
    const trackRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const windowDragCleanupRef = useRef<(() => void) | null>(null);
    const suppressLabelClickRef = useRef(false);
    const panDragRef = useRef<{
      startX: number;
      startY: number;
      startScrollLeft: number;
      startScrollTop: number;
    } | null>(null);
    const touchHoldTimerRef = useRef<number>(0);
    const touchHoldOriginRef = useRef<{ x: number; y: number } | null>(null);
    const scrollerTouchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const touchPinchRef = useRef<{
      startPxPerSec: number;
      startScrollLeft: number;
      startDistance: number;
      midClientX: number;
    } | null>(null);
    const touchSwipeOriginRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
    const suppressTrackClickRef = useRef(false);
    const suppressClickTimerRef = useRef<number>(0);
    const dragKfRef = useRef<{
      pointerId: number;
      ref: SelectedKeyframeRef;
      startX: number;
      startScrollLeft: number;
      originTime: number;
      latestTime: number;
    } | null>(null);

    const activeSelectedSet = useMemo(() => {
      const ids = selectedLayerIds && selectedLayerIds.length > 0
        ? selectedLayerIds
        : selectedLayerId
          ? [selectedLayerId]
          : [];
      return new Set(ids);
    }, [selectedLayerIds, selectedLayerId]);

    const tip = (label: string, id: string) => (getTooltip ? getTooltip(label, id) : label);

    const totalKeyframes = useMemo(() => countProjectKeyframes(project), [project]);
    const durParts = useMemo(() => secondsToParts(project.duration, fps), [project.duration, fps]);

    // Ensure enough track width beyond composition end so users can drag clips out to extend
    const extraHeadroomSec = Math.max(2, Math.min(30, project.duration * 0.12));
    const trackWidth = Math.max(
      480,
      Math.round((project.duration + extraHeadroomSec) * pxPerSec),
    );

    const ensuredTrackState = useMemo(() => ensureProjectTracks(project), [project]);
    const resolvedTracks = useMemo(() => {
      const src = propTracks && propTracks.length > 0 ? propTracks : ensuredTrackState.tracks;
      return [...src].sort((a, b) => {
        const aIsObj = a.kind === 'object' ? 0 : 1;
        const bIsObj = b.kind === 'object' ? 0 : 1;
        if (aIsObj !== bIsObj) return aIsObj - bIsObj;
        return a.order - b.order;
      });
    }, [propTracks, ensuredTrackState.tracks]);

    const directorData = useMemo(() => ensureProjectDirectorData(project), [project]);
    const resolvedScenes = propScenes ?? directorData.scenes;
    const resolvedShots = propShots ?? directorData.shots;

    const [thumbRefreshTick, setThumbRefreshTick] = useState(0);
    const thumbRefreshTimerRef = useRef<number | null>(null);
    useEffect(() => {
      return () => {
        if (thumbRefreshTimerRef.current !== null) {
          window.clearTimeout(thumbRefreshTimerRef.current);
        }
      };
    }, []);
    const scheduleThumbRefresh = useMemo(
      () => () => {
        if (thumbRefreshTimerRef.current !== null) return;
        thumbRefreshTimerRef.current = window.setTimeout(() => {
          thumbRefreshTimerRef.current = null;
          setThumbRefreshTick((t) => t + 1);
        }, 80);
      },
      [],
    );

    const sceneThumbnails = useMemo(() => {
      void thumbRefreshTick;
      const map = new Map<string, string | null>();
      for (const scene of resolvedScenes) {
        const repTime = getRepresentativeTimeForScene(project, scene, resolvedShots);
        const url = getCachedRangeThumbnail(
          `scene:${scene.id}`,
          project,
          scene.startTime,
          scene.duration,
          repTime,
          scheduleThumbRefresh,
        );
        map.set(scene.id, url);
      }
      return map;
    }, [project, resolvedScenes, resolvedShots, thumbRefreshTick, scheduleThumbRefresh]);

    const shotThumbnails = useMemo(() => {
      void thumbRefreshTick;
      const map = new Map<string, string | null>();
      for (const shot of resolvedShots) {
        const repTime = getRepresentativeTimeForRange(project, shot.startTime, shot.duration);
        const url = getCachedRangeThumbnail(
          `shot:${shot.id}`,
          project,
          shot.startTime,
          shot.duration,
          repTime,
          scheduleThumbRefresh,
        );
        map.set(shot.id, url ?? shot.thumbnail ?? null);
      }
      return map;
    }, [project, resolvedShots, thumbRefreshTick, scheduleThumbRefresh]);

    const layersByTrackId = useMemo(() => {
      const map = new Map<string, Layer[]>();
      resolvedTracks.forEach((t) => map.set(t.id, []));
      ensuredTrackState.layers.forEach((layer) => {
        const tid = layer.trackId ?? resolvedTracks[0]?.id ?? '';
        const list = map.get(tid);
        if (list) list.push(layer);
        else {
          const fallbackTrack = resolvedTracks.find((t) => isTrackCompatibleWithLayer(t, layer));
          if (fallbackTrack) {
            map.get(fallbackTrack.id)?.push(layer);
          }
        }
      });
      return map;
    }, [resolvedTracks, ensuredTrackState.layers]);

    const objectTrackCount = resolvedTracks.filter((t) => t.kind === 'object').length;
    const audioTrackCount = resolvedTracks.filter((t) => t.kind !== 'object').length;

    const tickSpec = useMemo(
      () => getAdaptiveTickStep(pxPerSec, project.duration, 88),
      [pxPerSec, project.duration],
    );

    const rulerTicks = useMemo(() => {
      const major: number[] = [];
      const minor: number[] = [];
      const maxTime = project.duration + extraHeadroomSec;
      const majorStep = tickSpec.major;
      const minorStep = tickSpec.minor;

      const majorCount = Math.min(240, Math.floor(maxTime / majorStep) + 1);
      for (let i = 0; i <= majorCount; i++) {
        major.push(Number((i * majorStep).toFixed(3)));
      }
      if (minorStep < majorStep && majorCount <= 90) {
        const ratio = Math.round(majorStep / minorStep);
        for (let i = 0; i < majorCount; i++) {
          for (let j = 1; j < ratio; j++) {
            const t = Number((i * majorStep + j * minorStep).toFixed(3));
            if (t <= maxTime) minor.push(t);
          }
        }
      }
      return { major, minor };
    }, [project.duration, extraHeadroomSec, tickSpec]);

    const latestDragStateRef = useRef({
      pxPerSec,
      duration: project.duration,
      fps,
      snapEnabled,
      labelColW,
      currentTime,
      onSeek,
      onUpdateClipRange,
      onMoveKeyframe,
    });
    latestDragStateRef.current = {
      pxPerSec,
      duration: project.duration,
      fps,
      snapEnabled,
      labelColW,
      currentTime,
      onSeek,
      onUpdateClipRange,
      onMoveKeyframe,
    };

    useEffect(() => {
      return () => {
        window.clearTimeout(touchHoldTimerRef.current);
        window.clearTimeout(suppressClickTimerRef.current);
        windowDragCleanupRef.current?.();
      };
    }, []);

    const cancelTouchHold = () => {
      window.clearTimeout(touchHoldTimerRef.current);
      touchHoldTimerRef.current = 0;
      touchHoldOriginRef.current = null;
    };

    const registerWindowPointerListeners = (
      pointerId: number,
      onMove: (ev: PointerEvent) => void,
      onEnd: (ev: PointerEvent) => void,
      captureEl?: HTMLElement | null,
    ) => {
      windowDragCleanupRef.current?.();

      const handleMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        if (ev.pointerType === 'touch' && ev.cancelable) {
          ev.preventDefault();
        }
        onMove(ev);
      };

      const finish = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        cleanup();
        onEnd(ev);
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        if (captureEl) {
          try {
            if (captureEl.hasPointerCapture(pointerId)) {
              captureEl.releasePointerCapture(pointerId);
            }
          } catch {
            // ignore if capture already released
          }
        }
        if (windowDragCleanupRef.current === cleanup) {
          windowDragCleanupRef.current = null;
        }
      };

      window.addEventListener('pointermove', handleMove, { passive: false });
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      windowDragCleanupRef.current = cleanup;
    };

    const clientXToTime = (clientX: number, trackEl: HTMLElement): number => {
      const rect = trackEl.getBoundingClientRect();
      const x = clientX - rect.left;
      const raw = Math.max(0, Math.min(project.duration, x / Math.max(0.5, pxPerSec)));
      return snapTimeToFrame(raw, fps, snapEnabled);
    };

    const scrollerClientXToTimelineTime = (clientX: number): number => {
      const scroller = scrollRef.current;
      const state = latestDragStateRef.current;
      if (!scroller) return snapTimeToFrame(state.currentTime, state.fps, state.snapEnabled);
      const rect = scroller.getBoundingClientRect();
      return clientXToTimelineTime({
        clientX,
        scrollerLeft: rect.left,
        scrollLeft: scroller.scrollLeft,
        labelColWidth: state.labelColW,
        pxPerSec: state.pxPerSec,
        duration: state.duration,
        fps: state.fps,
        snap: state.snapEnabled,
      });
    };

    const applyEdgeAutoScroll = (clientX: number) => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const rect = scroller.getBoundingClientRect();
      const delta = computeScrubAutoScrollDelta({
        clientX,
        scrollerLeft: rect.left,
        scrollerRight: rect.right,
        labelColWidth: latestDragStateRef.current.labelColW,
        scrollLeft: scroller.scrollLeft,
      });
      if (delta !== 0) {
        scroller.scrollLeft = Math.max(0, scroller.scrollLeft + delta);
      }
    };

    const applyVerticalEdgeAutoScroll = (clientY: number) => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const rect = scroller.getBoundingClientRect();
      if (clientY < rect.top + 38) {
        scroller.scrollTop = Math.max(0, scroller.scrollTop - 10);
      } else if (clientY > rect.bottom - 24) {
        scroller.scrollTop += 10;
      }
    };

    const resolveDropPayload = (e: React.DragEvent): TransitionDropPayload | null => {
      const raw = e.dataTransfer?.getData(TRANSITION_DND_MIME);
      if (raw) {
        try {
          return JSON.parse(raw) as TransitionDropPayload;
        } catch {
          // fallback
        }
      }
      return getActiveTransitionDragPayload();
    };

    const resolveDropZone = (
      e: React.DragEvent<HTMLElement>,
      payload: TransitionDropPayload | null,
    ): 'in' | 'out' | 'full' => {
      if (payload?.mode === 'combined' || payload?.mode === 'between') return 'full';
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (payload?.mode === 'in' && payload.type !== 'none') return relX <= rect.width * 0.55 ? 'in' : 'out';
      if (payload?.mode === 'out' && payload.type !== 'none') return relX >= rect.width * 0.45 ? 'out' : 'in';
      return relX <= rect.width * 0.5 ? 'in' : 'out';
    };

    const handleRulerPointerDown = (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      cancelTouchHold();
      const pointerId = e.pointerId;
      const targetEl = e.currentTarget;
      scrubStateRef.current = { pointerId };
      if (e.pointerType === 'touch') {
        setIsTouchDragging(true);
      }
      try {
        targetEl.setPointerCapture(pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }
      latestDragStateRef.current.onSeek(scrollerClientXToTimelineTime(e.clientX));

      registerWindowPointerListeners(
        pointerId,
        (ev) => {
          if (!scrubStateRef.current || scrubStateRef.current.pointerId !== ev.pointerId) return;
          applyEdgeAutoScroll(ev.clientX);
          latestDragStateRef.current.onSeek(scrollerClientXToTimelineTime(ev.clientX));
        },
        () => {
          scrubStateRef.current = null;
          setIsTouchDragging(false);
        },
        targetEl,
      );
    };

    const handleFit = () => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      const available = Math.max(180, scroller.clientWidth - labelColW - 24);
      setPxPerSec(computeFitPxPerSec(available, project.duration));
      scroller.scrollLeft = 0;
    };

    const handleZoomIn = () =>
      setPxPerSec((v) => Math.min(MAX_TIMELINE_ZOOM, Math.max(v + 1, Math.round(v * 1.38))));

    const handleZoomOut = () =>
      setPxPerSec((v) => Math.max(MIN_TIMELINE_ZOOM, Math.floor(v / 1.38)));

    useImperativeHandle(
      ref,
      () => ({
        zoomIn: handleZoomIn,
        zoomOut: handleZoomOut,
        fitView: handleFit,
        fitGraphCurve: () => graphRef.current?.fitCurve(),
        applyGraphEasing: (easing, bezier) =>
          graphRef.current?.applyPresetEasing(easing, bezier) ?? false,
        closeContextMenu: () => setContextMenu(null),
        openSettings: () => setSettingsModalOpen(true),
      }),
      [project.duration, labelColW],
    );

    const handleDurationPartChange = (
      part: 'minutes' | 'seconds' | 'frames',
      rawValue: string,
    ) => {
      const parsed = Math.max(0, Math.floor(Number(rawValue) || 0));
      const next = {
        minutes: part === 'minutes' ? Math.min(1440, parsed) : durParts.minutes,
        seconds: part === 'seconds' ? Math.min(59, parsed) : durParts.seconds,
        frames: part === 'frames' ? Math.min(fps - 1, parsed) : durParts.frames,
      };
      onChangeDuration(partsToSeconds(next, fps));
    };

    const handleWheelScroll = (e: React.WheelEvent<HTMLDivElement>) => {
      const scroller = scrollRef.current;
      if (!scroller) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) handleZoomIn();
        else handleZoomOut();
        return;
      }
      if (e.shiftKey && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
        e.preventDefault();
        scroller.scrollLeft += e.deltaY;
      }
    };

    // Context menu helpers
    const openClipMenu = (clientX: number, clientY: number, layer: Layer) => {
      const alreadyInSelection = activeSelectedSet.has(layer.id);
      if (!alreadyInSelection) {
        onSelectLayer(layer.id, false);
      }
      const effectiveCount = alreadyInSelection ? Math.max(1, activeSelectedSet.size) : 1;
      const clickedTime = scrollerClientXToTimelineTime(clientX);
      setContextMenu({
        kind: 'clip',
        x: clientX,
        y: clientY,
        layerId: layer.id,
        layerName: layer.name,
        selectedCount: effectiveCount,
        clickedTime,
      });
    };

    const openEmptyMenu = (clientX: number, clientY: number) => {
      const clickedTime = scrollerClientXToTimelineTime(clientX);
      setContextMenu({
        kind: 'empty',
        x: clientX,
        y: clientY,
        clickedTime,
      });
    };

    // Scroller middle-mouse panning, two-finger touch pinch zoom, & touch long-press on empty timeline
    const handleScrollerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      const scroller = scrollRef.current;
      if (!scroller) return;

      if (e.button === 1) {
        e.preventDefault();
        cancelTouchHold();
        panDragRef.current = {
          startX: e.clientX,
          startY: e.clientY,
          startScrollLeft: scroller.scrollLeft,
          startScrollTop: scroller.scrollTop,
        };
        setIsMiddlePanning(true);
        try {
          scroller.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture not supported
        }
        return;
      }

      if (e.pointerType === 'touch') {
        scrollerTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        touchSwipeOriginRef.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };

        if (scrollerTouchPointersRef.current.size >= 2) {
          cancelTouchHold();
          clipDragRef.current = null;
          windowDragCleanupRef.current?.();
          setDragTooltip(null);
          const pts = Array.from(scrollerTouchPointersRef.current.values());
          const { midX, distance } = computeTwoFingerMidpointAndDistance(pts[0], pts[1]);
          touchPinchRef.current = {
            startPxPerSec: latestDragStateRef.current.pxPerSec,
            startScrollLeft: scroller.scrollLeft,
            startDistance: distance,
            midClientX: midX,
          };
          setIsTouchDragging(true);
          return;
        }

        const target = e.target as HTMLElement;
        if (
          target.closest('[data-clip-bar="true"]') ||
          target.closest('[data-timeline-ruler="true"]') ||
          target.closest('[data-playhead-handle="true"]') ||
          target.closest('button')
        ) {
          return;
        }
        touchHoldOriginRef.current = { x: e.clientX, y: e.clientY };
        window.clearTimeout(touchHoldTimerRef.current);
        touchHoldTimerRef.current = window.setTimeout(() => {
          openEmptyMenu(e.clientX, e.clientY);
          cancelTouchHold();
        }, 480);
      }
    };

    const handleScrollerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
      const pan = panDragRef.current;
      const scroller = scrollRef.current;
      if (pan && scroller) {
        e.preventDefault();
        scroller.scrollLeft = Math.max(0, pan.startScrollLeft - (e.clientX - pan.startX));
        scroller.scrollTop = Math.max(0, pan.startScrollTop - (e.clientY - pan.startY));
        return;
      }

      if (e.pointerType === 'touch' && scroller) {
        if (scrollerTouchPointersRef.current.has(e.pointerId)) {
          scrollerTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (
          touchSwipeOriginRef.current &&
          touchSwipeOriginRef.current.pointerId === e.pointerId &&
          exceedsTouchThreshold(
            touchSwipeOriginRef.current.x,
            touchSwipeOriginRef.current.y,
            e.clientX,
            e.clientY,
            8,
          )
        ) {
          suppressTrackClickRef.current = true;
          window.clearTimeout(suppressClickTimerRef.current);
          suppressClickTimerRef.current = window.setTimeout(() => {
            suppressTrackClickRef.current = false;
          }, 220);
        }

        if (scrollerTouchPointersRef.current.size >= 2 && touchPinchRef.current) {
          if (e.cancelable) e.preventDefault();
          const pts = Array.from(scrollerTouchPointersRef.current.values());
          const { distance } = computeTwoFingerMidpointAndDistance(pts[0], pts[1]);
          const rect = scroller.getBoundingClientRect();
          const next = computeTimelinePinchZoom({
            startPxPerSec: touchPinchRef.current.startPxPerSec,
            startScrollLeft: touchPinchRef.current.startScrollLeft,
            startDistance: touchPinchRef.current.startDistance,
            currentDistance: distance,
            midClientX: touchPinchRef.current.midClientX,
            scrollerLeft: rect.left,
            labelColWidth: latestDragStateRef.current.labelColW,
          });
          setPxPerSec(next.pxPerSec);
          scroller.scrollLeft = next.scrollLeft;
          return;
        }
      }

      if (touchHoldOriginRef.current) {
        const dist = Math.hypot(
          e.clientX - touchHoldOriginRef.current.x,
          e.clientY - touchHoldOriginRef.current.y,
        );
        if (dist > 8) cancelTouchHold();
      }
    };

    const handleScrollerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      cancelTouchHold();
      if (e.pointerType === 'touch') {
        scrollerTouchPointersRef.current.delete(e.pointerId);
        if (scrollerTouchPointersRef.current.size < 2) {
          touchPinchRef.current = null;
          if (!clipDragRef.current && !scrubStateRef.current && !dragKfRef.current) {
            setIsTouchDragging(false);
          }
        }
        if (scrollerTouchPointersRef.current.size === 0) {
          touchSwipeOriginRef.current = null;
        }
      }
      if (panDragRef.current) {
        panDragRef.current = null;
        setIsMiddlePanning(false);
        const scroller = scrollRef.current;
        if (scroller && scroller.hasPointerCapture(e.pointerId)) {
          scroller.releasePointerCapture(e.pointerId);
        }
      }
    };

    const findTrackDropTargetAtY = (
      clientY: number,
      baseLayer: Layer,
      sourceTrackId: string | undefined,
    ): TrackDropHighlight | null => {
      for (const trk of resolvedTracks) {
        const el = trackRowRefs.current[trk.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          if (trk.id === sourceTrackId) return null;
          if (trk.locked) {
            return {
              trackId: trk.id,
              trackName: trk.name,
              compatible: false,
              reason: 'Locked',
            };
          }
          if (!isTrackCompatibleWithLayer(trk, baseLayer)) {
            return {
              trackId: trk.id,
              trackName: trk.name,
              compatible: false,
              reason: baseLayer.type === 'audio' ? 'Audio clips stay on audio tracks' : 'Object clips require Object tracks',
            };
          }
          return {
            trackId: trk.id,
            trackName: trk.name,
            compatible: true,
          };
        }
      }
      return null;
    };

    // Clip resize / move pointer handlers (supports horizontal timeline move + vertical track-to-track transfer)
    const beginClipDrag = (
      e: React.PointerEvent<HTMLElement>,
      layer: Layer,
      handle: 'left' | 'right' | 'move',
      layerTrackId?: string,
    ) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.pointerType === 'touch' && scrollerTouchPointersRef.current.size >= 2) return;

      e.stopPropagation();

      if (e.pointerType === 'touch') {
        scrollerTouchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (e.pointerType === 'touch' && handle === 'move') {
        touchHoldOriginRef.current = { x: e.clientX, y: e.clientY };
        window.clearTimeout(touchHoldTimerRef.current);
        touchHoldTimerRef.current = window.setTimeout(() => {
          clipDragRef.current = null;
          trackDropRef.current = null;
          setTrackDropHighlight(null);
          windowDragCleanupRef.current?.();
          setIsTouchDragging(false);
          setDragTooltip(null);
          openClipMenu(e.clientX, e.clientY, layer);
          cancelTouchHold();
        }, 480);
      } else {
        cancelTouchHold();
      }

      const multi = e.shiftKey || e.metaKey || e.ctrlKey;
      if (multi && handle === 'move') {
        onSelectLayer(layer.id, true);
        return;
      }
      if (!activeSelectedSet.has(layer.id) || activeSelectedSet.size <= 1) {
        onSelectLayer(layer.id, false);
      }

      if (isLayerEffectiveLocked(layer, resolvedTracks)) return;
      const scroller = scrollRef.current;
      const startScrollLeft = scroller?.scrollLeft ?? 0;
      const pointerId = e.pointerId;
      const captureEl = e.currentTarget;
      const originTrackId = layerTrackId ?? layer.trackId;

      const initialPatch: ClipDragPatch = {
        inPoint: layer.inPoint,
        outPoint: layer.outPoint,
      };

      const startActivated = e.pointerType !== 'touch' || handle !== 'move';
      if (e.pointerType === 'touch') {
        setIsTouchDragging(true);
      }

      trackDropRef.current = null;
      setTrackDropHighlight(null);

      clipDragRef.current = {
        pointerId,
        layerId: layer.id,
        baseLayer: structuredClone(layer),
        handle,
        pointerType: e.pointerType,
        touchDragActivated: startActivated,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startScrollLeft,
        baseDuration: project.duration,
        latestPatch: initialPatch,
        changed: false,
      };

      try {
        captureEl.setPointerCapture(pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }

      if (startActivated) {
        const dur = layer.outPoint - layer.inPoint;
        setDragTooltip({
          layerName: layer.name,
          duration: dur,
          inPoint: layer.inPoint,
          outPoint: layer.outPoint,
          badge: layer.type === 'video' ? layer.content.endBehavior.toUpperCase() : undefined,
          screenX: e.clientX,
          screenY: e.clientY,
        });
      }

      registerWindowPointerListeners(
        pointerId,
        (ev) => {
          if (touchHoldOriginRef.current) {
            const dist = Math.hypot(
              ev.clientX - touchHoldOriginRef.current.x,
              ev.clientY - touchHoldOriginRef.current.y,
            );
            if (dist > 6) cancelTouchHold();
          }

          const drag = clipDragRef.current;
          if (!drag || drag.pointerId !== ev.pointerId) return;
          if (!drag.touchDragActivated) {
            if (
              !exceedsTouchThreshold(
                drag.startClientX,
                drag.startClientY,
                ev.clientX,
                ev.clientY,
                6,
              )
            ) {
              return;
            }
            drag.touchDragActivated = true;
            cancelTouchHold();
          }

          applyEdgeAutoScroll(ev.clientX);
          if (drag.handle === 'move') {
            applyVerticalEdgeAutoScroll(ev.clientY);
          }

          const liveScroller = scrollRef.current;
          const scrollDelta = (liveScroller?.scrollLeft ?? 0) - drag.startScrollLeft;
          const dx = ev.clientX - drag.startClientX + scrollDelta;
          const state = latestDragStateRef.current;
          const deltaSeconds = dx / Math.max(0.5, state.pxPerSec);

          // Hold Alt to temporarily disable snapping while dragging
          const effectiveSnap = state.snapEnabled && !ev.altKey;
          const clipLen = Math.max(0.1, drag.baseLayer.outPoint - drag.baseLayer.inPoint);

          const otherLayerPoints: number[] = [];
          project.layers.forEach((l) => {
            if (l.id !== drag.layerId) {
              otherLayerPoints.push(l.inPoint, l.outPoint);
              if (drag.handle === 'move') {
                // Allow right edge of dragged clip to snap cleanly to left/right edge of neighbor clips
                if (l.inPoint - clipLen >= 0) otherLayerPoints.push(l.inPoint - clipLen);
                if (l.outPoint - clipLen >= 0) otherLayerPoints.push(l.outPoint - clipLen);
              }
            }
          });
          const snapTargets = [0, state.currentTime, drag.baseDuration, ...otherLayerPoints];
          const snapThresholdSec = effectiveSnap
            ? Math.min(0.28, 10 / Math.max(1, state.pxPerSec))
            : 0;

          const patch = computeClipDragPatch(drag.baseLayer, drag.handle, deltaSeconds, {
            fps: state.fps,
            snap: effectiveSnap,
            compositionDuration: drag.baseDuration,
            snapTargets,
            snapThresholdSec,
          });

          drag.latestPatch = patch;
          drag.changed =
            Math.abs(patch.inPoint - drag.baseLayer.inPoint) > 0.001 ||
            Math.abs(patch.outPoint - drag.baseLayer.outPoint) > 0.001;

          // Detect vertical track drop target when moving a clip
          let activeTrackDrop: TrackDropHighlight | null = null;
          if (drag.handle === 'move' && onMoveClipToTrack && resolvedTracks.length > 1) {
            const verticalDist = Math.abs(ev.clientY - drag.startClientY);
            if (verticalDist >= 8 || trackDropRef.current !== null) {
              activeTrackDrop = findTrackDropTargetAtY(ev.clientY, drag.baseLayer, originTrackId);
            }
          }
          trackDropRef.current = activeTrackDrop;
          setTrackDropHighlight(activeTrackDrop);

          state.onUpdateClipRange(drag.layerId, patch, false);

          setDragTooltip({
            layerName: drag.baseLayer.name,
            duration: Math.max(0, patch.outPoint - patch.inPoint),
            inPoint: patch.inPoint,
            outPoint: patch.outPoint,
            badge: activeTrackDrop
              ? activeTrackDrop.compatible
                ? `→ ${activeTrackDrop.trackName}`
                : activeTrackDrop.reason ?? 'Blocked'
              : ev.altKey
                ? 'FREE SNAP'
                : drag.baseLayer.type === 'video'
                  ? drag.baseLayer.content.endBehavior.toUpperCase()
                  : undefined,
            screenX: ev.clientX,
            screenY: ev.clientY,
          });
        },
        () => {
          cancelTouchHold();
          const drag = clipDragRef.current;
          const activeDrop = trackDropRef.current;
          trackDropRef.current = null;
          setTrackDropHighlight(null);
          setIsTouchDragging(false);
          clipDragRef.current = null;
          setDragTooltip(null);
          if (!drag) return;

          if (
            activeDrop &&
            activeDrop.compatible &&
            onMoveClipToTrack &&
            activeDrop.trackId !== originTrackId
          ) {
            onMoveClipToTrack(drag.layerId, activeDrop.trackId, drag.latestPatch.inPoint, true);
            return;
          }

          if (drag.changed) {
            latestDragStateRef.current.onUpdateClipRange(drag.layerId, drag.latestPatch, true);
          }
        },
        captureEl,
      );
    };

    const handleKfPointerDown = (
      e: React.PointerEvent<HTMLButtonElement>,
      kfRef: SelectedKeyframeRef,
      time: number,
    ) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      cancelTouchHold();
      onSelectKeyframe(kfRef);
      if (kfRef.layerId) onSelectLayer(kfRef.layerId, false);
      onSeek(time);

      const pointerId = e.pointerId;
      const captureEl = e.currentTarget;
      const startScrollLeft = scrollRef.current?.scrollLeft ?? 0;
      if (e.pointerType === 'touch') {
        setIsTouchDragging(true);
      }

      dragKfRef.current = {
        pointerId,
        ref: kfRef,
        startX: e.clientX,
        startScrollLeft,
        originTime: time,
        latestTime: time,
      };
      try {
        captureEl.setPointerCapture(pointerId);
      } catch {
        // ignore if pointer capture is unavailable
      }

      registerWindowPointerListeners(
        pointerId,
        (ev) => {
          const drag = dragKfRef.current;
          if (!drag || drag.pointerId !== ev.pointerId) return;
          applyEdgeAutoScroll(ev.clientX);
          const state = latestDragStateRef.current;
          const currentScrollLeft = scrollRef.current?.scrollLeft ?? 0;
          const newTime = computeKeyframeDragTime({
            startClientX: drag.startX,
            currentClientX: ev.clientX,
            startScrollLeft: drag.startScrollLeft,
            currentScrollLeft,
            originTime: drag.originTime,
            pxPerSec: state.pxPerSec,
            duration: state.duration,
            fps: state.fps,
            snap: state.snapEnabled,
          });
          drag.latestTime = newTime;
          state.onMoveKeyframe(drag.ref, newTime, false);
        },
        () => {
          const drag = dragKfRef.current;
          setIsTouchDragging(false);
          if (!drag) return;
          if (Math.abs(drag.latestTime - drag.originTime) > 0.005) {
            latestDragStateRef.current.onMoveKeyframe(drag.ref, drag.latestTime, true);
          }
          dragKfRef.current = null;
        },
        captureEl,
      );
    };

    const handleContextMenuSelection = (
      action: TimelineMenuAction,
      clickedTime: number,
      layerId?: string,
    ) => {
      if (action === 'timelineSettings') {
        setSettingsModalOpen(true);
        return;
      }
      onContextAction?.(action, clickedTime, layerId);
    };

    // Resolve easing of currently selected keyframe
    let activeEasing: EasingType | null = null;
    if (selectedKeyframe) {
      if (selectedKeyframe.target === 'camera') {
        activeEasing =
          project.camera.keyframes[selectedKeyframe.property as CameraAnimatableProperty]?.find(
            (k) => k.id === selectedKeyframe.keyframeId,
          )?.easing ?? null;
      } else {
        const layer = project.layers.find((l) => l.id === selectedKeyframe.layerId);
        activeEasing =
          layer?.keyframes[selectedKeyframe.property as LayerAnimatableProperty]?.find(
            (k) => k.id === selectedKeyframe.keyframeId,
          )?.easing ?? null;
      }
    }

    const rowHeightClass = trackDensity === 'compact' ? 'h-9 sm:h-8' : 'h-12 sm:h-10';
    const clipBandClass =
      trackDensity === 'compact'
        ? 'top-1 bottom-2 sm:top-0.5 sm:bottom-auto sm:h-4'
        : 'top-1 bottom-2.5 sm:top-1 sm:bottom-auto sm:h-5';

    return (
      <section
        aria-label="Timeline"
        className="h-full flex flex-col bg-[#0E1422] border-t border-[#23314C] select-none overflow-hidden overscroll-none relative"
      >
        {/* Timeline / Graph Toolbar */}
        <div className="shrink-0 h-10 px-3 border-b border-[#23314C] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            {/* Mode Toggle: Timeline vs Pro Graph Editor */}
            <div className="flex items-center p-0.5 rounded-md bg-[#090D16] border border-[#23314C]">
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                aria-pressed={viewMode === 'timeline'}
                className={`h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                  viewMode === 'timeline'
                    ? 'bg-[#182338] text-[#F59E22]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                <Diamond className="w-3 h-3 fill-current" />
                <span>Timeline</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('graph')}
                aria-pressed={viewMode === 'graph'}
                title={tip('Toggle Timeline / Graph Editor', 'timeline.toggleGraph')}
                className={`h-6 px-2 rounded text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                  viewMode === 'graph'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>Graph</span>
              </button>
            </div>

            <span className="text-[11px] text-[#93A3BD] font-normal tabular-nums hidden xl:inline">
              {totalKeyframes} keys
            </span>

            {viewMode === 'timeline' && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onAddKeyframeAtPlayhead}
                  title={tip('Add keyframe at playhead', 'anim.addKeyframe')}
                  className="h-7 px-2.5 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] font-medium text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Keyframe</span>
                </button>
                {onSplitLayer && (
                  <button
                    type="button"
                    onClick={onSplitLayer}
                    disabled={!selectedLayer}
                    aria-label="Split selected layer at playhead"
                    title={tip('Split Layer at Playhead', 'timeline.splitLayer')}
                    className="h-7 px-2 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] disabled:opacity-35 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <Scissors className="w-3 h-3 text-[#F59E22]" />
                    <span className="hidden md:inline">Split</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="timeline-snap-toggle"
                  onClick={() => setSnapEnabled((s) => !s)}
                  aria-pressed={snapEnabled}
                  aria-label="Toggle frame snapping"
                  title={`Snapping ${snapEnabled ? 'On' : 'Off'} (${fps} fps · Hold Alt while dragging to bypass)`}
                  className={`h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                    snapEnabled
                      ? 'bg-[#23E2B8]/15 border-[#23E2B8]/60 text-[#23E2B8]'
                      : 'bg-[#090D16] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  <Magnet className="w-3 h-3" />
                  <span className="hidden md:inline">Snap</span>
                </button>
                {onAddTrack && (
                  <div className="hidden md:flex items-center gap-1 pl-1.5 border-l border-[#23314C]">
                    <button
                      type="button"
                      data-testid="add-object-track-btn"
                      onClick={() => onAddTrack('object')}
                      title="Add Object Track"
                      className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <Plus className="w-3 h-3 text-[#23E2B8]" />
                      <span>Track</span>
                    </button>
                    <button
                      type="button"
                      data-testid="add-audio-track-btn"
                      onClick={() => onAddTrack('sfx')}
                      title="Add Audio Track"
                      className="h-7 px-2 rounded-md bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] font-medium text-[#CBD5E1] hover:text-[#34D399] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                    >
                      <Music className="w-3 h-3 text-[#34D399]" />
                      <span>+Audio</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {viewMode === 'timeline' && selectedKeyframe && activeEasing && (
              <div className="flex items-center gap-1.5 pl-2 border-l border-[#23314C]">
                <select
                  aria-label="Selected keyframe easing"
                  value={activeEasing}
                  onChange={(e) =>
                    onUpdateKeyframeEasing(selectedKeyframe, e.target.value as EasingType)
                  }
                  className="h-7 px-1.5 rounded bg-[#090D16] border border-[#23314C] text-[11px] text-[#EEF2F7]"
                >
                  {EASING_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onDeleteKeyframe(selectedKeyframe)}
                  aria-label="Delete keyframe"
                  className="h-7 w-7 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#182338]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Editable Composition Duration: Min : Sec : Frames (no 60s cap) */}
            <div
              className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#93A3BD]"
              title={`Composition Duration (${fps} fps) — minutes : seconds : frames`}
            >
              <span className="hidden lg:inline">Duration</span>
              <div className="inline-flex items-center rounded bg-[#090D16] border border-[#23314C] px-1.5 h-7 gap-1">
                <input
                  type="number"
                  data-testid="comp-dur-min"
                  aria-label="Composition duration minutes"
                  min={0}
                  max={1440}
                  step={1}
                  value={durParts.minutes}
                  onChange={(e) => handleDurationPartChange('minutes', e.target.value)}
                  className="w-8 h-5 bg-transparent font-mono text-[11px] tabular-nums text-[#EEF2F7] text-right focus:outline-none focus:bg-[#182338] rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[#64748B] font-mono text-[10px]">m</span>
                <input
                  type="number"
                  data-testid="comp-dur-sec"
                  aria-label="Composition duration seconds"
                  min={0}
                  max={59}
                  step={1}
                  value={durParts.seconds}
                  onChange={(e) => handleDurationPartChange('seconds', e.target.value)}
                  className="w-6 h-5 bg-transparent font-mono text-[11px] tabular-nums text-[#EEF2F7] text-right focus:outline-none focus:bg-[#182338] rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[#64748B] font-mono text-[10px]">s</span>
                <input
                  type="number"
                  data-testid="comp-dur-frames"
                  aria-label="Composition duration frames"
                  min={0}
                  max={fps - 1}
                  step={1}
                  value={durParts.frames}
                  onChange={(e) => handleDurationPartChange('frames', e.target.value)}
                  className="w-6 h-5 bg-transparent font-mono text-[11px] tabular-nums text-[#EEF2F7] text-right focus:outline-none focus:bg-[#182338] rounded [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[#64748B] font-mono text-[10px]">f</span>
              </div>
            </div>

            {viewMode === 'timeline' && (
              <div className="flex items-center gap-1 pl-2 border-l border-[#23314C]">
                <button
                  type="button"
                  data-testid="timeline-zoom-out"
                  onClick={handleZoomOut}
                  aria-label="Zoom out timeline"
                  title={tip('Zoom Out Timeline', 'timeline.zoomOut')}
                  className="h-7 w-7 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span
                  data-testid="timeline-zoom-readout"
                  className="hidden lg:inline font-mono text-[10px] tabular-nums text-[#8194B2] min-w-[38px] text-center"
                >
                  {Math.round(pxPerSec)}px/s
                </span>
                <button
                  type="button"
                  data-testid="timeline-zoom-in"
                  onClick={handleZoomIn}
                  aria-label="Zoom in timeline"
                  title={tip('Zoom In Timeline', 'timeline.zoomIn')}
                  className="h-7 w-7 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="timeline-fit-btn"
                  onClick={handleFit}
                  title={tip('Fit Timeline to View', 'timeline.fitView')}
                  className="h-7 px-2 rounded text-[11px] font-medium text-[#CBD5E1] hover:text-[#EEF2F7] hover:bg-[#182338]"
                >
                  Fit
                </button>
              </div>
            )}
          </div>
        </div>

        {viewMode === 'graph' ? (
          <GraphEditorPanel
            ref={graphRef}
            project={project}
            selectedLayer={selectedLayer}
            currentTime={currentTime}
            selectedKeyframe={selectedKeyframe}
            onSeek={onSeek}
            onSelectKeyframe={onSelectKeyframe}
            onToggleKeyframe={onToggleKeyframe}
            onUpdateKeyframePoint={onUpdateKeyframePoint}
            onUpdateKeyframeBezier={onUpdateKeyframeBezier}
            onUpdateKeyframeEasing={onUpdateKeyframeEasing}
            onDeleteKeyframe={onDeleteKeyframe}
          />
        ) : (
          /* Scrollable & Swipeable Tracks */
          <div
            ref={scrollRef}
            onWheel={handleWheelScroll}
            onPointerDown={handleScrollerPointerDown}
            onPointerMove={handleScrollerPointerMove}
            onPointerUp={handleScrollerPointerUp}
            onPointerCancel={handleScrollerPointerUp}
            onAuxClick={(e) => {
              if (e.button === 1) e.preventDefault();
            }}
            onContextMenu={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('[data-clip-bar="true"]')) return;
              e.preventDefault();
              openEmptyMenu(e.clientX, e.clientY);
            }}
            className={`flex-1 overflow-auto overscroll-contain relative ${
              isTouchDragging ? 'touch-none' : 'touch-pan-x touch-pan-y'
            } ${
              isMiddlePanning ? 'cursor-grabbing' : ''
            }`}
            data-testid="timeline-scroller"
          >
            <div style={{ width: `${labelColW + trackWidth}px` }} className="min-w-full min-h-full relative flex flex-col">
              {/* Ruler Row */}
              <div className="sticky top-0 z-20 flex h-8 sm:h-7 shrink-0 bg-[#090D16] border-b border-[#23314C]">
                <div
                  style={{ width: `${labelColW}px` }}
                  className="sticky left-0 z-30 shrink-0 bg-[#090D16] border-r border-[#23314C] px-2 flex items-center text-[10px] font-mono tabular-nums text-[#93A3BD] whitespace-nowrap truncate"
                  data-testid="timeline-timecode"
                >
                  <span>{formatTimecode(currentTime, fps)}</span>
                  <span className="hidden sm:inline">&nbsp;/ {formatTimecode(project.duration, fps)}</span>
                </div>
                <div
                  style={{ width: `${trackWidth}px` }}
                  data-testid="timeline-ruler"
                  data-timeline-ruler="true"
                  className="relative shrink-0 cursor-ew-resize touch-none select-none [-webkit-touch-callout:none]"
                  onPointerDown={handleRulerPointerDown}
                >
                  {rulerTicks.minor.map((tick) => (
                    <div
                      key={`m-${tick}`}
                      style={{ left: `${tick * pxPerSec}px` }}
                      className="absolute top-0 bottom-0 pointer-events-none"
                    >
                      <div className="w-px h-2 bg-[#2B3B59]" />
                    </div>
                  ))}
                  {rulerTicks.major.map((tick) => (
                    <div
                      key={`M-${tick}`}
                      style={{ left: `${tick * pxPerSec}px` }}
                      className="absolute top-0 bottom-0 pointer-events-none"
                    >
                      <div className="w-px h-3.5 bg-[#4B5F82]" />
                      <span className="absolute top-3 left-1 text-[10px] font-mono tabular-nums text-[#93A3BD] whitespace-nowrap">
                        {formatRulerTick(tick)}
                      </span>
                    </div>
                  ))}

                  {/* Composition end marker */}
                  <div
                    style={{ left: `${project.duration * pxPerSec}px` }}
                    className="absolute top-0 bottom-0 w-px bg-[#23E2B8]/70 pointer-events-none"
                    title={`Composition End: ${formatTimecode(project.duration, fps)}`}
                  />
                </div>
              </div>

              {/* Scenes Track */}
              {resolvedScenes.length > 0 && (
                <div
                  data-testid="timeline-scenes-track"
                  className="flex h-11 shrink-0 border-b border-[#1A253B] bg-[#0B101C]"
                >
                  <div
                    style={{ width: `${labelColW}px` }}
                    className="sticky left-0 z-10 shrink-0 bg-[#0B101C] border-r border-[#23314C] px-2 flex items-center gap-1.5 text-[10px] text-[#F59E22] font-semibold uppercase tracking-wider"
                  >
                    <Film className="w-3 h-3 shrink-0" />
                    <span className="truncate">Scenes</span>
                  </div>
                  <div style={{ width: `${trackWidth}px` }} className="relative shrink-0">
                    {resolvedScenes.map((scene) => {
                      const sceneEnd = scene.startTime + scene.duration;
                      const left = scene.startTime * pxPerSec;
                      const width = Math.max(48, scene.duration * pxPerSec);
                      const isActive =
                        activeSceneId === scene.id &&
                        (activeSelectionScope === 'scene' || !activeSelectionScope);
                      const isParentOfActive = activeSceneId === scene.id;
                      const accent = scene.color || '#F59E22';
                      const thumbUrl = sceneThumbnails.get(scene.id) ?? null;
                      return (
                        <button
                          key={scene.id}
                          type="button"
                          data-testid={`timeline-scene-card-${scene.id}`}
                          data-active={isParentOfActive ? 'true' : 'false'}
                          onClick={() => {
                            onSeek(scene.startTime);
                            onSelectSceneOrShot?.(scene.startTime, sceneEnd, scene.id, undefined, 'scene');
                          }}
                          style={{
                            left: `${left}px`,
                            width: `${width}px`,
                            borderTopColor: accent,
                          }}
                          title={`${scene.name} (${scene.startTime.toFixed(1)}s – ${sceneEnd.toFixed(1)}s)`}
                          className={`absolute top-1 bottom-1 rounded-md overflow-hidden border border-t-2 text-left transition-colors flex items-center gap-1.5 pr-1.5 ${
                            isActive
                              ? 'bg-[#F59E22]/20 border-[#F59E22] text-[#EEF2F7] shadow-sm'
                              : isParentOfActive
                                ? 'bg-[#192338] border-[#F59E22]/70 text-[#EEF2F7]'
                                : 'bg-[#141D2F] border-[#2A3958] text-[#CBD5E1] hover:border-[#F59E22]/70'
                          }`}
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={scene.name}
                              draggable={false}
                              className="h-full aspect-video object-cover shrink-0 bg-[#090D16] border-r border-[#23314C]/70"
                            />
                          ) : (
                            <div
                              className="h-full w-1.5 shrink-0"
                              style={{ backgroundColor: accent }}
                            />
                          )}
                          <div className="min-w-0 flex-1 flex flex-col justify-center leading-tight">
                            <span className="text-[10px] font-semibold truncate">{scene.name}</span>
                            <span className="text-[9px] font-mono text-[#93A3BD] truncate">
                              {scene.duration.toFixed(1)}s
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Shots Track */}
              {resolvedShots.length > 0 && (
                <div
                  data-testid="timeline-shots-track"
                  className="flex h-10 shrink-0 border-b border-[#1A253B] bg-[#0B111E]"
                >
                  <div
                    style={{ width: `${labelColW}px` }}
                    className="sticky left-0 z-10 shrink-0 bg-[#0B111E] border-r border-[#23314C] px-2 flex items-center gap-1.5 text-[10px] text-[#38BDF8] font-semibold uppercase tracking-wider"
                  >
                    <Clapperboard className="w-3 h-3 shrink-0" />
                    <span className="truncate">Shots</span>
                  </div>
                  <div style={{ width: `${trackWidth}px` }} className="relative shrink-0">
                    {/* Parent-scene background grouping strips */}
                    {resolvedScenes.map((scene) => {
                      const left = scene.startTime * pxPerSec;
                      const width = Math.max(24, scene.duration * pxPerSec);
                      const accent = scene.color || '#F59E22';
                      return (
                        <div
                          key={`group-${scene.id}`}
                          aria-hidden="true"
                          style={{
                            left: `${left}px`,
                            width: `${width}px`,
                            borderTopColor: accent,
                          }}
                          className="absolute top-0 bottom-0 border-t-2 border-r border-r-[#1E2B44]/80 bg-[#0E1627]/55 pointer-events-none"
                        />
                      );
                    })}
                    {resolvedShots.map((shot) => {
                      const shotEnd = shot.startTime + shot.duration;
                      const left = shot.startTime * pxPerSec;
                      const width = Math.max(40, shot.duration * pxPerSec);
                      const isActive = activeShotId === shot.id;
                      const parentScene = resolvedScenes.find((sc) => sc.id === shot.sceneId);
                      const parentAccent = parentScene?.color || '#38BDF8';
                      const thumbUrl = shotThumbnails.get(shot.id) ?? shot.thumbnail ?? null;
                      return (
                        <button
                          key={shot.id}
                          type="button"
                          data-testid={`timeline-shot-card-${shot.id}`}
                          data-scene-id={shot.sceneId}
                          data-active={isActive ? 'true' : 'false'}
                          onClick={() => {
                            onSeek(shot.startTime);
                            onSelectSceneOrShot?.(
                              shot.startTime,
                              shotEnd,
                              shot.sceneId,
                              shot.id,
                              'shot',
                            );
                          }}
                          style={{
                            left: `${left + 1}px`,
                            width: `${Math.max(38, width - 2)}px`,
                            borderLeftColor: parentAccent,
                          }}
                          title={`${shot.name} · Move: ${shot.cameraMoveId ?? 'none'} (${shot.startTime.toFixed(1)}s – ${shotEnd.toFixed(1)}s)`}
                          className={`absolute top-1 bottom-1 rounded overflow-hidden border border-l-2 text-left transition-colors flex items-center gap-1 pr-1 ${
                            isActive
                              ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#EEF2F7] shadow-sm'
                              : 'bg-[#121D32] border-[#243756] text-[#93A3BD] hover:border-[#38BDF8]/70 hover:text-[#EEF2F7]'
                          }`}
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={shot.name}
                              draggable={false}
                              className="h-full aspect-video object-cover shrink-0 bg-[#090D16] border-r border-[#23314C]/70"
                            />
                          ) : null}
                          <div className="min-w-0 flex-1 flex flex-col justify-center leading-tight">
                            <span className="text-[10px] font-medium truncate">{shot.name}</span>
                            <span className="text-[8.5px] font-mono text-[#7E92B0] truncate">
                              {shot.duration.toFixed(1)}s
                              {shot.cameraMoveId && shot.cameraMoveId !== 'none'
                                ? ` · ${shot.cameraMoveId}`
                                : ''}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Camera Track */}
              <div className="flex h-8 shrink-0 border-b border-[#1A253B] bg-[#0B111E]">
                <div
                  style={{ width: `${labelColW}px` }}
                  className="sticky left-0 z-10 shrink-0 bg-[#0B111E] border-r border-[#23314C] px-2 sm:px-3 flex items-center gap-2 text-xs text-[#23E2B8] font-medium"
                >
                  <Camera className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Camera</span>
                  {project.camera.cameraMove && project.camera.cameraMove.moveId !== 'none' && (
                    <span className="ml-auto px-1 rounded bg-[#23E2B8]/15 text-[#23E2B8] text-[9px] font-mono truncate max-w-[60px]">
                      {project.camera.cameraMove.moveId}
                    </span>
                  )}
                </div>
                <div
                  style={{ width: `${trackWidth}px` }}
                  className="relative shrink-0 flex items-center"
                  onClick={(e) => {
                    if (e.button !== 0 || suppressTrackClickRef.current) return;
                    onSeek(clientXToTime(e.clientX, e.currentTarget));
                  }}
                >
                  <div
                    style={{ width: `${project.duration * pxPerSec}px` }}
                    className="h-4 rounded-sm bg-[#13787C]/25 border border-[#23E2B8]/30"
                  />
                  {project.camera.cameraMove && project.camera.cameraMove.moveId !== 'none' && (
                    <div
                      style={{
                        left: `${project.camera.cameraMove.startTime * pxPerSec}px`,
                        width: `${Math.max(20, (project.camera.cameraMove.endTime - project.camera.cameraMove.startTime) * pxPerSec)}px`,
                      }}
                      className="absolute h-4 rounded-sm bg-[#23E2B8]/25 border border-[#23E2B8]/70 px-1.5 flex items-center text-[9px] font-medium text-[#23E2B8] truncate pointer-events-none"
                    >
                      {project.camera.cameraMove.moveId}
                    </div>
                  )}
                  {(Object.keys(project.camera.keyframes) as CameraAnimatableProperty[]).map(
                    (prop) =>
                      (project.camera.keyframes[prop] ?? []).map((kf) => {
                        const isActive =
                          selectedKeyframe?.target === 'camera' &&
                          selectedKeyframe.keyframeId === kf.id;
                        return (
                          <button
                            key={kf.id}
                            type="button"
                            aria-label={`Camera ${prop} keyframe at ${kf.time.toFixed(1)}s`}
                            title={`Camera ${prop}: ${kf.value} @ ${kf.time.toFixed(2)}s (${kf.easing})`}
                            style={{ left: `${kf.time * pxPerSec}px` }}
                            onPointerDown={(e) =>
                              handleKfPointerDown(
                                e,
                                { target: 'camera', property: prop, keyframeId: kf.id },
                                kf.time,
                              )
                            }
                            className={`absolute -translate-x-1/2 w-3.5 h-3.5 rotate-45 rounded-[2px] border touch-none select-none [-webkit-touch-callout:none] after:content-[''] after:absolute after:-inset-2.5 transition-transform hover:scale-125 ${
                              isActive
                                ? 'bg-[#FFFFFF] border-[#F59E22] scale-125 z-20'
                                : 'bg-[#23E2B8] border-[#090D16] z-10'
                            }`}
                          />
                        );
                      }),
                  )}
                </div>
              </div>

              {/* Multi-Track Lanes (Object & Audio Tracks — Clips Drag Horizontally & Vertically Between Tracks) */}
              {resolvedTracks.map((trk, trackIdx) => {
                const trackClips = layersByTrackId.get(trk.id) ?? [];
                const isDropHovered = trackDropHighlight?.trackId === trk.id;
                const isCompatibleDrop = isDropHovered && trackDropHighlight?.compatible;
                const isBlockedDrop = isDropHovered && !trackDropHighlight?.compatible;
                const isAudioTrack = trk.kind !== 'object';
                const canDeleteThisTrack = isAudioTrack ? audioTrackCount > 1 : objectTrackCount > 1;
                const hasSelectedClip = trackClips.some((c) => activeSelectedSet.has(c.id));

                return (
                  <div
                    key={trk.id}
                    ref={(el) => {
                      trackRowRefs.current[trk.id] = el;
                    }}
                    data-testid={`timeline-track-row-${trk.id}`}
                    data-track-row-id={trk.id}
                    className={`group/track relative flex shrink-0 ${rowHeightClass} scroll-mt-8 border-b border-[#1A253B] transition-colors ${
                      isCompatibleDrop
                        ? 'bg-[#23E2B8]/15 ring-2 ring-inset ring-[#23E2B8]'
                        : isBlockedDrop
                          ? 'bg-[#EF4444]/10 ring-1 ring-inset ring-[#EF4444]/60'
                          : hasSelectedClip
                            ? 'bg-[#162136]'
                            : 'bg-[#0E1422] hover:bg-[#121A2B]'
                    } ${trk.locked ? 'opacity-80' : ''}`}
                  >
                    {/* Sticky Left Track Header */}
                    <div
                      style={{ width: `${labelColW}px` }}
                      className={`sticky left-0 z-10 shrink-0 border-r border-[#23314C] px-1.5 flex items-center gap-1 min-w-0 ${
                        hasSelectedClip ? 'bg-[#162136] text-[#EEF2F7]' : 'bg-[#0E1422] text-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className="w-1.5 h-5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            trk.kind === 'voice'
                              ? '#23E2B8'
                              : trk.kind === 'music'
                                ? '#34D399'
                                : trk.kind === 'sfx'
                                  ? '#F59E22'
                                  : '#7DD3FC',
                        }}
                      />

                      {isAudioTrack ? (
                        trk.kind === 'voice' ? (
                          <Mic className="w-3 h-3 text-[#23E2B8] shrink-0" />
                        ) : trk.kind === 'music' ? (
                          <Music className="w-3 h-3 text-[#34D399] shrink-0" />
                        ) : (
                          <Volume2 className="w-3 h-3 text-[#F59E22] shrink-0" />
                        )
                      ) : (
                        <Layers className="w-3 h-3 text-[#7DD3FC] shrink-0" />
                      )}

                      {editingTrackId === trk.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingTrackName}
                          onChange={(e) => setEditingTrackName(e.target.value)}
                          onBlur={() => {
                            if (editingTrackName.trim()) {
                              onRenameTrack?.(trk.id, editingTrackName.trim());
                            }
                            setEditingTrackId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (editingTrackName.trim()) {
                                onRenameTrack?.(trk.id, editingTrackName.trim());
                              }
                              setEditingTrackId(null);
                            } else if (e.key === 'Escape') {
                              setEditingTrackId(null);
                            }
                          }}
                          className="flex-1 min-w-0 h-5 px-1 rounded bg-[#090D16] border border-[#23E2B8] text-[11px] text-[#EEF2F7] focus:outline-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onDoubleClick={() => {
                            if (!onRenameTrack) return;
                            setEditingTrackId(trk.id);
                            setEditingTrackName(trk.name);
                          }}
                          onClick={() => {
                            if (trackClips[0]) {
                              onSelectLayer(trackClips[0].id, false);
                            }
                          }}
                          title={`${trk.name} (double-click to rename)`}
                          className="flex-1 min-w-0 text-left text-[11px] font-medium truncate hover:text-[#23E2B8]"
                        >
                          {trk.name}
                        </button>
                      )}

                      {/* Compact Track Flags & Reorder */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        {isAudioTrack ? (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleTrackFlag?.(trk.id, 'muted')}
                              aria-label={`Mute ${trk.name}`}
                              aria-pressed={trk.muted}
                              title="Mute track"
                              className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${
                                trk.muted
                                  ? 'bg-[#EF4444]/25 text-[#FCA5A5]'
                                  : 'text-[#64748B] hover:text-[#EEF2F7]'
                              }`}
                            >
                              M
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleTrackFlag?.(trk.id, 'solo')}
                              aria-label={`Solo ${trk.name}`}
                              aria-pressed={trk.solo}
                              title="Solo track"
                              className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${
                                trk.solo
                                  ? 'bg-[#F59E22]/30 text-[#F59E22]'
                                  : 'text-[#64748B] hover:text-[#EEF2F7]'
                              }`}
                            >
                              S
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleTrackFlag?.(trk.id, 'visible')}
                            aria-label={trk.visible ? `Hide ${trk.name}` : `Show ${trk.name}`}
                            title={trk.visible ? 'Hide track' : 'Show track'}
                            className="w-4 h-4 rounded flex items-center justify-center text-[#64748B] hover:text-[#EEF2F7]"
                          >
                            {trk.visible ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5 text-[#F59E22]" />}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleTrackFlag?.(trk.id, 'locked')}
                          aria-label={trk.locked ? `Unlock ${trk.name}` : `Lock ${trk.name}`}
                          title={trk.locked ? 'Unlock track' : 'Lock track'}
                          className="w-4 h-4 rounded flex items-center justify-center text-[#64748B] hover:text-[#EEF2F7]"
                        >
                          {trk.locked ? (
                            <Lock className="w-2.5 h-2.5 text-[#F59E22]" />
                          ) : (
                            <Unlock className="w-2.5 h-2.5 opacity-60 group-hover/track:opacity-100" />
                          )}
                        </button>
                        {onReorderTrack && (
                          <div className="hidden group-hover/track:flex items-center">
                            <button
                              type="button"
                              disabled={trackIdx === 0}
                              onClick={() => onReorderTrack(trk.id, Math.max(0, trackIdx - 1))}
                              aria-label={`Move ${trk.name} up`}
                              className="w-3.5 h-4 flex items-center justify-center text-[#64748B] hover:text-[#23E2B8] disabled:opacity-30"
                            >
                              <ArrowUp className="w-2.5 h-2.5" />
                            </button>
                            <button
                              type="button"
                              disabled={trackIdx === resolvedTracks.length - 1}
                              onClick={() =>
                                onReorderTrack(trk.id, Math.min(resolvedTracks.length - 1, trackIdx + 1))
                              }
                              aria-label={`Move ${trk.name} down`}
                              className="w-3.5 h-4 flex items-center justify-center text-[#64748B] hover:text-[#23E2B8] disabled:opacity-30"
                            >
                              <ArrowDown className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                        {canDeleteThisTrack && onDeleteTrack && (
                          <button
                            type="button"
                            onClick={() => onDeleteTrack(trk.id)}
                            aria-label={`Delete ${trk.name}`}
                            title="Delete track"
                            className="hidden group-hover/track:flex w-4 h-4 rounded items-center justify-center text-[#64748B] hover:text-[#EF4444]"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Track Lane Body */}
                    <div
                      style={{ width: `${trackWidth}px` }}
                      data-testid={`timeline-track-lane-${trk.id}`}
                      className="relative shrink-0"
                      onClick={(e) => {
                        if (
                          e.button !== 0 ||
                          clipDragRef.current ||
                          suppressTrackClickRef.current ||
                          suppressLabelClickRef.current
                        ) {
                          return;
                        }
                        onSeek(clientXToTime(e.clientX, e.currentTarget));
                      }}
                      onDragOver={(e) => {
                        if (!onDropAssetOnTimeline || trk.locked) return;
                        const hasAsset = e.dataTransfer?.types?.includes(ASSET_DND_MIME);
                        const hasFiles = e.dataTransfer?.types?.includes('Files');
                        if (!hasAsset && !hasFiles) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setAssetDropPreview({
                          trackId: trk.id,
                          time: clientXToTime(e.clientX, e.currentTarget),
                        });
                      }}
                      onDragLeave={() => {
                        if (assetDropPreview?.trackId === trk.id) {
                          setAssetDropPreview(null);
                        }
                      }}
                      onDrop={(e) => {
                        setAssetDropPreview(null);
                        if (!onDropAssetOnTimeline || trk.locked) return;
                        const raw = e.dataTransfer?.getData(ASSET_DND_MIME);
                        let payload: DragAssetPayload | null = null;
                        if (raw) {
                          try {
                            payload = JSON.parse(raw) as DragAssetPayload;
                          } catch {
                            payload = null;
                          }
                        }
                        const files = Array.from(e.dataTransfer?.files ?? []);
                        if (!payload && files.length === 0) return;
                        e.preventDefault();
                        e.stopPropagation();
                        onDropAssetOnTimeline(
                          payload,
                          files,
                          clientXToTime(e.clientX, e.currentTarget),
                          trk.id,
                        );
                      }}
                    >
                      {/* Composition end guide line */}
                      <div
                        style={{ left: `${project.duration * pxPerSec}px` }}
                        className="absolute top-0 bottom-0 w-px bg-[#23E2B8]/25 pointer-events-none"
                      />

                      {/* Clear Drop Indicator When Dragging a Clip Vertically Onto This Track */}
                      {isDropHovered && (
                        <div
                          data-testid="track-drop-indicator"
                          className={`sticky left-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold z-30 pointer-events-none shadow-lg ${
                            isCompatibleDrop
                              ? 'bg-[#23E2B8] text-[#090D16]'
                              : 'bg-[#EF4444] text-white'
                          }`}
                        >
                          <span>
                            {isCompatibleDrop
                              ? `Drop on ${trk.name}`
                              : trackDropHighlight?.reason ?? 'Cannot drop here'}
                          </span>
                        </div>
                      )}

                      {/* Asset Drop Insertion Time Marker */}
                      {assetDropPreview?.trackId === trk.id && (
                        <div
                          style={{ left: `${assetDropPreview.time * pxPerSec}px` }}
                          className="absolute top-0 bottom-0 w-0.5 bg-[#23E2B8] shadow-[0_0_8px_#23E2B8] pointer-events-none z-30"
                        />
                      )}

                      {/* Clips Belonging to This Track */}
                      {trackClips.map((layer) => {
                        const isSelected = activeSelectedSet.has(layer.id);
                        const locked = isLayerEffectiveLocked(layer, resolvedTracks);
                        const clipDuration = Math.max(0, layer.outPoint - layer.inPoint);
                        const clipPx = Math.max(18, clipDuration * pxPerSec);
                        const videoSourceSpan =
                          layer.type === 'video' ? getMaxVideoTrimDuration(layer.content) : 0;
                        const videoExtendsBeyondSource =
                          layer.type === 'video' &&
                          layer.content.endBehavior !== 'trim' &&
                          clipDuration > videoSourceSpan + 0.05;
                        const sourcePx =
                          layer.type === 'video'
                            ? Math.min(clipPx, Math.max(6, videoSourceSpan * pxPerSec))
                            : 0;

                        const clipLabel =
                          layer.type === 'video' && layer.content.endBehavior !== 'trim'
                            ? `${layer.name} · ${formatDurationCompact(clipDuration)} (${
                                layer.content.endBehavior === 'loop' ? 'Loop' : 'Freeze'
                              })`
                            : layer.type === 'audio' && (layer.content.muted || trk.muted)
                              ? `${layer.name} · Muted`
                              : `${layer.name} · ${formatDurationCompact(clipDuration)}`;

                        const inTransActive =
                          layer.type !== 'audio' &&
                          Boolean(layer.transition?.inType && layer.transition.inType !== 'none');
                        const outTransActive =
                          layer.type !== 'audio' &&
                          Boolean(layer.transition?.outType && layer.transition.outType !== 'none');
                        const activeDropZone =
                          transitionDropHighlight?.layerId === layer.id
                            ? transitionDropHighlight.zone
                            : null;

                        return (
                          <React.Fragment key={layer.id}>
                            <div
                              data-testid={`clip-bar-${layer.id}`}
                              data-clip-bar="true"
                              data-track-id={trk.id}
                              data-selected={isSelected ? 'true' : 'false'}
                              style={{
                                left: `${layer.inPoint * pxPerSec}px`,
                                width: `${clipPx}px`,
                              }}
                              onPointerDown={(e) => beginClipDrag(e, layer, 'move', trk.id)}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectLayer(layer.id, e.shiftKey || e.metaKey || e.ctrlKey);
                              }}
                              onDragOver={(e) => {
                                if (layer.type === 'audio' || !onDropTransitionOnClip) return;
                                const payload = resolveDropPayload(e);
                                const hasMime = e.dataTransfer?.types?.includes(TRANSITION_DND_MIME);
                                if (!payload && !hasMime) return;
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'copy';
                                const zone = resolveDropZone(e, payload);
                                if (
                                  transitionDropHighlight?.layerId !== layer.id ||
                                  transitionDropHighlight.zone !== zone
                                ) {
                                  setTransitionDropHighlight({ layerId: layer.id, zone });
                                }
                              }}
                              onDragLeave={() => {
                                if (transitionDropHighlight?.layerId === layer.id) {
                                  setTransitionDropHighlight(null);
                                }
                              }}
                              onDrop={(e) => {
                                setTransitionDropHighlight(null);
                                if (layer.type === 'audio' || !onDropTransitionOnClip) return;
                                const payload = resolveDropPayload(e);
                                if (!payload) return;
                                e.preventDefault();
                                e.stopPropagation();
                                const zone = resolveDropZone(e, payload);
                                onDropTransitionOnClip(layer.id, payload, zone);
                              }}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                openClipMenu(e.clientX, e.clientY, layer);
                              }}
                              title={`${layer.name} · ${formatDurationCompact(clipDuration)} (${formatTimecode(layer.inPoint, fps)} – ${formatTimecode(layer.outPoint, fps)})`}
                              className={`group absolute ${clipBandClass} z-[5] rounded-[4px] border overflow-hidden flex items-center touch-none select-none [-webkit-touch-callout:none] ${
                                locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                              } ${
                                layer.type === 'video'
                                  ? isSelected
                                    ? 'bg-[#312456]/90 border-[#A78BFA]'
                                    : 'bg-[#251B42]/85 border-[#6D54B0]'
                                  : layer.type === 'audio'
                                    ? isSelected
                                      ? 'bg-[#0F3D31]/90 border-[#34D399]'
                                      : 'bg-[#0C2D25]/85 border-[#1D7C5F]'
                                    : layer.type === 'composition'
                                      ? isSelected
                                        ? 'bg-[#123752]/90 border-[#38BDF8]'
                                        : 'bg-[#0F2A40]/85 border-[#25668F]'
                                      : layer.type === 'image'
                                        ? isSelected
                                          ? 'bg-[#163659]/90 border-[#38BDF8]'
                                          : 'bg-[#152842]/85 border-[#2B547E]'
                                        : isSelected
                                          ? 'bg-[#1C2F66]/85 border-[#23E2B8]'
                                          : 'bg-[#182338] border-[#2A3B59]'
                              } ${layer.visible && trk.visible ? '' : 'opacity-40'} ${
                                activeDropZone ? 'ring-2 ring-[#23E2B8]' : ''
                              }`}
                            >
                              {activeDropZone === 'in' && (
                                <div className="absolute inset-y-0 left-0 w-1/2 bg-[#23E2B8]/35 border-r border-[#23E2B8] pointer-events-none z-[7]" />
                              )}
                              {activeDropZone === 'out' && (
                                <div className="absolute inset-y-0 right-0 w-1/2 bg-[#F59E22]/35 border-l border-[#F59E22] pointer-events-none z-[7]" />
                              )}
                              {activeDropZone === 'full' && (
                                <div className="absolute inset-0 bg-[#23E2B8]/30 pointer-events-none z-[7]" />
                              )}

                              {layer.type === 'audio' && (
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0 flex items-center justify-between gap-[1px] px-2 opacity-40 pointer-events-none"
                                >
                                  {layer.content.peaks.slice(0, 36).map((pk, idx) => (
                                    <span
                                      key={idx}
                                      style={{ height: `${Math.round(pk * 82)}%` }}
                                      className="flex-1 min-w-[1px] max-w-[3px] rounded-full bg-[#34D399]"
                                    />
                                  ))}
                                </div>
                              )}

                              {videoExtendsBeyondSource && layer.type === 'video' && (
                                <div
                                  style={{ left: `${sourcePx}px` }}
                                  className={`absolute inset-y-0 right-0 pointer-events-none border-l border-dashed ${
                                    layer.content.endBehavior === 'loop'
                                      ? 'border-[#23E2B8]/80 bg-[#23E2B8]/10'
                                      : 'border-[#F59E22]/80 bg-[#F59E22]/10'
                                  }`}
                                />
                              )}

                              {inTransActive && layer.transition && (
                                <span
                                  data-testid={`clip-trans-in-${layer.id}`}
                                  title={`In: ${getTransitionPresetMeta(layer.transition.inType).label} (${layer.transition.inDuration.toFixed(1)}s)`}
                                  className="relative z-[2] ml-3 px-1 rounded bg-[#23E2B8]/25 border border-[#23E2B8]/60 text-[8px] font-mono uppercase text-[#23E2B8] leading-tight shrink-0 pointer-events-none"
                                >
                                  In:{getTransitionPresetMeta(layer.transition.inType).label.split(' ')[0]}
                                </span>
                              )}

                              {clipPx >= 48 && (
                                <span className="relative z-[1] px-2 text-[10px] font-medium text-[#E2E8F0] truncate pointer-events-none">
                                  {clipLabel}
                                </span>
                              )}

                              {outTransActive && layer.transition && (
                                <span
                                  data-testid={`clip-trans-out-${layer.id}`}
                                  title={`Out: ${getTransitionPresetMeta(layer.transition.outType).label} (${layer.transition.outDuration.toFixed(1)}s)`}
                                  className="relative z-[2] ml-auto mr-3 px-1 rounded bg-[#F59E22]/25 border border-[#F59E22]/60 text-[8px] font-mono uppercase text-[#F59E22] leading-tight shrink-0 pointer-events-none"
                                >
                                  Out:{getTransitionPresetMeta(layer.transition.outType).label.split(' ')[0]}
                                </span>
                              )}

                              <button
                                type="button"
                                data-testid={`clip-handle-left-${layer.id}`}
                                aria-label={`Trim start of ${layer.name}`}
                                disabled={locked}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => beginClipDrag(e, layer, 'left', trk.id)}
                                className={`absolute left-0 top-0 bottom-0 ${
                                  clipPx < 56 ? 'w-2.5 sm:w-2' : 'w-4 sm:w-3'
                                } z-[8] flex items-center justify-center touch-none select-none [-webkit-touch-callout:none] cursor-ew-resize transition-colors ${
                                  isSelected
                                    ? 'bg-[#23E2B8]/40 hover:bg-[#23E2B8]/75'
                                    : 'bg-white/0 group-hover:bg-white/15 hover:bg-[#23E2B8]/65'
                                } disabled:cursor-not-allowed`}
                              >
                                <span className="w-[2px] h-2.5 rounded-full bg-[#EEF2F7]/90 pointer-events-none" />
                              </button>

                              <button
                                type="button"
                                data-testid={`clip-handle-right-${layer.id}`}
                                aria-label={`Extend or shorten end of ${layer.name}`}
                                disabled={locked}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => beginClipDrag(e, layer, 'right', trk.id)}
                                className={`absolute right-0 top-0 bottom-0 ${
                                  clipPx < 56 ? 'w-2.5 sm:w-2' : 'w-4 sm:w-3'
                                } z-[8] flex items-center justify-center touch-none select-none [-webkit-touch-callout:none] cursor-ew-resize transition-colors ${
                                  isSelected
                                    ? 'bg-[#23E2B8]/40 hover:bg-[#23E2B8]/75'
                                    : 'bg-white/0 group-hover:bg-white/15 hover:bg-[#23E2B8]/65'
                                } disabled:cursor-not-allowed`}
                              >
                                <span className="w-[2px] h-2.5 rounded-full bg-[#EEF2F7]/90 pointer-events-none" />
                              </button>
                            </div>

                            {/* Keyframe Diamonds Along Bottom of Track */}
                            {(Object.keys(layer.keyframes) as LayerAnimatableProperty[]).map((prop) =>
                              (layer.keyframes[prop] ?? []).map((kf) => {
                                const isActiveKf =
                                  selectedKeyframe?.target === 'layer' &&
                                  selectedKeyframe.layerId === layer.id &&
                                  selectedKeyframe.keyframeId === kf.id;
                                return (
                                  <button
                                    key={kf.id}
                                    type="button"
                                    aria-label={`${layer.name} ${prop} keyframe at ${kf.time.toFixed(1)}s`}
                                    title={`${layer.name} · ${prop}: ${kf.value} @ ${kf.time.toFixed(2)}s (${kf.easing})`}
                                    style={{ left: `${kf.time * pxPerSec}px` }}
                                    onPointerDown={(e) =>
                                      handleKfPointerDown(
                                        e,
                                        {
                                          target: 'layer',
                                          layerId: layer.id,
                                          property: prop,
                                          keyframeId: kf.id,
                                        },
                                        kf.time,
                                      )
                                    }
                                    className={`absolute bottom-[2px] -translate-x-1/2 w-2.5 h-2.5 rotate-45 rounded-[1.5px] border touch-none select-none [-webkit-touch-callout:none] after:content-[''] after:absolute after:-inset-2.5 transition-transform hover:scale-125 ${
                                      isActiveKf
                                        ? 'bg-[#FFFFFF] border-[#F59E22] scale-125 z-20'
                                        : 'bg-[#F59E22] border-[#090D16] z-10'
                                    }`}
                                  />
                                );
                              }),
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Dedicated Empty Timeline Track Area (always available for right-click / touch hold) */}
              <div
                data-testid="timeline-empty-area"
                className="flex flex-1 min-h-[64px] bg-[#0B101C]/70"
              >
                <div
                  style={{ width: `${labelColW}px` }}
                  className="sticky left-0 z-10 shrink-0 bg-[#0B101C] border-r border-[#23314C] px-2 sm:px-3 py-2 flex items-center text-[10px] text-[#5E708F]"
                >
                  Long-press / right-click…
                </div>
                <div
                  style={{ width: `${trackWidth}px` }}
                  className="relative shrink-0"
                  onClick={(e) => {
                    if (e.button === 0 && !suppressTrackClickRef.current) {
                      onSeek(clientXToTime(e.clientX, e.currentTarget));
                    }
                  }}
                >
                  <div
                    style={{ left: `${project.duration * pxPerSec}px` }}
                    className="absolute top-0 bottom-0 w-px bg-[#23E2B8]/20 pointer-events-none"
                  />
                </div>
              </div>

              {/* Vertical Playhead Line & Interactive Head Handle */}
              <div
                style={{ left: `${labelColW + currentTime * pxPerSec}px` }}
                className="absolute top-0 bottom-0 w-0.5 bg-[#F59E22] pointer-events-none z-30"
              >
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Timeline playhead"
                  aria-valuemin={0}
                  aria-valuemax={project.duration}
                  aria-valuenow={Number(currentTime.toFixed(2))}
                  data-testid="timeline-playhead-handle"
                  data-playhead-handle="true"
                  onPointerDown={handleRulerPointerDown}
                  className="pointer-events-auto touch-none select-none [-webkit-touch-callout:none] cursor-ew-resize absolute top-0 left-1/2 -translate-x-1/2 w-8 h-8 sm:h-7 flex items-start justify-center z-40"
                >
                  <div className="w-3.5 h-3.5 bg-[#F59E22] rotate-45 -mt-0.5 rounded-[1.5px] shadow-[0_0_0_1.5px_#090D16] pointer-events-none" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Right-Click / Touch Long-Press Context Menu */}
        {contextMenu && (
          <TimelineContextMenu
            state={contextMenu}
            playheadTime={currentTime}
            fps={fps}
            canPaste={canPaste}
            canPasteAttributes={canPasteAttributes}
            selectedCount={activeSelectedSet.size}
            onAction={handleContextMenuSelection}
            onClose={() => setContextMenu(null)}
          />
        )}

        {/* Timeline Settings Modal */}
        {settingsModalOpen && (
          <TimelineSettingsModal
            duration={project.duration}
            fps={fps}
            snapEnabled={snapEnabled}
            trackDensity={trackDensity}
            pxPerSec={pxPerSec}
            onApply={(settings) => {
              onChangeDuration(settings.duration);
              if (settings.fps !== fps) {
                onChangeFps?.(settings.fps);
              }
              setSnapEnabled(settings.snapEnabled);
              setTrackDensity(settings.trackDensity);
              setPxPerSec(settings.pxPerSec);
            }}
            onFitView={handleFit}
            onClose={() => setSettingsModalOpen(false)}
          />
        )}

        {/* Live Floating Duration Tooltip While Dragging Clip Handles */}
        {dragTooltip && (
          <div
            data-testid="clip-drag-tooltip"
            style={{
              left: `${Math.min(Math.max(12, dragTooltip.screenX - 72), typeof window !== 'undefined' ? window.innerWidth - 280 : dragTooltip.screenX)}px`,
              top: `${Math.max(12, dragTooltip.screenY - 54)}px`,
            }}
            className="fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#090D16]/95 border border-[#23E2B8]/70 shadow-2xl text-[11px] font-mono tabular-nums text-[#EEF2F7] whitespace-nowrap flex flex-col gap-0.5"
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[#23E2B8] font-semibold">
                {dragTooltip.duration.toFixed(2)}s
              </span>
              <span className="text-[#93A3BD]">
                ({formatTimecode(dragTooltip.duration, fps)})
              </span>
              {dragTooltip.badge && (
                <span className="px-1 rounded bg-[#A78BFA]/20 text-[#C4B5FD] text-[9px]">
                  {dragTooltip.badge}
                </span>
              )}
            </div>
            <div className="text-[10px] text-[#93A3BD]">
              In {dragTooltip.inPoint.toFixed(2)}s → Out {dragTooltip.outPoint.toFixed(2)}s
            </div>
          </div>
        )}
      </section>
    );
  },
);
TimelinePanel.displayName = 'TimelinePanel';

