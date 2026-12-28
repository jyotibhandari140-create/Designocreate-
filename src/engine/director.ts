import { createId, DEFAULT_LIGHTING_CONFIG, DEFAULT_WORLD_SETTINGS, roundTo } from './animation';
import { clamp, MIN_COMPOSITION_DURATION } from './timelineMath';
import type {
  AudioTrackRole,
  CameraMoveId,
  CameraState,
  DirectorModeConfig,
  DirectorScene,
  DirectorShot,
  LightingPreset,
  Project,
  ProjectBackground,
  ProjectCaptions,
  ScriptEntry,
  WorldSettings,
} from './types';

export const DEFAULT_DIRECTOR_MODE: DirectorModeConfig = {
  enabled: false,
  workflowLevel: 'basic',
  activeSceneId: null,
  activeShotId: null,
};

export interface DirectorWorkflowStep {
  number: number;
  id: string;
  title: string;
  description: string;
  level: 'basic' | 'pro';
  panelTarget:
    | 'aspectRatio'
    | 'background'
    | 'world'
    | 'lighting'
    | 'objects'
    | 'materials'
    | 'hierarchy'
    | 'animation'
    | 'transitions'
    | 'camera'
    | 'shots'
    | 'script'
    | 'audio'
    | 'storyboard'
    | 'export';
  isCompleted: (project: Project) => boolean;
}

export const DIRECTOR_WORKFLOW_STEPS: readonly DirectorWorkflowStep[] = [
  {
    number: 1,
    id: 'frame-format',
    title: 'Choose Aspect & Duration',
    description: 'Set your canvas format (16:9 Cinema, 9:16 Vertical, or 1:1 Square) and duration.',
    level: 'basic',
    panelTarget: 'aspectRatio',
    isCompleted: (p) => Boolean(p.aspectRatio && p.duration >= 1),
  },
  {
    number: 2,
    id: 'stage-backdrop',
    title: 'Set Stage Background',
    description: 'Design your solid, gradient, radial, or photo backdrop.',
    level: 'basic',
    panelTarget: 'background',
    isCompleted: (p) => p.background.type !== 'solid' || p.background.colorA.toUpperCase() !== '#0B1020',
  },
  {
    number: 3,
    id: 'world-depth',
    title: 'Configure World Depth & Parallax',
    description: 'Adjust camera parallax response, near/far planes, and depth fog.',
    level: 'pro',
    panelTarget: 'world',
    isCompleted: (p) => Boolean(p.world && (p.world.parallaxStrength !== 100 || p.world.depthFog > 0)),
  },
  {
    number: 4,
    id: 'cinematic-lighting',
    title: 'Shape Key, Rim & Spot Lighting',
    description: 'Light your 2.5D stage with studio presets, spotlights, and cast shadows.',
    level: 'basic',
    panelTarget: 'lighting',
    isCompleted: (p) =>
      Boolean(
        p.lighting &&
          ((p.lighting.keyIntensity ?? 0) > 0.05 ||
            (p.lighting.rimIntensity ?? 0) > 0.05 ||
            p.lighting.spotlightEnabled ||
            p.lighting.shadowEnabled),
      ),
  },
  {
    number: 5,
    id: 'cast-objects',
    title: 'Add Visual Layers & Characters',
    description: 'Place shapes, 2.5D objects, photos, text headlines, or stickman characters.',
    level: 'basic',
    panelTarget: 'objects',
    isCompleted: (p) => p.layers.some((l) => l.type !== 'audio'),
  },
  {
    number: 6,
    id: 'depth-materials',
    title: 'Apply 2.5D Tilt & Relief',
    description: 'Enable depth-map relief, 2.5D plane rotation, and surface material specular response.',
    level: 'pro',
    panelTarget: 'materials',
    isCompleted: (p) =>
      p.layers.some(
        (l) =>
          Boolean(l.depth25D?.enabled) ||
          Math.abs(l.rotationX ?? 0) > 0.5 ||
          Math.abs(l.rotationY ?? 0) > 0.5 ||
          Math.abs(l.transform.z) > 0.25,
      ),
  },
  {
    number: 7,
    id: 'parent-hierarchy',
    title: 'Link Parent-Child Objects',
    description: 'Connect attached props or overlays to follow a parent object cleanly.',
    level: 'pro',
    panelTarget: 'hierarchy',
    isCompleted: (p) => p.layers.some((l) => Boolean(l.parentId)),
  },
  {
    number: 8,
    id: 'keyframe-motion',
    title: 'Animate Keyframes & Paths',
    description: 'Keyframe position, scale, rotation, opacity, or motion paths over time.',
    level: 'basic',
    panelTarget: 'animation',
    isCompleted: (p) =>
      p.layers.some((l) => Object.values(l.keyframes).some((kfs) => (kfs?.length ?? 0) > 0)),
  },
  {
    number: 9,
    id: 'scene-transitions',
    title: 'Add Entrance & Exit Transitions',
    description: 'Smoothly reveal and transition clips with dissolves, wipes, or slides.',
    level: 'basic',
    panelTarget: 'transitions',
    isCompleted: (p) =>
      p.layers.some(
        (l) =>
          (l.transition?.inType && l.transition.inType !== 'none') ||
          (l.transition?.outType && l.transition.outType !== 'none'),
      ),
  },
  {
    number: 10,
    id: 'camera-directing',
    title: 'Choreograph Camera Moves',
    description: 'Set focal length, DOF blur, keyframes, or presets like Dolly Zoom and Parallax Orbit.',
    level: 'basic',
    panelTarget: 'camera',
    isCompleted: (p) =>
      Boolean(
        (p.camera.cameraMove?.moveId && p.camera.cameraMove.moveId !== 'none') ||
          Object.values(p.camera.keyframes).some((kfs) => (kfs?.length ?? 0) > 0),
      ),
  },
  {
    number: 11,
    id: 'shot-breakdown',
    title: 'Build Shots Inside Scenes',
    description: 'Break your timeline into cinematic shots with custom timing and camera framing.',
    level: 'pro',
    panelTarget: 'shots',
    isCompleted: (p) => (p.shots?.length ?? 0) >= 2,
  },
  {
    number: 12,
    id: 'script-sync',
    title: 'Write Script & Caption Timing',
    description: 'Draft spoken narration beats synced to shots and live captions.',
    level: 'pro',
    panelTarget: 'script',
    isCompleted: (p) => (p.scriptLines?.length ?? 0) > 0 || Boolean(p.captions?.blocks?.length),
  },
  {
    number: 13,
    id: 'audio-mix',
    title: 'Layer Voice, Music & SFX',
    description: 'Import audio tracks onto Voice, Music, and SFX lanes and balance levels.',
    level: 'basic',
    panelTarget: 'audio',
    isCompleted: (p) => p.layers.some((l) => l.type === 'audio'),
  },
  {
    number: 14,
    id: 'storyboard-review',
    title: 'Review Storyboard & Pacing',
    description: 'Inspect the full scene/shot storyboard strip before rendering.',
    level: 'basic',
    panelTarget: 'storyboard',
    isCompleted: (p) => (p.scenes?.length ?? 0) >= 1 && (p.shots?.length ?? 0) >= 1,
  },
  {
    number: 15,
    id: 'render-export',
    title: 'Render Final MP4 / WebM',
    description: 'Export your finished production with synchronized audio and 2.5D depth.',
    level: 'basic',
    panelTarget: 'export',
    isCompleted: () => false,
  },
];

export interface VisualStylePreset {
  id: string;
  name: string;
  description: string;
  badgeColor: string;
  background: ProjectBackground;
  lightingPreset: LightingPreset;
  world: WorldSettings;
}

export const VISUAL_STYLE_PRESETS: readonly VisualStylePreset[] = [
  {
    id: 'style-teal-noir',
    name: 'Designocreate Cinema',
    description: 'Deep navy & charcoal stage with vibrant teal rim accent and crisp key light.',
    badgeColor: '#23E2B8',
    background: {
      type: 'gradient',
      colorA: '#080D18',
      colorB: '#102736',
      angle: 145,
      vignette: 32,
    },
    lightingPreset: 'studio',
    world: {
      depthNear: -12,
      depthFar: 12,
      parallaxStrength: 110,
      depthFog: 12,
      depthFogColor: '#080D18',
    },
  },
  {
    id: 'style-golden-documentary',
    name: 'Golden Documentary',
    description: 'Warm amber sunset tones paired with soft shadows and gentle atmospheric depth.',
    badgeColor: '#F59E22',
    background: {
      type: 'radial',
      colorA: '#28170F',
      colorB: '#0C090C',
      angle: 135,
      vignette: 38,
    },
    lightingPreset: 'warmSunset',
    world: {
      depthNear: -12,
      depthFar: 12,
      parallaxStrength: 100,
      depthFog: 18,
      depthFogColor: '#1B100B',
    },
  },
  {
    id: 'style-neon-cyber',
    name: 'Electric Studio',
    description: 'High-contrast midnight indigo with cool cyan & magenta edge highlights.',
    badgeColor: '#38BDF8',
    background: {
      type: 'gradient',
      colorA: '#070B1D',
      colorB: '#19143D',
      angle: 135,
      vignette: 44,
    },
    lightingPreset: 'coolNeon',
    world: {
      depthNear: -12,
      depthFar: 12,
      parallaxStrength: 125,
      depthFog: 15,
      depthFogColor: '#070B1D',
    },
  },
  {
    id: 'style-clean-keynote',
    name: 'Clean Executive',
    description: 'Neutral slate gradient with high-key soft fill lighting for product explainers.',
    badgeColor: '#E2E8F0',
    background: {
      type: 'gradient',
      colorA: '#131C2E',
      colorB: '#1E2D45',
      angle: 160,
      vignette: 14,
    },
    lightingPreset: 'highKey',
    world: {
      depthNear: -12,
      depthFar: 12,
      parallaxStrength: 85,
      depthFog: 0,
      depthFogColor: '#131C2E',
    },
  },
  {
    id: 'style-dramatic-noir',
    name: 'Dramatic Monochrome',
    description: 'Spotlight-driven charcoal stage engineered for stark contrast & depth shadows.',
    badgeColor: '#94A3B8',
    background: {
      type: 'radial',
      colorA: '#191F2B',
      colorB: '#05070C',
      angle: 135,
      vignette: 58,
    },
    lightingPreset: 'noir',
    world: {
      depthNear: -12,
      depthFar: 12,
      parallaxStrength: 115,
      depthFog: 26,
      depthFogColor: '#05070C',
    },
  },
];

function recomputeSequentialScenes(scenes: readonly DirectorScene[]): DirectorScene[] {
  let cursor = 0;
  return scenes.map((sc) => {
    const dur = Math.max(0.5, roundTo(sc.duration, 2));
    const next: DirectorScene = {
      ...sc,
      startTime: roundTo(cursor, 2),
      duration: dur,
    };
    cursor += dur;
    return next;
  });
}

function recomputeShotsTimeline(
  shots: readonly DirectorShot[],
  scenes: readonly DirectorScene[],
): DirectorShot[] {
  const sceneMap = new Map(scenes.map((s) => [s.id, s]));
  const result: DirectorShot[] = [];
  for (const sc of scenes) {
    let cursor = sc.startTime;
    const scShots = shots.filter((sh) => sh.sceneId === sc.id);
    for (const sh of scShots) {
      const dur = Math.max(0.3, roundTo(sh.duration, 2));
      result.push({
        ...sh,
        startTime: roundTo(cursor, 2),
        duration: dur,
      });
      cursor += dur;
    }
  }
  // Preserve orphan shots cleanly if scene was missing
  for (const sh of shots) {
    if (!sceneMap.has(sh.sceneId) && scenes[0]) {
      result.push({ ...sh, sceneId: scenes[0].id });
    }
  }
  return result;
}

export function ensureProjectDirectorData(project: Project): {
  scenes: DirectorScene[];
  shots: DirectorShot[];
  scriptLines: ScriptEntry[];
  world: WorldSettings;
  directorMode: DirectorModeConfig;
} {
  const baseDur = Math.max(MIN_COMPOSITION_DURATION, project.duration || 8);
  const rawScenes: DirectorScene[] =
    project.scenes && project.scenes.length > 0
      ? project.scenes
      : [
          {
            id: 'scene_1',
            name: 'Scene 1 — Opening',
            startTime: 0,
            duration: baseDur,
            notes: 'Main opening sequence',
            color: '#23E2B8',
          },
        ];

  const scenes = recomputeSequentialScenes(rawScenes);
  const rawShots: DirectorShot[] =
    project.shots && project.shots.length > 0
      ? project.shots
      : [
          {
            id: 'shot_1',
            sceneId: scenes[0].id,
            name: 'Shot 1 — Master',
            startTime: scenes[0].startTime,
            duration: scenes[0].duration,
            cameraMoveId: project.camera.cameraMove?.moveId ?? 'none',
            scriptText: '',
            notes: 'Primary establishing framing',
          },
        ];

  const shots = recomputeShotsTimeline(rawShots, scenes);
  const scriptLines = project.scriptLines ? [...project.scriptLines] : [];
  const world: WorldSettings = {
    ...DEFAULT_WORLD_SETTINGS,
    ...(project.world ?? {}),
  };
  const directorMode: DirectorModeConfig = {
    ...DEFAULT_DIRECTOR_MODE,
    ...(project.directorMode ?? {}),
    activeSceneId: project.directorMode?.activeSceneId ?? scenes[0]?.id ?? null,
    activeShotId: project.directorMode?.activeShotId ?? shots[0]?.id ?? null,
  };

  return { scenes, shots, scriptLines, world, directorMode };
}

export function createScene(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  options: { name?: string; duration?: number; notes?: string } = {},
): { scenes: DirectorScene[]; shots: DirectorShot[]; createdScene: DirectorScene; createdShot: DirectorShot; totalDuration: number } {
  const dur = Math.max(1, roundTo(options.duration ?? 5, 2));
  const nextIndex = scenes.length + 1;
  const createdScene: DirectorScene = {
    id: createId('scene'),
    name: options.name?.trim() || `Scene ${nextIndex}`,
    startTime: 0,
    duration: dur,
    notes: options.notes ?? '',
    color: nextIndex % 2 === 0 ? '#F59E22' : '#23E2B8',
  };
  const nextScenes = recomputeSequentialScenes([...scenes, createdScene]);
  const finalScene = nextScenes[nextScenes.length - 1];
  const createdShot: DirectorShot = {
    id: createId('shot'),
    sceneId: finalScene.id,
    name: `Shot ${shots.length + 1}`,
    startTime: finalScene.startTime,
    duration: finalScene.duration,
    cameraMoveId: 'none',
    notes: '',
  };
  const nextShots = recomputeShotsTimeline([...shots, createdShot], nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((acc, s) => acc + s.duration, 0), 2);
  return {
    scenes: nextScenes,
    shots: nextShots,
    createdScene: finalScene,
    createdShot,
    totalDuration,
  };
}

export function renameScene(scenes: readonly DirectorScene[], sceneId: string, name: string): DirectorScene[] {
  const trimmed = name.trim();
  if (!trimmed) return [...scenes];
  return scenes.map((s) => (s.id === sceneId ? { ...s, name: trimmed } : s));
}

export function updateSceneDuration(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  sceneId: string,
  duration: number,
): { scenes: DirectorScene[]; shots: DirectorShot[]; totalDuration: number } {
  const safeDur = clamp(roundTo(duration, 2), 0.5, 3600);
  const nextScenes = recomputeSequentialScenes(
    scenes.map((s) => (s.id === sceneId ? { ...s, duration: safeDur } : s)),
  );
  const nextShots = recomputeShotsTimeline(shots, nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((acc, s) => acc + s.duration, 0), 2);
  return { scenes: nextScenes, shots: nextShots, totalDuration };
}

export function duplicateScene(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  sceneId: string,
): { scenes: DirectorScene[]; shots: DirectorShot[]; duplicatedScene: DirectorScene | null; totalDuration: number } {
  const idx = scenes.findIndex((s) => s.id === sceneId);
  if (idx === -1) {
    return {
      scenes: [...scenes],
      shots: [...shots],
      duplicatedScene: null,
      totalDuration: scenes.reduce((a, s) => a + s.duration, 0),
    };
  }
  const src = scenes[idx];
  const copyScene: DirectorScene = {
    ...structuredClone(src),
    id: createId('scene'),
    name: `${src.name} Copy`,
  };
  const nextScenesRaw = [...scenes];
  nextScenesRaw.splice(idx + 1, 0, copyScene);
  const nextScenes = recomputeSequentialScenes(nextScenesRaw);
  const clonedShots = shots
    .filter((sh) => sh.sceneId === src.id)
    .map((sh) => ({
      ...structuredClone(sh),
      id: createId('shot'),
      sceneId: copyScene.id,
    }));
  const nextShots = recomputeShotsTimeline([...shots, ...clonedShots], nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((a, s) => a + s.duration, 0), 2);
  return { scenes: nextScenes, shots: nextShots, duplicatedScene: copyScene, totalDuration };
}

export function deleteScene(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  sceneId: string,
): { scenes: DirectorScene[]; shots: DirectorShot[]; totalDuration: number; removed: boolean } {
  if (scenes.length <= 1) {
    return {
      scenes: [...scenes],
      shots: [...shots],
      totalDuration: scenes.reduce((a, s) => a + s.duration, 0),
      removed: false,
    };
  }
  const nextScenes = recomputeSequentialScenes(scenes.filter((s) => s.id !== sceneId));
  const nextShots = recomputeShotsTimeline(
    shots.filter((sh) => sh.sceneId !== sceneId),
    nextScenes,
  );
  const totalDuration = roundTo(nextScenes.reduce((a, s) => a + s.duration, 0), 2);
  return { scenes: nextScenes, shots: nextShots, totalDuration, removed: true };
}

export function reorderScenes(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  sceneId: string,
  targetIndex: number,
): { scenes: DirectorScene[]; shots: DirectorShot[] } {
  const fromIdx = scenes.findIndex((s) => s.id === sceneId);
  if (fromIdx === -1 || scenes.length <= 1) return { scenes: [...scenes], shots: [...shots] };
  const clamped = Math.max(0, Math.min(scenes.length - 1, Math.round(targetIndex)));
  if (clamped === fromIdx) return { scenes: [...scenes], shots: [...shots] };
  const copy = [...scenes];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(clamped, 0, moved);
  const nextScenes = recomputeSequentialScenes(copy);
  const nextShots = recomputeShotsTimeline(shots, nextScenes);
  return { scenes: nextScenes, shots: nextShots };
}

export function createShot(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  sceneId: string,
  options: { name?: string; duration?: number; cameraOverride?: Partial<CameraState>; cameraMoveId?: CameraMoveId; scriptText?: string } = {},
): { scenes: DirectorScene[]; shots: DirectorShot[]; createdShot: DirectorShot; totalDuration: number } {
  const targetSceneId = scenes.some((s) => s.id === sceneId) ? sceneId : scenes[0]?.id ?? 'scene_1';
  const sceneShots = shots.filter((sh) => sh.sceneId === targetSceneId);
  const lastInScene = sceneShots[sceneShots.length - 1];
  const start = lastInScene ? lastInScene.startTime + lastInScene.duration : 0;
  const dur = Math.max(0.5, roundTo(options.duration ?? 3, 2));

  const createdShot: DirectorShot = {
    id: createId('shot'),
    sceneId: targetSceneId,
    name: options.name?.trim() || `Shot ${shots.length + 1}`,
    startTime: roundTo(start, 2),
    duration: dur,
    cameraMoveId: options.cameraMoveId ?? 'none',
    ...(options.cameraOverride ? { cameraOverride: { ...options.cameraOverride } } : {}),
    ...(options.scriptText ? { scriptText: options.scriptText } : {}),
  };

  const allShotsRaw = [...shots, createdShot];
  // Sync scene duration if shots inside scene now exceed scene duration
  const sceneTotal = allShotsRaw
    .filter((sh) => sh.sceneId === targetSceneId)
    .reduce((acc, sh) => acc + sh.duration, 0);
  const nextScenes = recomputeSequentialScenes(
    scenes.map((sc) =>
      sc.id === targetSceneId ? { ...sc, duration: Math.max(sc.duration, roundTo(sceneTotal, 2)) } : sc,
    ),
  );
  const nextShots = recomputeShotsTimeline(allShotsRaw, nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((a, s) => a + s.duration, 0), 2);
  return {
    scenes: nextScenes,
    shots: nextShots,
    createdShot: nextShots.find((s) => s.id === createdShot.id) ?? createdShot,
    totalDuration,
  };
}

export function updateShot(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  shotId: string,
  patch: Partial<DirectorShot>,
): { scenes: DirectorScene[]; shots: DirectorShot[]; totalDuration: number } {
  const nextRawShots = shots.map((sh) => (sh.id === shotId ? { ...sh, ...patch } : sh));
  const edited = nextRawShots.find((sh) => sh.id === shotId);
  let nextScenes = recomputeSequentialScenes(scenes);
  if (edited && typeof patch.duration === 'number') {
    const sceneTotal = nextRawShots
      .filter((s) => s.sceneId === edited.sceneId)
      .reduce((acc, s) => acc + Math.max(0.3, s.duration), 0);
    nextScenes = recomputeSequentialScenes(
      scenes.map((sc) =>
        sc.id === edited.sceneId ? { ...sc, duration: Math.max(sc.duration, roundTo(sceneTotal, 2)) } : sc,
      ),
    );
  }
  const nextShots = recomputeShotsTimeline(nextRawShots, nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((a, s) => a + s.duration, 0), 2);
  return { scenes: nextScenes, shots: nextShots, totalDuration };
}

export function duplicateShot(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  shotId: string,
): { scenes: DirectorScene[]; shots: DirectorShot[]; duplicatedShot: DirectorShot | null; totalDuration: number } {
  const idx = shots.findIndex((s) => s.id === shotId);
  if (idx === -1) {
    return {
      scenes: [...scenes],
      shots: [...shots],
      duplicatedShot: null,
      totalDuration: scenes.reduce((a, s) => a + s.duration, 0),
    };
  }
  const src = shots[idx];
  const copy: DirectorShot = {
    ...structuredClone(src),
    id: createId('shot'),
    name: `${src.name} Copy`,
  };
  const nextRaw = [...shots];
  nextRaw.splice(idx + 1, 0, copy);
  const sceneTotal = nextRaw
    .filter((s) => s.sceneId === src.sceneId)
    .reduce((acc, s) => acc + s.duration, 0);
  const nextScenes = recomputeSequentialScenes(
    scenes.map((sc) =>
      sc.id === src.sceneId ? { ...sc, duration: Math.max(sc.duration, roundTo(sceneTotal, 2)) } : sc,
    ),
  );
  const nextShots = recomputeShotsTimeline(nextRaw, nextScenes);
  const totalDuration = roundTo(nextScenes.reduce((a, s) => a + s.duration, 0), 2);
  return {
    scenes: nextScenes,
    shots: nextShots,
    duplicatedShot: nextShots.find((s) => s.id === copy.id) ?? copy,
    totalDuration,
  };
}

export function deleteShot(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  shotId: string,
): { scenes: DirectorScene[]; shots: DirectorShot[]; removed: boolean } {
  if (shots.length <= 1) return { scenes: [...scenes], shots: [...shots], removed: false };
  const nextShots = recomputeShotsTimeline(
    shots.filter((sh) => sh.id !== shotId),
    scenes,
  );
  return { scenes: [...scenes], shots: nextShots, removed: true };
}

export function reorderShots(
  scenes: readonly DirectorScene[],
  shots: readonly DirectorShot[],
  shotId: string,
  targetIndex: number,
): DirectorShot[] {
  const fromIdx = shots.findIndex((s) => s.id === shotId);
  if (fromIdx === -1 || shots.length <= 1) return [...shots];
  const clamped = Math.max(0, Math.min(shots.length - 1, Math.round(targetIndex)));
  if (clamped === fromIdx) return [...shots];
  const copy = [...shots];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(clamped, 0, moved);
  return recomputeShotsTimeline(copy, scenes);
}

export function createScriptEntry(
  scriptLines: readonly ScriptEntry[],
  options: {
    speaker?: string;
    text: string;
    startTime: number;
    endTime: number;
    sceneId?: string;
    shotId?: string;
    role?: AudioTrackRole;
    audioLayerId?: string;
  },
): ScriptEntry[] {
  const startTime = Math.max(0, roundTo(options.startTime, 2));
  const endTime = Math.max(startTime + 0.3, roundTo(options.endTime, 2));
  const entry: ScriptEntry = {
    id: createId('scr'),
    speaker: options.speaker?.trim() || 'Narrator',
    text: options.text.trim(),
    startTime,
    endTime,
    sceneId: options.sceneId,
    shotId: options.shotId,
    role: options.role ?? 'voice',
    audioLayerId: options.audioLayerId,
  };
  return [...scriptLines, entry].sort((a, b) => a.startTime - b.startTime);
}

export function updateScriptEntry(
  scriptLines: readonly ScriptEntry[],
  id: string,
  patch: Partial<ScriptEntry>,
): ScriptEntry[] {
  return scriptLines
    .map((entry) => {
      if (entry.id !== id) return entry;
      const startTime =
        typeof patch.startTime === 'number' ? Math.max(0, roundTo(patch.startTime, 2)) : entry.startTime;
      const endTime =
        typeof patch.endTime === 'number'
          ? Math.max(startTime + 0.2, roundTo(patch.endTime, 2))
          : Math.max(startTime + 0.2, entry.endTime);
      return { ...entry, ...patch, startTime, endTime };
    })
    .sort((a, b) => a.startTime - b.startTime);
}

export function deleteScriptEntry(scriptLines: readonly ScriptEntry[], id: string): ScriptEntry[] {
  return scriptLines.filter((e) => e.id !== id);
}

export function syncScriptToCaptions(
  scriptLines: readonly ScriptEntry[],
  existingCaptions: ProjectCaptions | undefined,
): ProjectCaptions {
  const blocks = scriptLines
    .filter((s) => s.text.trim().length > 0 && s.role === 'voice')
    .map((s) => ({
      id: createId('cap'),
      startTime: s.startTime,
      endTime: s.endTime,
      text: s.text.trim(),
    }));
  return {
    enabled: true,
    stylePreset: existingCaptions?.stylePreset ?? 'clean',
    fontSize: existingCaptions?.fontSize ?? 42,
    color: existingCaptions?.color ?? '#FFFFFF',
    backgroundColor: existingCaptions?.backgroundColor ?? '#090D16',
    backgroundPadding: existingCaptions?.backgroundPadding ?? 16,
    borderRadius: existingCaptions?.borderRadius ?? 14,
    positionY: existingCaptions?.positionY ?? 12,
    highlightActiveWord: existingCaptions?.highlightActiveWord ?? true,
    blocks,
  };
}

export function getLightingForPreset(preset: LightingPreset) {
  const base = { ...DEFAULT_LIGHTING_CONFIG, preset, enabled: true };
  if (preset === 'studio') {
    return {
      ...base,
      exposure: 1.05,
      ambientColor: '#D9ECFF',
      ambientIntensity: 0.72,
      keyColor: '#FFF4E0',
      keyIntensity: 0.85,
      keyAngleX: 25,
      keyAngleY: 35,
      rimColor: '#23E2B8',
      rimIntensity: 0.45,
      shadowEnabled: true,
      shadowIntensity: 36,
    };
  }
  if (preset === 'warmSunset') {
    return {
      ...base,
      exposure: 1.08,
      ambientColor: '#FFD6A5',
      ambientIntensity: 0.65,
      keyColor: '#FF9E44',
      keyIntensity: 1.15,
      keyAngleX: 38,
      keyAngleY: 18,
      rimColor: '#FDE047',
      rimIntensity: 0.55,
      shadowEnabled: true,
      shadowIntensity: 48,
    };
  }
  if (preset === 'coolNeon') {
    return {
      ...base,
      exposure: 1.02,
      ambientColor: '#1E3A5F',
      ambientIntensity: 0.55,
      keyColor: '#38BDF8',
      keyIntensity: 0.95,
      rimColor: '#23E2B8',
      rimIntensity: 0.9,
      spotlightEnabled: true,
      spotlightColor: '#818CF8',
      spotlightIntensity: 0.7,
    };
  }
  if (preset === 'highKey') {
    return {
      ...base,
      exposure: 1.15,
      ambientColor: '#FFFFFF',
      ambientIntensity: 1.05,
      keyColor: '#FFFFFF',
      keyIntensity: 0.65,
      rimColor: '#CBD5E1',
      rimIntensity: 0.25,
      shadowEnabled: false,
    };
  }
  if (preset === 'noir') {
    return {
      ...base,
      exposure: 0.94,
      ambientColor: '#94A3B8',
      ambientIntensity: 0.28,
      keyColor: '#F8FAFC',
      keyIntensity: 1.2,
      keyAngleX: 48,
      keyAngleY: 42,
      rimColor: '#E2E8F0',
      rimIntensity: 0.7,
      spotlightEnabled: true,
      spotlightColor: '#FFFFFF',
      spotlightIntensity: 0.95,
      shadowEnabled: true,
      shadowIntensity: 68,
    };
  }
  return base;
}

export function applyVisualStylePresetToProject(project: Project, styleId: string): Project {
  const preset = VISUAL_STYLE_PRESETS.find((p) => p.id === styleId);
  if (!preset) return project;
  return {
    ...project,
    background: { ...preset.background },
    lighting: getLightingForPreset(preset.lightingPreset),
    world: { ...preset.world },
    updatedAt: Date.now(),
  };
}

export interface CreationWindowOptions {
  projectDuration: number;
  scenes?: readonly DirectorScene[];
  shots?: readonly DirectorShot[];
  activeSceneId?: string | null;
  activeShotId?: string | null;
  activeSelectionScope?: 'scene' | 'shot';
  explicitStartTime?: number;
  defaultDuration?: number;
  fallbackToProject?: boolean;
}

export interface CreationWindowResult {
  inPoint: number;
  outPoint: number;
  scopeKind: 'project' | 'scene' | 'shot';
  scopeId?: string;
}

export function resolveCreationWindowForSelection(
  options: CreationWindowOptions,
): CreationWindowResult {
  const projectDuration = Math.max(0.5, options.projectDuration);
  const scenes = options.scenes ?? [];
  const shots = options.shots ?? [];
  const isMultiScene = scenes.length > 1;
  const isMultiShot = shots.length > 1;
  const minClip = 0.25;

  const buildResult = (
    winStart: number,
    winEnd: number,
    scopeKind: 'project' | 'scene' | 'shot',
    scopeId?: string,
  ): CreationWindowResult => {
    const clampedWinStart = Math.max(0, Math.min(projectDuration - minClip, winStart));
    const clampedWinEnd = Math.max(clampedWinStart + minClip, Math.min(projectDuration, winEnd));
    const hasExplicitStart =
      typeof options.explicitStartTime === 'number' && Number.isFinite(options.explicitStartTime);
    const inPoint = hasExplicitStart
      ? Math.max(clampedWinStart, Math.min(clampedWinEnd - minClip, options.explicitStartTime!))
      : clampedWinStart;
    const requestedDur =
      typeof options.defaultDuration === 'number' && options.defaultDuration > 0
        ? options.defaultDuration
        : clampedWinEnd - inPoint;
    const outPoint = Math.min(clampedWinEnd, Math.max(inPoint + minClip, inPoint + requestedDur));
    return {
      inPoint: roundTo(inPoint, 2),
      outPoint: roundTo(Math.max(inPoint + minClip, outPoint), 2),
      scopeKind,
      scopeId,
    };
  };

  if (options.activeSelectionScope === 'scene' && isMultiScene && options.activeSceneId) {
    const sc = scenes.find((s) => s.id === options.activeSceneId);
    if (sc) {
      return buildResult(sc.startTime, sc.startTime + sc.duration, 'scene', sc.id);
    }
  }

  if (isMultiShot && options.activeShotId) {
    const sh = shots.find((s) => s.id === options.activeShotId);
    if (sh) {
      return buildResult(sh.startTime, sh.startTime + sh.duration, 'shot', sh.id);
    }
  }

  if (isMultiScene && options.activeSceneId) {
    const sc = scenes.find((s) => s.id === options.activeSceneId);
    if (sc) {
      return buildResult(sc.startTime, sc.startTime + sc.duration, 'scene', sc.id);
    }
  }

  return buildResult(0, projectDuration, 'project');
}

export function findPrimaryLayerInRange<
  T extends { id: string; visible: boolean; inPoint: number; outPoint: number; type?: string },
>(layers: readonly T[], startTime: number, endTime: number): T | null {
  const eps = 1e-3;
  const overlapping = layers.filter(
    (l) =>
      l.visible &&
      l.type !== 'audio' &&
      l.outPoint > startTime + eps &&
      l.inPoint < endTime - eps,
  );
  if (overlapping.length === 0) return null;
  // Prefer the topmost (last in stack) visible non-audio layer overlapping the range
  return overlapping[overlapping.length - 1];
}

