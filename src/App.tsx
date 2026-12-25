import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Plus, Sliders, WifiOff, X } from 'lucide-react';
import {
  createId,
  evaluateCamera,
  evaluateLayer,
  findKeyframeAtTime,
  moveKeyframe,
  removeKeyframe,
  roundTo,
  updateKeyframeBezier,
  updateKeyframeEasing,
  updateKeyframePoint,
  upsertKeyframe,
} from './engine/animation';
import { OVERSHOOT_BEZIER, type BezierTuple } from './engine/easing';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  replacePresent,
  undoHistory,
} from './engine/history';
import {
  cloneLayerWithNewId,
  createGroupFromSelectionOrNew,
  duplicateLayersBeside,
  findAdjacentKeyframeTime,
  groupLayers,
  pasteAttributesToLayers,
  pasteLayersAtTime,
  splitLayerAtTime,
  ungroupLayers,
} from './engine/layerOps';
import { serializeProject, validateProject } from './engine/project';
import {
  createAudioLayer,
  createBlankProject,
  createCompositionLayer,
  createImageLayer,
  createShapeLayer,
  createStarterProject,
  createTextLayer,
  createVectorPathLayer,
  createVideoLayer,
} from './engine/samples';
import {
  MAX_COMPOSITION_DURATION,
  extendCompositionDurationNonDestructive,
  resolveAudioSampleTime,
  type ClipDragPatch,
} from './engine/timelineMath';
import { clampTimeIntoClip } from './engine/touchGestures';
import {
  LAYER_ANIMATABLE_PROPS,
  type AspectRatio,
  type CameraAnimatableProperty,
  type EasingType,
  type Layer,
  type LayerAnimatableProperty,
  type Project,
  type ProjectAsset,
  type ProjectBackground,
  type ResolutionPreset,
  type ShapeKind,
  type VectorPathData,
} from './engine/types';
import './modules/builtins';
import { moduleRegistry, validateJsonPreset } from './modules/registry';
import {
  clearLastActiveProject,
  deleteProjectFromDb,
  duplicateProjectInDb,
  listProjectsFromDb,
  loadProjectFromDb,
  renameProjectInDb,
  saveProjectToDb,
  type ProjectSummary,
} from './storage/indexedDb';
import { DownloadWebsite } from './components/DownloadWebsite';
import { ExportModal } from './components/ExportModal';
import { HomeScreen } from './components/HomeScreen';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { MediaLibraryPanel } from './components/MediaLibraryPanel';
import { MobilePanels, type MobilePanelId } from './components/MobilePanels';
import { NewProjectModal } from './components/NewProjectModal';
import { PreviewStage, type PreviewStageHandle } from './components/PreviewStage';
import { PropertiesPanel, type SelectedKeyframeRef } from './components/PropertiesPanel';
import { ProjectsModal } from './components/ProjectsModal';
import { type TimelineMenuAction } from './components/TimelineContextMenu';
import { TimelinePanel, type TimelinePanelHandle } from './components/TimelinePanel';
import { TopBar } from './components/TopBar';
import { UpdateSettingsModal } from './components/UpdateSettingsModal';
import { useIsMobileViewport } from './hooks/useIsMobileViewport';
import { useKeyboardCapability } from './hooks/useKeyboardCapability';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type { ShortcutContext } from './shortcuts/types';
import { useShortcutManager } from './shortcuts/useShortcutManager';

type SidebarTab = 'media' | 'layers' | null;

export default function App() {
  const initialProject = useMemo(() => createStarterProject(), []);
  const [history, setHistory] = useState(() => createHistory(initialProject, 50));
  const project = history.present;

  const [activeView, setActiveView] = useState<'home' | 'editor' | 'website'>('home');
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [returningHome, setReturningHome] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'media' : null,
  );
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    initialProject.layers[initialProject.layers.length - 2]?.id ?? null,
  );
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>(() => {
    const first = initialProject.layers[initialProject.layers.length - 2]?.id;
    return first ? [first] : [];
  });
  const [selectedKeyframe, setSelectedKeyframe] = useState<SelectedKeyframeRef | null>(null);
  const [currentTime, setCurrentTime] = useState(1.2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);

  const isMobileViewport = useIsMobileViewport();
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showUpdatesModal, setShowUpdatesModal] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanelId | null>(null);
  const [tabletPropertiesOpen, setTabletPropertiesOpen] = useState(false);
  const [textCollapsed, setTextCollapsed] = useState(false);
  const [textAutoFocus, setTextAutoFocus] = useState(false);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);
  const [penMode, setPenMode] = useState<'none' | 'draw' | 'edit'>('none');
  const [stageTool, setStageTool] = useState<'select' | 'hand'>('select');
  const [timelineViewMode, setTimelineViewMode] = useState<'timeline' | 'graph'>('timeline');
  const [shortcutsModal, setShortcutsModal] = useState<{
    open: boolean;
    tab: 'settings' | 'reference';
  }>({ open: false, tab: 'settings' });
  const [renameLayerModal, setRenameLayerModal] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [clipboardCount, setClipboardCount] = useState(0);
  const [propertiesPulse, setPropertiesPulse] = useState(false);

  const isOnline = useOnlineStatus();
  const playLastRef = useRef<number>(0);
  const saveTimerRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);
  const captureThumbnailRef = useRef<(() => string | null) | null>(null);
  const clipboardRef = useRef<Layer[]>([]);
  const stageRef = useRef<PreviewStageHandle>(null);
  const timelineRef = useRef<TimelinePanelHandle>(null);
  const propertiesContainerRef = useRef<HTMLDivElement>(null);
  const pendingMediaInsertTimeRef = useRef<number | null>(null);
  const ctxImageInputRef = useRef<HTMLInputElement>(null);
  const ctxVideoInputRef = useRef<HTMLInputElement>(null);
  const ctxAudioInputRef = useRef<HTMLInputElement>(null);
  const audioPlayersRef = useRef<Map<string, { el: HTMLAudioElement; src: string }>>(new Map());

  const selectSingleLayer = useCallback((id: string | null) => {
    setSelectedLayerId(id);
    setSelectedLayerIds(id ? [id] : []);
  }, []);

  const handleSelectLayer = useCallback((id: string | null, multi = false) => {
    if (!id) {
      setSelectedLayerId(null);
      setSelectedLayerIds([]);
      return;
    }
    if (!multi) {
      setSelectedLayerId(id);
      setSelectedLayerIds([id]);
      return;
    }
    setSelectedLayerIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      setSelectedLayerId(next.length > 0 ? next[next.length - 1] : null);
      return next;
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const commitProject = useCallback((updater: (prev: Project) => Project) => {
    liveDragBaseRef.current = null;
    setHistory((prev) => pushHistory(prev, updater(prev.present)));
    setSaveState('unsaved');
  }, []);

  const patchProjectLive = useCallback((updater: (prev: Project) => Project) => {
    setHistory((prev) => replacePresent(prev, updater(prev.present)));
    setSaveState('unsaved');
  }, []);

  const liveDragBaseRef = useRef<Project | null>(null);

  const applyDragUpdate = useCallback(
    (updater: (prev: Project) => Project, commit: boolean) => {
      if (!commit) {
        setHistory((prev) => {
          if (!liveDragBaseRef.current) {
            liveDragBaseRef.current = prev.present;
          }
          return replacePresent(prev, updater(prev.present));
        });
        setSaveState('unsaved');
        return;
      }
      setHistory((prev) => {
        const base = liveDragBaseRef.current ?? prev.present;
        liveDragBaseRef.current = null;
        const next = updater(prev.present);
        return pushHistory({ ...prev, present: base }, next);
      });
      setSaveState('unsaved');
    },
    [],
  );

  // Load real saved projects from IndexedDB on startup (stay on Home Screen)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await listProjectsFromDb();
        if (active) setSavedProjects(list);
      } catch {
        // IndexedDB unavailable (private mode); operate cleanly in memory
      } finally {
        if (active) {
          setProjectsLoading(false);
          setHydrated(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Keep desktop sidebar and mobile panel state clean across breakpoint changes
  useEffect(() => {
    const mqTabletOrDesktop = window.matchMedia('(min-width: 768px)');
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    const onViewportChange = () => {
      if (mqTabletOrDesktop.matches) {
        setMobilePanel(null);
      } else {
        setSidebarTab(null);
        setTabletPropertiesOpen(false);
      }
      if (mqDesktop.matches) {
        setTabletPropertiesOpen(false);
      } else {
        setSidebarTab(null);
      }
    };
    mqTabletOrDesktop.addEventListener('change', onViewportChange);
    mqDesktop.addEventListener('change', onViewportChange);
    return () => {
      mqTabletOrDesktop.removeEventListener('change', onViewportChange);
      mqDesktop.removeEventListener('change', onViewportChange);
    };
  }, []);

  // Debounced autosave to IndexedDB while editing
  useEffect(() => {
    if (!hydrated || activeView !== 'editor' || saveState === 'saved') return;
    window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(async () => {
      setSaveState('saving');
      try {
        await saveProjectToDb(project);
        const list = await listProjectsFromDb();
        setSavedProjects(list);
        setSaveState('saved');
      } catch {
        setSaveState('unsaved');
      }
    }, 650);
    return () => window.clearTimeout(saveTimerRef.current);
  }, [project, hydrated, activeView, saveState]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying) return;
    playLastRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - playLastRef.current) / 1000);
      playLastRef.current = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= project.duration) {
          if (isLooping) return next - project.duration;
          setIsPlaying(false);
          return project.duration;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, isLooping, project.duration]);

  // Synced HTMLAudio playback for timeline Audio layers
  useEffect(() => {
    const players = audioPlayersRef.current;
    const audioLayers = project.layers.filter(
      (l): l is Extract<Layer, { type: 'audio' }> => l.type === 'audio',
    );
    const activeIds = new Set(audioLayers.map((l) => l.id));

    for (const [id, entry] of players.entries()) {
      if (!activeIds.has(id)) {
        entry.el.pause();
        entry.el.removeAttribute('src');
        entry.el.load();
        players.delete(id);
      }
    }

    if (activeView !== 'editor' || !isPlaying) {
      for (const entry of players.values()) {
        if (!entry.el.paused) entry.el.pause();
      }
      return;
    }

    for (const layer of audioLayers) {
      if (!layer.content.src) continue;
      let entry = players.get(layer.id);
      if (!entry || entry.src !== layer.content.src) {
        if (entry) {
          entry.el.pause();
          entry.el.removeAttribute('src');
          entry.el.load();
        }
        const el = new Audio(layer.content.src);
        el.preload = 'auto';
        entry = { el, src: layer.content.src };
        players.set(layer.id, entry);
      }

      const sample = resolveAudioSampleTime(layer, currentTime);
      const volume = Math.max(0, Math.min(1, (layer.content.volume ?? 100) / 100));
      entry.el.volume = volume;
      entry.el.muted = Boolean(layer.content.muted);

      if (!sample.active || layer.content.muted || volume <= 0) {
        if (!entry.el.paused) entry.el.pause();
      } else {
        if (Math.abs(entry.el.currentTime - sample.sourceTime) > 0.2) {
          try {
            entry.el.currentTime = sample.sourceTime;
          } catch {
            // ignore seek while loading metadata
          }
        }
        if (entry.el.paused) {
          void entry.el.play().catch(() => {
            // ignore autoplay gesture block in headless preview
          });
        }
      }
    }
  }, [activeView, isPlaying, currentTime, project.layers]);

  useEffect(() => {
    const players = audioPlayersRef.current;
    return () => {
      for (const entry of players.values()) {
        entry.el.pause();
        entry.el.removeAttribute('src');
        entry.el.load();
      }
      players.clear();
    };
  }, []);

  // Centralized keyboard shortcuts are wired below via useShortcutManager

  const selectedLayer = useMemo(
    () => project.layers.find((l) => l.id === selectedLayerId) ?? null,
    [project.layers, selectedLayerId],
  );

  // Exit edit mode if selected layer is no longer a custom vector path
  useEffect(() => {
    if (
      penMode === 'edit' &&
      (!selectedLayer || selectedLayer.type !== 'shape' || selectedLayer.content.shape !== 'path')
    ) {
      setPenMode('none');
    }
  }, [penMode, selectedLayer]);

  // Layer creation handlers
  const handleAddText = (startTime?: number) => {
    const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
    const outPoint =
      startTime !== undefined
        ? roundTo(inPoint + Math.min(6, Math.max(3, project.duration * 0.5)), 3)
        : Math.max(project.duration, 5);
    const layer = createTextLayer({
      name: `Text ${project.layers.filter((l) => l.type === 'text').length + 1}`,
      inPoint,
      outPoint,
      transform: {
        x: 0,
        y: 0,
        z: 1.5 + project.layers.length * 0.05,
        scale: 100,
        rotation: 0,
        opacity: 100,
      },
      content: {
        text: 'New Headline',
        fontSize: 88,
        fontWeight: '700',
        color: '#FFFFFF',
        align: 'center',
        letterSpacing: -1,
        lineHeight: 1.12,
        backgroundColor: '',
        backgroundPadding: 20,
        shadow: true,
      },
    });
    commitProject((p) => ({
      ...p,
      duration: Math.max(p.duration, outPoint),
      layers: [...p.layers, layer],
    }));
    selectSingleLayer(layer.id);
    // Guarantee playhead sits inside the new text clip so it appears on the stage immediately
    setCurrentTime((t) => clampTimeIntoClip(t, inPoint, outPoint));
    if (window.innerWidth < 768) {
      setSidebarTab(null);
      setTextCollapsed(false);
      setTextAutoFocus(true);
      setMobilePanel('text');
    }
    showToast(`Added "${layer.name}"`);
  };

  const handleAddShape = (shape: ShapeKind, startTime?: number) => {
    const mod = moduleRegistry.getByKind('shape').find((m) => m.shape === shape);
    const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
    const outPoint =
      startTime !== undefined ? roundTo(inPoint + Math.min(6, Math.max(3, project.duration * 0.5)), 3) : project.duration;
    const layer = createShapeLayer(shape, {
      name: mod ? mod.name : shape,
      inPoint,
      outPoint,
      transform: {
        x: roundTo((Math.random() - 0.5) * 2.2, 2),
        y: roundTo((Math.random() - 0.5) * 1.4, 2),
        z: 0.2,
        scale: 100,
        rotation: 0,
        opacity: 100,
      },
      content: {
        shape,
        fill: mod?.defaultFill ?? '#23E2B8',
        stroke: '',
        strokeWidth: 0,
        cornerRadius: shape === 'roundedRect' ? 28 : 0,
        width: mod?.defaultWidth ?? 3.2,
        height: mod?.defaultHeight ?? 2.4,
        shadow: true,
      },
    });
    commitProject((p) => ({
      ...p,
      duration: Math.max(p.duration, outPoint),
      layers: [...p.layers, layer],
    }));
    selectSingleLayer(layer.id);
    showToast(`Added "${layer.name}"`);
  };

  const handleAddComposition = (startTime?: number) => {
    const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
    const outPoint =
      startTime !== undefined ? roundTo(inPoint + 5, 3) : project.duration;
    const compCount = project.layers.filter((l) => l.type === 'composition').length + 1;
    const layer = createCompositionLayer({
      name: `Composition ${compCount}`,
      inPoint,
      outPoint,
      transform: {
        x: 0,
        y: 0,
        z: 0.4 + project.layers.length * 0.04,
        scale: 100,
        rotation: 0,
        opacity: 100,
      },
    });
    commitProject((p) => ({
      ...p,
      duration: Math.max(p.duration, outPoint),
      layers: [...p.layers, layer],
    }));
    selectSingleLayer(layer.id);
    showToast(`Added "${layer.name}"`);
  };

  const handleFinishDrawPath = (worldPath: VectorPathData) => {
    const layer = createVectorPathLayer(worldPath, {
      name: `Path ${project.layers.filter((l) => l.type === 'shape' && l.content.shape === 'path').length + 1}`,
      outPoint: project.duration,
    });
    commitProject((p) => ({ ...p, layers: [...p.layers, layer] }));
    selectSingleLayer(layer.id);
    setPenMode('edit');
    showToast(`Created "${layer.name}" — drag points or handles to refine`);
  };

  const handleUpdateLayerPath = (
    layerId: string,
    nextPath: VectorPathData,
    commit: boolean,
  ) => {
    applyDragUpdate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) =>
          l.id === layerId && l.type === 'shape'
            ? { ...l, content: { ...l.content, pathData: nextPath } }
            : l,
        ),
      }),
      commit,
    );
  };

  const handleAddSampleImage = (asset: ProjectAsset) => {
    if (asset.mimeType.startsWith('video/')) {
      const dur = asset.duration && asset.duration > 0 ? asset.duration : 5;
      const layer = createVideoLayer(asset, dur, {
        outPoint: dur,
        transform: { x: 0, y: 0, z: 0.1, scale: 90, rotation: 0, opacity: 100 },
      });
      commitProject((p) => ({
        ...p,
        duration: Math.max(p.duration, dur),
        layers: [...p.layers, layer],
      }));
      selectSingleLayer(layer.id);
      showToast(`Added video "${asset.name}"`);
      return;
    }
    if (asset.mimeType.startsWith('audio/')) {
      const dur = asset.duration && asset.duration > 0 ? asset.duration : 5;
      const layer = createAudioLayer(asset, dur, { outPoint: dur });
      commitProject((p) => ({
        ...p,
        duration: Math.max(p.duration, dur),
        layers: [...p.layers, layer],
      }));
      selectSingleLayer(layer.id);
      showToast(`Added audio "${asset.name}"`);
      return;
    }
    const layer = createImageLayer(asset, {
      outPoint: project.duration,
      transform: { x: 0, y: 0, z: 0.1, scale: 90, rotation: 0, opacity: 100 },
    });
    commitProject((p) => ({ ...p, layers: [...p.layers, layer] }));
    selectSingleLayer(layer.id);
    showToast(`Added "${asset.name}"`);
  };

  const handleUploadImage = (file: File, startTime?: number) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      if (!dataUrl) return;
      const probe = new Image();
      probe.onload = () => {
        const asset: ProjectAsset = {
          id: createId('asset'),
          name: file.name.replace(/\.[^.]+$/, '') || 'Image',
          mimeType: file.type || 'image/png',
          src: dataUrl,
          width: probe.naturalWidth || 800,
          height: probe.naturalHeight || 600,
          source: 'upload',
          createdAt: Date.now(),
        };
        const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
        const outPoint =
          startTime !== undefined ? roundTo(inPoint + Math.max(5, project.duration - inPoint), 3) : project.duration;
        const layer = createImageLayer(asset, { inPoint, outPoint });
        commitProject((p) => ({
          ...p,
          duration: Math.max(p.duration, outPoint),
          assets: [...p.assets, asset],
          layers: [...p.layers, layer],
        }));
        selectSingleLayer(layer.id);
        showToast(`Imported "${asset.name}"`);
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleUploadVideo = (file: File, startTime?: number) => {
    const objectUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.muted = true;
    probe.playsInline = true;

    const finalize = (duration: number, width: number, height: number, src: string) => {
      const safeDur = Math.max(0.2, Number.isFinite(duration) && duration > 0 ? duration : 5);
      const asset: ProjectAsset = {
        id: createId('vidasset'),
        name: file.name.replace(/\.[^.]+$/, '') || 'Video',
        mimeType: file.type || 'video/mp4',
        src,
        width: width || 1280,
        height: height || 720,
        duration: Number(safeDur.toFixed(3)),
        source: 'upload',
        createdAt: Date.now(),
      };
      const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
      const outPoint = roundTo(inPoint + safeDur, 3);
      const layer = createVideoLayer(asset, safeDur, { inPoint, outPoint });
      commitProject((p) => ({
        ...p,
        duration: Math.max(p.duration, Math.min(MAX_COMPOSITION_DURATION, outPoint)),
        assets: [...p.assets, asset],
        layers: [...p.layers, layer],
      }));
      selectSingleLayer(layer.id);
      showToast(`Imported video "${asset.name}" (${safeDur.toFixed(1)}s)`);
    };

    let finished = false;
    const onMeta = () => {
      if (finished) return;
      finished = true;
      const dur = probe.duration;
      const w = probe.videoWidth;
      const h = probe.videoHeight;
      if (file.size <= 6 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          URL.revokeObjectURL(objectUrl);
          finalize(dur, w, h, String(reader.result || ''));
        };
        reader.onerror = () => finalize(dur, w, h, objectUrl);
        reader.readAsDataURL(file);
      } else {
        finalize(dur, w, h, objectUrl);
      }
    };

    probe.addEventListener('loadedmetadata', onMeta, { once: true });
    probe.addEventListener('error', () => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(objectUrl);
      showToast('Could not read video metadata. Try MP4 or WebM.');
    }, { once: true });
    probe.src = objectUrl;
  };

  const handleUploadAudio = (file: File, startTime?: number) => {
    const objectUrl = URL.createObjectURL(file);
    const probe = document.createElement('audio');
    probe.preload = 'metadata';

    const finalize = (duration: number, src: string) => {
      const safeDur = Math.max(0.2, Number.isFinite(duration) && duration > 0 ? duration : 5);
      const asset: ProjectAsset = {
        id: createId('audasset'),
        name: file.name.replace(/\.[^.]+$/, '') || 'Audio',
        mimeType: file.type || 'audio/wav',
        src,
        width: 0,
        height: 0,
        duration: Number(safeDur.toFixed(3)),
        source: 'upload',
        createdAt: Date.now(),
      };
      const inPoint = startTime !== undefined ? Math.max(0, roundTo(startTime, 3)) : 0;
      const outPoint = roundTo(inPoint + safeDur, 3);
      const layer = createAudioLayer(asset, safeDur, { inPoint, outPoint });
      commitProject((p) => ({
        ...p,
        duration: Math.max(p.duration, Math.min(MAX_COMPOSITION_DURATION, outPoint)),
        assets: [...p.assets, asset],
        layers: [...p.layers, layer],
      }));
      selectSingleLayer(layer.id);
      showToast(`Imported audio "${asset.name}" (${safeDur.toFixed(1)}s)`);
    };

    let finished = false;
    const onMeta = () => {
      if (finished) return;
      finished = true;
      const dur = probe.duration;
      if (file.size <= 6 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          URL.revokeObjectURL(objectUrl);
          finalize(dur, String(reader.result || ''));
        };
        reader.onerror = () => finalize(dur, objectUrl);
        reader.readAsDataURL(file);
      } else {
        finalize(dur, objectUrl);
      }
    };

    probe.addEventListener('loadedmetadata', onMeta, { once: true });
    probe.addEventListener('error', () => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(objectUrl);
      showToast('Could not read audio metadata. Try MP3, WAV, or OGG.');
    }, { once: true });
    probe.src = objectUrl;
  };

  // Layer transform & keyframe handlers
  const handleUpdateLayerMeta = (
    layerId: string,
    patch: Partial<Pick<Layer, 'name' | 'inPoint' | 'outPoint'>>,
  ) => {
    commitProject((p) => {
      const nextDur =
        typeof patch.outPoint === 'number' && patch.outPoint > p.duration
          ? Math.min(MAX_COMPOSITION_DURATION, Number(patch.outPoint.toFixed(3)))
          : p.duration;
      return {
        ...p,
        duration: nextDur,
        layers: p.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
      };
    });
  };

  const handleUpdateClipRange = (layerId: string, patch: ClipDragPatch, commit: boolean) => {
    applyDragUpdate((p) => {
      const candidateDur = patch.nextCompositionDuration ?? Math.max(p.duration, patch.outPoint);
      const nextDuration =
        candidateDur > p.duration
          ? Math.min(MAX_COMPOSITION_DURATION, Number(candidateDur.toFixed(3)))
          : p.duration;
      return {
        ...p,
        duration: nextDuration,
        layers: p.layers.map((l) => {
          if (l.id !== layerId) return l;
          if ((l.type === 'video' || l.type === 'audio') && patch.contentPatch) {
            return {
              ...l,
              inPoint: patch.inPoint,
              outPoint: patch.outPoint,
              content: { ...l.content, ...patch.contentPatch },
            } as Layer;
          }
          return {
            ...l,
            inPoint: patch.inPoint,
            outPoint: patch.outPoint,
          };
        }),
      };
    }, commit);
  };

  const handleSetLayerPropValue = (
    layerId: string,
    prop: LayerAnimatableProperty,
    rawVal: number,
  ) => {
    const value = roundTo(rawVal, 3);
    patchProjectLive((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId) return l;
        const existingTrack = l.keyframes[prop];
        if (existingTrack && existingTrack.length > 0) {
          return {
            ...l,
            keyframes: {
              ...l.keyframes,
              [prop]: upsertKeyframe(existingTrack, currentTime, value, 'easeInOut', p.duration),
            },
          };
        }
        return {
          ...l,
          transform: { ...l.transform, [prop]: value },
        };
      }),
    }));
  };

  const handleDragLayerMove = (layerId: string, x: number, y: number, commit: boolean) => {
    const apply = commit ? commitProject : patchProjectLive;
    apply((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked) return l;
        const hasX = Boolean(l.keyframes.x?.length);
        const hasY = Boolean(l.keyframes.y?.length);
        return {
          ...l,
          transform: {
            ...l.transform,
            x: hasX ? l.transform.x : x,
            y: hasY ? l.transform.y : y,
          },
          keyframes: {
            ...l.keyframes,
            ...(hasX ? { x: upsertKeyframe(l.keyframes.x, currentTime, x, 'easeInOut', p.duration) } : {}),
            ...(hasY ? { y: upsertKeyframe(l.keyframes.y, currentTime, y, 'easeInOut', p.duration) } : {}),
          },
        };
      }),
    }));
  };

  const handleToggleLayerKeyframe = (layerId: string, prop: LayerAnimatableProperty) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId) return l;
        const track = l.keyframes[prop] ?? [];
        const match = findKeyframeAtTime(track, currentTime);
        if (match) {
          const next = removeKeyframe(track, match.id);
          return { ...l, keyframes: { ...l.keyframes, [prop]: next } };
        }
        const evalVal = evaluateLayer(l, currentTime).transform[prop];
        const next = upsertKeyframe(track, currentTime, evalVal, 'easeInOut', p.duration);
        const added = findKeyframeAtTime(next, currentTime);
        if (added) {
          setSelectedKeyframe({
            target: 'layer',
            layerId,
            property: prop,
            keyframeId: added.id,
          });
        }
        return { ...l, keyframes: { ...l.keyframes, [prop]: next } };
      }),
    }));
  };

  const handleUpdateLayerContent = (
    layerId: string,
    patch: Record<string, unknown>,
    commit = false,
  ) => {
    const apply = commit ? commitProject : patchProjectLive;
    apply((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId) return l;
        return { ...l, content: { ...l.content, ...patch } } as Layer;
      }),
    }));
  };

  const handleSetCameraPropValue = (prop: CameraAnimatableProperty, rawVal: number) => {
    const value = roundTo(rawVal, 3);
    patchProjectLive((p) => {
      const track = p.camera.keyframes[prop];
      if (track && track.length > 0) {
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: upsertKeyframe(track, currentTime, value, 'easeInOut', p.duration),
            },
          },
        };
      }
      return {
        ...p,
        camera: { ...p.camera, [prop]: value },
      };
    });
  };

  const handleToggleCameraKeyframe = (prop: CameraAnimatableProperty) => {
    commitProject((p) => {
      const track = p.camera.keyframes[prop] ?? [];
      const match = findKeyframeAtTime(track, currentTime);
      if (match) {
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: { ...p.camera.keyframes, [prop]: removeKeyframe(track, match.id) },
          },
        };
      }
      const evalVal = evaluateCamera(p.camera, currentTime)[prop];
      const next = upsertKeyframe(track, currentTime, evalVal, 'easeInOut', p.duration);
      const added = findKeyframeAtTime(next, currentTime);
      if (added) {
        setSelectedKeyframe({ target: 'camera', property: prop, keyframeId: added.id });
      }
      return {
        ...p,
        camera: { ...p.camera, keyframes: { ...p.camera.keyframes, [prop]: next } },
      };
    });
  };

  const handleResetCamera = () => {
    commitProject((p) => {
      const defaults: Record<CameraAnimatableProperty, number> = {
        x: 0,
        y: 0,
        z: 10.6,
        targetX: 0,
        targetY: 0,
        fov: 45,
      };
      const nextKeyframes = { ...p.camera.keyframes };
      for (const prop of Object.keys(defaults) as CameraAnimatableProperty[]) {
        const track = nextKeyframes[prop];
        if (track && track.length > 0) {
          nextKeyframes[prop] = upsertKeyframe(
            track,
            currentTime,
            defaults[prop],
            'easeInOut',
            p.duration,
          );
        }
      }
      return {
        ...p,
        camera: {
          ...defaults,
          keyframes: nextKeyframes,
        },
      };
    });
    showToast('Camera framing reset (keyframes preserved)');
  };

  const handleAddKeyframeAtPlayhead = () => {
    if (selectedLayer) {
      handleToggleLayerKeyframe(selectedLayer.id, 'z');
      showToast(`Toggled Depth Z keyframe at ${currentTime.toFixed(2)}s`);
    } else {
      handleToggleCameraKeyframe('z');
      showToast(`Toggled Camera Z keyframe at ${currentTime.toFixed(2)}s`);
    }
  };

  const handleMoveKeyframe = (ref: SelectedKeyframeRef, newTime: number, commit: boolean) => {
    applyDragUpdate((p) => {
      if (ref.target === 'camera') {
        const prop = ref.property as CameraAnimatableProperty;
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: moveKeyframe(p.camera.keyframes[prop], ref.keyframeId, newTime, p.duration),
            },
          },
        };
      }
      const prop = ref.property as LayerAnimatableProperty;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === ref.layerId
            ? {
                ...l,
                keyframes: {
                  ...l.keyframes,
                  [prop]: moveKeyframe(l.keyframes[prop], ref.keyframeId, newTime, p.duration),
                },
              }
            : l,
        ),
      };
    }, commit);
  };

  const handleTogglePropKeyframe = (
    target: 'layer' | 'camera',
    prop: LayerAnimatableProperty | CameraAnimatableProperty,
  ) => {
    if (target === 'camera') {
      handleToggleCameraKeyframe(prop as CameraAnimatableProperty);
    } else if (selectedLayer) {
      handleToggleLayerKeyframe(selectedLayer.id, prop as LayerAnimatableProperty);
    }
  };

  const handleUpdateKeyframePoint = (
    ref: SelectedKeyframeRef,
    newTime: number,
    newValue: number,
    commit: boolean,
  ) => {
    applyDragUpdate((p) => {
      if (ref.target === 'camera') {
        const prop = ref.property as CameraAnimatableProperty;
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: updateKeyframePoint(
                p.camera.keyframes[prop],
                ref.keyframeId,
                newTime,
                newValue,
                p.duration,
              ),
            },
          },
        };
      }
      const prop = ref.property as LayerAnimatableProperty;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === ref.layerId
            ? {
                ...l,
                keyframes: {
                  ...l.keyframes,
                  [prop]: updateKeyframePoint(
                    l.keyframes[prop],
                    ref.keyframeId,
                    newTime,
                    newValue,
                    p.duration,
                  ),
                },
              }
            : l,
        ),
      };
    }, commit);
  };

  const handleUpdateKeyframeBezier = (
    ref: SelectedKeyframeRef,
    bezier: BezierTuple,
    commit: boolean,
  ) => {
    applyDragUpdate((p) => {
      if (ref.target === 'camera') {
        const prop = ref.property as CameraAnimatableProperty;
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: updateKeyframeBezier(p.camera.keyframes[prop], ref.keyframeId, bezier),
            },
          },
        };
      }
      const prop = ref.property as LayerAnimatableProperty;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === ref.layerId
            ? {
                ...l,
                keyframes: {
                  ...l.keyframes,
                  [prop]: updateKeyframeBezier(l.keyframes[prop], ref.keyframeId, bezier),
                },
              }
            : l,
        ),
      };
    }, commit);
  };

  const handleUpdateKeyframeEasing = (
    ref: SelectedKeyframeRef,
    easing: EasingType,
    bezier?: BezierTuple,
  ) => {
    commitProject((p) => {
      if (ref.target === 'camera') {
        const prop = ref.property as CameraAnimatableProperty;
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: updateKeyframeEasing(p.camera.keyframes[prop], ref.keyframeId, easing, bezier),
            },
          },
        };
      }
      const prop = ref.property as LayerAnimatableProperty;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === ref.layerId
            ? {
                ...l,
                keyframes: {
                  ...l.keyframes,
                  [prop]: updateKeyframeEasing(l.keyframes[prop], ref.keyframeId, easing, bezier),
                },
              }
            : l,
        ),
      };
    });
  };

  const handleDeleteKeyframe = (ref: SelectedKeyframeRef) => {
    commitProject((p) => {
      if (ref.target === 'camera') {
        const prop = ref.property as CameraAnimatableProperty;
        return {
          ...p,
          camera: {
            ...p.camera,
            keyframes: {
              ...p.camera.keyframes,
              [prop]: removeKeyframe(p.camera.keyframes[prop], ref.keyframeId),
            },
          },
        };
      }
      const prop = ref.property as LayerAnimatableProperty;
      return {
        ...p,
        layers: p.layers.map((l) =>
          l.id === ref.layerId
            ? {
                ...l,
                keyframes: {
                  ...l.keyframes,
                  [prop]: removeKeyframe(l.keyframes[prop], ref.keyframeId),
                },
              }
            : l,
        ),
      };
    });
    setSelectedKeyframe(null);
  };

  // Layer list actions
  const handleToggleVisibility = (id: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)),
    }));
  };

  const handleToggleLock = (id: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)),
    }));
  };

  const handleMoveLayerOrder = (id: string, dir: 'up' | 'down') => {
    commitProject((p) => {
      const idx = p.layers.findIndex((l) => l.id === id);
      if (idx === -1) return p;
      const target = dir === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= p.layers.length) return p;
      const next = [...p.layers];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...p, layers: next };
    });
  };

  const handleDuplicateLayer = (id: string) => {
    const src = project.layers.find((l) => l.id === id);
    if (!src) return;
    const copy = cloneLayerWithNewId(src, 0.4, -0.3);
    commitProject((p) => ({ ...p, layers: [...p.layers, copy] }));
    selectSingleLayer(copy.id);
    showToast(`Duplicated "${src.name}"`);
  };

  const handleDeleteLayer = (id: string) => {
    commitProject((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== id) }));
    setSelectedLayerIds((prev) => {
      const next = prev.filter((item) => item !== id);
      if (selectedLayerId === id) {
        setSelectedLayerId(next.length > 0 ? next[next.length - 1] : null);
      }
      return next;
    });
    if (selectedKeyframe?.layerId === id) setSelectedKeyframe(null);
  };

  const getActiveLayerIds = () => {
    if (selectedLayerIds.length > 0) {
      const validSet = new Set(project.layers.map((l) => l.id));
      const filtered = selectedLayerIds.filter((id) => validSet.has(id));
      if (filtered.length > 0) return filtered;
    }
    return selectedLayerId ? [selectedLayerId] : [];
  };

  const handleCopySelected = (targetIdOverride?: string) => {
    const activeIds = getActiveLayerIds();
    const effectiveIds =
      targetIdOverride && !activeIds.includes(targetIdOverride)
        ? [targetIdOverride]
        : activeIds;
    const ids = new Set(effectiveIds);
    const targets = project.layers.filter((l) => ids.has(l.id));
    if (targets.length === 0) {
      showToast('Select a layer to copy');
      return;
    }
    clipboardRef.current = targets.map((l) => structuredClone(l));
    setClipboardCount(clipboardRef.current.length);
    showToast(`Copied ${targets.length} clip${targets.length === 1 ? '' : 's'}`);
  };

  const handleCutSelected = (targetIdOverride?: string) => {
    const activeIds = getActiveLayerIds();
    const effectiveIds =
      targetIdOverride && !activeIds.includes(targetIdOverride)
        ? [targetIdOverride]
        : activeIds;
    const ids = new Set(effectiveIds);
    const targets = project.layers.filter((l) => ids.has(l.id));
    if (targets.length === 0) return;
    clipboardRef.current = targets.map((l) => structuredClone(l));
    setClipboardCount(clipboardRef.current.length);
    commitProject((p) => ({ ...p, layers: p.layers.filter((l) => !ids.has(l.id)) }));
    selectSingleLayer(null);
    if (selectedKeyframe?.layerId && ids.has(selectedKeyframe.layerId)) {
      setSelectedKeyframe(null);
    }
    showToast(`Cut ${targets.length} clip${targets.length === 1 ? '' : 's'}`);
  };

  const handlePasteAtTime = (targetTime: number) => {
    if (clipboardRef.current.length === 0) {
      showToast('Clipboard is empty');
      return;
    }
    const res = pasteLayersAtTime(clipboardRef.current, targetTime, project.layers, {
      fps: project.fps,
      snap: true,
    });
    if (!res) return;
    commitProject((p) => ({
      ...p,
      duration: Math.max(p.duration, Math.min(MAX_COMPOSITION_DURATION, res.maxOut)),
      layers: res.layers,
    }));
    const newIds = res.pasted.map((c) => c.id);
    setSelectedLayerIds(newIds);
    setSelectedLayerId(newIds[newIds.length - 1] ?? null);
    showToast(`Pasted ${res.pasted.length} clip${res.pasted.length === 1 ? '' : 's'} at ${res.pasted[0].inPoint.toFixed(2)}s`);
  };

  const handlePasteClipboard = () => {
    handlePasteAtTime(currentTime);
  };

  const handleDuplicateSelected = (targetIdOverride?: string) => {
    const activeIds = getActiveLayerIds();
    const effectiveIds =
      targetIdOverride && !activeIds.includes(targetIdOverride)
        ? [targetIdOverride]
        : activeIds;
    if (effectiveIds.length === 0) return;
    const res = duplicateLayersBeside(project.layers, effectiveIds);
    if (!res) return;
    commitProject((p) => ({
      ...p,
      duration: Math.max(p.duration, Math.min(MAX_COMPOSITION_DURATION, res.maxOut)),
      layers: res.layers,
    }));
    const newIds = res.duplicated.map((c) => c.id);
    setSelectedLayerIds(newIds);
    setSelectedLayerId(newIds[newIds.length - 1] ?? null);
    showToast(
      `Duplicated ${res.duplicated.length} clip${res.duplicated.length === 1 ? '' : 's'} beside original`,
    );
  };

  const handlePasteAttributes = (targetIdOverride?: string) => {
    if (clipboardRef.current.length === 0) {
      showToast('Copy a clip first to paste its attributes');
      return;
    }
    const activeIds = getActiveLayerIds();
    const effectiveIds =
      targetIdOverride && !activeIds.includes(targetIdOverride)
        ? [targetIdOverride]
        : activeIds;
    if (effectiveIds.length === 0) return;
    const sourceClip = clipboardRef.current[0];
    const res = pasteAttributesToLayers(sourceClip, project.layers, effectiveIds);
    if (res.updatedCount === 0) return;
    commitProject((p) => ({ ...p, layers: res.layers }));
    showToast(`Pasted attributes from "${sourceClip.name}"`);
  };

  const handleFocusProperties = (targetLayerId?: string) => {
    if (targetLayerId && !getActiveLayerIds().includes(targetLayerId)) {
      selectSingleLayer(targetLayerId);
    }
    if (window.innerWidth < 768) {
      setMobilePanel('properties');
      return;
    }
    if (window.innerWidth < 1024) {
      setTabletPropertiesOpen(true);
    }
    setPropertiesPulse(true);
    window.setTimeout(() => setPropertiesPulse(false), 900);
    propertiesContainerRef.current?.scrollIntoView({ block: 'nearest' });
  };

  const handleDeleteSelected = (targetIdOverride?: string) => {
    if (!targetIdOverride && selectedKeyframe) {
      handleDeleteKeyframe(selectedKeyframe);
      showToast('Deleted selected keyframe');
      return;
    }
    const activeIds = getActiveLayerIds();
    const ids =
      targetIdOverride && !activeIds.includes(targetIdOverride)
        ? [targetIdOverride]
        : activeIds;
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    commitProject((p) => ({ ...p, layers: p.layers.filter((l) => !idSet.has(l.id)) }));
    selectSingleLayer(null);
    if (selectedKeyframe?.layerId && idSet.has(selectedKeyframe.layerId)) {
      setSelectedKeyframe(null);
    }
    showToast(`Deleted ${ids.length} clip${ids.length === 1 ? '' : 's'}`);
  };

  const handleSelectAllLayers = () => {
    if (project.layers.length === 0) return;
    const allIds = project.layers.map((l) => l.id);
    setSelectedLayerIds(allIds);
    setSelectedLayerId(allIds[allIds.length - 1] ?? null);
    showToast(`Selected all ${allIds.length} layers`);
  };

  const handleDeselectAll = () => {
    selectSingleLayer(null);
    setSelectedKeyframe(null);
  };

  const handleSplitSelectedLayer = () => {
    if (!selectedLayerId) {
      showToast('Select a layer to split at playhead');
      return;
    }
    const result = splitLayerAtTime(project.layers, selectedLayerId, currentTime);
    if (!result) {
      showToast('Move playhead inside the selected layer clip to split');
      return;
    }
    commitProject((p) => ({ ...p, layers: result.layers }));
    selectSingleLayer(result.newLayerId);
    showToast(`Split layer at ${currentTime.toFixed(2)}s`);
  };

  const handleGroupSelectedLayers = () => {
    const ids = getActiveLayerIds();
    if (ids.length < 2) {
      showToast('Select 2 or more layers to group (Shift+Click or Ctrl/Cmd+A)');
      return;
    }
    const res = groupLayers(project.layers, ids);
    if (!res) return;
    commitProject((p) => ({ ...p, layers: res.layers }));
    showToast(`Grouped ${ids.length} layers`);
  };

  const handleUngroupSelectedLayers = () => {
    const ids = getActiveLayerIds();
    if (ids.length === 0) return;
    const res = ungroupLayers(project.layers, ids);
    if (res.ungroupedCount === 0) {
      showToast('Selected layer is not part of a group');
      return;
    }
    commitProject((p) => ({ ...p, layers: res.layers }));
    showToast(`Ungrouped ${res.ungroupedCount} layers`);
  };

  const handleStepFrames = (deltaFrames: number) => {
    const frameDur = 1 / (project.fps || 30);
    setIsPlaying(false);
    setCurrentTime((t) => Math.max(0, Math.min(project.duration, roundTo(t + deltaFrames * frameDur, 3))));
  };

  const handleJumpKeyframe = (dir: -1 | 1) => {
    const target = findAdjacentKeyframeTime(project, selectedLayerId, currentTime, dir);
    if (target === null) {
      showToast(dir === -1 ? 'No earlier keyframe' : 'No later keyframe');
      return;
    }
    setIsPlaying(false);
    setCurrentTime(target);
  };

  const handleAddKeyframesForSelected = () => {
    if (!selectedLayer) {
      handleToggleCameraKeyframe('z');
      showToast(`Toggled Camera Z keyframe at ${currentTime.toFixed(2)}s`);
      return;
    }
    const targetId = selectedLayer.id;
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== targetId) return l;
        const evalTransform = evaluateLayer(l, currentTime).transform;
        const nextKf = { ...l.keyframes };
        for (const prop of LAYER_ANIMATABLE_PROPS) {
          nextKf[prop] = upsertKeyframe(
            nextKf[prop] ?? [],
            currentTime,
            evalTransform[prop],
            'easeInOut',
            p.duration,
          );
        }
        return { ...l, keyframes: nextKf };
      }),
    }));
    showToast(`Added transform keyframes for "${selectedLayer.name}"`);
  };

  const handleNudgeCamera = (dx: number, dy: number) => {
    commitProject((p) => {
      const nextX = roundTo(p.camera.x + dx, 2);
      const nextY = roundTo(p.camera.y + dy, 2);
      const nextTargetX = roundTo(p.camera.targetX + dx, 2);
      const nextTargetY = roundTo(p.camera.targetY + dy, 2);
      return {
        ...p,
        camera: {
          ...p.camera,
          x: nextX,
          y: nextY,
          targetX: nextTargetX,
          targetY: nextTargetY,
        },
      };
    });
  };

  const handleOpenRenameLayer = (targetIdOverride?: string) => {
    const target =
      (targetIdOverride ? project.layers.find((l) => l.id === targetIdOverride) : null) ??
      selectedLayer;
    if (!target) {
      showToast('Select a layer to rename');
      return;
    }
    setRenameLayerModal({ id: target.id, name: target.name });
  };

  const handleConfirmRenameLayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameLayerModal) return;
    const trimmed = renameLayerModal.name.trim();
    if (trimmed) {
      handleUpdateLayerMeta(renameLayerModal.id, { name: trimmed });
      showToast(`Renamed layer to "${trimmed}"`);
    }
    setRenameLayerModal(null);
  };

  const handleChangeRatio = (aspectRatio: AspectRatio) => {
    commitProject((p) => ({ ...p, aspectRatio }));
  };

  const handleChangeBackground = (background: ProjectBackground) => {
    patchProjectLive((p) => ({ ...p, background }));
  };

  const handleChangeDuration = (duration: number) => {
    const safeDur = Math.max(1, Math.min(MAX_COMPOSITION_DURATION, duration));
    commitProject((p) => extendCompositionDurationNonDestructive(p, safeDur));
    setCurrentTime((t) => Math.min(t, safeDur));
  };

  const handleChangeFps = (fps: number) => {
    const safeFps = Math.max(20, Math.min(60, Math.round(fps)));
    commitProject((p) => ({ ...p, fps: safeFps }));
    showToast(`Timeline frame rate set to ${safeFps} fps`);
  };

  const handleCreateGroupFromContext = (clickedTime: number) => {
    const ids = getActiveLayerIds();
    const res = createGroupFromSelectionOrNew(project.layers, ids, clickedTime, {
      fps: project.fps,
      snap: true,
    });
    commitProject((p) => ({
      ...p,
      duration: res.maxOut ? Math.max(p.duration, res.maxOut) : p.duration,
      layers: res.layers,
    }));
    if (res.createdLayerId) {
      selectSingleLayer(res.createdLayerId);
      showToast('Created new Group container on timeline');
    } else {
      showToast(`Grouped ${res.groupedCount} clip${res.groupedCount === 1 ? '' : 's'}`);
    }
  };

  const handleContextAction = (
    action: TimelineMenuAction,
    clickedTime: number,
    layerId?: string,
  ) => {
    switch (action) {
      case 'cut':
        handleCutSelected(layerId);
        break;
      case 'copy':
        handleCopySelected(layerId);
        break;
      case 'duplicate':
        handleDuplicateSelected(layerId);
        break;
      case 'delete':
        handleDeleteSelected(layerId);
        break;
      case 'rename':
        handleOpenRenameLayer(layerId);
        break;
      case 'pasteAttributes':
        handlePasteAttributes(layerId);
        break;
      case 'properties':
        handleFocusProperties(layerId);
        break;
      case 'pasteAtClick':
        handlePasteAtTime(clickedTime);
        break;
      case 'pasteAtPlayhead':
        handlePasteAtTime(currentTime);
        break;
      case 'addImage':
        pendingMediaInsertTimeRef.current = clickedTime;
        ctxImageInputRef.current?.click();
        break;
      case 'addVideo':
        pendingMediaInsertTimeRef.current = clickedTime;
        ctxVideoInputRef.current?.click();
        break;
      case 'addAudio':
        pendingMediaInsertTimeRef.current = clickedTime;
        ctxAudioInputRef.current?.click();
        break;
      case 'addText':
        handleAddText(clickedTime);
        break;
      case 'addShape':
        handleAddShape('roundedRect', clickedTime);
        break;
      case 'addComposition':
        handleAddComposition(clickedTime);
        break;
      case 'createGroup':
        handleCreateGroupFromContext(clickedTime);
        break;
      case 'timelineSettings':
        break;
    }
  };

  const handleSaveNow = async () => {
    setSaveState('saving');
    try {
      const thumbnail = captureThumbnailRef.current?.() ?? project.thumbnail;
      const saved = await saveProjectToDb({
        ...project,
        ...(thumbnail ? { thumbnail } : {}),
      });
      setHistory((prev) => replacePresent(prev, saved));
      setSavedProjects(await listProjectsFromDb());
      setSaveState('saved');
      showToast('Project saved locally in IndexedDB');
    } catch {
      setSaveState('unsaved');
      showToast('Could not access browser storage');
    }
  };

  const handleCreateProject = async (options: {
    name: string;
    aspectRatio: AspectRatio;
    resolution: ResolutionPreset;
  }) => {
    const fresh = createBlankProject(options);
    try {
      const saved = await saveProjectToDb(fresh, { setActive: true });
      setHistory(createHistory(saved, 50));
      setSavedProjects(await listProjectsFromDb());
      setSaveState('saved');
    } catch {
      setHistory(createHistory(fresh, 50));
      setSaveState('unsaved');
    }
    selectSingleLayer(null);
    setSelectedKeyframe(null);
    setCurrentTime(0);
    setIsPlaying(false);
    setPenMode('none');
    setStageTool('select');
    setTimelineViewMode('timeline');
    setMobilePanel(null);
    setShowProjects(false);
    setShowNewProjectModal(false);
    setSidebarTab(window.innerWidth >= 1024 ? 'media' : null);
    setActiveView('editor');
    showToast(`Created "${fresh.name}"`);
  };

  const handleNewProject = () => {
    setShowProjects(false);
    setShowNewProjectModal(true);
  };

  const handleLoadProject = async (id: string) => {
    try {
      const loaded = await loadProjectFromDb(id);
      if (!loaded) {
        showToast('Project could not be found in local storage');
        return;
      }
      const valid = validateProject(loaded);
      if (!valid.ok) {
        showToast(valid.error);
        return;
      }
      setHistory(createHistory(valid.project, 50));
      selectSingleLayer(valid.project.layers[valid.project.layers.length - 1]?.id ?? null);
      setSelectedKeyframe(null);
      setCurrentTime(0);
      setIsPlaying(false);
      setPenMode('none');
      setStageTool('select');
      setMobilePanel(null);
      setSaveState('saved');
      setShowProjects(false);
      setSidebarTab(window.innerWidth >= 1024 ? 'media' : null);
      setActiveView('editor');
      showToast(`Opened "${valid.project.name}"`);
    } catch {
      showToast('Failed to open saved project');
    }
  };

  const handleGoHome = async () => {
    setIsPlaying(false);
    window.clearTimeout(saveTimerRef.current);
    setReturningHome(true);
    try {
      const captured = captureThumbnailRef.current?.();
      const thumbnail = captured ?? project.thumbnail;
      const toSave: Project = {
        ...project,
        ...(thumbnail ? { thumbnail } : {}),
      };
      await saveProjectToDb(toSave, { setActive: false });
      await clearLastActiveProject();
      setSavedProjects(await listProjectsFromDb());
      setSaveState('saved');
    } catch {
      setSaveState('unsaved');
      showToast('Could not save before leaving — check browser storage');
    } finally {
      setReturningHome(false);
      setPenMode('none');
      setMobilePanel(null);
      setShowExport(false);
      setShowProjects(false);
      setActiveView('home');
    }
  };

  const handleRenameProject = async (id: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await renameProjectInDb(id, trimmed);
    if (id === project.id) {
      patchProjectLive((p) => ({ ...p, name: trimmed }));
    }
    setSavedProjects(await listProjectsFromDb());
    showToast(`Renamed to "${trimmed}"`);
  };

  const handleDuplicateProject = async (id: string) => {
    const dup = await duplicateProjectInDb(id);
    if (!dup) return;
    setSavedProjects(await listProjectsFromDb());
    showToast(`Duplicated "${dup.name}"`);
  };

  const handleDeleteProject = async (id: string) => {
    await deleteProjectFromDb(id);
    setSavedProjects(await listProjectsFromDb());
    showToast('Deleted saved project');
  };

  const handleExportJson = () => {
    const json = serializeProject(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = project.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'project';
    link.href = url;
    link.download = `${safeName}.dcreate.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded project JSON file');
  };

  const handleImportProjectJson = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const validated = validateProject(parsed);
    if (!validated.ok) throw new Error(validated.error);
    try {
      const saved = await saveProjectToDb(validated.project, { setActive: true });
      setHistory(createHistory(saved, 50));
      setSavedProjects(await listProjectsFromDb());
      setSaveState('saved');
    } catch {
      setHistory(createHistory(validated.project, 50));
      setSaveState('unsaved');
    }
    selectSingleLayer(validated.project.layers[validated.project.layers.length - 1]?.id ?? null);
    setSelectedKeyframe(null);
    setCurrentTime(0);
    setIsPlaying(false);
    setPenMode('none');
    setStageTool('select');
    setMobilePanel(null);
    setShowProjects(false);
    setSidebarTab(window.innerWidth >= 1024 ? 'media' : null);
    setActiveView('editor');
    showToast(`Imported "${validated.project.name}"`);
  };

  const handleImportPresetJson = async (file: File) => {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const validated = validateJsonPreset(parsed);
    if (!validated.ok) throw new Error(validated.error);
    moduleRegistry.register({
      kind: 'preset',
      id: validated.preset.id,
      name: validated.preset.name,
      version: `${validated.preset.schemaVersion}.0.0`,
      description: validated.preset.description,
      preset: validated.preset,
    });
    return validated.preset;
  };

  const toggleSidebarTab = (target: 'media' | 'layers') => {
    setSidebarTab((prev) => {
      const next = prev === target ? null : target;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setTabletPropertiesOpen(false);
      }
      return next;
    });
  };

  const activeContexts = useMemo<ShortcutContext[]>(() => {
    if (activeView === 'home') return ['global', 'home'];
    const ctx: ShortcutContext[] = ['global', 'editor', 'timeline', 'preview'];
    if (timelineViewMode === 'graph') ctx.push('graph');
    if (penMode !== 'none') ctx.push('pen');
    return ctx;
  }, [activeView, timelineViewMode, penMode]);

  const modalOpen =
    showExport ||
    showProjects ||
    showNewProjectModal ||
    shortcutsModal.open ||
    Boolean(renameLayerModal);

  const handleShortcutDispatch = (commandId: string): boolean | void => {
    switch (commandId) {
      case 'general.shortcutsHelp':
        setShortcutsModal((prev) =>
          prev.open && prev.tab === 'reference'
            ? { open: false, tab: 'reference' }
            : { open: true, tab: 'reference' },
        );
        return true;
      case 'general.openSettings':
        setShortcutsModal({ open: true, tab: 'settings' });
        return true;
      case 'general.escape':
        if (renameLayerModal) {
          setRenameLayerModal(null);
          return true;
        }
        if (shortcutsModal.open) {
          setShortcutsModal((prev) => ({ ...prev, open: false }));
          return true;
        }
        if (showNewProjectModal) {
          setShowNewProjectModal(false);
          return true;
        }
        if (showProjects) {
          setShowProjects(false);
          return true;
        }
        if (showExport) {
          setShowExport(false);
          return true;
        }
        if (penMode !== 'none') {
          setPenMode('none');
          showToast('Exited Pen Tool');
          return true;
        }
        if (stageTool !== 'select') {
          setStageTool('select');
          return true;
        }
        if (mobilePanel !== null) {
          setMobilePanel(null);
          return true;
        }
        return false;

      case 'project.new':
        handleNewProject();
        return true;
      case 'project.open':
        void (async () => {
          try {
            setSavedProjects(await listProjectsFromDb());
          } catch {
            // keep existing
          }
          setShowProjects(true);
        })();
        return true;
      case 'project.save':
        void handleSaveNow();
        return true;
      case 'project.home':
        void handleGoHome();
        return true;

      case 'edit.undo':
        if (canUndo(history)) {
          setHistory((h) => undoHistory(h));
          showToast('Undid last change');
        }
        return true;
      case 'edit.redo':
        if (canRedo(history)) {
          setHistory((h) => redoHistory(h));
          showToast('Redid change');
        }
        return true;
      case 'edit.cut':
        handleCutSelected();
        return true;
      case 'edit.copy':
        handleCopySelected();
        return true;
      case 'edit.paste':
        handlePasteClipboard();
        return true;
      case 'edit.duplicate':
        handleDuplicateSelected();
        return true;
      case 'edit.delete':
        handleDeleteSelected();
        return true;
      case 'edit.selectAll':
        handleSelectAllLayers();
        return true;
      case 'edit.deselectAll':
        handleDeselectAll();
        return true;

      case 'timeline.playPause':
        setIsPlaying((p) => !p);
        return true;
      case 'timeline.prevFrame':
        handleStepFrames(-1);
        return true;
      case 'timeline.nextFrame':
        handleStepFrames(1);
        return true;
      case 'timeline.prev10Frames':
        handleStepFrames(-10);
        return true;
      case 'timeline.next10Frames':
        handleStepFrames(10);
        return true;
      case 'timeline.firstFrame':
        setIsPlaying(false);
        setCurrentTime(0);
        return true;
      case 'timeline.lastFrame':
        setIsPlaying(false);
        setCurrentTime(project.duration);
        return true;
      case 'timeline.splitLayer':
        handleSplitSelectedLayer();
        return true;
      case 'timeline.zoomIn':
        timelineRef.current?.zoomIn();
        return true;
      case 'timeline.zoomOut':
        timelineRef.current?.zoomOut();
        return true;
      case 'timeline.fitView':
        timelineRef.current?.fitView();
        return true;
      case 'timeline.toggleGraph':
        setTimelineViewMode((m) => (m === 'graph' ? 'timeline' : 'graph'));
        return true;

      case 'layer.rename':
        handleOpenRenameLayer();
        return true;
      case 'layer.group':
        handleGroupSelectedLayers();
        return true;
      case 'layer.ungroup':
        handleUngroupSelectedLayers();
        return true;
      case 'layer.bringForward':
        if (selectedLayerId) handleMoveLayerOrder(selectedLayerId, 'up');
        return true;
      case 'layer.sendBackward':
        if (selectedLayerId) handleMoveLayerOrder(selectedLayerId, 'down');
        return true;
      case 'layer.toggleVisible':
        if (selectedLayerId) handleToggleVisibility(selectedLayerId);
        return true;
      case 'layer.toggleLock':
        if (selectedLayerId) handleToggleLock(selectedLayerId);
        return true;

      case 'anim.addKeyframe':
        handleAddKeyframesForSelected();
        return true;
      case 'anim.prevKeyframe':
        handleJumpKeyframe(-1);
        return true;
      case 'anim.nextKeyframe':
        handleJumpKeyframe(1);
        return true;

      case 'graph.fitCurve':
        timelineRef.current?.fitGraphCurve();
        return true;
      case 'graph.easeLinear':
        if (timelineRef.current?.applyGraphEasing('linear')) showToast('Curve set to Linear');
        return true;
      case 'graph.easeIn':
        if (timelineRef.current?.applyGraphEasing('easeIn')) showToast('Curve set to Ease In');
        return true;
      case 'graph.easeOut':
        if (timelineRef.current?.applyGraphEasing('easeOut')) showToast('Curve set to Ease Out');
        return true;
      case 'graph.easeInOut':
        if (timelineRef.current?.applyGraphEasing('easeInOut')) showToast('Curve set to Ease In-Out');
        return true;
      case 'graph.easeHold':
        if (timelineRef.current?.applyGraphEasing('hold')) showToast('Curve set to Hold');
        return true;
      case 'graph.easeOvershoot':
        if (timelineRef.current?.applyGraphEasing('bezier', OVERSHOOT_BEZIER)) {
          showToast('Curve set to Overshoot');
        }
        return true;

      case 'tool.pen': {
        setIsPlaying(false);
        const isPath = selectedLayer?.type === 'shape' && selectedLayer.content.shape === 'path';
        setPenMode(isPath ? 'edit' : 'draw');
        if (window.innerWidth < 1024) setSidebarTab(null);
        showToast(isPath ? 'Pen Tool — editing vector path' : 'Pen Tool — click stage to draw');
        return true;
      }
      case 'pen.finishPath':
        stageRef.current?.penFinishPath();
        return true;
      case 'pen.undoPoint':
        stageRef.current?.penUndoOrDeletePoint();
        return true;
      case 'pen.toggleClose':
        stageRef.current?.penToggleClosed();
        return true;
      case 'pen.addPoint':
        stageRef.current?.penInsertPoint();
        return true;

      case 'camera.reset':
        handleResetCamera();
        return true;
      case 'camera.addKeyframe':
        handleToggleCameraKeyframe('z');
        showToast(`Toggled Camera Z keyframe at ${currentTime.toFixed(2)}s`);
        return true;
      case 'camera.nudgeLeft':
        handleNudgeCamera(-0.4, 0);
        return true;
      case 'camera.nudgeRight':
        handleNudgeCamera(0.4, 0);
        return true;
      case 'camera.nudgeUp':
        handleNudgeCamera(0, 0.4);
        return true;
      case 'camera.nudgeDown':
        handleNudgeCamera(0, -0.4);
        return true;

      case 'tool.select':
        setPenMode('none');
        setStageTool('select');
        return true;
      case 'tool.text':
        handleAddText();
        return true;
      case 'tool.hand':
        setPenMode('none');
        setStageTool('hand');
        return true;
      case 'preview.fullscreen':
        stageRef.current?.toggleFullscreen();
        return true;
      case 'preview.toggleGrid':
        stageRef.current?.toggleGrid();
        return true;
      case 'preview.toggleLoop':
        setIsLooping((l) => !l);
        return true;

      case 'export.open':
        setIsPlaying(false);
        setShowExport(true);
        return true;

      default:
        return false;
    }
  };

  const keyboardCap = useKeyboardCapability();

  const shortcuts = useShortcutManager({
    activeContexts,
    modalOpen,
    onDispatch: handleShortcutDispatch,
  });

  if (activeView === 'website') {
    return <DownloadWebsite onLaunchApp={() => setActiveView('home')} />;
  }

  if (activeView === 'home') {
    return (
      <>
        <HomeScreen
          projects={savedProjects}
          loading={projectsLoading}
          onCreateProject={handleCreateProject}
          onOpenProject={handleLoadProject}
          onRenameProject={handleRenameProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
          onImportProjectFile={handleImportProjectJson}
          onOpenShortcuts={() => setShortcutsModal({ open: true, tab: 'settings' })}
          onOpenUpdates={() => setShowUpdatesModal(true)}
          onOpenWebsite={() => setActiveView('website')}
          showShortcutsButton={keyboardCap.showShortcutsButton}
          showTabletKeyboardSetting={keyboardCap.showTabletKeyboardSetting}
          tabletKeyboardPreference={keyboardCap.tabletPreference}
          physicalKeyboardDetected={keyboardCap.physicalKeyboardDetected}
          onChangeTabletKeyboardPreference={keyboardCap.setTabletPreference}
        />

        {showUpdatesModal && <UpdateSettingsModal onClose={() => setShowUpdatesModal(false)} />}

        {shortcutsModal.open && (
          <KeyboardShortcutsModal
            isMac={shortcuts.isMac}
            overrides={shortcuts.overrides}
            conflicts={shortcuts.conflicts}
            initialTab={shortcutsModal.tab}
            showTabletKeyboardSetting={keyboardCap.showTabletKeyboardSetting}
            tabletKeyboardPreference={keyboardCap.tabletPreference}
            physicalKeyboardDetected={keyboardCap.physicalKeyboardDetected}
            onChangeTabletKeyboardPreference={keyboardCap.setTabletPreference}
            onClose={() => setShortcutsModal((prev) => ({ ...prev, open: false }))}
            onSetBinding={shortcuts.setBinding}
            onResetShortcut={shortcuts.resetShortcut}
            onResetAll={shortcuts.resetAllShortcuts}
            onExportJson={shortcuts.exportConfigJson}
            onImportJson={shortcuts.importConfigJson}
          />
        )}

        {toast && (
          <div
            role="status"
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-[#182338] border border-[#23E2B8]/50 text-xs font-medium text-[#EEF2F7] shadow-xl whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div
      className="h-dvh w-screen overflow-hidden flex flex-col bg-[#090D16] text-[#EEF2F7]"
      data-layer-count={project.layers.length}
      data-aspect-ratio={project.aspectRatio}
      data-testid="editor-workspace"
    >
      {/* Top Header */}
      <TopBar
        projectName={project.name}
        aspectRatio={project.aspectRatio}
        canUndo={canUndo(history)}
        canRedo={canRedo(history)}
        saveState={saveState}
        returningHome={returningHome}
        isPreviewActive={isPreviewFullscreen}
        onGoHome={handleGoHome}
        onRename={(name) => patchProjectLive((p) => ({ ...p, name }))}
        onChangeRatio={handleChangeRatio}
        onUndo={() => setHistory((h) => undoHistory(h))}
        onRedo={() => setHistory((h) => redoHistory(h))}
        onSaveNow={handleSaveNow}
        onTogglePreview={() => stageRef.current?.toggleFullscreen()}
        onOpenProjects={async () => {
          try {
            setSavedProjects(await listProjectsFromDb());
          } catch {
            // Keep existing list
          }
          setShowProjects(true);
        }}
        onOpenShortcuts={() => setShortcutsModal({ open: true, tab: 'settings' })}
        onOpenUpdates={() => setShowUpdatesModal(true)}
        onOpenExport={() => {
          setIsPlaying(false);
          setShowExport(true);
        }}
        getTooltip={keyboardCap.showShortcutHints ? shortcuts.getTooltip : undefined}
        showShortcutsButton={keyboardCap.showShortcutsButton}
        showTabletKeyboardSetting={keyboardCap.showTabletKeyboardSetting}
        tabletKeyboardPreference={keyboardCap.tabletPreference}
        physicalKeyboardDetected={keyboardCap.physicalKeyboardDetected}
        onChangeTabletKeyboardPreference={keyboardCap.setTabletPreference}
      />

      {/* Editor Layout: Desktop Left Rail + Optional Drawer + Stage + Properties + Timeline */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 flex overflow-hidden relative">
          {/* Permanent Desktop & Tablet Left Sidebar Rail (>= 768px) */}
          <aside
            aria-label="Primary editor sidebar"
            className="hidden md:flex w-14 shrink-0 bg-[#0B101C] border-r border-[#23314C] flex-col items-center py-2.5 gap-2 z-20"
          >
            <button
              type="button"
              data-testid="sidebar-add-btn"
              aria-label="Add"
              aria-pressed={sidebarTab === 'media'}
              title="Add Text, Shapes, Images & Pen Tool"
              onClick={() => toggleSidebarTab('media')}
              className={`w-11 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'media'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#CBD5E1] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="text-[10px] font-medium leading-none">Add</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-layers-btn"
              aria-label="Layers"
              aria-pressed={sidebarTab === 'layers'}
              title="Manage Layer Stack"
              onClick={() => toggleSidebarTab('layers')}
              className={`w-11 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'layers'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Layers</span>
            </button>

            {/* Tablet-only (768px-1023px) Properties drawer toggle; Desktop >= 1024px has Properties docked on right */}
            <button
              type="button"
              data-testid="sidebar-properties-btn"
              aria-label="Properties"
              aria-pressed={tabletPropertiesOpen}
              title="Open Properties Inspector"
              onClick={() =>
                setTabletPropertiesOpen((o) => {
                  const next = !o;
                  if (next) setSidebarTab(null);
                  return next;
                })
              }
              className={`flex lg:hidden w-11 py-1.5 rounded-xl flex-col items-center justify-center gap-0.5 transition-colors ${
                tabletPropertiesOpen
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Props</span>
            </button>
          </aside>

          {/* Asset Library & Layers Panel: inline docked (>= 768px), exact 272px at >= 1280px */}
          {sidebarTab !== null && (
            <div className="hidden md:block w-[236px] lg:w-[244px] xl:w-[272px] shrink-0 border-r border-[#23314C] bg-[#0E1422] overflow-hidden z-10">
              <MediaLibraryPanel
                activeTab={sidebarTab}
                onChangeTab={(next) => setSidebarTab(next)}
                onClose={() => setSidebarTab(null)}
                layers={project.layers}
                assets={project.assets}
                background={project.background}
                selectedLayerId={selectedLayerId}
                selectedLayerIds={selectedLayerIds}
                onSelectLayer={handleSelectLayer}
                onGroupSelected={handleGroupSelectedLayers}
                onUngroupSelected={handleUngroupSelectedLayers}
                onAddText={() => handleAddText()}
                onAddShape={(shape) => handleAddShape(shape)}
                onOpenPenTool={() => {
                  setIsPlaying(false);
                  if (window.innerWidth < 1024) setSidebarTab(null);
                  setPenMode('draw');
                }}
                getShortcutLabel={
                  keyboardCap.showShortcutHints ? shortcuts.getShortcutLabel : undefined
                }
                onAddSampleImage={handleAddSampleImage}
                onUploadImage={(f) => handleUploadImage(f)}
                onUploadVideo={(f) => handleUploadVideo(f)}
                onUploadAudio={(f) => handleUploadAudio(f)}
                onToggleVisibility={handleToggleVisibility}
                onToggleLock={handleToggleLock}
                onMoveLayerOrder={handleMoveLayerOrder}
                onDuplicateLayer={handleDuplicateLayer}
                onDeleteLayer={handleDeleteLayer}
                onChangeBackground={handleChangeBackground}
              />
            </div>
          )}

          {/* Center 2.5D Preview Stage (Desktop, Tablet & Mobile) */}
          <PreviewStage
            ref={stageRef}
            project={project}
            currentTime={currentTime}
            isPlaying={isPlaying}
            isLooping={isLooping}
            selectedLayerId={selectedLayerId}
            penMode={penMode}
            stageTool={stageTool}
            onChangeStageTool={setStageTool}
            captureThumbnailRef={captureThumbnailRef}
            getTooltip={keyboardCap.showShortcutHints ? shortcuts.getTooltip : undefined}
            onChangePenMode={(mode) => {
              if (mode !== 'none') setIsPlaying(false);
              setPenMode(mode);
            }}
            onFinishDrawPath={handleFinishDrawPath}
            onUpdateLayerPath={handleUpdateLayerPath}
            onSelectLayer={selectSingleLayer}
            onDragLayerMove={handleDragLayerMove}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(Math.max(0, Math.min(project.duration, t)));
            }}
            onToggleLoop={() => setIsLooping((l) => !l)}
            onResetCamera={handleResetCamera}
            onFullscreenChange={setIsPreviewFullscreen}
            onEditSelectedText={() => {
              if (window.innerWidth < 768) {
                setTextCollapsed(false);
                setTextAutoFocus(true);
                setMobilePanel('text');
              } else if (window.innerWidth < 1024) {
                setTabletPropertiesOpen(true);
              }
            }}
          />

          {/* Right Properties Panel: Permanently docked on Desktop (>= 1024px), inline toggleable panel on Tablet (768px-1023px) */}
          <div
            ref={propertiesContainerRef}
            className={`${
              tabletPropertiesOpen ? 'hidden md:flex lg:block' : 'hidden lg:block'
            } w-[248px] lg:w-[260px] xl:w-[292px] shrink-0 border-l bg-[#0E1422] flex-col overflow-hidden transition-all ${
              propertiesPulse
                ? 'border-[#23E2B8] ring-2 ring-inset ring-[#23E2B8]/70'
                : 'border-[#23314C]'
            }`}
          >
            {tabletPropertiesOpen && (
              <div className="flex lg:hidden items-center justify-between px-3 py-2 border-b border-[#23314C] bg-[#121A2B] shrink-0">
                <span className="text-xs font-semibold text-[#EEF2F7]">Properties</span>
                <button
                  type="button"
                  onClick={() => setTabletPropertiesOpen(false)}
                  aria-label="Close properties drawer"
                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            <div className="flex-1 min-h-0 overflow-hidden">
              <PropertiesPanel
                layer={selectedLayer}
                camera={project.camera}
                duration={project.duration}
                fps={project.fps}
                currentTime={currentTime}
                selectedKeyframe={selectedKeyframe}
                onUpdateLayerMeta={handleUpdateLayerMeta}
                onSetLayerPropValue={handleSetLayerPropValue}
                onToggleLayerKeyframe={handleToggleLayerKeyframe}
                onUpdateLayerContent={handleUpdateLayerContent}
                onSetCameraPropValue={handleSetCameraPropValue}
                onToggleCameraKeyframe={handleToggleCameraKeyframe}
                onResetCamera={handleResetCamera}
                onUpdateKeyframeEasing={handleUpdateKeyframeEasing}
                onDeleteKeyframe={handleDeleteKeyframe}
                isEditingPath={penMode === 'edit'}
                onEditPath={() => {
                  setIsPlaying(false);
                  if (window.innerWidth < 1024) setTabletPropertiesOpen(false);
                  setPenMode((m) => (m === 'edit' ? 'none' : 'edit'));
                }}
              />
            </div>
          </div>
        </div>

        {/* Bottom Swipeable Timeline / Pro Graph Editor */}
        <div className="dc-timeline-shell shrink-0 overflow-hidden">
          <TimelinePanel
            ref={timelineRef}
            project={project}
            currentTime={currentTime}
            selectedLayerId={selectedLayerId}
            selectedLayerIds={selectedLayerIds}
            selectedLayer={selectedLayer}
            selectedKeyframe={selectedKeyframe}
            canPaste={clipboardCount > 0}
            canPasteAttributes={clipboardCount > 0}
            viewMode={timelineViewMode}
            onChangeViewMode={setTimelineViewMode}
            onSplitLayer={handleSplitSelectedLayer}
            getTooltip={keyboardCap.showShortcutHints ? shortcuts.getTooltip : undefined}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(Math.max(0, Math.min(project.duration, t)));
            }}
            onSelectLayer={handleSelectLayer}
            onSelectKeyframe={setSelectedKeyframe}
            onToggleKeyframe={handleTogglePropKeyframe}
            onMoveKeyframe={handleMoveKeyframe}
            onUpdateKeyframePoint={handleUpdateKeyframePoint}
            onUpdateKeyframeBezier={handleUpdateKeyframeBezier}
            onDeleteKeyframe={handleDeleteKeyframe}
            onUpdateKeyframeEasing={handleUpdateKeyframeEasing}
            onUpdateClipRange={handleUpdateClipRange}
            onAddKeyframeAtPlayhead={handleAddKeyframeAtPlayhead}
            onChangeDuration={handleChangeDuration}
            onChangeFps={handleChangeFps}
            onContextAction={handleContextAction}
          />
        </div>
      </div>

      {/* Hidden File Pickers for Timeline Context Menu Media Insertions */}
      <input
        ref={ctxImageInputRef}
        type="file"
        data-testid="ctx-input-image"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const at = pendingMediaInsertTimeRef.current ?? currentTime;
          pendingMediaInsertTimeRef.current = null;
          if (file) handleUploadImage(file, at);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={ctxVideoInputRef}
        type="file"
        data-testid="ctx-input-video"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const at = pendingMediaInsertTimeRef.current ?? currentTime;
          pendingMediaInsertTimeRef.current = null;
          if (file) handleUploadVideo(file, at);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={ctxAudioInputRef}
        type="file"
        data-testid="ctx-input-audio"
        accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const at = pendingMediaInsertTimeRef.current ?? currentTime;
          pendingMediaInsertTimeRef.current = null;
          if (file) handleUploadAudio(file, at);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Mobile-Only 9-Button Navigation & Dedicated Panels (strictly < 768px) */}
      {isMobileViewport && (
        <MobilePanels
          activePanel={mobilePanel}
          onSelectPanel={(next) => {
            if (next === 'text') {
              setTextAutoFocus(false);
            }
            setMobilePanel(next);
          }}
          layers={project.layers}
          assets={project.assets}
          background={project.background}
          camera={project.camera}
          aspectRatio={project.aspectRatio}
          duration={project.duration}
          fps={project.fps}
          currentTime={currentTime}
          isPlaying={isPlaying}
          timelineViewMode={timelineViewMode}
          selectedLayer={selectedLayer}
          selectedLayerId={selectedLayerId}
          selectedLayerIds={selectedLayerIds}
          selectedKeyframe={selectedKeyframe}
          isEditingPath={penMode === 'edit'}
          textCollapsed={textCollapsed}
          textAutoFocus={textAutoFocus}
          onToggleTextCollapse={() => setTextCollapsed((c) => !c)}
          onSelectLayer={(id, multi) => handleSelectLayer(id, multi)}
          onAddText={() => handleAddText()}
          onAddShape={(shape) => handleAddShape(shape)}
          onAddComposition={() => handleAddComposition()}
          onOpenPenTool={() => {
            setIsPlaying(false);
            setPenMode('draw');
          }}
          onEditPath={() => {
            setIsPlaying(false);
            setPenMode((m) => (m === 'edit' ? 'none' : 'edit'));
          }}
          onAddSampleImage={handleAddSampleImage}
          onUploadImage={(f) => handleUploadImage(f)}
          onUploadVideo={(f) => handleUploadVideo(f)}
          onUploadAudio={(f) => handleUploadAudio(f)}
          onToggleVisibility={handleToggleVisibility}
          onToggleLock={handleToggleLock}
          onMoveLayerOrder={handleMoveLayerOrder}
          onDuplicateLayer={handleDuplicateLayer}
          onDeleteLayer={handleDeleteLayer}
          onGroupSelected={handleGroupSelectedLayers}
          onUngroupSelected={handleUngroupSelectedLayers}
          onUpdateLayerMeta={handleUpdateLayerMeta}
          onSetLayerPropValue={handleSetLayerPropValue}
          onToggleLayerKeyframe={handleToggleLayerKeyframe}
          onUpdateLayerContent={handleUpdateLayerContent}
          onSetCameraPropValue={handleSetCameraPropValue}
          onToggleCameraKeyframe={handleToggleCameraKeyframe}
          onResetCamera={handleResetCamera}
          onUpdateKeyframeEasing={handleUpdateKeyframeEasing}
          onDeleteKeyframe={handleDeleteKeyframe}
          onChangeBackground={handleChangeBackground}
          onTogglePlay={() => setIsPlaying((p) => !p)}
          onAddKeyframeAtPlayhead={handleAddKeyframeAtPlayhead}
          onJumpKeyframe={handleJumpKeyframe}
          onSplitLayer={handleSplitSelectedLayer}
          onChangeTimelineViewMode={setTimelineViewMode}
          onChangeRatio={handleChangeRatio}
          onOpenTimelineSettings={() => timelineRef.current?.openSettings()}
          onOpenProjects={async () => {
            try {
              setSavedProjects(await listProjectsFromDb());
            } catch {
              // Keep existing list
            }
            setShowProjects(true);
          }}
          onNewProject={handleNewProject}
          onSaveNow={handleSaveNow}
          onOpenShortcuts={() => setShortcutsModal({ open: true, tab: 'settings' })}
          onExportJson={handleExportJson}
          showShortcutsButton={keyboardCap.showShortcutsButton}
          showTabletKeyboardSetting={keyboardCap.showTabletKeyboardSetting}
          tabletKeyboardPreference={keyboardCap.tabletPreference}
          physicalKeyboardDetected={keyboardCap.physicalKeyboardDetected}
          onChangeTabletKeyboardPreference={keyboardCap.setTabletPreference}
        />
      )}

      {/* Export Video Modal */}
      {showExport && <ExportModal project={project} onClose={() => setShowExport(false)} />}

      {/* Software Updates & Version Modal */}
      {showUpdatesModal && <UpdateSettingsModal onClose={() => setShowUpdatesModal(false)} />}

      {/* Projects & IndexedDB Modal */}
      {showProjects && (
        <ProjectsModal
          currentProject={project}
          savedProjects={savedProjects}
          onClose={() => setShowProjects(false)}
          onNewProject={handleNewProject}
          onLoadProject={handleLoadProject}
          onDeleteProject={handleDeleteProject}
          onExportJson={handleExportJson}
          onImportProjectJson={handleImportProjectJson}
          onImportPresetJson={handleImportPresetJson}
        />
      )}

      {/* Shared New Project Creation Modal */}
      {showNewProjectModal && (
        <NewProjectModal
          defaultName={`Project ${savedProjects.length + 1}`}
          onClose={() => setShowNewProjectModal(false)}
          onCreate={handleCreateProject}
        />
      )}

      {/* Keyboard Shortcuts Settings & Cheat Sheet Modal */}
      {shortcutsModal.open && (
        <KeyboardShortcutsModal
          isMac={shortcuts.isMac}
          overrides={shortcuts.overrides}
          conflicts={shortcuts.conflicts}
          initialTab={shortcutsModal.tab}
          showTabletKeyboardSetting={keyboardCap.showTabletKeyboardSetting}
          tabletKeyboardPreference={keyboardCap.tabletPreference}
          physicalKeyboardDetected={keyboardCap.physicalKeyboardDetected}
          onChangeTabletKeyboardPreference={keyboardCap.setTabletPreference}
          onClose={() => setShortcutsModal((prev) => ({ ...prev, open: false }))}
          onSetBinding={shortcuts.setBinding}
          onResetShortcut={shortcuts.resetShortcut}
          onResetAll={shortcuts.resetAllShortcuts}
          onExportJson={shortcuts.exportConfigJson}
          onImportJson={shortcuts.importConfigJson}
        />
      )}

      {/* Inline Rename Layer Dialog (F2) */}
      {renameLayerModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rename selected layer"
          data-testid="rename-layer-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameLayerModal(null);
          }}
        >
          <form
            onSubmit={handleConfirmRenameLayer}
            className="w-full max-w-sm rounded-2xl bg-[#101829] border border-[#23314C] shadow-2xl p-5 space-y-4 dc-modal-in"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-sm text-[#EEF2F7]">Rename Layer</h2>
              <button
                type="button"
                aria-label="Cancel rename"
                onClick={() => setRenameLayerModal(null)}
                className="p-1 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              aria-label="New layer name"
              value={renameLayerModal.name}
              onChange={(e) =>
                setRenameLayerModal((prev) => (prev ? { ...prev, name: e.target.value } : null))
              }
              className="w-full h-10 px-3 rounded-lg bg-[#090D16] border border-[#23314C] text-sm text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameLayerModal(null)}
                className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] text-xs font-medium text-[#CBD5E1]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-xs font-semibold text-[#090D16]"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quiet Offline Indicator */}
      {!isOnline && (
        <div className="fixed bottom-16 left-3 lg:bottom-4 lg:left-16 z-50 px-3 py-1.5 rounded-lg bg-[#F59E22] text-[#090D16] text-xs font-semibold flex items-center gap-1.5 shadow-lg">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline mode — working locally</span>
        </div>
      )}

      {/* Brief Action Confirmation Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-[#182338] border border-[#23E2B8]/50 text-xs font-medium text-[#EEF2F7] shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
