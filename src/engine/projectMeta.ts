import { getResolutionDimensions, type AspectRatio, type ResolutionPreset } from './types';

export type ProjectSortOption = 'updated' | 'name' | 'created';

export interface ProjectSummaryLike {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  resolution?: ResolutionPreset;
  duration: number;
  layerCount: number;
  createdAt: number;
  updatedAt: number;
}

export function filterAndSortProjects<T extends ProjectSummaryLike>(
  projects: readonly T[],
  query: string,
  sortBy: ProjectSortOption,
): T[] {
  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? projects.filter((p) => {
        const nameMatch = p.name.toLowerCase().includes(normalized);
        const ratioMatch = p.aspectRatio.toLowerCase().includes(normalized);
        const resMatch = p.resolution?.toLowerCase().includes(normalized) ?? false;
        return nameMatch || ratioMatch || resMatch;
      })
    : [...projects];

  return filtered.sort((a, b) => {
    if (sortBy === 'name') {
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    }
    if (sortBy === 'created') {
      return (b.createdAt || b.updatedAt) - (a.createdAt || a.updatedAt);
    }
    return b.updatedAt - a.updatedAt;
  });
}

export function formatRelativeDate(timestamp: number, now = Date.now()): string {
  if (!timestamp || !Number.isFinite(timestamp)) return 'Recently';
  const diffMs = Math.max(0, now - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: new Date(timestamp).getFullYear() !== new Date(now).getFullYear() ? 'numeric' : undefined,
  });
}

export function formatResolutionSummary(
  aspectRatio: AspectRatio,
  resolution?: ResolutionPreset,
): string {
  if (!resolution) return aspectRatio;
  const dims = getResolutionDimensions(aspectRatio, resolution);
  return `${resolution} · ${dims.width}×${dims.height}`;
}
