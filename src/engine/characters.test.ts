import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHARACTER_LIBRARY,
  filterCharacters,
  findMatchingCharacterAsset,
  matchFilenameToCharacter,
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
