import type { EasingType, JsonPresetManifest, ShapeKind } from '../engine/types';

export type ModuleKind = 'shape' | 'easing' | 'preset' | 'exporter' | 'effect';

export interface BaseModuleManifest {
  id: string;
  kind: ModuleKind;
  name: string;
  version: string;
  description: string;
}

export interface ShapeModuleManifest extends BaseModuleManifest {
  kind: 'shape';
  shape: ShapeKind;
  defaultFill: string;
  defaultStroke: string;
  defaultWidth: number;
  defaultHeight: number;
}

export interface EasingModuleManifest extends BaseModuleManifest {
  kind: 'easing';
  easing: EasingType;
}

export interface ExportFormatManifest extends BaseModuleManifest {
  kind: 'exporter';
  container: 'mp4' | 'webm';
  mimeType: string;
  extension: string;
  defaultResolution: { width: number; height: number };
  defaultFps: number;
  supportsWebCodecs: boolean;
}

export interface PresetModuleManifest extends BaseModuleManifest {
  kind: 'preset';
  preset: JsonPresetManifest;
}

export type RegisteredModule =
  | ShapeModuleManifest
  | EasingModuleManifest
  | ExportFormatManifest
  | PresetModuleManifest;

class ModuleRegistry {
  private readonly modules = new Map<string, RegisteredModule>();

  register(manifest: RegisteredModule): void {
    this.modules.set(`${manifest.kind}:${manifest.id}`, manifest);
  }

  getAll(): RegisteredModule[] {
    return Array.from(this.modules.values());
  }

  getByKind<K extends RegisteredModule['kind']>(
    kind: K,
  ): Extract<RegisteredModule, { kind: K }>[] {
    return Array.from(this.modules.values()).filter(
      (mod): mod is Extract<RegisteredModule, { kind: K }> => mod.kind === kind,
    );
  }

  clear(): void {
    this.modules.clear();
  }
}

export const moduleRegistry = new ModuleRegistry();

export function validateJsonPreset(raw: unknown): { ok: true; preset: JsonPresetManifest } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Preset file must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'designocreate.preset') {
    return { ok: false, error: 'Invalid preset format identifier (expected "designocreate.preset").' };
  }
  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
    return { ok: false, error: 'Preset schemaVersion must be a positive number.' };
  }
  if (typeof obj.id !== 'string' || !obj.id.trim()) {
    return { ok: false, error: 'Preset is missing a valid id.' };
  }
  if (typeof obj.name !== 'string' || !obj.name.trim()) {
    return { ok: false, error: 'Preset is missing a valid name.' };
  }
  if (obj.category !== 'layer' && obj.category !== 'camera' && obj.category !== 'motion') {
    return { ok: false, error: 'Preset category must be "layer", "camera", or "motion".' };
  }

  return {
    ok: true,
    preset: {
      format: 'designocreate.preset',
      schemaVersion: obj.schemaVersion,
      id: obj.id.trim(),
      name: obj.name.trim(),
      description: typeof obj.description === 'string' ? obj.description : '',
      category: obj.category,
      author: typeof obj.author === 'string' ? obj.author : undefined,
      layerPatch:
        obj.layerPatch && typeof obj.layerPatch === 'object'
          ? (obj.layerPatch as JsonPresetManifest['layerPatch'])
          : undefined,
      cameraPatch:
        obj.cameraPatch && typeof obj.cameraPatch === 'object'
          ? (obj.cameraPatch as JsonPresetManifest['cameraPatch'])
          : undefined,
    },
  };
}
