import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortProjects,
  formatRelativeDate,
  formatResolutionSummary,
} from './projectMeta';
import { getResolutionDimensions } from './types';
import { validateProject } from './project';
import { createBlankProject } from './samples';

test('filterAndSortProjects filters by name/ratio/resolution and sorts accurately', () => {
  const sample = [
    {
      id: 'p1',
      name: 'Zebra Opener',
      aspectRatio: '16:9' as const,
      resolution: '1080p' as const,
      duration: 8,
      layerCount: 3,
      createdAt: 100,
      updatedAt: 500,
    },
    {
      id: 'p2',
      name: 'Alpha Reel',
      aspectRatio: '9:16' as const,
      resolution: '4K' as const,
      duration: 10,
      layerCount: 5,
      createdAt: 300,
      updatedAt: 200,
    },
    {
      id: 'p3',
      name: 'Square Card',
      aspectRatio: '1:1' as const,
      resolution: '720p' as const,
      duration: 6,
      layerCount: 2,
      createdAt: 200,
      updatedAt: 800,
    },
  ];

  assert.deepEqual(
    filterAndSortProjects(sample, '', 'updated').map((p) => p.id),
    ['p3', 'p1', 'p2'],
  );
  assert.deepEqual(
    filterAndSortProjects(sample, '', 'name').map((p) => p.id),
    ['p2', 'p3', 'p1'],
  );
  assert.deepEqual(
    filterAndSortProjects(sample, '', 'created').map((p) => p.id),
    ['p2', 'p3', 'p1'],
  );
  assert.deepEqual(
    filterAndSortProjects(sample, '9:16', 'updated').map((p) => p.id),
    ['p2'],
  );
  assert.deepEqual(
    filterAndSortProjects(sample, '4k', 'updated').map((p) => p.id),
    ['p2'],
  );
});

test('resolution dimensions and summaries respect 16:9, 9:16, and 1:1', () => {
  assert.deepEqual(getResolutionDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getResolutionDimensions('9:16', '1080p'), { width: 1080, height: 1920 });
  assert.deepEqual(getResolutionDimensions('1:1', '720p'), { width: 720, height: 720 });
  assert.equal(formatResolutionSummary('16:9', '1080p'), '1080p · 1920×1080');
  assert.equal(formatResolutionSummary('1:1'), '1:1');
});

test('formatRelativeDate formats seconds, minutes, hours, and yesterday cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeDate(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeDate(now - 5 * 60_000, now), '5m ago');
  assert.equal(formatRelativeDate(now - 3 * 3600_000, now), '3h ago');
  assert.equal(formatRelativeDate(now - 26 * 3600_000, now), 'Yesterday');
});

test('createBlankProject preserves name, aspect ratio, resolution, and validates cleanly', () => {
  const created = createBlankProject({
    name: 'Brand Intro',
    aspectRatio: '9:16',
    resolution: '1080p',
  });
  const validated = validateProject(created);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.project.name, 'Brand Intro');
    assert.equal(validated.project.aspectRatio, '9:16');
    assert.equal(validated.project.resolution, '1080p');
  }
});
