import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  RESOLUTION_OPTIONS,
  type AspectRatio,
  type Layer,
  type Project,
  type ProjectAsset,
  type ResolutionPreset,
} from './types';
import { createId } from './animation';

const VALID_RESOLUTIONS = new Set<string>(RESOLUTION_OPTIONS.map((r) => r.id));

export function validateProject(raw: unknown): { ok: true; project: Project } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Project file must be a JSON object.' };
  }

  const obj = raw as Record<string, unknown>;
  if (obj.format !== PROJECT_FILE_FORMAT) {
    return {
      ok: false,
      error: `Unrecognized project format. Expected "${PROJECT_FILE_FORMAT}".`,
    };
  }

  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'Project file is missing a valid schemaVersion.' };
  }

  if (obj.schemaVersion > PROJECT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `This file uses schema v${obj.schemaVersion}, newer than supported v${PROJECT_SCHEMA_VERSION}.`,
    };
  }

  const ratio: AspectRatio =
    obj.aspectRatio === '9:16' || obj.aspectRatio === '1:1' || obj.aspectRatio === '16:9'
      ? obj.aspectRatio
      : '16:9';

  const resolution: ResolutionPreset | undefined =
    typeof obj.resolution === 'string' && VALID_RESOLUTIONS.has(obj.resolution)
      ? (obj.resolution as ResolutionPreset)
      : undefined;

  const thumbnail =
    typeof obj.thumbnail === 'string' && obj.thumbnail.startsWith('data:image/')
      ? obj.thumbnail
      : undefined;

  const duration =
    typeof obj.duration === 'number' && Number.isFinite(obj.duration) && obj.duration >= 1
      ? Math.min(86400, obj.duration)
      : 8;

  const fps =
    typeof obj.fps === 'number' && Number.isFinite(obj.fps) && obj.fps >= 20 && obj.fps <= 60
      ? Math.round(obj.fps)
      : 30;

  if (!Array.isArray(obj.layers)) {
    return { ok: false, error: 'Project file is missing a layers array.' };
  }

  const bgRaw = (obj.background ?? {}) as Record<string, unknown>;
  const camRaw = (obj.camera ?? {}) as Record<string, unknown>;

  const now = Date.now();

  const project: Project = {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : createId('proj'),
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Untitled Project',
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
    aspectRatio: ratio,
    ...(resolution ? { resolution } : {}),
    ...(thumbnail ? { thumbnail } : {}),
    duration,
    fps,
    background: {
      type:
        bgRaw.type === 'solid' || bgRaw.type === 'radial' || bgRaw.type === 'image'
          ? bgRaw.type
          : 'gradient',
      colorA: typeof bgRaw.colorA === 'string' ? bgRaw.colorA : '#071126',
      colorB: typeof bgRaw.colorB === 'string' ? bgRaw.colorB : '#102446',
      ...(typeof bgRaw.colorC === 'string' ? { colorC: bgRaw.colorC } : {}),
      angle: typeof bgRaw.angle === 'number' ? bgRaw.angle : 135,
      ...(typeof bgRaw.imageSrc === 'string' ? { imageSrc: bgRaw.imageSrc } : {}),
      ...(bgRaw.imageFit === 'contain' || bgRaw.imageFit === 'cover'
        ? { imageFit: bgRaw.imageFit }
        : {}),
      ...(typeof bgRaw.imageOpacity === 'number' ? { imageOpacity: bgRaw.imageOpacity } : {}),
      ...(typeof bgRaw.imageBlur === 'number' ? { imageBlur: bgRaw.imageBlur } : {}),
      ...(typeof bgRaw.overlayColor === 'string' ? { overlayColor: bgRaw.overlayColor } : {}),
      ...(typeof bgRaw.overlayOpacity === 'number' ? { overlayOpacity: bgRaw.overlayOpacity } : {}),
      ...(typeof bgRaw.vignette === 'number' ? { vignette: bgRaw.vignette } : {}),
    },
    camera: {
      x: typeof camRaw.x === 'number' ? camRaw.x : 0,
      y: typeof camRaw.y === 'number' ? camRaw.y : 0,
      z: typeof camRaw.z === 'number' ? camRaw.z : 11.2,
      ...(typeof camRaw.rotX === 'number' ? { rotX: camRaw.rotX } : {}),
      ...(typeof camRaw.rotY === 'number' ? { rotY: camRaw.rotY } : {}),
      targetX: typeof camRaw.targetX === 'number' ? camRaw.targetX : 0,
      targetY: typeof camRaw.targetY === 'number' ? camRaw.targetY : 0,
      ...(typeof camRaw.targetZ === 'number' ? { targetZ: camRaw.targetZ } : {}),
      fov: typeof camRaw.fov === 'number' ? camRaw.fov : 44,
      ...(typeof camRaw.zoom === 'number' ? { zoom: camRaw.zoom } : {}),
      ...(typeof camRaw.perspective === 'number' ? { perspective: camRaw.perspective } : {}),
      ...(typeof camRaw.focusDistance === 'number' ? { focusDistance: camRaw.focusDistance } : {}),
      ...(typeof camRaw.focusBlur === 'number' ? { focusBlur: camRaw.focusBlur } : {}),
      ...(typeof camRaw.roll === 'number' ? { roll: camRaw.roll } : {}),
      ...(typeof camRaw.shake === 'number' ? { shake: camRaw.shake } : {}),
      ...(camRaw.cameraMove && typeof camRaw.cameraMove === 'object'
        ? { cameraMove: camRaw.cameraMove as Project['camera']['cameraMove'] }
        : {}),
      keyframes:
        camRaw.keyframes && typeof camRaw.keyframes === 'object'
          ? (camRaw.keyframes as Project['camera']['keyframes'])
          : {},
    },
    ...(obj.lighting && typeof obj.lighting === 'object'
      ? { lighting: obj.lighting as Project['lighting'] }
      : {}),
    layers: obj.layers as Layer[],
    assets: Array.isArray(obj.assets) ? (obj.assets as ProjectAsset[]) : [],
    ...(obj.captions && typeof obj.captions === 'object'
      ? { captions: obj.captions as Project['captions'] }
      : {}),
    ...(obj.audioSettings && typeof obj.audioSettings === 'object'
      ? { audioSettings: obj.audioSettings as Project['audioSettings'] }
      : {}),
    ...(Array.isArray(obj.tracks) ? { tracks: obj.tracks as Project['tracks'] } : {}),
    ...(Array.isArray(obj.scenes) ? { scenes: obj.scenes as Project['scenes'] } : {}),
    ...(Array.isArray(obj.shots) ? { shots: obj.shots as Project['shots'] } : {}),
    ...(Array.isArray(obj.scriptLines)
      ? { scriptLines: obj.scriptLines as Project['scriptLines'] }
      : {}),
    ...(obj.world && typeof obj.world === 'object'
      ? { world: obj.world as Project['world'] }
      : {}),
    ...(obj.directorMode && typeof obj.directorMode === 'object'
      ? { directorMode: obj.directorMode as Project['directorMode'] }
      : {}),
    metadata:
      obj.metadata && typeof obj.metadata === 'object'
        ? (obj.metadata as Record<string, unknown>)
        : undefined,
  };

  return { ok: true, project };
}

export function serializeProject(project: Project): string {
  return JSON.stringify(
    {
      ...project,
      format: PROJECT_FILE_FORMAT,
      schemaVersion: PROJECT_SCHEMA_VERSION,
    },
    null,
    2,
  );
}
