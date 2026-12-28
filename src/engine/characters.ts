import type { ProjectAsset } from './types';

export interface CharacterLibraryEntry {
  id: string;
  name: string;
  filename: string;
  /** Default static path if the real artwork file is placed in public/assets/characters/ */
  defaultPath: string;
  /** Honest asset classification — flat thumbnails are 2D image layers, never rigged 3D characters */
  assetKind: '2d-image';
  rigged: false;
  tags: readonly string[];
}

export const CHARACTER_ASSET_BASE_PATH = '/assets/characters';

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.svg'];

/**
 * Resolves the static path for a character image respecting Vite BASE_URL
 * (handles relative `./` Electron/PWA builds and sub-path deploys such as `/Designocreate-/`).
 */
export function resolveCharacterDefaultPath(entry: CharacterLibraryEntry): string {
  const metaEnv = (import.meta as unknown as { env?: { BASE_URL?: string } })?.env;
  const baseUrl = typeof metaEnv?.BASE_URL === 'string' && metaEnv.BASE_URL ? metaEnv.BASE_URL : '/';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${normalizedBase}assets/characters/${entry.filename}`;
}

/**
 * Exact 18-character Shadow Character library.
 * Artwork files are NOT fabricated when absent; entries load from user-uploaded
 * project/shared library assets or `/assets/characters/<filename>` when present.
 */
export const CHARACTER_LIBRARY: readonly CharacterLibraryEntry[] = [
  {
    id: 'sh-nil',
    name: 'Nil',
    filename: 'shadow-char-sh-nil.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-nil.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'nil'],
  },
  {
    id: 'sh-reed',
    name: 'Reed',
    filename: 'shadow-char-sh-reed.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-reed.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'reed'],
  },
  {
    id: 'sh-bram',
    name: 'Bram',
    filename: 'shadow-char-sh-bram.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-bram.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'bram'],
  },
  {
    id: 'sh-dot',
    name: 'Dot',
    filename: 'shadow-char-sh-dot.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-dot.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'dot'],
  },
  {
    id: 'sh-mira',
    name: 'Mira',
    filename: 'shadow-char-sh-mira.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-mira.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'mira'],
  },
  {
    id: 'sh-june',
    name: 'June',
    filename: 'shadow-char-sh-june.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-june.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'june'],
  },
  {
    id: 'sh-boss',
    name: 'The Boss',
    filename: 'shadow-char-sh-boss.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-boss.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'boss', 'the boss'],
  },
  {
    id: 'sh-hale',
    name: 'Hale',
    filename: 'shadow-char-sh-hale.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-hale.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'hale'],
  },
  {
    id: 'sh-sage',
    name: 'Sage',
    filename: 'shadow-char-sh-sage.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-sage.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'sage'],
  },
  {
    id: 'sh-old',
    name: 'Old Tam',
    filename: 'shadow-char-sh-old.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-old.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'old tam', 'old', 'tam'],
  },
  {
    id: 'sh-runner',
    name: 'Dash',
    filename: 'shadow-char-sh-runner.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-runner.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'dash', 'runner'],
  },
  {
    id: 'sh-guard',
    name: 'Guard',
    filename: 'shadow-char-sh-guard.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-guard.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'guard'],
  },
  {
    id: 'sh-ghost',
    name: 'Echo',
    filename: 'shadow-char-sh-ghost.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-ghost.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'echo', 'ghost'],
  },
  {
    id: 'sh-gold',
    name: 'Gilt',
    filename: 'shadow-char-sh-gold.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-gold.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'gilt', 'gold'],
  },
  {
    id: 'sh-red',
    name: 'Rage',
    filename: 'shadow-char-sh-red.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-red.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'rage', 'red'],
  },
  {
    id: 'sh-angel',
    name: 'Saint',
    filename: 'shadow-char-sh-angel.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-angel.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'saint', 'angel'],
  },
  {
    id: 'sh-hood',
    name: 'Hood',
    filename: 'shadow-char-sh-hood.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-hood.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'hood'],
  },
  {
    id: 'sh-chef',
    name: 'Crumb',
    filename: 'shadow-char-sh-chef.jpg',
    defaultPath: `${CHARACTER_ASSET_BASE_PATH}/shadow-char-sh-chef.jpg`,
    assetKind: '2d-image',
    rigged: false,
    tags: ['shadow', 'character', 'crumb', 'chef'],
  },
] as const;

export function filterCharacters(
  entries: readonly CharacterLibraryEntry[],
  query: string,
): CharacterLibraryEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...entries];
  return entries.filter(
    (entry) =>
      entry.name.toLowerCase().includes(q) ||
      entry.filename.toLowerCase().includes(q) ||
      entry.tags.some((t) => t.toLowerCase().includes(q)),
  );
}

/**
 * Strips folder paths, query strings, hashes, and browser duplicate suffixes (e.g. ` (1)`).
 */
export function normalizeAssetFilename(raw: string): string {
  const noQuery = raw.split('?')[0].split('#')[0].trim();
  const base = noQuery.split(/[/\\]/).pop() ?? noQuery;
  return base.trim().toLowerCase();
}

function normalizeAssetStem(raw: string): string {
  const normalized = normalizeAssetFilename(raw);
  const withoutExt = normalized.replace(/\.[^.]+$/, '');
  return withoutExt.replace(/\s*\(\d+\)$/, '').trim();
}

function isSafeImageSrc(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:image/')) return true;
  if (lower.startsWith('blob:')) return true;
  if (lower.startsWith('https://') || lower.startsWith('http://')) return true;
  if (lower.startsWith('./') || lower.startsWith('/')) return true;
  if (lower.startsWith('javascript:') || lower.startsWith('data:')) return false;
  return false;
}

/**
 * Safely determines whether a saved record represents an image asset,
 * even when older v1.2.0 records are missing `mimeType`.
 */
export function isImageAssetRecord(asset: Partial<ProjectAsset> | null | undefined): boolean {
  if (!asset || typeof asset !== 'object') return false;
  if (!isSafeImageSrc(asset.src)) return false;
  if (typeof asset.mimeType === 'string' && asset.mimeType.trim().toLowerCase().startsWith('image/')) {
    return true;
  }
  if (asset.src.trim().toLowerCase().startsWith('data:image/')) {
    return true;
  }
  if (typeof asset.name === 'string') {
    const lowerName = normalizeAssetFilename(asset.name);
    if (IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
      return true;
    }
  }
  return false;
}

function inferMimeTypeFromAsset(src: string, name: string, fallback?: string): string {
  if (typeof fallback === 'string' && fallback.trim().toLowerCase().startsWith('image/')) {
    return fallback.trim();
  }
  const dataMatch = src.trim().toLowerCase().match(/^data:(image\/[a-z0-9.+-]+)/);
  if (dataMatch) return dataMatch[1];
  const lowerName = normalizeAssetFilename(name);
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.gif')) return 'image/gif';
  if (lowerName.endsWith('.svg')) return 'image/svg+xml';
  return 'image/jpeg';
}

function matchesEntryByFilename(entry: CharacterLibraryEntry, rawName: string): boolean {
  if (!rawName) return false;
  const targetFile = entry.filename.toLowerCase();
  const targetStem = targetFile.replace(/\.[^.]+$/, '');
  const nameNorm = normalizeAssetFilename(rawName);
  const stemNorm = normalizeAssetStem(rawName);
  if (nameNorm === targetFile || stemNorm === targetStem) return true;
  // Also accept direct character id (e.g. `sh-nil.jpg`) or exact display name (e.g. `Nil.png`)
  if (stemNorm === entry.id.toLowerCase()) return true;
  if (stemNorm === entry.name.toLowerCase()) return true;
  return false;
}

/**
 * Matches a character entry to an uploaded or persisted project asset safely.
 * Tolerates missing `mimeType`, folder prefixes, alternate image extensions, and `(1)` copy suffixes.
 */
export function findMatchingCharacterAsset(
  entry: CharacterLibraryEntry,
  assets: readonly ProjectAsset[],
): ProjectAsset | null {
  if (!Array.isArray(assets)) return null;
  for (let i = assets.length - 1; i >= 0; i--) {
    const asset = assets[i];
    if (!isImageAssetRecord(asset)) continue;
    const rawName = typeof asset.name === 'string' ? asset.name : '';
    if (matchesEntryByFilename(entry, rawName)) {
      return asset;
    }
  }
  return null;
}

/**
 * Matches an arbitrary uploaded filename to one of the 18 exact character entries.
 */
export function matchFilenameToCharacter(
  filename: string,
  entries: readonly CharacterLibraryEntry[] = CHARACTER_LIBRARY,
): CharacterLibraryEntry | null {
  if (typeof filename !== 'string' || !filename.trim()) return null;
  return entries.find((e) => matchesEntryByFilename(e, filename)) ?? null;
}

export function findCharacterForAsset(
  asset: Partial<ProjectAsset> | null | undefined,
  entries: readonly CharacterLibraryEntry[] = CHARACTER_LIBRARY,
): CharacterLibraryEntry | null {
  if (!isImageAssetRecord(asset)) return null;
  const rawName = typeof asset?.name === 'string' ? asset.name : '';
  if (!rawName) return null;
  return matchFilenameToCharacter(rawName, entries);
}

/**
 * Non-destructively merges character assets. Existing records are preserved;
 * incoming assets only overwrite the exact same character slot (or add missing slots).
 */
export function mergeCharacterAssets(
  existing: readonly ProjectAsset[],
  incoming: readonly ProjectAsset[],
  options?: { preferIncoming?: boolean; entries?: readonly CharacterLibraryEntry[] },
): ProjectAsset[] {
  const entries = options?.entries ?? CHARACTER_LIBRARY;
  const preferIncoming = options?.preferIncoming ?? true;
  const byKey = new Map<string, ProjectAsset>();
  const order: string[] = [];

  const getKey = (asset: ProjectAsset): string => {
    const matched = findCharacterForAsset(asset, entries);
    if (matched) return `char:${matched.id}`;
    const norm = normalizeAssetFilename(typeof asset.name === 'string' ? asset.name : asset.id);
    return `asset:${norm || asset.id}`;
  };

  for (const item of existing) {
    if (!isImageAssetRecord(item)) continue;
    const key = getKey(item);
    if (!byKey.has(key)) order.push(key);
    byKey.set(key, item);
  }

  for (const item of incoming) {
    if (!isImageAssetRecord(item)) continue;
    const key = getKey(item);
    if (!byKey.has(key)) {
      order.push(key);
      byKey.set(key, item);
    } else if (preferIncoming) {
      byKey.set(key, item);
    }
  }

  return order.map((k) => byKey.get(k)!).filter(Boolean);
}

/**
 * Read-only scan across saved project records (v1.2.0 and v1.2.1) to recover any
 * previously uploaded character artwork stored inside `project.assets` or `project.layers`.
 * Never mutates or deletes any project record.
 */
export function extractCharacterAssetsFromProjects(
  projects: readonly unknown[],
  entries: readonly CharacterLibraryEntry[] = CHARACTER_LIBRARY,
): ProjectAsset[] {
  const recovered: ProjectAsset[] = [];
  const seenCharIds = new Set<string>();
  if (!Array.isArray(projects)) return recovered;

  // Sort newest updatedAt first so the most recent upload for a character wins.
  const sorted = [...projects]
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .sort((a, b) => {
      const ta = typeof a.updatedAt === 'number' ? a.updatedAt : 0;
      const tb = typeof b.updatedAt === 'number' ? b.updatedAt : 0;
      return tb - ta;
    });

  for (const proj of sorted) {
    const assets = Array.isArray(proj.assets) ? proj.assets : [];
    for (let i = assets.length - 1; i >= 0; i--) {
      const raw = assets[i];
      if (!raw || typeof raw !== 'object') continue;
      const candidate = raw as Partial<ProjectAsset>;
      const matched = findCharacterForAsset(candidate, entries);
      if (!matched || seenCharIds.has(matched.id)) continue;
      const src = candidate.src!.trim();
      seenCharIds.add(matched.id);
      recovered.push({
        id: typeof candidate.id === 'string' && candidate.id.trim() ? candidate.id : `char-${matched.id}`,
        name: matched.filename,
        mimeType: inferMimeTypeFromAsset(src, candidate.name || matched.filename, candidate.mimeType),
        src,
        width: typeof candidate.width === 'number' && candidate.width > 0 ? candidate.width : 600,
        height: typeof candidate.height === 'number' && candidate.height > 0 ? candidate.height : 800,
        source: candidate.source === 'sample' ? 'sample' : 'upload',
        createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now(),
      });
    }

    // Fallback: also recover character image layers if an older project kept `src` on the layer itself
    const layers = Array.isArray(proj.layers) ? proj.layers : [];
    for (let i = layers.length - 1; i >= 0; i--) {
      const rawLayer = layers[i];
      if (!rawLayer || typeof rawLayer !== 'object') continue;
      const layer = rawLayer as {
        id?: unknown;
        name?: unknown;
        type?: unknown;
        content?: { assetId?: unknown; src?: unknown; originalSrc?: unknown; width?: unknown; height?: unknown };
      };
      if (layer.type !== 'image' || !layer.content) continue;
      const rawName = typeof layer.name === 'string' ? layer.name.replace(/\s*\(2d character\)\s*$/i, '').trim() : '';
      const matched = matchFilenameToCharacter(rawName, entries);
      if (!matched || seenCharIds.has(matched.id)) continue;
      const srcRaw =
        typeof layer.content.originalSrc === 'string' && layer.content.originalSrc.trim()
          ? layer.content.originalSrc
          : typeof layer.content.src === 'string'
            ? layer.content.src
            : '';
      if (!isSafeImageSrc(srcRaw)) continue;
      seenCharIds.add(matched.id);
      recovered.push({
        id:
          typeof layer.content.assetId === 'string' && layer.content.assetId.trim()
            ? layer.content.assetId
            : `char-${matched.id}`,
        name: matched.filename,
        mimeType: inferMimeTypeFromAsset(srcRaw, matched.filename),
        src: srcRaw.trim(),
        width: 600,
        height: 800,
        source: 'upload',
        createdAt: Date.now(),
      });
    }
  }

  return recovered;
}

/**
 * Safely parses an optional imported JSON file containing character artwork.
 * Supports:
 * - Designocreate project `.json` files (`{ assets: [...] }`)
 * - Character library `.json` files (`{ characters: [...] }` or `[...]`)
 */
export function parseCharacterLibraryJson(
  rawText: string,
  entries: readonly CharacterLibraryEntry[] = CHARACTER_LIBRARY,
): { ok: true; assets: ProjectAsset[]; unmatchedCount: number } | { ok: false; error: string } {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Selected JSON file is empty.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Could not parse character data.' };
  }

  let rawList: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.assets)) rawList = obj.assets;
    else if (Array.isArray(obj.characters)) rawList = obj.characters;
    else if (Array.isArray(obj.people)) rawList = obj.people;
  }

  if (!rawList) {
    return {
      ok: false,
      error: 'JSON file does not contain an assets, characters, or people list.',
    };
  }

  const assets: ProjectAsset[] = [];
  let unmatchedCount = 0;

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const src =
      typeof rec.src === 'string' && rec.src.trim()
        ? rec.src.trim()
        : typeof rec.image === 'string' && rec.image.trim()
          ? rec.image.trim()
          : typeof rec.dataUrl === 'string' && rec.dataUrl.trim()
            ? rec.dataUrl.trim()
            : '';
    if (!isSafeImageSrc(src)) continue;

    const rawName =
      typeof rec.filename === 'string' && rec.filename.trim()
        ? rec.filename.trim()
        : typeof rec.name === 'string' && rec.name.trim()
          ? rec.name.trim()
          : typeof rec.id === 'string' && rec.id.trim()
            ? rec.id.trim()
            : '';

    const matched = matchFilenameToCharacter(rawName, entries);
    if (!matched) {
      unmatchedCount += 1;
      continue;
    }

    assets.push({
      id: typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `char-${matched.id}`,
      name: matched.filename,
      mimeType: inferMimeTypeFromAsset(
        src,
        matched.filename,
        typeof rec.mimeType === 'string' ? rec.mimeType : undefined,
      ),
      src,
      width: typeof rec.width === 'number' && Number.isFinite(rec.width) && rec.width > 0 ? rec.width : 600,
      height: typeof rec.height === 'number' && Number.isFinite(rec.height) && rec.height > 0 ? rec.height : 800,
      source: 'upload',
      createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
    });
  }

  if (assets.length === 0) {
    return {
      ok: false,
      error:
        unmatchedCount > 0
          ? 'No image entries in this JSON matched the 18 People characters.'
          : 'No valid image entries were found in the selected JSON file.',
    };
  }

  return { ok: true, assets, unmatchedCount };
}
