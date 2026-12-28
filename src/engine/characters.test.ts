import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_LIBRARY,
  extractCharacterAssetsFromProjects,
  filterCharacters,
  findMatchingCharacterAsset,
  isImageAssetRecord,
  matchFilenameToCharacter,
  mergeCharacterAssets,
  parseCharacterLibraryJson,
} from './characters';
import type { ProjectAsset } from './types';

const EXPECTED: [string, string][] = [
  ['Nil', 'shadow-char-sh-nil.jpg'],
  ['Reed', 'shadow-char-sh-reed.jpg'],
  ['Bram', 'shadow-char-sh-bram.jpg'],
  ['Dot', 'shadow-char-sh-dot.jpg'],
  ['Mira', 'shadow-char-sh-mira.jpg'],
  ['June', 'shadow-char-sh-june.jpg'],
  ['The Boss', 'shadow-char-sh-boss.jpg'],
  ['Hale', 'shadow-char-sh-hale.jpg'],
  ['Sage', 'shadow-char-sh-sage.jpg'],
  ['Old Tam', 'shadow-char-sh-old.jpg'],
  ['Dash', 'shadow-char-sh-runner.jpg'],
  ['Guard', 'shadow-char-sh-guard.jpg'],
  ['Echo', 'shadow-char-sh-ghost.jpg'],
  ['Gilt', 'shadow-char-sh-gold.jpg'],
  ['Rage', 'shadow-char-sh-red.jpg'],
  ['Saint', 'shadow-char-sh-angel.jpg'],
  ['Hood', 'shadow-char-sh-hood.jpg'],
  ['Crumb', 'shadow-char-sh-chef.jpg'],
];

test('CHARACTER_LIBRARY contains the exact 18 names and filenames as unrigged 2D images', () => {
  assert.equal(CHARACTER_LIBRARY.length, 18);
  for (let i = 0; i < EXPECTED.length; i++) {
    const [name, filename] = EXPECTED[i];
    const entry = CHARACTER_LIBRARY[i];
    assert.equal(entry.name, name);
    assert.equal(entry.filename, filename);
    assert.equal(entry.assetKind, '2d-image');
    assert.equal(entry.rigged, false);
  }
});

test('CHARACTER_LIBRARY has unique ids and filenames', () => {
  const ids = new Set(CHARACTER_LIBRARY.map((c) => c.id));
  const files = new Set(CHARACTER_LIBRARY.map((c) => c.filename));
  assert.equal(ids.size, 18);
  assert.equal(files.size, 18);
});

test('filterCharacters searches by name, filename, and tag', () => {
  assert.equal(filterCharacters(CHARACTER_LIBRARY, '').length, 18);
  assert.deepEqual(
    filterCharacters(CHARACTER_LIBRARY, 'Old Tam').map((c) => c.name),
    ['Old Tam'],
  );
  assert.deepEqual(
    filterCharacters(CHARACTER_LIBRARY, 'sh-runner').map((c) => c.name),
    ['Dash'],
  );
  assert.deepEqual(
    filterCharacters(CHARACTER_LIBRARY, 'chef').map((c) => c.name),
    ['Crumb'],
  );
  assert.equal(filterCharacters(CHARACTER_LIBRARY, 'nonexistent-xyz').length, 0);
});

test('matchFilenameToCharacter and findMatchingCharacterAsset match real uploads cleanly', () => {
  const matched = matchFilenameToCharacter('shadow-char-sh-ghost.jpg');
  assert.equal(matched?.name, 'Echo');
  assert.equal(matchFilenameToCharacter('unknown.jpg'), null);
  assert.equal(matchFilenameToCharacter('shadow-char-sh-spike.jpg'), null);

  const echo = CHARACTER_LIBRARY.find((c) => c.name === 'Echo')!;
  const assets: ProjectAsset[] = [
    {
      id: 'a1',
      name: 'shadow-char-sh-ghost.jpg',
      mimeType: 'image/jpeg',
      src: 'data:image/jpeg;base64,AA==',
      width: 512,
      height: 512,
      source: 'upload',
      createdAt: 1,
    },
  ];
  assert.equal(findMatchingCharacterAsset(echo, assets)?.id, 'a1');
  const nil = CHARACTER_LIBRARY.find((c) => c.name === 'Nil')!;
  assert.equal(findMatchingCharacterAsset(nil, assets), null);
});

test('findMatchingCharacterAsset safely handles legacy assets missing mimeType, folder paths, and copy suffixes', () => {
  const nil = CHARACTER_LIBRARY.find((c) => c.id === 'sh-nil')!;
  const legacyAssets = [
    {
      id: 'legacy-1',
      name: 'characters/shadow-char-sh-nil (1).png',
      mimeType: undefined as unknown as string,
      src: 'data:image/png;base64,iVBORw0KGgo=',
      width: 400,
      height: 600,
      source: 'upload' as const,
      createdAt: 1,
    },
    {
      id: 'broken-empty',
      name: 'shadow-char-sh-reed.jpg',
      mimeType: 'image/jpeg',
      src: '',
      width: 0,
      height: 0,
      source: 'upload' as const,
      createdAt: 2,
    },
  ];
  assert.equal(isImageAssetRecord(legacyAssets[0]), true);
  assert.equal(isImageAssetRecord(legacyAssets[1]), false);
  assert.equal(findMatchingCharacterAsset(nil, legacyAssets)?.id, 'legacy-1');
  const reed = CHARACTER_LIBRARY.find((c) => c.id === 'sh-reed')!;
  assert.equal(findMatchingCharacterAsset(reed, legacyAssets), null);
});

test('extractCharacterAssetsFromProjects recovers all 18 v1.2.0 character images read-only without mutating projects', () => {
  const full18Assets: ProjectAsset[] = CHARACTER_LIBRARY.map((entry, idx) => ({
    id: `old-asset-${idx}`,
    name: entry.filename,
    mimeType: idx % 2 === 0 ? 'image/jpeg' : (undefined as unknown as string),
    src: `data:image/jpeg;base64,CHAR_${idx}`,
    width: 600,
    height: 800,
    source: 'upload',
    createdAt: 100 + idx,
  }));
  const v120Project = {
    id: 'proj-v120',
    updatedAt: 5000,
    assets: full18Assets,
    layers: [],
  };
  const recovered = extractCharacterAssetsFromProjects([v120Project]);
  assert.equal(recovered.length, 18);
  assert.equal(v120Project.assets.length, 18);
  for (const entry of CHARACTER_LIBRARY) {
    assert.ok(findMatchingCharacterAsset(entry, recovered), `Missing recovered ${entry.name}`);
  }
});

test('mergeCharacterAssets preserves existing images when merging non-destructively', () => {
  const existing: ProjectAsset[] = [
    {
      id: 'keep-nil',
      name: 'shadow-char-sh-nil.jpg',
      mimeType: 'image/jpeg',
      src: 'data:image/jpeg;base64,NIL_ORIGINAL',
      width: 600,
      height: 800,
      source: 'upload',
      createdAt: 1,
    },
  ];
  const incoming: ProjectAsset[] = [
    {
      id: 'dup-nil',
      name: 'shadow-char-sh-nil.jpg',
      mimeType: 'image/jpeg',
      src: 'data:image/jpeg;base64,NIL_OLDER',
      width: 600,
      height: 800,
      source: 'upload',
      createdAt: 2,
    },
    {
      id: 'add-reed',
      name: 'shadow-char-sh-reed.jpg',
      mimeType: 'image/jpeg',
      src: 'data:image/jpeg;base64,REED',
      width: 600,
      height: 800,
      source: 'upload',
      createdAt: 3,
    },
  ];
  const merged = mergeCharacterAssets(existing, incoming, { preferIncoming: false });
  assert.equal(merged.length, 2);
  assert.equal(merged[0].src, 'data:image/jpeg;base64,NIL_ORIGINAL');
  assert.equal(merged[1].src, 'data:image/jpeg;base64,REED');
});

test('parseCharacterLibraryJson supports optional project/pack JSON import and rejects invalid data clearly', () => {
  assert.equal(parseCharacterLibraryJson('').ok, false);
  assert.equal(parseCharacterLibraryJson('{not-json').ok, false);
  assert.equal(parseCharacterLibraryJson('{"foo":"bar"}').ok, false);

  const unsafe = parseCharacterLibraryJson(
    JSON.stringify({
      characters: [{ id: 'sh-nil', src: 'javascript:alert(1)' }],
    }),
  );
  assert.equal(unsafe.ok, false);

  const valid = parseCharacterLibraryJson(
    JSON.stringify({
      characters: [
        { name: 'Nil', dataUrl: 'data:image/png;base64,NIL_DATA' },
        { filename: 'shadow-char-sh-reed.jpg', src: 'data:image/jpeg;base64,REED_DATA' },
      ],
    }),
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.assets.length, 2);
    assert.equal(valid.assets[0].name, 'shadow-char-sh-nil.jpg');
    assert.equal(valid.assets[1].name, 'shadow-char-sh-reed.jpg');
  }
});
