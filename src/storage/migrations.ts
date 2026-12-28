import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type Project,
} from '../engine/types';
import { validateProject } from '../engine/project';

export const DATABASE_SCHEMA_VERSION = 2;
export const BACKUP_FORMAT = 'designocreate.backup';
export const BACKUP_SCHEMA_VERSION = 1;

export type MigrationStep = (record: Record<string, unknown>) => Record<string, unknown>;

/**
 * Registry of incremental, non-destructive migrations keyed by source schemaVersion.
 * Each step upgrades a project document from version N -> N + 1 while preserving
 * all unknown/custom fields so older projects remain forward- and backward-safe.
 */
const PROJECT_MIGRATIONS: Record<number, MigrationStep> = {
  // Example future migration slot:
  // 1: (doc) => ({ ...doc, schemaVersion: 2, ... }),
};

export interface MigrationResult {
  ok: boolean;
  migrated: boolean;
  fromVersion: number;
  toVersion: number;
  project?: Project;
  /** Original untouched record preserved when migration fails so caller can restore it. */
  rollbackRecord?: unknown;
  restored?: boolean;
  error?: string;
}

export interface ProjectBackupRecord {
  id: string;
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  createdAt: number;
  reason: 'pre_update' | 'pre_migration' | 'manual' | 'recovery';
  appVersion: string;
  dbVersion: number;
  projectCount: number;
  totalLayers: number;
  totalAssets: number;
  checksumSha256?: string;
  projects: Project[];
  meta: Record<string, unknown>;
  settings: Record<string, string>;
}

function deepCloneSafe<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value)) as T;
  }
}

export function migrateProjectRecord(
  raw: unknown,
  options?: {
    migrations?: Record<number, MigrationStep>;
    targetVersion?: number;
  },
): MigrationResult {
  const migrations = options?.migrations ?? PROJECT_MIGRATIONS;
  const targetVersion = options?.targetVersion ?? PROJECT_SCHEMA_VERSION;
  const rollbackRecord = raw && typeof raw === 'object' ? deepCloneSafe(raw) : raw;

  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      migrated: false,
      fromVersion: 0,
      toVersion: 0,
      rollbackRecord,
      restored: true,
      error: 'Project record is not a valid JSON object.',
    };
  }

  const original = raw as Record<string, unknown>;
  const fromVersion =
    typeof original.schemaVersion === 'number' && Number.isFinite(original.schemaVersion)
      ? Math.floor(original.schemaVersion)
      : 0;

  if (fromVersion < 1) {
    return {
      ok: false,
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      rollbackRecord,
      restored: true,
      error: 'Project record is missing a valid schemaVersion.',
    };
  }

  if (fromVersion > targetVersion) {
    return {
      ok: false,
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      rollbackRecord,
      restored: true,
      error: `Project uses newer schema v${fromVersion} (supported up to v${targetVersion}). Keeping original data intact.`,
    };
  }

  if (original.format !== PROJECT_FILE_FORMAT) {
    return {
      ok: false,
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      rollbackRecord,
      restored: true,
      error: `Unrecognized project format "${String(original.format)}".`,
    };
  }

  let current: Record<string, unknown> = deepCloneSafe(original);
  let version = fromVersion;
  let migrated = false;

  try {
    while (version < targetVersion) {
      const step = migrations[version];
      if (!step) {
        // Safe passthrough bump only when no structural migration step is registered.
        current = { ...current, schemaVersion: version + 1 };
      } else {
        const next = step(deepCloneSafe(current));
        if (!next || typeof next !== 'object') {
          throw new Error(`Migration v${version} -> v${version + 1} returned invalid data.`);
        }
        current = { ...next, schemaVersion: version + 1 };
      }
      version += 1;
      migrated = true;
    }

    // Validate the migrated document when targeting the live schema version.
    if (targetVersion === PROJECT_SCHEMA_VERSION) {
      const validated = validateProject(current);
      if (!validated.ok) {
        return {
          ok: false,
          migrated: false,
          fromVersion,
          toVersion: fromVersion,
          rollbackRecord,
          restored: true,
          error: `Validation failed after migration: ${validated.error}`,
        };
      }
      return {
        ok: true,
        migrated,
        fromVersion,
        toVersion: version,
        project: validated.project,
        rollbackRecord,
      };
    }

    if (!Array.isArray(current.layers)) {
      return {
        ok: false,
        migrated: false,
        fromVersion,
        toVersion: fromVersion,
        rollbackRecord,
        restored: true,
        error: 'Migrated project is missing its layers array.',
      };
    }

    return {
      ok: true,
      migrated,
      fromVersion,
      toVersion: version,
      project: current as unknown as Project,
      rollbackRecord,
    };
  } catch (err) {
    return {
      ok: false,
      migrated: false,
      fromVersion,
      toVersion: fromVersion,
      rollbackRecord,
      restored: true,
      error: err instanceof Error ? err.message : 'Unexpected migration error.',
    };
  }
}

export async function computeTextSha256(text: string): Promise<string | undefined> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return undefined;
    const encoded = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return undefined;
  }
}

export function buildBackupPayload(input: {
  id: string;
  reason: ProjectBackupRecord['reason'];
  appVersion: string;
  projects: Project[];
  meta: Record<string, unknown>;
  settings: Record<string, string>;
  createdAt?: number;
}): ProjectBackupRecord {
  const clonedProjects = deepCloneSafe(input.projects);
  const totalLayers = clonedProjects.reduce(
    (sum, p) => sum + (Array.isArray(p.layers) ? p.layers.length : 0),
    0,
  );
  const totalAssets = clonedProjects.reduce(
    (sum, p) => sum + (Array.isArray(p.assets) ? p.assets.length : 0),
    0,
  );

  return {
    id: input.id,
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    createdAt: input.createdAt ?? Date.now(),
    reason: input.reason,
    appVersion: input.appVersion,
    dbVersion: DATABASE_SCHEMA_VERSION,
    projectCount: clonedProjects.length,
    totalLayers,
    totalAssets,
    projects: clonedProjects,
    meta: deepCloneSafe(input.meta),
    settings: { ...input.settings },
  };
}

export function serializeBackupCanonical(backup: ProjectBackupRecord): string {
  const { checksumSha256: _ignored, ...rest } = backup;
  return JSON.stringify(rest);
}

export async function verifyBackupPayload(
  backup: unknown,
): Promise<{ ok: true; backup: ProjectBackupRecord } | { ok: false; error: string }> {
  if (!backup || typeof backup !== 'object') {
    return { ok: false, error: 'Backup record is empty or invalid.' };
  }
  const obj = backup as ProjectBackupRecord;
  if (obj.format !== BACKUP_FORMAT) {
    return { ok: false, error: 'Unrecognized backup format.' };
  }
  if (!Array.isArray(obj.projects)) {
    return { ok: false, error: 'Backup is missing its projects array.' };
  }
  if (obj.projectCount !== obj.projects.length) {
    return { ok: false, error: 'Backup project count does not match stored records.' };
  }
  if (obj.checksumSha256) {
    const computed = await computeTextSha256(serializeBackupCanonical(obj));
    if (computed && computed !== obj.checksumSha256) {
      return { ok: false, error: 'Backup integrity checksum mismatch.' };
    }
  }
  for (const proj of obj.projects) {
    const res = validateProject(proj);
    if (!res.ok) {
      return { ok: false, error: `Backup contains invalid project: ${res.error}` };
    }
  }
  return { ok: true, backup: obj };
}

export function verifyProjectWriteMatches(expected: Project, readBack: Project | null): boolean {
  if (!readBack) return false;
  if (readBack.id !== expected.id) return false;
  if (readBack.updatedAt !== expected.updatedAt) return false;
  const expectedLayers = Array.isArray(expected.layers) ? expected.layers.length : 0;
  const actualLayers = Array.isArray(readBack.layers) ? readBack.layers.length : 0;
  if (expectedLayers !== actualLayers) return false;
  const expectedAssets = Array.isArray(expected.assets) ? expected.assets.length : 0;
  const actualAssets = Array.isArray(readBack.assets) ? readBack.assets.length : 0;
  if (expectedAssets !== actualAssets) return false;
  return true;
}
