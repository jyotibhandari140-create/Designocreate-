import { createId } from '../engine/animation';
import type { Project, ResolutionPreset } from '../engine/types';

const DB_NAME = 'designocreate-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_META = 'meta';
const LAST_PROJECT_KEY = 'lastActiveProjectId';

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

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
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

export async function loadProjectFromDb(id: string): Promise<Project | null> {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDatabase();
  const result = await new Promise<Project | null>((resolve, reject) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(id);
    req.onsuccess = () => resolve((req.result as Project | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to load project'));
  });
  db.close();
  return result;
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
  const project = await new Promise<Project | null>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(lastId);
    req.onsuccess = () => resolve((req.result as Project | undefined) ?? null);
    req.onerror = () => resolve(null);
  });
  db.close();
  return project;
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
