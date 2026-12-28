import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Layers,
  LayoutTemplate,
  Mic,
  Palette,
  PersonStanding,
  Plus,
  Shuffle,
  Sliders,
  Subtitles,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ANIMATION_ACTIONS,
  CAMERA_MOTION_PRESETS,
  applyAnimationActionToLayer,
  reverseLayerKeyframes,
} from './engine/actions';
import {
  CAMERA_MOVES,
  applyCameraMove,
  clearCameraMoveOnly,
  type ApplyCameraMoveOptions,
} from './engine/cameraMoves';
import {
  DEFAULT_LAYER_EFFECTS,
  DEFAULT_LIGHTING_CONFIG,
  createId,
  evaluateCamera,
  evaluateLayer,
  evaluateLayerEffects,
  evaluateLighting,
  evaluateTrack,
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
  reorderLayerByDisplaySlot,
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
  DEFAULT_LAYER_TRANSITION,
  applyBetweenClipsTransition,
  applyCombinedBundleToLayer,
  getTransitionPresetMeta,
  type CombinedTransitionBundle,
  type TransitionDropPayload,
} from './engine/transitions';
import {
  LAYER_ANIMATABLE_PROPS,
  type AspectRatio,
  type CameraAnimatableProperty,
  type CameraMoveId,
  type EasingType,
  type EffectAnimatableProperty,
  type Layer,
  type LayerAnimatableProperty,
  type LayerEffects,
  type LayerMaskConfig,
  type LayerMotionPath,
  type LayerTransitionConfig,
  type LayerTransitionType,
  type LightingAnimatableProperty,
  type LightingConfig,
  type MediaCrop,
  type Project,
  type ProjectAsset,
  type ProjectAudioSettings,
  type ProjectBackground,
  type ProjectCaptions,
  type ResolutionPreset,
  type ShapeKind,
  type TransitionDirection,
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
import { BackgroundControls } from './components/BackgroundControls';
import { CropModal } from './components/CropModal';
import { DownloadWebsite } from './components/DownloadWebsite';
import { ExportModal } from './components/ExportModal';
import { HomeScreen } from './components/HomeScreen';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { MediaLibraryPanel } from './components/MediaLibraryPanel';
import { MobilePanels, type MobilePanelId } from './components/MobilePanels';
import { NewProjectModal } from './components/NewProjectModal';
import { type ObjectTransformPatch } from './components/ObjectTransformOverlay';
import { PreviewStage, type PreviewStageHandle } from './components/PreviewStage';
import { PropertiesPanel, type SelectedKeyframeRef } from './components/PropertiesPanel';
import { ProjectsModal } from './components/ProjectsModal';
import { TemplatesPanel, type TemplateApplyMode } from './components/TemplatesPanel';
import { type TimelineMenuAction } from './components/TimelineContextMenu';
import { TimelinePanel, type TimelinePanelHandle } from './components/TimelinePanel';
import { TopBar } from './components/TopBar';
import { UpdateSettingsModal } from './components/UpdateSettingsModal';
import { CaptionsPanel } from './components/CaptionsPanel';
import { PlacePanel } from './components/PlacePanel';
import { RecipesPanel } from './components/RecipesPanel';
import { TransitionsPanel } from './components/TransitionsPanel';
import { VoicePanel } from './components/VoicePanel';
import { alignLayers, computeLayerBoundingBox, getStageWorldBounds, type AlignAction } from './engine/alignMath';
import { type MotionRecipe } from './engine/recipes';
import { objectSvgToDataUrl, type DesignObjectItem } from './engine/objectsCatalog';
import type { ProjectTemplate } from './engine/templates';
import {
  DEFAULT_STICKMAN_POSE,
  clonePose,
  createDefaultStickmanContent,
  upsertPoseKeyframe,
} from './engine/stickman';
import { hasPoseChanged, renderWarpedPhotoDataUrl } from './engine/photoWarp';
import type { ImageLayer, StickmanLayer, StickmanPose } from './engine/types';
import { PeoplePanel, type AddCharacterPayload } from './components/PeoplePanel';
import { matchFilenameToCharacter, type CharacterLibraryEntry } from './engine/characters';
import {
  PersonSketchModal,
  type PersonSketchCommitPayload,
} from './components/PersonSketchModal';
import { useIsMobileViewport } from './hooks/useIsMobileViewport';
import { useKeyboardCapability } from './hooks/useKeyboardCapability';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type { ShortcutContext } from './shortcuts/types';
import { useShortcutManager } from './shortcuts/useShortcutManager';

type SidebarTab =
  | 'media'
  | 'layers'
  | 'templates'
  | 'background'
  | 'people'
  | 'recipes'
  | 'captions'
  | 'voice'
  | 'place'
  | 'transitions'
  | null;

export default function App() {
  const initialProject = useMemo(() => createStarterProject(), []);
  const [history, setHistory] = useState(() => createHistory(initialProject, 50));
  const project = history.present;
  const projectRef = useRef(project);
  projectRef.current = project;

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
  const [showSafeAreas, setShowSafeAreas] = useState(false);

  const isMobileViewport = useIsMobileViewport();
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'unsaved'>('saved');
  const [savedProjects, setSavedProjects] = useState<ProjectSummary[]>([]);
  const [showExport, setShowExport] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showUpdatesModal, setShowUpdatesModal] = useState(false);
  const [cropModalLayerId, setCropModalLayerId] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<MobilePanelId | null>(null);
  const [tabletPropertiesOpen, setTabletPropertiesOpen] = useState(false);
  const [textCollapsed, setTextCollapsed] = useState(false);
  const [textAutoFocus, setTextAutoFocus] = useState(false);
  const [isPreviewFullscreen, setIsPreviewFullscreen] = useState(false);
  const [penMode, setPenMode] = useState<'none' | 'draw' | 'edit'>('none');
  const [editingMotionPath, setEditingMotionPath] = useState(false);
  const [editingStickmanJoints, setEditingStickmanJoints] = useState(false);
  const [personSketchModal, setPersonSketchModal] = useState<{
    open: boolean;
    photo: { name: string; src: string; width: number; height: number } | null;
  }>({ open: false, photo: null });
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

  const handleAddDesignObject = (item: DesignObjectItem) => {
    if (item.shapeKind) {
      handleAddShape(item.shapeKind);
      return;
    }
    const dataUrl = objectSvgToDataUrl(item.svg);
    const asset: ProjectAsset = {
      id: createId('obj'),
      name: item.name,
      mimeType: 'image/svg+xml',
      src: dataUrl,
      width: 512,
      height: 512,
      source: 'sample',
      createdAt: Date.now(),
    };
    const layer = createImageLayer(asset, {
      name: item.name,
      inPoint: 0,
      outPoint: project.duration,
      transform: {
        x: roundTo((Math.random() - 0.5) * 1.6, 2),
        y: roundTo((Math.random() - 0.5) * 1.0, 2),
        z: 0.35 + project.layers.length * 0.02,
        scale: 100,
        rotation: 0,
        opacity: 100,
      },
      content: {
        assetId: asset.id,
        src: dataUrl,
        fit: 'contain',
        width: item.worldWidth,
        height: item.worldHeight,
        borderRadius: 0,
        borderColor: '#FFFFFF',
        borderWidth: 0,
        shadow: false,
      },
    });
    commitProject((p) => ({
      ...p,
      layers: [...p.layers, layer],
    }));
    selectSingleLayer(layer.id);
    showToast(`Added "${item.name}"`);
  };

  const handleApplyTemplate = async (template: ProjectTemplate, mode: TemplateApplyMode) => {
    const built = template.buildProject();
    if (mode === 'new-project') {
      // Safeguard: persist current project before switching to a fresh template project
      try {
        await saveProjectToDb(project, { setActive: false });
      } catch {
        // Proceed even if storage is unavailable
      }
      try {
        const saved = await saveProjectToDb(built, { setActive: true });
        setHistory(createHistory(saved, 50));
        setSavedProjects(await listProjectsFromDb());
        setSaveState('saved');
      } catch {
        setHistory(createHistory(built, 50));
        setSaveState('unsaved');
      }
      selectSingleLayer(built.layers[built.layers.length - 1]?.id ?? null);
      setSelectedKeyframe(null);
      setCurrentTime(0);
      setIsPlaying(false);
      setPenMode('none');
      setStageTool('select');
      showToast(`Created project from "${template.name}" (previous project saved)`);
      return;
    }

    if (mode === 'add-layers') {
      const cloned = built.layers.map((l) => cloneLayerWithNewId(l));
      commitProject((p) => ({
        ...p,
        duration: Math.max(p.duration, built.duration),
        layers: [...p.layers, ...cloned],
      }));
      if (cloned[cloned.length - 1]) {
        selectSingleLayer(cloned[cloned.length - 1].id);
      }
      setCurrentTime(0);
      setIsPlaying(false);
      showToast(`Added ${cloned.length} layers from "${template.name}"`);
      return;
    }

    // Undoable replace inside current project
    commitProject((p) => ({
      ...p,
      aspectRatio: built.aspectRatio,
      resolution: built.resolution,
      duration: built.duration,
      background: built.background,
      lighting: built.lighting,
      layers: built.layers.map((l) => cloneLayerWithNewId(l)),
    }));
    setSelectedKeyframe(null);
    setCurrentTime(0);
    setIsPlaying(false);
    showToast(`Applied "${template.name}" (Ctrl+Z to undo)`);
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

  const handleTransformLayer = (
    layerId: string,
    patch: ObjectTransformPatch,
    commit: boolean,
  ) => {
    applyDragUpdate((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked) return l;

        const nextTransform = { ...l.transform };
        const nextKeyframes = { ...l.keyframes };

        const applyAnimatable = (prop: 'x' | 'y' | 'scale' | 'rotation', val: number | undefined) => {
          if (typeof val !== 'number' || !Number.isFinite(val)) return;
          const track = l.keyframes[prop];
          if (track && track.length > 0) {
            nextKeyframes[prop] = upsertKeyframe(track, currentTime, val, 'easeInOut', p.duration);
          } else {
            nextTransform[prop] = val;
          }
        };

        applyAnimatable('x', patch.x);
        applyAnimatable('y', patch.y);
        applyAnimatable('scale', patch.scale);
        applyAnimatable('rotation', patch.rotation);

        let nextContent = l.content;
        if (
          (typeof patch.width === 'number' || typeof patch.height === 'number') &&
          (l.type === 'image' ||
            l.type === 'video' ||
            l.type === 'composition' ||
            (l.type === 'shape' && l.content.shape !== 'path'))
        ) {
          nextContent = {
            ...l.content,
            ...(typeof patch.width === 'number' ? { width: roundTo(patch.width, 3) } : {}),
            ...(typeof patch.height === 'number' ? { height: roundTo(patch.height, 3) } : {}),
          } as typeof l.content;
        }

        return {
          ...l,
          transform: nextTransform,
          keyframes: nextKeyframes,
          content: nextContent,
        } as Layer;
      }),
    }), commit);
  };

  const handleApplyLayerCrop = (
    layerId: string,
    crop: MediaCrop | undefined,
    size: { width: number; height: number },
  ) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || (l.type !== 'image' && l.type !== 'video')) return l;
        return {
          ...l,
          content: {
            ...l.content,
            crop,
            width: size.width,
            height: size.height,
          },
        } as Layer;
      }),
    }));
    setCropModalLayerId(null);
    showToast(crop ? 'Crop applied' : 'Crop reset to full frame');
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
        rotX: 0,
        rotY: 0,
        targetX: 0,
        targetY: 0,
        targetZ: 0,
        fov: 45,
        zoom: 100,
        perspective: 100,
        focusDistance: 10.6,
        focusBlur: 0,
        roll: 0,
        shake: 0,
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
          cameraMove: undefined,
        },
      };
    });
    showToast('Camera framing reset (keyframes preserved)');
  };

  const handleApplyCameraMove = (moveId: CameraMoveId, options?: ApplyCameraMoveOptions) => {
    commitProject((p) => ({
      ...p,
      camera:
        moveId === 'none'
          ? clearCameraMoveOnly(p.camera)
          : applyCameraMove(p.camera, moveId, p.duration, options),
    }));
    const label = CAMERA_MOVES.find((m) => m.id === moveId)?.label ?? moveId;
    showToast(moveId === 'none' ? 'Cleared active camera move' : `Applied camera move: ${label}`);
  };

  const handleApplyCameraPreset = (presetId: string) => {
    const preset = CAMERA_MOTION_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    commitProject((p) => ({
      ...p,
      camera: preset.apply(p.camera, p.duration),
    }));
    showToast(`Applied camera preset: ${preset.label}`);
  };

  const handleSetEffectValue = (
    layerId: string,
    prop: EffectAnimatableProperty,
    value: number,
    commit = false,
  ) => {
    applyDragUpdate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (l.id !== layerId || l.locked) return l;
          const track = l.effectKeyframes?.[prop];
          const nextEffects = {
            ...DEFAULT_LAYER_EFFECTS,
            ...(l.effects ?? {}),
            [prop]: value,
          };
          const nextEffectKfs =
            track && track.length > 0
              ? {
                  ...(l.effectKeyframes ?? {}),
                  [prop]: upsertKeyframe(track, currentTime, value, 'easeInOut', p.duration),
                }
              : l.effectKeyframes;
          return {
            ...l,
            effects: nextEffects,
            effectKeyframes: nextEffectKfs,
          };
        }),
      }),
      commit,
    );
  };

  const handleToggleEffectKeyframe = (layerId: string, prop: EffectAnimatableProperty) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked) return l;
        const track = l.effectKeyframes?.[prop];
        const match = findKeyframeAtTime(track, currentTime);
        if (match) {
          return {
            ...l,
            effectKeyframes: {
              ...(l.effectKeyframes ?? {}),
              [prop]: removeKeyframe(track, match.id),
            },
          };
        }
        const currentVal = evaluateLayerEffects(l, currentTime)[prop] ?? 0;
        return {
          ...l,
          effectKeyframes: {
            ...(l.effectKeyframes ?? {}),
            [prop]: upsertKeyframe(track, currentTime, currentVal, 'easeInOut', p.duration),
          },
        };
      }),
    }));
  };

  const handleRemoveEffectProp = (layerId: string, prop: EffectAnimatableProperty) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked) return l;
        const nextEffectKfs = l.effectKeyframes ? { ...l.effectKeyframes } : undefined;
        if (nextEffectKfs) {
          delete nextEffectKfs[prop];
        }
        return {
          ...l,
          effects: {
            ...DEFAULT_LAYER_EFFECTS,
            ...(l.effects ?? {}),
            [prop]: DEFAULT_LAYER_EFFECTS[prop],
          },
          effectKeyframes: nextEffectKfs,
        };
      }),
    }));
  };

  const handleUpdateEffects = (
    layerId: string,
    patch: Partial<LayerEffects>,
    commit = true,
  ) => {
    applyDragUpdate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) =>
          l.id === layerId && !l.locked
            ? { ...l, effects: { ...DEFAULT_LAYER_EFFECTS, ...(l.effects ?? {}), ...patch } }
            : l,
        ),
      }),
      commit,
    );
  };

  const handleSetBlendMode = (layerId: string, blendMode: NonNullable<Layer['blendMode']>) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => (l.id === layerId && !l.locked ? { ...l, blendMode } : l)),
    }));
  };

  const handleUpdateMotionPath = (
    layerId: string,
    patch: Partial<LayerMotionPath> | null,
    commit = true,
  ) => {
    if (patch === null) {
      setEditingMotionPath(false);
    }
    applyDragUpdate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (l.id !== layerId || l.locked) return l;
          if (patch === null) {
            return { ...l, motionPath: undefined };
          }
          const existing = l.motionPath;
          const nextMp: LayerMotionPath = {
            enabled: patch.enabled ?? existing?.enabled ?? true,
            path: patch.path ?? existing?.path ?? { closed: false, points: [] },
            progress: patch.progress ?? existing?.progress ?? 0,
            autoOrient: patch.autoOrient ?? existing?.autoOrient ?? false,
            orientOffset: patch.orientOffset ?? existing?.orientOffset ?? 0,
            loopMode: patch.loopMode ?? existing?.loopMode ?? 'once',
            speed: patch.speed ?? existing?.speed ?? 1,
            showPath: patch.showPath ?? existing?.showPath ?? true,
            keyframes: patch.keyframes ?? existing?.keyframes,
          };
          return { ...l, motionPath: nextMp };
        }),
      }),
      commit,
    );
  };

  const handleSetMotionPathProgress = (layerId: string, value: number, commit = false) => {
    applyDragUpdate(
      (p) => ({
        ...p,
        layers: p.layers.map((l) => {
          if (l.id !== layerId || l.locked || !l.motionPath) return l;
          const track = l.motionPath.keyframes?.progress;
          return {
            ...l,
            motionPath: {
              ...l.motionPath,
              progress: value,
              keyframes:
                track && track.length > 0
                  ? {
                      ...l.motionPath.keyframes,
                      progress: upsertKeyframe(track, currentTime, value, 'easeInOut', p.duration),
                    }
                  : l.motionPath.keyframes,
            },
          };
        }),
      }),
      commit,
    );
  };

  const handleToggleMotionPathProgressKf = (layerId: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked || !l.motionPath) return l;
        const track = l.motionPath.keyframes?.progress;
        const match = findKeyframeAtTime(track, currentTime);
        if (match) {
          return {
            ...l,
            motionPath: {
              ...l.motionPath,
              keyframes: { ...l.motionPath.keyframes, progress: removeKeyframe(track, match.id) },
            },
          };
        }
        const curVal = evaluateTrack(track, currentTime, l.motionPath.progress ?? 0);
        return {
          ...l,
          motionPath: {
            ...l.motionPath,
            keyframes: {
              ...l.motionPath.keyframes,
              progress: upsertKeyframe(track, currentTime, curVal, 'easeInOut', p.duration),
            },
          },
        };
      }),
    }));
  };

  const handleApplyAction = (
    layerId: string,
    opts: {
      actionId: string;
      startMode: 'in' | 'playhead' | 'out';
      duration: number;
      intensity: number;
      easing: EasingType;
      motionBlur?: boolean;
    },
  ) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) => {
        if (l.id !== layerId || l.locked) return l;
        const startTime =
          opts.startMode === 'in'
            ? l.inPoint
            : opts.startMode === 'out'
              ? Math.max(l.inPoint, l.outPoint - opts.duration)
              : currentTime;
        return applyAnimationActionToLayer(l, {
          actionId: opts.actionId,
          startTime,
          duration: opts.duration,
          projectDuration: p.duration,
          intensity: opts.intensity,
          easing: opts.easing,
          motionBlur: opts.motionBlur,
        });
      }),
    }));
    const label = ANIMATION_ACTIONS.find((a) => a.id === opts.actionId)?.label ?? opts.actionId;
    showToast(`Applied animation: ${label}`);
  };

  const handleReverseLayerKeyframes = (layerId: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.id === layerId && !l.locked ? reverseLayerKeyframes(l) : l,
      ),
    }));
    showToast('Reversed layer keyframes');
  };

  const handleCenterLayer = (layerId: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.id === layerId && !l.locked
          ? { ...l, transform: { ...l.transform, x: 0, y: 0 } }
          : l,
      ),
    }));
  };

  const handleClearLayerKeyframes = (layerId: string) => {
    commitProject((p) => ({
      ...p,
      layers: p.layers.map((l) =>
        l.id === layerId && !l.locked
          ? {
              ...l,
              keyframes: {},
              effectKeyframes: undefined,
              motionPath: l.motionPath ? { ...l.motionPath, keyframes: {} } : undefined,
            }
          : l,
      ),
    }));
    showToast('Cleared layer keyframes');
  };

  const handleUpdateLighting = (patch: Partial<LightingConfig>, commit = true) => {
    applyDragUpdate(
      (p) => ({
        ...p,
        lighting: {
          ...DEFAULT_LIGHTING_CONFIG,
          ...(p.lighting ?? {}),
          ...patch,
          keyframes: patch.keyframes ?? p.lighting?.keyframes ?? {},
        },
      }),
      commit,
    );
  };

  const handleSetLightingKfValue = (
    prop: LightingAnimatableProperty,
    value: number,
    commit = false,
  ) => {
    applyDragUpdate(
      (p) => {
        const cur = p.lighting ?? DEFAULT_LIGHTING_CONFIG;
        const track = cur.keyframes?.[prop];
        const nextKfs =
          track && track.length > 0
            ? {
                ...(cur.keyframes ?? {}),
                [prop]: upsertKeyframe(track, currentTime, value, 'easeInOut', p.duration),
              }
            : cur.keyframes;
        return {
          ...p,
          lighting: {
            ...DEFAULT_LIGHTING_CONFIG,
            ...cur,
            preset: 'custom',
            [prop]: value,
            keyframes: nextKfs,
          },
        };
      },
      commit,
    );
  };

  const handleToggleLightingKeyframe = (prop: LightingAnimatableProperty) => {
    commitProject((p) => {
      const cur = p.lighting ?? DEFAULT_LIGHTING_CONFIG;
      const track = cur.keyframes?.[prop];
      const match = findKeyframeAtTime(track, currentTime);
      if (match) {
        return {
          ...p,
          lighting: {
            ...DEFAULT_LIGHTING_CONFIG,
            ...cur,
            keyframes: { ...(cur.keyframes ?? {}), [prop]: removeKeyframe(track, match.id) },
          },
        };
      }
      const val = evaluateLighting(cur, currentTime)[prop];
      return {
        ...p,
        lighting: {
          ...DEFAULT_LIGHTING_CONFIG,
          ...cur,
          keyframes: {
            ...(cur.keyframes ?? {}),
            [prop]: upsertKeyframe(track, currentTime, val, 'easeInOut', p.duration),
          },
        },
      };
    });
  };

  const handleUploadBackgroundImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      const asset: ProjectAsset = {
        id: createId('bg'),
        name: file.name || 'Background Image',
        mimeType: file.type || 'image/png',
        src,
        width: 1920,
        height: 1080,
        source: 'upload',
        createdAt: Date.now(),
      };
      commitProject((p) => ({
        ...p,
        assets: [...p.assets, asset],
        background: {
          ...p.background,
          type: 'image',
          imageSrc: src,
          imageFit: p.background.imageFit ?? 'cover',
          imageOpacity: p.background.imageOpacity ?? 100,
        },
      }));
      showToast('Background image updated');
    };
    reader.readAsDataURL(file);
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

  const handleReorderLayer = useCallback(
    (layerId: string, targetDisplaySlot: number) => {
      commitProject((p) => {
        const res = reorderLayerByDisplaySlot(p.layers, layerId, targetDisplaySlot);
        if (!res.changed) return p;
        return { ...p, layers: res.layers };
      });
    },
    [],
  );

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

  const handlePasteOnStage = () => {
    if (clipboardRef.current.length === 0) {
      showToast('Clipboard is empty');
      return;
    }
    const res = pasteLayersAtTime(clipboardRef.current, currentTime, project.layers, {
      fps: project.fps,
      snap: true,
      offsetX: 0.35,
      offsetY: -0.25,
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
    showToast(`Pasted ${res.pasted.length} object${res.pasted.length === 1 ? '' : 's'}`);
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

  const handleUpdateProjectMeta = (
    patch: Partial<{
      duration: number;
      fps: number;
      name: string;
      aspectRatio: AspectRatio;
      resolution: ResolutionPreset;
    }>,
  ) => {
    if (patch.duration !== undefined) {
      handleChangeDuration(patch.duration);
    }
    if (patch.fps !== undefined) {
      handleChangeFps(patch.fps);
    }
    if (
      patch.name !== undefined ||
      patch.aspectRatio !== undefined ||
      patch.resolution !== undefined
    ) {
      commitProject((p) => ({
        ...p,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.aspectRatio !== undefined ? { aspectRatio: patch.aspectRatio } : {}),
        ...(patch.resolution !== undefined ? { resolution: patch.resolution } : {}),
      }));
    }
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

  const toggleSidebarTab = (target: Exclude<SidebarTab, null>) => {
    setSidebarTab((prev) => {
      const next = prev === target ? null : target;
      if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setTabletPropertiesOpen(false);
      }
      return next;
    });
  };

  const handleUpdateLayerTransition = useCallback(
    (layerId: string, patch: Partial<LayerTransitionConfig>) => {
      setHistory((prev) => {
        const nextLayers = prev.present.layers.map((l) => {
          if (l.id !== layerId) return l;
          return {
            ...l,
            transition: {
              ...DEFAULT_LAYER_TRANSITION,
              ...(l.transition ?? {}),
              ...patch,
            },
          };
        });
        return pushHistory(prev, { ...prev.present, layers: nextLayers });
      });
    },
    [],
  );

  const handleApplyBetweenClips = useCallback(
    (
      leftLayerId: string,
      rightLayerId: string,
      opts: {
        type: LayerTransitionType;
        duration: number;
        direction: TransitionDirection;
        easing: EasingType;
        intensity: number;
      },
    ) => {
      let applied = false;
      setHistory((prev) => {
        const res = applyBetweenClipsTransition(prev.present.layers, leftLayerId, rightLayerId, opts);
        if (!res.updated) return prev;
        applied = true;
        return pushHistory(prev, { ...prev.present, layers: res.layers });
      });
      if (applied) {
        showToast(`Applied ${getTransitionPresetMeta(opts.type).label} between clips`);
      }
    },
    [],
  );

  const handleApplyCombinedBundle = useCallback(
    (
      layerId: string,
      bundle: CombinedTransitionBundle,
      overrides?: { durationScale?: number; intensity?: number },
    ) => {
      setHistory((prev) => {
        const nextLayers = prev.present.layers.map((l) =>
          l.id === layerId ? applyCombinedBundleToLayer(l, bundle, overrides) : l,
        );
        return pushHistory(prev, { ...prev.present, layers: nextLayers });
      });
      showToast(`Applied "${bundle.label}"`);
    },
    [],
  );

  const handleDropTransitionOnClip = useCallback(
    (layerId: string, payload: TransitionDropPayload, zone?: 'in' | 'out' | 'full') => {
      const targetLayer = projectRef.current.layers.find((l) => l.id === layerId);
      if (!targetLayer || targetLayer.type === 'audio') return;
      selectSingleLayer(layerId);

      if (payload.mode === 'combined' && payload.outType) {
        setHistory((prev) => {
          const nextLayers = prev.present.layers.map((l) =>
            l.id !== layerId
              ? l
              : {
                  ...l,
                  transition: {
                    ...DEFAULT_LAYER_TRANSITION,
                    ...(l.transition ?? {}),
                    inType: payload.type,
                    inDirection: payload.direction ?? 'left',
                    inDuration: payload.duration,
                    inEasing: payload.easing ?? 'easeOut',
                    inIntensity: payload.intensity ?? 80,
                    outType: payload.outType!,
                    outDirection: payload.outDirection ?? 'right',
                    outDuration: payload.outDuration ?? payload.duration,
                    outEasing: payload.outEasing ?? 'easeIn',
                    outIntensity: payload.intensity ?? 80,
                  },
                },
          );
          return pushHistory(prev, { ...prev.present, layers: nextLayers });
        });
        showToast(`Dropped combined transition on "${targetLayer.name}"`);
        return;
      }

      const resolvedPhase: 'in' | 'out' =
        zone === 'out' || (zone !== 'in' && payload.mode === 'out') ? 'out' : 'in';

      handleUpdateLayerTransition(
        layerId,
        resolvedPhase === 'in'
          ? {
              inType: payload.type,
              inDuration: payload.duration,
              inDirection: payload.direction ?? 'left',
              inEasing: payload.easing ?? 'easeOut',
              inIntensity: payload.intensity ?? 80,
            }
          : {
              outType: payload.type,
              outDuration: payload.duration,
              outDirection: payload.direction ?? 'right',
              outEasing: payload.easing ?? 'easeIn',
              outIntensity: payload.intensity ?? 80,
            },
      );
      showToast(
        `Applied ${getTransitionPresetMeta(payload.type).label} (${resolvedPhase.toUpperCase()}) to "${targetLayer.name}"`,
      );
    },
    [handleUpdateLayerTransition],
  );

  const handlePreviewTransition = useCallback(
    (phase: 'in' | 'out' | 'between', pair?: { leftLayerId: string; rightLayerId: string }) => {
      if (phase === 'between' && pair) {
        const left = projectRef.current.layers.find((l) => l.id === pair.leftLayerId);
        if (left) {
          const previewStart = Math.max(left.inPoint, left.outPoint - (left.transition?.outDuration ?? 0.6));
          setCurrentTime(previewStart);
          setIsPlaying(true);
        }
        return;
      }
      if (!selectedLayer) return;
      if (phase === 'in') {
        setCurrentTime(selectedLayer.inPoint);
      } else {
        const outDur = selectedLayer.transition?.outDuration ?? 0.5;
        setCurrentTime(Math.max(selectedLayer.inPoint, selectedLayer.outPoint - outDur));
      }
      setIsPlaying(true);
    },
    [selectedLayer],
  );

  const handleUpdateLayerMask = useCallback(
    (layerId: string, patch: Partial<LayerMaskConfig>) => {
      setHistory((prev) => {
        const nextLayers = prev.present.layers.map((l) => {
          if (l.id !== layerId) return l;
          return {
            ...l,
            mask: {
              ...(l.mask ?? {
                enabled: true,
                type: 'rect',
                x: 0,
                y: 0,
                width: 1.0,
                height: 1.0,
                rotation: 0,
                feather: 0,
                expansion: 0,
                opacity: 100,
                invert: false,
              }),
              ...patch,
            },
          };
        });
        return pushHistory(prev, { ...prev.present, layers: nextLayers });
      });
    },
    [],
  );

  const handleUpdateProjectCaptions = useCallback(
    (patch: Partial<ProjectCaptions>) => {
      setHistory((prev) => {
        const nextCaptions: ProjectCaptions = {
          ...(prev.present.captions ?? {
            enabled: true,
            blocks: [],
            stylePreset: 'boxed',
            fontSize: 28,
            color: '#FFFFFF',
            backgroundColor: 'rgba(9, 13, 22, 0.82)',
            backgroundPadding: 12,
            borderRadius: 10,
            positionY: 14,
            highlightActiveWord: true,
          }),
          ...patch,
        };
        return pushHistory(prev, { ...prev.present, captions: nextCaptions });
      });
    },
    [],
  );

  const handleUpdateProjectAudioSettings = useCallback(
    (patch: Partial<ProjectAudioSettings>) => {
      setHistory((prev) => {
        const nextAudio: ProjectAudioSettings = {
          ...(prev.present.audioSettings ?? {
            masterVolume: 100,
            masterMuted: false,
            duckingAmount: 60,
            duckingEnabled: true,
          }),
          ...patch,
        };
        return pushHistory(prev, { ...prev.present, audioSettings: nextAudio });
      });
    },
    [],
  );

  const handleApplyRecipe = useCallback(
    (recipe: MotionRecipe) => {
      if (!selectedLayerId) return;
      setHistory((prev) => {
        const targetLayer = prev.present.layers.find((l) => l.id === selectedLayerId);
        if (!targetLayer) return prev;
        const updatedLayer = recipe.applyToLayer(targetLayer, prev.present.duration);
        const nextLayers = prev.present.layers.map((l) =>
          l.id === selectedLayerId ? updatedLayer : l,
        );
        let nextProj = { ...prev.present, layers: nextLayers };
        if (recipe.applyToProject) {
          nextProj = recipe.applyToProject(nextProj);
        }
        return pushHistory(prev, nextProj);
      });
      showToast(`Applied "${recipe.name}" recipe`);
    },
    [selectedLayerId],
  );

  const handleAlignAction = useCallback(
    (action: AlignAction) => {
      const targetIds = selectedLayerIds.length ? selectedLayerIds : selectedLayerId ? [selectedLayerId] : [];
      if (!targetIds.length) return;
      setHistory((prev) => {
        const nextLayers = alignLayers(prev.present.layers, targetIds, action, prev.present.aspectRatio);
        return pushHistory(prev, { ...prev.present, layers: nextLayers });
      });
    },
    [selectedLayerIds, selectedLayerId],
  );

  const handleResetLayerPosition = useCallback(() => {
    if (!selectedLayerId) return;
    setHistory((prev) => {
      const nextLayers = prev.present.layers.map((l) =>
        l.id === selectedLayerId
          ? { ...l, transform: { ...l.transform, x: 0, y: 0 } }
          : l,
      );
      return pushHistory(prev, { ...prev.present, layers: nextLayers });
    });
  }, [selectedLayerId]);

  const handleFitLayerToCanvas = useCallback(() => {
    if (!selectedLayerId) return;
    setHistory((prev) => {
      const l = prev.present.layers.find((layer) => layer.id === selectedLayerId);
      if (!l) return prev;
      const b = computeLayerBoundingBox(l);
      const stage = getStageWorldBounds(prev.present.aspectRatio);
      const scaleX = (stage.width * 0.85) / Math.max(0.1, b.width / ((l.transform.scale || 100) / 100));
      const scaleY = (stage.height * 0.85) / Math.max(0.1, b.height / ((l.transform.scale || 100) / 100));
      const fitScale = Math.round(Math.min(scaleX, scaleY) * 100);
      const nextLayers = prev.present.layers.map((layer) =>
        layer.id === selectedLayerId
          ? { ...layer, transform: { ...layer.transform, x: 0, y: 0, scale: Math.max(20, Math.min(300, fitScale)) } }
          : layer,
      );
      return pushHistory(prev, { ...prev.present, layers: nextLayers });
    });
  }, [selectedLayerId]);

  const handleUpdateLayerVolume = useCallback(
    (layerId: string, volume: number, muted: boolean) => {
      setHistory((prev) => {
        const nextLayers = prev.present.layers.map((l) => {
          if (l.id !== layerId) return l;
          return {
            ...l,
            content: {
              ...(l.content as unknown as Record<string, unknown>),
              volume,
              muted,
            },
          } as Layer;
        });
        return pushHistory(prev, { ...prev.present, layers: nextLayers });
      });
    },
    [],
  );

  const handleAddRecordedAudioLayer = useCallback(
    (blob: Blob, durationSec: number, name: string) => {
      const assetId = createId('asset');
      const audioUrl = URL.createObjectURL(blob);
      const newAsset = {
        id: assetId,
        type: 'audio' as const,
        name,
        mimeType: 'audio/webm',
        size: blob.size,
        width: 0,
        height: 0,
        source: 'upload' as const,
        createdAt: Date.now(),
        src: audioUrl,
        duration: durationSec,
      };
      setHistory((prev) => {
        const inPt = Number(currentTime.toFixed(2));
        const outPt = Number(Math.min(prev.present.duration, inPt + durationSec).toFixed(2));
        const newLayer = createAudioLayer(newAsset, durationSec, {
          inPoint: inPt,
          outPoint: outPt > inPt ? outPt : inPt + durationSec,
          name,
        });
        return pushHistory(prev, {
          ...prev.present,
          assets: [...prev.present.assets, newAsset],
          layers: [...prev.present.layers, newLayer],
        });
      });
      showToast(`Added voiceover "${name}" to timeline`);
    },
    [currentTime],
  );

  const handleOpenCreatePersonSketch = (photo?: {
    name: string;
    src: string;
    width: number;
    height: number;
  }) => {
    setIsPlaying(false);
    setPersonSketchModal({ open: true, photo: photo ?? null });
  };

  const handleAddBlankStickman = () => {
    const count = project.layers.filter((l) => l.type === 'stickman').length + 1;
    const id = createId('stick');
    const newLayer: StickmanLayer = {
      id,
      name: `Stickman ${count}`,
      type: 'stickman',
      visible: true,
      locked: false,
      inPoint: 0,
      outPoint: project.duration,
      transform: { x: 0, y: 0, z: 0.4, scale: 100, rotation: 0, opacity: 100 },
      keyframes: {},
      content: createDefaultStickmanContent(DEFAULT_STICKMAN_POSE, {
        basePose: clonePose(DEFAULT_STICKMAN_POSE),
        role: 'separate-character',
        detectionSource: 'manual',
      }),
    };
    commitProject((p) => ({ ...p, layers: [...p.layers, newLayer] }));
    selectSingleLayer(id);
    showToast(`Added ${newLayer.name}`);
  };

  const handleAddCharacterToShot = (payload: AddCharacterPayload) => {
    const { entry, src, width, height, assetId } = payload;
    const aspect = height > 0 ? width / height : 0.75;
    const worldH = 5.0;
    const worldW = Math.min(8.5, Math.max(1.8, worldH * aspect));
    const layerId = createId('img');
    const resolvedAssetId = assetId ?? createId('asset');
    const newAsset: ProjectAsset | null = assetId
      ? null
      : {
          id: resolvedAssetId,
          name: entry.filename,
          mimeType: 'image/jpeg',
          src,
          width: width || 600,
          height: height || 800,
          source: 'upload',
          createdAt: Date.now(),
        };
    const newLayer: ImageLayer = {
      id: layerId,
      name: `${entry.name} (2D Character)`,
      type: 'image',
      visible: true,
      locked: false,
      inPoint: 0,
      outPoint: project.duration,
      transform: { x: 0, y: 0, z: 0.25 + project.layers.length * 0.05, scale: 100, rotation: 0, opacity: 100 },
      keyframes: {},
      content: {
        assetId: resolvedAssetId,
        src,
        originalSrc: src,
        fit: 'contain',
        width: worldW,
        height: worldH,
        borderRadius: 0,
        borderColor: '#23314C',
        borderWidth: 0,
        shadow: true,
      },
    };
    commitProject((p) => ({
      ...p,
      assets: newAsset ? [...p.assets, newAsset] : p.assets,
      layers: [...p.layers, newLayer],
    }));
    selectSingleLayer(layerId);
    showToast(`Added ${entry.name} (2D image) to shot`);
  };

  const handleAttachCharacterFiles = (files: File[], targetEntry?: CharacterLibraryEntry) => {
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      showToast('Please select valid image files (.jpg, .png, .webp)');
      return;
    }

    const tasks = imageFiles.map(
      (file) =>
        new Promise<{ asset: ProjectAsset; entryName: string } | null>((resolve) => {
          const matched = targetEntry ?? matchFilenameToCharacter(file.name);
          if (!matched) {
            resolve(null);
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            const src = String(reader.result || '');
            if (!src) {
              resolve(null);
              return;
            }
            const img = new Image();
            img.onload = () => {
              resolve({
                entryName: matched.name,
                asset: {
                  id: createId('asset'),
                  name: matched.filename,
                  mimeType: file.type || 'image/jpeg',
                  src,
                  width: img.naturalWidth || 600,
                  height: img.naturalHeight || 800,
                  source: 'upload',
                  createdAt: Date.now(),
                },
              });
            };
            img.onerror = () => resolve(null);
            img.src = src;
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        }),
    );

    void Promise.all(tasks).then((results) => {
      const valid = results.filter(
        (r): r is { asset: ProjectAsset; entryName: string } => r !== null,
      );
      if (valid.length === 0) {
        showToast('No filenames matched the 18 character files (e.g. shadow-char-sh-nil.jpg)');
        return;
      }
      const replacedNames = new Set(valid.map((v) => v.asset.name.toLowerCase()));
      commitProject((p) => ({
        ...p,
        assets: [
          ...p.assets.filter((a) => !replacedNames.has(a.name.trim().toLowerCase())),
          ...valid.map((v) => v.asset),
        ],
      }));
      showToast(
        valid.length === 1
          ? `Attached artwork for ${valid[0].entryName}`
          : `Attached artwork for ${valid.length} characters`,
      );
    });
  };

  const handleCommitPersonSketch = (payload: PersonSketchCommitPayload) => {
    const aspect =
      payload.photo.height > 0 ? payload.photo.width / payload.photo.height : 4 / 5;
    const worldH = Math.min(6.4, Math.max(3.6, 5.4));
    const worldW = worldH * aspect;
    const isBoth = payload.mode === 'both';
    const photoX = isBoth ? -Math.min(3.1, worldW * 0.62) : 0;
    const charX = isBoth ? Math.min(3.1, worldW * 0.62) : 0;
    const existingStickCount = project.layers.filter((l) => l.type === 'stickman').length;

    const addedLayers: Layer[] = [];
    let assetToAdd: ProjectAsset | null = null;
    let photoLayerId: string | undefined;

    if (payload.mode === 'photo-pose' || payload.mode === 'both') {
      const assetId = createId('asset');
      assetToAdd = {
        id: assetId,
        name: payload.photo.name,
        mimeType: 'image/png',
        src: payload.photo.src,
        width: payload.photo.width,
        height: payload.photo.height,
        source: 'upload',
        createdAt: Date.now(),
      };
      photoLayerId = createId('img');
      const isWarped = Boolean(payload.photo.warpedSrc && payload.warpConfig);
      const photoLayer: ImageLayer = {
        id: photoLayerId,
        name: isWarped ? `${payload.photo.name} (Photo Pose)` : `${payload.photo.name} (Photo)`,
        type: 'image',
        visible: true,
        locked: false,
        inPoint: 0,
        outPoint: project.duration,
        transform: { x: photoX, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
        keyframes: {},
        content: {
          assetId,
          src: payload.photo.warpedSrc ?? payload.photo.src,
          originalSrc: payload.photo.src,
          fit: 'contain',
          width: worldW,
          height: worldH,
          borderRadius: 14,
          borderColor: '#23314C',
          borderWidth: 2,
          shadow: true,
          poseWarp: payload.warpConfig,
        },
      };
      addedLayers.push(photoLayer);

      const overlayStickman: StickmanLayer = {
        id: createId('stick'),
        name: `${payload.photo.name} (Pose Rig)`,
        type: 'stickman',
        visible: true,
        locked: false,
        inPoint: 0,
        outPoint: project.duration,
        transform: { x: photoX, y: 0, z: 0.35, scale: 100, rotation: 0, opacity: 80 },
        keyframes: {},
        content: createDefaultStickmanContent(payload.photoPose, {
          basePose: clonePose(payload.baseDetectedPose),
          poseKeyframes: payload.photoPoseKeyframes,
          width: worldW,
          height: worldH,
          strokeColor: payload.style.photoStrokeColor,
          strokeWidth: Math.max(3, Math.round(payload.style.strokeWidth * 0.75)),
          jointColor: payload.style.jointColor,
          headFilled: false,
          showLabels: payload.style.showLabels,
          role: 'photo-overlay',
          linkedPhotoLayerId: photoLayerId,
          detectionSource: payload.detectionSource,
        }),
      };
      addedLayers.push(overlayStickman);
    }

    if (payload.mode === 'separate-stickman' || payload.mode === 'both') {
      const charLayer: StickmanLayer = {
        id: createId('stick'),
        name: `Stickman ${existingStickCount + 1}`,
        type: 'stickman',
        visible: true,
        locked: false,
        inPoint: 0,
        outPoint: project.duration,
        transform: { x: charX, y: 0, z: 0.5, scale: 100, rotation: 0, opacity: 100 },
        keyframes: {},
        content: createDefaultStickmanContent(payload.characterPose, {
          basePose: clonePose(payload.characterPose),
          poseKeyframes: payload.characterPoseKeyframes,
          width: worldW,
          height: worldH,
          strokeColor: payload.style.charStrokeColor,
          strokeWidth: payload.style.strokeWidth,
          jointColor: payload.style.jointColor,
          headFilled: payload.style.headFilled,
          showLabels: payload.style.showLabels,
          role: 'separate-character',
          detectionSource: payload.detectionSource,
        }),
      };
      addedLayers.push(charLayer);
    }

    const focusId = addedLayers[addedLayers.length - 1]?.id ?? null;
    commitProject((p) => ({
      ...p,
      assets: assetToAdd ? [...p.assets, assetToAdd] : p.assets,
      layers: [...p.layers, ...addedLayers],
    }));
    if (focusId) selectSingleLayer(focusId);
    showToast(
      payload.mode === 'both'
        ? payload.photo.warpedSrc
          ? 'Added warped photo pose, rig & separate stickman'
          : 'Added photo pose rig & separate stickman'
        : payload.mode === 'photo-pose'
          ? payload.photo.warpedSrc
            ? 'Added warped photo pose & editable rig'
            : 'Added photo & editable pose rig'
          : 'Added separate editable stickman',
    );
  };

  const warpTimerRef = useRef<number | null>(null);

  const handleUpdateStickmanPose = (layerId: string, nextPose: StickmanPose) => {
    let linkedPhotoId: string | undefined;
    let basePoseForWarp: StickmanPose | undefined;

    setHistory((h) => {
      const nextProject = {
        ...h.present,
        updatedAt: Date.now(),
        layers: h.present.layers.map((l) => {
          if (l.id !== layerId || l.type !== 'stickman' || l.locked) return l;
          if (l.content.role === 'photo-overlay' && l.content.linkedPhotoLayerId) {
            linkedPhotoId = l.content.linkedPhotoLayerId;
            basePoseForWarp = l.content.basePose ?? l.content.pose;
          }
          const kfs = l.content.poseKeyframes ?? [];
          const updatedKfs =
            kfs.length > 0
              ? upsertPoseKeyframe(kfs, currentTime, nextPose, 'easeInOut', h.present.duration)
              : kfs;
          return {
            ...l,
            content: {
              ...l.content,
              pose: clonePose(nextPose),
              poseKeyframes: updatedKfs,
            },
          };
        }),
      };
      return replacePresent(h, nextProject);
    });

    // Live-warp the linked photo layer whenever its photo-overlay pose rig changes
    if (linkedPhotoId && basePoseForWarp) {
      const targetPhotoId = linkedPhotoId;
      const restPose = clonePose(basePoseForWarp);
      const editedPose = clonePose(nextPose);
      if (warpTimerRef.current !== null) window.clearTimeout(warpTimerRef.current);
      warpTimerRef.current = window.setTimeout(() => {
        warpTimerRef.current = null;
        const photoLayer = projectRef.current.layers.find(
          (l): l is ImageLayer => l.id === targetPhotoId && l.type === 'image',
        );
        if (!photoLayer) return;
        const originalSrc = photoLayer.content.originalSrc ?? photoLayer.content.src;
        if (!originalSrc) return;
        const warpOpts = {
          strength: photoLayer.content.poseWarp?.strength ?? 1.0,
          falloffPower: photoLayer.content.poseWarp?.falloffPower ?? 1.25,
          pinBorders: photoLayer.content.poseWarp?.pinBorders ?? true,
        };
        if (!hasPoseChanged(restPose, editedPose)) {
          setHistory((h) =>
            replacePresent(h, {
              ...h.present,
              updatedAt: Date.now(),
              layers: h.present.layers.map((l) =>
                l.id === targetPhotoId && l.type === 'image'
                  ? { ...l, content: { ...l.content, src: originalSrc, poseWarp: undefined } }
                  : l,
              ),
            }),
          );
          return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const warpedSrc = renderWarpedPhotoDataUrl(img, restPose, editedPose, warpOpts, 960);
          setHistory((h) =>
            replacePresent(h, {
              ...h.present,
              updatedAt: Date.now(),
              layers: h.present.layers.map((l) =>
                l.id === targetPhotoId && l.type === 'image'
                  ? {
                      ...l,
                      content: {
                        ...l.content,
                        src: warpedSrc,
                        originalSrc,
                        poseWarp: { basePose: restPose, pose: editedPose, ...warpOpts },
                      },
                    }
                  : l,
              ),
            }),
          );
        };
        img.src = originalSrc;
      }, 90);
    }
  };

  const handleEditStickmanLayerJoints = (layerId: string) => {
    setIsPlaying(false);
    setPenMode('none');
    setEditingMotionPath(false);
    selectSingleLayer(layerId);
    setEditingStickmanJoints(true);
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
            data-testid="primary-editor-rail"
            className="hidden md:flex w-[68px] h-full min-h-0 shrink-0 bg-[#0B101C] border-r border-[#23314C] flex-col items-center py-2.5 pb-3 gap-2 overflow-y-auto overflow-x-hidden dc-rail-scroll z-20"
          >
            <button
              type="button"
              data-testid="sidebar-add-btn"
              aria-label="Add"
              aria-pressed={sidebarTab === 'media'}
              title="Add Text, Shapes, Images & Pen Tool"
              onClick={() => toggleSidebarTab('media')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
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
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'layers'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Layers</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-templates-btn"
              aria-label="Templates"
              aria-pressed={sidebarTab === 'templates'}
              title="Ready-Made Editable Templates"
              onClick={() => toggleSidebarTab('templates')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'templates'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <LayoutTemplate className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Templates</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-background-btn"
              aria-label="Background"
              aria-pressed={sidebarTab === 'background'}
              title="Background Color, Gradient & Image Settings"
              onClick={() => toggleSidebarTab('background')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'background'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">BG</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-people-btn"
              aria-label="People"
              aria-pressed={sidebarTab === 'people'}
              title="People — Create a Person Sketch & Editable Stickman"
              onClick={() => toggleSidebarTab('people')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'people'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <PersonStanding className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">People</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-recipes-btn"
              aria-label="Recipes"
              aria-pressed={sidebarTab === 'recipes'}
              title="Motion Recipes — Choreographed Multi-Property Presets"
              onClick={() => toggleSidebarTab('recipes')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'recipes'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Wand2 className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Recipes</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-captions-btn"
              aria-label="Captions"
              aria-pressed={sidebarTab === 'captions'}
              title="Captions & Subtitles Studio"
              onClick={() => toggleSidebarTab('captions')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'captions'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Subtitles className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Captions</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-voice-btn"
              aria-label="Voice"
              aria-pressed={sidebarTab === 'voice'}
              title="Voice & Audio Studio — Record Voiceover & Audio Ducking"
              onClick={() => toggleSidebarTab('voice')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'voice'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Voice</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-place-btn"
              aria-label="Place"
              aria-pressed={sidebarTab === 'place'}
              title="Place & Alignment — Align, Distribute & Safe Area Guides"
              onClick={() => toggleSidebarTab('place')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'place'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Place</span>
            </button>

            <button
              type="button"
              data-testid="sidebar-transitions-btn"
              aria-label="Transitions"
              aria-pressed={sidebarTab === 'transitions'}
              title="Transitions Studio — In, Out, Between Clips & Combined Presets"
              onClick={() => toggleSidebarTab('transitions')}
              className={`shrink-0 w-[58px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                sidebarTab === 'transitions'
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Shuffle className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Trans</span>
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
              className={`shrink-0 flex lg:hidden w-[58px] py-1.5 rounded-xl flex-col items-center justify-center gap-0.5 transition-colors ${
                tabletPropertiesOpen
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Sliders className="w-4 h-4" />
              <span className="text-[10px] font-medium leading-none">Props</span>
            </button>
          </aside>

          {/* Asset Library, Layers, Templates, Background & People Panel: inline docked (>= 768px), exact 272px at >= 1280px */}
          {sidebarTab !== null && (
            <div className="hidden md:block w-[236px] lg:w-[244px] xl:w-[272px] h-full min-h-0 shrink-0 border-r border-[#23314C] bg-[#0E1422] overflow-hidden z-10">
              {sidebarTab === 'recipes' ? (
                <aside
                  aria-label="Motion Recipes"
                  data-testid="motion-recipes-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Wand2 className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Recipes</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close recipes panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
                    <RecipesPanel
                      activeLayer={selectedLayer}
                      projectDuration={project.duration}
                      onApplyRecipe={handleApplyRecipe}
                    />
                  </div>
                </aside>
              ) : sidebarTab === 'captions' ? (
                <aside
                  aria-label="Captions and Subtitles"
                  data-testid="captions-subtitles-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Subtitles className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Captions</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close captions panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
                    <CaptionsPanel
                      captions={project.captions}
                      currentTime={currentTime}
                      projectDuration={project.duration}
                      onUpdateCaptions={handleUpdateProjectCaptions}
                      onSeek={(t) => {
                        setIsPlaying(false);
                        setCurrentTime(Math.max(0, Math.min(project.duration, t)));
                      }}
                    />
                  </div>
                </aside>
              ) : sidebarTab === 'voice' ? (
                <aside
                  aria-label="Voice and Audio Studio"
                  data-testid="voice-studio-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mic className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Voice & Audio</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close voice panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
                    <VoicePanel
                      layers={project.layers}
                      currentTime={currentTime}
                      audioSettings={project.audioSettings}
                      onUpdateAudioSettings={handleUpdateProjectAudioSettings}
                      onUpdateLayerVolume={handleUpdateLayerVolume}
                      onAddRecordedAudioLayer={handleAddRecordedAudioLayer}
                      onSeek={(t) => {
                        setIsPlaying(false);
                        setCurrentTime(Math.max(0, Math.min(project.duration, t)));
                      }}
                    />
                  </div>
                </aside>
              ) : sidebarTab === 'place' ? (
                <aside
                  aria-label="Place and Alignment"
                  data-testid="place-alignment-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Place & Align</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close place panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
                    <PlacePanel
                      selectedLayerIds={selectedLayerIds.length ? selectedLayerIds : (selectedLayerId ? [selectedLayerId] : [])}
                      layers={project.layers}
                      aspectRatio={project.aspectRatio}
                      showSafeAreas={showSafeAreas}
                      onToggleSafeAreas={() => setShowSafeAreas((v) => !v)}
                      onAlignAction={handleAlignAction}
                      onResetPosition={handleResetLayerPosition}
                      onFitToCanvas={handleFitLayerToCanvas}
                    />
                  </div>
                </aside>
              ) : sidebarTab === 'people' ? (
                <PeoplePanel
                  stickmanLayers={project.layers.filter(
                    (l): l is StickmanLayer => l.type === 'stickman',
                  )}
                  assets={project.assets}
                  selectedLayerId={selectedLayerId}
                  onClose={() => setSidebarTab(null)}
                  onStartCreateSketch={handleOpenCreatePersonSketch}
                  onAddBlankStickman={handleAddBlankStickman}
                  onAddCharacterToShot={handleAddCharacterToShot}
                  onAttachCharacterFiles={handleAttachCharacterFiles}
                  onSelectLayer={(id) => selectSingleLayer(id)}
                  onEditLayerJoints={handleEditStickmanLayerJoints}
                />
              ) : sidebarTab === 'templates' ? (
                <TemplatesPanel
                  onApplyTemplate={(tpl, mode) => {
                    void handleApplyTemplate(tpl, mode);
                  }}
                  onClose={() => setSidebarTab(null)}
                />
              ) : sidebarTab === 'background' ? (
                <aside
                  aria-label="Background settings"
                  data-testid="background-settings-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Background</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close background panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
                    <p className="text-[11px] text-[#93A3BD] leading-relaxed">
                      Configure your composition backdrop separately from objects and layers.
                    </p>
                    <BackgroundControls
                      background={project.background}
                      assets={project.assets}
                      onChange={handleChangeBackground}
                      onUploadBackgroundImage={handleUploadBackgroundImage}
                    />
                  </div>
                </aside>
              ) : sidebarTab === 'transitions' ? (
                <aside
                  aria-label="Transitions Studio"
                  data-testid="transitions-studio-panel"
                  className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
                >
                  <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shuffle className="w-4 h-4 text-[#23E2B8]" />
                      <h2 className="text-xs font-semibold text-[#EEF2F7]">Transitions</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSidebarTab(null)}
                      aria-label="Close transitions panel"
                      className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6">
                    <TransitionsPanel
                      layer={selectedLayer}
                      layers={project.layers}
                      onUpdateTransition={handleUpdateLayerTransition}
                      onApplyBetweenClips={handleApplyBetweenClips}
                      onApplyCombinedBundle={handleApplyCombinedBundle}
                      onPreviewTransition={handlePreviewTransition}
                    />
                  </div>
                </aside>
              ) : (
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
                  onAddDesignObject={handleAddDesignObject}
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
                  onReorderLayer={handleReorderLayer}
                  onDuplicateLayer={handleDuplicateLayer}
                  onDeleteLayer={handleDeleteLayer}
                />
              )}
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
            editingMotionPath={editingMotionPath}
            onUpdateLayerMotionPath={handleUpdateMotionPath}
            onExitMotionPathEdit={() => setEditingMotionPath(false)}
            editingStickmanJoints={editingStickmanJoints}
            onUpdateStickmanPose={handleUpdateStickmanPose}
            onExitStickmanJointEdit={() => setEditingStickmanJoints(false)}
            onSelectLayer={(id) => {
              if (id !== selectedLayerId) {
                setEditingMotionPath(false);
                setEditingStickmanJoints(false);
              }
              selectSingleLayer(id);
            }}
            onDragLayerMove={handleDragLayerMove}
            onTransformLayer={handleTransformLayer}
            canPaste={clipboardCount > 0}
            onDuplicateLayer={handleDuplicateLayer}
            onCopyLayer={(id) => handleCopySelected(id)}
            onPasteLayer={handlePasteOnStage}
            onDeleteLayer={handleDeleteLayer}
            onOpenCrop={(id) => setCropModalLayerId(id)}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(Math.max(0, Math.min(project.duration, t)));
            }}
            onToggleLoop={() => setIsLooping((l) => !l)}
            onResetCamera={handleResetCamera}
            onFullscreenChange={setIsPreviewFullscreen}
            showSafeAreas={showSafeAreas}
            onToggleSafeAreas={() => setShowSafeAreas((v) => !v)}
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
              tabletPropertiesOpen ? 'hidden md:flex' : 'hidden lg:flex'
            } w-[248px] lg:w-[260px] xl:w-[292px] shrink-0 border-l bg-[#0E1422] flex-col min-h-0 overflow-hidden transition-all ${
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
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <PropertiesPanel
                layer={selectedLayer}
                camera={project.camera}
                lighting={project.lighting}
                background={project.background}
                assets={project.assets}
                editingMotionPath={editingMotionPath}
                allLayers={project.layers}
                selectedLayerIds={
                  selectedLayerIds.length
                    ? selectedLayerIds
                    : selectedLayerId
                      ? [selectedLayerId]
                      : []
                }
                projectName={project.name}
                aspectRatio={project.aspectRatio}
                resolution={project.resolution ?? '1080p'}
                showSafeAreas={showSafeAreas}
                onToggleSafeAreas={() => setShowSafeAreas((v) => !v)}
                onAlignAction={handleAlignAction}
                onResetPosition={handleResetLayerPosition}
                onFitToCanvas={handleFitLayerToCanvas}
                onToggleVisibility={handleToggleVisibility}
                onToggleLock={handleToggleLock}
                onMoveLayerOrder={handleMoveLayerOrder}
                onReorderLayer={handleReorderLayer}
                audioSettings={project.audioSettings}
                onUpdateAudioSettings={handleUpdateProjectAudioSettings}
                onChangeBackground={handleChangeBackground}
                onUploadBackgroundImage={handleUploadBackgroundImage}
                onUpdateProjectMeta={handleUpdateProjectMeta}
                onSelectLayer={handleSelectLayer}
                onUpdateTransition={handleUpdateLayerTransition}
                onApplyBetweenClips={handleApplyBetweenClips}
                onApplyCombinedBundle={handleApplyCombinedBundle}
                onUpdateMask={handleUpdateLayerMask}
                onPreviewTransition={handlePreviewTransition}
                duration={project.duration}
                fps={project.fps}
                currentTime={currentTime}
                selectedKeyframe={selectedKeyframe}
                onUpdateLayerMeta={handleUpdateLayerMeta}
                onSetLayerPropValue={handleSetLayerPropValue}
                onToggleLayerKeyframe={handleToggleLayerKeyframe}
                onUpdateLayerContent={handleUpdateLayerContent}
                onSetEffectValue={handleSetEffectValue}
                onToggleEffectKeyframe={handleToggleEffectKeyframe}
                onUpdateEffects={handleUpdateEffects}
                onRemoveEffectProp={handleRemoveEffectProp}
                onSetBlendMode={handleSetBlendMode}
                onUpdateMotionPath={handleUpdateMotionPath}
                onToggleMotionPathProgressKf={handleToggleMotionPathProgressKf}
                onSetMotionPathProgress={handleSetMotionPathProgress}
                onToggleEditMotionPath={() => {
                  setIsPlaying(false);
                  setPenMode('none');
                  setEditingMotionPath((v) => !v);
                }}
                onApplyAction={handleApplyAction}
                onReverseLayerKeyframes={handleReverseLayerKeyframes}
                onCenterLayer={handleCenterLayer}
                onClearLayerKeyframes={handleClearLayerKeyframes}
                onUpdateLighting={handleUpdateLighting}
                onSetLightingKfValue={handleSetLightingKfValue}
                onToggleLightingKeyframe={handleToggleLightingKeyframe}
                onSetCameraPropValue={handleSetCameraPropValue}
                onToggleCameraKeyframe={handleToggleCameraKeyframe}
                onApplyCameraMove={handleApplyCameraMove}
                onApplyCameraPreset={handleApplyCameraPreset}
                onResetCamera={handleResetCamera}
                onUpdateKeyframeEasing={handleUpdateKeyframeEasing}
                onDeleteKeyframe={handleDeleteKeyframe}
                isEditingPath={penMode === 'edit'}
                onEditPath={() => {
                  setIsPlaying(false);
                  setEditingMotionPath(false);
                  setEditingStickmanJoints(false);
                  if (window.innerWidth < 1024) setTabletPropertiesOpen(false);
                  setPenMode((m) => (m === 'edit' ? 'none' : 'edit'));
                }}
                editingStickmanJoints={editingStickmanJoints}
                onToggleEditStickmanJoints={() => {
                  setIsPlaying(false);
                  setPenMode('none');
                  setEditingMotionPath(false);
                  setEditingStickmanJoints((v) => !v);
                }}
                onSeekTo={(t) => {
                  setIsPlaying(false);
                  setCurrentTime(Math.max(0, Math.min(project.duration, t)));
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
            onReorderLayer={handleReorderLayer}
            onDropTransitionOnClip={handleDropTransitionOnClip}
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
          projectName={project.name}
          aspectRatio={project.aspectRatio}
          resolution={project.resolution ?? '1080p'}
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
          onAddDesignObject={handleAddDesignObject}
          onApplyTemplate={(tpl, mode) => {
            void handleApplyTemplate(tpl, mode);
          }}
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
          onReorderLayer={handleReorderLayer}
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
          onApplyCameraMove={handleApplyCameraMove}
          onApplyCameraPreset={handleApplyCameraPreset}
          onResetCamera={handleResetCamera}
          lighting={project.lighting}
          editingMotionPath={editingMotionPath}
          onSetEffectValue={handleSetEffectValue}
          onToggleEffectKeyframe={handleToggleEffectKeyframe}
          onUpdateEffects={handleUpdateEffects}
          onRemoveEffectProp={handleRemoveEffectProp}
          onSetBlendMode={handleSetBlendMode}
          onUpdateMotionPath={handleUpdateMotionPath}
          onToggleMotionPathProgressKf={handleToggleMotionPathProgressKf}
          onSetMotionPathProgress={handleSetMotionPathProgress}
          onToggleEditMotionPath={() => {
            setIsPlaying(false);
            setPenMode('none');
            setEditingStickmanJoints(false);
            setEditingMotionPath((v) => !v);
          }}
          editingStickmanJoints={editingStickmanJoints}
          onToggleEditStickmanJoints={() => {
            setIsPlaying(false);
            setPenMode('none');
            setEditingMotionPath(false);
            setEditingStickmanJoints((v) => !v);
          }}
          onSeekTo={(t) => {
            setIsPlaying(false);
            setCurrentTime(Math.max(0, Math.min(project.duration, t)));
          }}
          onStartCreateSketch={handleOpenCreatePersonSketch}
          onAddBlankStickman={handleAddBlankStickman}
          onAddCharacterToShot={handleAddCharacterToShot}
          onAttachCharacterFiles={handleAttachCharacterFiles}
          onEditStickmanLayerJoints={handleEditStickmanLayerJoints}
          onApplyAction={handleApplyAction}
          onReverseLayerKeyframes={handleReverseLayerKeyframes}
          onCenterLayer={handleCenterLayer}
          onClearLayerKeyframes={handleClearLayerKeyframes}
          onUpdateLighting={handleUpdateLighting}
          onSetLightingKfValue={handleSetLightingKfValue}
          onToggleLightingKeyframe={handleToggleLightingKeyframe}
          onUploadBackgroundImage={handleUploadBackgroundImage}
          onUpdateKeyframeEasing={handleUpdateKeyframeEasing}
          onDeleteKeyframe={handleDeleteKeyframe}
          onChangeBackground={handleChangeBackground}
          onUpdateProjectMeta={handleUpdateProjectMeta}
          onUpdateTransition={handleUpdateLayerTransition}
          onApplyBetweenClips={handleApplyBetweenClips}
          onApplyCombinedBundle={handleApplyCombinedBundle}
          onPreviewTransition={handlePreviewTransition}
          onUpdateMask={handleUpdateLayerMask}
          showSafeAreas={showSafeAreas}
          onToggleSafeAreas={() => setShowSafeAreas((v) => !v)}
          onAlignAction={handleAlignAction}
          onResetPosition={handleResetLayerPosition}
          onFitToCanvas={handleFitLayerToCanvas}
          audioSettings={project.audioSettings}
          onUpdateAudioSettings={handleUpdateProjectAudioSettings}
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

      {/* Media Crop Dialog (Image & Video layers) */}
      {(() => {
        const cropTarget = cropModalLayerId
          ? project.layers.find(
              (l) => l.id === cropModalLayerId && (l.type === 'image' || l.type === 'video'),
            )
          : null;
        if (!cropTarget || (cropTarget.type !== 'image' && cropTarget.type !== 'video')) {
          return null;
        }
        return (
          <CropModal
            layer={cropTarget}
            currentTime={currentTime}
            onApply={(crop, size) => handleApplyLayerCrop(cropTarget.id, crop, size)}
            onCancel={() => setCropModalLayerId(null)}
          />
        );
      })()}

      {/* Create a Person Sketch Studio Modal */}
      <PersonSketchModal
        open={personSketchModal.open}
        initialPhoto={personSketchModal.photo}
        projectDuration={project.duration}
        currentTime={currentTime}
        onClose={() => setPersonSketchModal({ open: false, photo: null })}
        onCommit={handleCommitPersonSketch}
      />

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
