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

/**
 * Exact 18-character Shadow Character library.
 * Artwork files are NOT fabricated when absent; entries either load from
 * `/assets/characters/<filename>` or from a user-imported matching local asset.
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
 * Matches a character entry to an uploaded project asset if one shares the exact
 * expected filename (case-insensitive) or its stem (e.g. `shadow-char-sh-nil`).
 */
export function findMatchingCharacterAsset(
  entry: CharacterLibraryEntry,
  assets: readonly ProjectAsset[],
): ProjectAsset | null {
  const targetFile = entry.filename.toLowerCase();
  const targetStem = targetFile.replace(/\.[^.]+$/, '');
  for (let i = assets.length - 1; i >= 0; i--) {
    const asset = assets[i];
    if (!asset || !asset.mimeType.startsWith('image/')) continue;
    const nameLower = asset.name.trim().toLowerCase();
    const stemLower = nameLower.replace(/\.[^.]+$/, '');
    if (nameLower === targetFile || stemLower === targetStem) {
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
  const lower = filename.trim().toLowerCase();
  const stem = lower.replace(/\.[^.]+$/, '');
  return (
    entries.find(
      (e) =>
        e.filename.toLowerCase() === lower ||
        e.filename.toLowerCase().replace(/\.[^.]+$/, '') === stem,
    ) ?? null
  );
}
