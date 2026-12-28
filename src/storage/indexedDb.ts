import { createId } from '../engine/animation';
import {
  extractCharacterAssetsFromProjects,
  isImageAssetRecord,
  mergeCharacterAssets,
} from '../engine/characters';
import type { Project, ProjectAsset, ResolutionPreset } from '../engine/types';
import {
  DATABASE_SCHEMA_VERSION,
  buildBackupPayload,
  computeTextSha256,
  migrateProjectRecord,
  serializeBackupCanonical,
  verifyBackupPayload,
  verifyProjectWriteMatches,
  type ProjectBackupRecord,
} from './migrations';

const DB_NAME = 'designocreate-db';
const DB_VERSION = DATABASE_SCHEMA_VERSION;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';
const STORE_BACKUPS = 'backups';
const STORE_SETTINGS = 'settings';
const LAST_PROJECT_KEY = 'lastActiveProjectId';
const CHARACTER_LIBRARY_SETTINGS_KEY = 'characterLibraryAssets';
const MAX_BACKUPS_RETAINED = 10;

export interface ProjectSummary {
  id: string;
  name: string;
  aspectRatio: Project['aspectRatio'];
  resolution?: ResolutionPreset;
  thumbnail?: string;
  duration: number;
  layerCount: number;
  createdAt: number;
  updatedAt: number;
  bgColorA: string;
  bgColorB: string;
}

export interface BackupSummary {
  id: string;
  createdAt: number;
  reason: ProjectBackupRecord['reason'];
  appVersion: string;
  projectCount: number;
  totalLayers: number;
  totalAssets: number;
  hasChecksum: boolean;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // Non-destructive upgrade: preserve all existing object stores & records.
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        db.createObjectStore(STORE_BACKUPS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function collectDesignocreateLocalSettings(): Record<string, string> {
  const settings: Record<string, string> = {};
  if (typeof window === 'undefined' || !window.localStorage) return settings;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('designocreate:') || key.startsWith('designocreate_')) {
        const val = window.localStorage.getItem(key);
        if (val !== null) settings[key] = val;
      }
    }
  } catch {
    // Ignore storage read restrictions
  }
  return settings;
}

function restoreDesignocreateLocalSettings(settings: Record<string, string>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    for (const [key, val] of Object.entries(settings)) {
      if (key.startsWith('designocreate:') || key.startsWith('designocreate_')) {
        // Never overwrite current setting if absent in backup; restore backed-up values safely.
        window.localStorage.setItem(key, val);
      }
    }
  } catch {
    // Ignore storage write restrictions
  }
}

export async function saveProjectToDb(
  project: Project,
  options?: { setActive?: boolean },
): Promise<Project> {
  const payload: Project = { ...project, updatedAt: Date.now() };
  if (!isIndexedDbAvailable()) return payload;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(payload);
    if (options?.setActive !== false) {
      tx.objectStore(STORE_META).put(payload.id, LAST_PROJECT_KEY);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save project'));
  });
  db.close();
  return payload;
}

/**
 * Persists a project and reads it back from IndexedDB to guarantee
 * pending edits are durably written before any update/reload proceeds.
 */
export async function flushAndVerifyProjectSaved(
  project: Project,
): Promise<{ ok: true; project: Project } | { ok: false; error: string }> {
  try {
    const saved = await saveProjectToDb(project, { setActive: true });
    if (!isIndexedDbAvailable()) {
      return { ok: true, project: saved };
    }
    const readBack = await loadProjectFromDb(saved.id);
    if (!verifyProjectWriteMatches(saved, readBack)) {
      return {
        ok: false,
        error: 'Project write verification failed. Update paused to keep your work safe.',
      };
    }
    return { ok: true, project: saved };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save project before update.',
    };
  }
}

export async function loadProjectFromDb(id: string): Promise<Project | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDatabase();
  const raw = await new Promise<unknown>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(id);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to load project'));
  });
  db.close();
  if (!raw) return null;
  const migrated = migrateProjectRecord(raw);
  if (migrated.ok && migrated.project) {
    return migrated.project;
  }
  return raw as Project;
}

export async function loadLastActiveProject(): Promise<Project | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDatabase();
  const lastId = await new Promise<string | null>((resolve) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(LAST_PROJECT_KEY);
    req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
    req.onerror = () => resolve(null);
  });
  if (!lastId) {
    db.close();
    return null;
  }
  const raw = await new Promise<unknown>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(lastId);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => resolve(null);
  });
  db.close();
  if (!raw) return null;
  const migrated = migrateProjectRecord(raw);
  return migrated.ok && migrated.project ? migrated.project : (raw as Project);
}

export async function clearLastActiveProject(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).delete(LAST_PROJECT_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear active project'));
  });
  db.close();
}

export async function listProjectsFromDb(): Promise<ProjectSummary[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openDatabase();
  const projects = await new Promise<Project[]>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => resolve((req.result as Project[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to list projects'));
  });
  db.close();

  return projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      aspectRatio: p.aspectRatio,
      resolution: p.resolution,
      thumbnail: p.thumbnail,
      duration: p.duration,
      layerCount: Array.isArray(p.layers) ? p.layers.length : 0,
      createdAt: p.createdAt ?? p.updatedAt ?? 0,
      updatedAt: p.updatedAt ?? p.createdAt ?? 0,
      bgColorA: p.background?.colorA ?? '#071126',
      bgColorB: p.background?.colorB ?? '#0F2547',
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function renameProjectInDb(id: string, newName: string): Promise<Project | null> {
  const existing = await loadProjectFromDb(id);
  if (!existing) return null;
  const safeName = newName.trim() || existing.name;
  return saveProjectToDb({ ...existing, name: safeName }, { setActive: false });
}

export async function duplicateProjectInDb(id: string): Promise<Project | null> {
  const existing = await loadProjectFromDb(id);
  if (!existing) return null;
  const now = Date.now();
  const cloned: Project = {
    ...structuredClone(existing),
    id: createId('proj'),
    name: `${existing.name} Copy`,
    createdAt: now,
    updatedAt: now,
  };
  return saveProjectToDb(cloned, { setActive: false });
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(id);
    const metaStore = tx.objectStore(STORE_META);
    const req = metaStore.get(LAST_PROJECT_KEY);
    req.onsuccess = () => {
      if (req.result === id) {
        metaStore.delete(LAST_PROJECT_KEY);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete project'));
  });
  db.close();
}

export async function createPreUpdateBackup(options: {
  reason: ProjectBackupRecord['reason'];
  appVersion: string;
  activeProject?: Project | null;
}): Promise<{ ok: true; backup: BackupSummary } | { ok: false; error: string }> {
  try {
    if (options.activeProject) {
      const flushed = await flushAndVerifyProjectSaved(options.activeProject);
      if (!flushed.ok) return flushed;
    }

    if (!isIndexedDbAvailable()) {
      return {
        ok: true,
        backup: {
          id: createId('bkp'),
          createdAt: Date.now(),
          reason: options.reason,
          appVersion: options.appVersion,
          projectCount: options.activeProject ? 1 : 0,
          totalLayers: options.activeProject?.layers.length ?? 0,
          totalAssets: options.activeProject?.assets.length ?? 0,
          hasChecksum: false,
        },
      };
    }

    const db = await openDatabase();
    const { projects, meta } = await new Promise<{ projects: Project[]; meta: Record<string, unknown> }>(
      (resolve, reject) => {
        const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readonly');
        const pReq = tx.objectStore(STORE_PROJECTS).getAll();
        const mReqKeys = tx.objectStore(STORE_META).getAllKeys();
        const mReqVals = tx.objectStore(STORE_META).getAll();
        tx.oncomplete = () => {
          const m: Record<string, unknown> = {};
          const keys = (mReqKeys.result as IDBValidKey[]) ?? [];
          const vals = (mReqVals.result as unknown[]) ?? [];
          keys.forEach((k, idx) => {
            m[String(k)] = vals[idx];
          });
          resolve({ projects: (pReq.result as Project[]) ?? [], meta: m });
        };
        tx.onerror = () => reject(tx.error ?? new Error('Failed to read projects for backup'));
      },
    );

    const settings = collectDesignocreateLocalSettings();
    const backup = buildBackupPayload({
      id: createId('bkp'),
      reason: options.reason,
      appVersion: options.appVersion,
      projects,
      meta,
      settings,
    });
    backup.checksumSha256 = await computeTextSha256(serializeBackupCanonical(backup));

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readwrite');
      tx.objectStore(STORE_BACKUPS).put(backup);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to store backup'));
    });

    // Verify stored backup reads back intact before pruning older backups.
    const stored = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_BACKUPS).get(backup.id);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to verify stored backup'));
    });
    const verified = await verifyBackupPayload(stored);
    if (!verified.ok) {
      db.close();
      return verified;
    }

    // Prune oldest backups beyond MAX_BACKUPS_RETAINED (never touches STORE_PROJECTS).
    const allBackups = await new Promise<ProjectBackupRecord[]>((resolve) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_BACKUPS).getAll();
      req.onsuccess = () => resolve((req.result as ProjectBackupRecord[]) ?? []);
      req.onerror = () => resolve([]);
    });
    if (allBackups.length > MAX_BACKUPS_RETAINED) {
      const toDelete = allBackups
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(MAX_BACKUPS_RETAINED);
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_BACKUPS, 'readwrite');
        const store = tx.objectStore(STORE_BACKUPS);
        for (const item of toDelete) {
          store.delete(item.id);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }

    db.close();
    return {
      ok: true,
      backup: {
        id: backup.id,
        createdAt: backup.createdAt,
        reason: backup.reason,
        appVersion: backup.appVersion,
        projectCount: backup.projectCount,
        totalLayers: backup.totalLayers,
        totalAssets: backup.totalAssets,
        hasChecksum: Boolean(backup.checksumSha256),
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to create recoverable backup.',
    };
  }
}

export async function listBackupsFromDb(): Promise<BackupSummary[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openDatabase();
    const rows = await new Promise<ProjectBackupRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_BACKUPS).getAll();
      req.onsuccess = () => resolve((req.result as ProjectBackupRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to list backups'));
    });
    db.close();
    return rows
      .map((b) => ({
        id: b.id,
        createdAt: b.createdAt,
        reason: b.reason,
        appVersion: b.appVersion,
        projectCount: b.projectCount,
        totalLayers: b.totalLayers,
        totalAssets: b.totalAssets,
        hasChecksum: Boolean(b.checksumSha256),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/**
 * Restores projects and preferences from a verified backup without deleting
 * any newer valid projects currently stored in IndexedDB.
 */
export async function restoreBackupFromDb(
  backupId: string,
): Promise<{ ok: true; restoredCount: number } | { ok: false; error: string }> {
  if (!isIndexedDbAvailable()) {
    return { ok: false, error: 'IndexedDB is unavailable in this environment.' };
  }
  try {
    const db = await openDatabase();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_BACKUPS, 'readonly');
      const req = tx.objectStore(STORE_BACKUPS).get(backupId);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read backup'));
    });
    const verified = await verifyBackupPayload(raw);
    if (!verified.ok) {
      db.close();
      return verified;
    }

    const backup = verified.backup;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_PROJECTS, STORE_META], 'readwrite');
      const pStore = tx.objectStore(STORE_PROJECTS);
      for (const proj of backup.projects) {
        pStore.put(proj);
      }
      const mStore = tx.objectStore(STORE_META);
      for (const [k, v] of Object.entries(backup.meta)) {
        mStore.put(v, k);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to restore backup'));
    });

    restoreDesignocreateLocalSettings(backup.settings);
    db.close();
    return { ok: true, restoredCount: backup.projects.length };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to restore backup.',
    };
  }
}

export async function runSafeProjectMigrations(): Promise<{
  checked: number;
  migrated: number;
  restoredOnError: number;
}> {
  if (!isIndexedDbAvailable()) return { checked: 0, migrated: 0, restoredOnError: 0 };
  const db = await openDatabase();
  const raws = await new Promise<unknown[]>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => resolve((req.result as unknown[]) ?? []);
    req.onerror = () => resolve([]);
  });

  let migrated = 0;
  let restoredOnError = 0;
  for (const raw of raws) {
    const res = migrateProjectRecord(raw);
    if (res.ok && res.migrated && res.project) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_PROJECTS, 'readwrite');
        tx.objectStore(STORE_PROJECTS).put(res.project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      migrated += 1;
    } else if (!res.ok) {
      // Keep untouched original record in place; never delete user data.
      restoredOnError += 1;
    }
  }
  db.close();
  return { checked: raws.length, migrated, restoredOnError };
}

export async function saveUpdateStateRecord(key: string, value: unknown): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_SETTINGS, 'readwrite');
      tx.objectStore(STORE_SETTINGS).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Non-fatal
  }
}

/**
 * Loads the shared app-wide People character artwork library non-destructively.
 * Also performs a read-only recovery scan of existing saved projects in IndexedDB
 * so character images uploaded in v1.2.0 (stored only in `project.assets`) automatically
 * remain available across all projects and app restarts without touching any project record.
 */
export async function loadSharedCharacterAssets(): Promise<
  | { ok: true; assets: ProjectAsset[]; recoveredFromProjects: number }
  | { ok: false; assets: ProjectAsset[]; error: string }
> {
  if (!isIndexedDbAvailable()) {
    return { ok: true, assets: [], recoveredFromProjects: 0 };
  }
  try {
    const db = await openDatabase();
    const { savedRaw, rawProjects } = await new Promise<{
      savedRaw: unknown;
      rawProjects: unknown[];
    }>((resolve, reject) => {
      const tx = db.transaction([STORE_SETTINGS, STORE_PROJECTS], 'readonly');
      const sReq = tx.objectStore(STORE_SETTINGS).get(CHARACTER_LIBRARY_SETTINGS_KEY);
      const pReq = tx.objectStore(STORE_PROJECTS).getAll();
      tx.oncomplete = () => {
        resolve({
          savedRaw: sReq.result,
          rawProjects: Array.isArray(pReq.result) ? pReq.result : [],
        });
      };
      tx.onerror = () => reject(tx.error ?? new Error('Unable to read saved People library.'));
    });

    let storedCorruptError: string | null = null;
    let existingAssets: ProjectAsset[] = [];
    if (savedRaw !== undefined && savedRaw !== null) {
      if (Array.isArray(savedRaw)) {
        existingAssets = savedRaw.filter((item): item is ProjectAsset =>
          isImageAssetRecord(item as Partial<ProjectAsset>),
        );
      } else {
        storedCorruptError = 'Saved People library data format was unexpected; existing data was left untouched.';
      }
    }

    const recovered = extractCharacterAssetsFromProjects(rawProjects);
    const merged = mergeCharacterAssets(existingAssets, recovered, { preferIncoming: false });
    const recoveredFromProjects = Math.max(0, merged.length - existingAssets.length);

    if (recoveredFromProjects > 0 && !storedCorruptError) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        tx.objectStore(STORE_SETTINGS).put(merged, CHARACTER_LIBRARY_SETTINGS_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }

    db.close();
    if (storedCorruptError) {
      return { ok: false, assets: merged, error: storedCorruptError };
    }
    return { ok: true, assets: merged, recoveredFromProjects };
  } catch (err) {
    return {
      ok: false,
      assets: [],
      error: err instanceof Error ? err.message : 'Unable to load saved People library.',
    };
  }
}

/**
 * Non-destructively merges newly attached or imported character artwork into the
 * persistent app-wide People library stored in IndexedDB (`STORE_SETTINGS`).
 */
export async function saveSharedCharacterAssets(
  incoming: readonly ProjectAsset[],
): Promise<ProjectAsset[]> {
  const validIncoming = incoming.filter((item) => isImageAssetRecord(item));
  if (!isIndexedDbAvailable()) {
    return validIncoming;
  }
  const db = await openDatabase();
  const existingRaw = await new Promise<unknown>((resolve) => {
    const tx = db.transaction(STORE_SETTINGS, 'readonly');
    const req = tx.objectStore(STORE_SETTINGS).get(CHARACTER_LIBRARY_SETTINGS_KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve([]);
  });
  const existing = Array.isArray(existingRaw)
    ? existingRaw.filter((item): item is ProjectAsset =>
        isImageAssetRecord(item as Partial<ProjectAsset>),
      )
    : [];
  const merged = mergeCharacterAssets(existing, validIncoming, { preferIncoming: true });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SETTINGS, 'readwrite');
    tx.objectStore(STORE_SETTINGS).put(merged, CHARACTER_LIBRARY_SETTINGS_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Unable to persist People library.'));
  });
  db.close();
  return merged;
}
