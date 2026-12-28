import { createId, getCameraKeyframeTimes, getLayerKeyframeTimes, roundTo } from './animation';
import { createCompositionLayer } from './samples';
import { snapTimeToFrame } from './timelineMath';
import type { Keyframe, Layer, LayerAnimatableProperty, Project } from './types';

const MIN_CLIP_LEN = 0.1;

function nextCopyName(sourceName: string, usedNames: Set<string>): string {
  const base = sourceName.replace(/\s+Copy(?:\s+\d+)?$/i, '').trim() || sourceName;
  const firstCandidate = `${base} Copy`;
  if (!usedNames.has(firstCandidate)) {
    usedNames.add(firstCandidate);
    return firstCandidate;
  }
  let idx = 2;
  while (usedNames.has(`${base} Copy ${idx}`)) {
    idx += 1;
  }
  const finalName = `${base} Copy ${idx}`;
  usedNames.add(finalName);
  return finalName;
}

function shiftAndCloneKeyframes(
  keyframes: Layer['keyframes'],
  deltaTime: number,
): Layer['keyframes'] {
  const next: Layer['keyframes'] = {};
  for (const prop of Object.keys(keyframes) as LayerAnimatableProperty[]) {
    const track = keyframes[prop];
    if (!track || track.length === 0) continue;
    next[prop] = track
      .map((kf) => ({
        ...structuredClone(kf),
        id: createId('kf'),
        time: Math.max(0, roundTo(kf.time + deltaTime, 3)),
      }))
      .sort((a, b) => a.time - b.time);
  }
  return next;
}

export function cloneLayerWithNewId(layer: Layer, offsetX = 0.35, offsetY = -0.25): Layer {
  const copy = structuredClone(layer);
  copy.id = createId(layer.type);
  copy.name = `${layer.name} Copy`;
  copy.transform = {
    ...copy.transform,
    x: roundTo(copy.transform.x + offsetX, 2),
    y: roundTo(copy.transform.y + offsetY, 2),
  };
  copy.keyframes = shiftAndCloneKeyframes(layer.keyframes, 0);
  return copy;
}

export function pasteLayersAtTime(
  clipboard: readonly Layer[],
  targetTime: number,
  existingLayers: readonly Layer[],
  options: { fps?: number; snap?: boolean; offsetX?: number; offsetY?: number } = {},
): { pasted: Layer[]; layers: Layer[]; maxOut: number } | null {
  if (clipboard.length === 0) return null;

  const fps = options.fps ?? 30;
  const snap = options.snap ?? true;
  const offsetX = options.offsetX ?? 0;
  const offsetY = options.offsetY ?? 0;
  const snappedTarget = snapTimeToFrame(Math.max(0, targetTime), fps, snap);
  const anchorIn = Math.min(...clipboard.map((l) => l.inPoint));
  const deltaTime = roundTo(snappedTarget - anchorIn, 3);
  const usedNames = new Set(existingLayers.map((l) => l.name));

  const pasted: Layer[] = clipboard.map((src) => {
    const copy = structuredClone(src);
    const dur = Math.max(MIN_CLIP_LEN, roundTo(src.outPoint - src.inPoint, 3));
    const inPoint = Math.max(0, roundTo(src.inPoint + deltaTime, 3));
    const outPoint = roundTo(inPoint + dur, 3);
    copy.id = createId(src.type);
    copy.name = nextCopyName(src.name, usedNames);
    copy.inPoint = inPoint;
    copy.outPoint = outPoint;
    if (offsetX !== 0 || offsetY !== 0) {
      copy.transform = {
        ...copy.transform,
        x: roundTo(copy.transform.x + offsetX, 2),
        y: roundTo(copy.transform.y + offsetY, 2),
      };
    }
    copy.keyframes = shiftAndCloneKeyframes(src.keyframes, inPoint - src.inPoint);
    return copy;
  });

  const maxOut = Math.max(...pasted.map((l) => l.outPoint));
  return {
    pasted,
    layers: [...existingLayers, ...pasted],
    maxOut,
  };
}

export function duplicateLayersBeside(
  layers: readonly Layer[],
  targetIds: readonly string[],
): { duplicated: Layer[]; layers: Layer[]; maxOut: number } | null {
  const idSet = new Set(targetIds);
  const targets = layers.filter((l) => idSet.has(l.id));
  if (targets.length === 0) return null;

  const usedNames = new Set(layers.map((l) => l.name));
  const occupied = layers.map((l) => ({ inPoint: l.inPoint, outPoint: l.outPoint }));
  const duplicated: Layer[] = [];

  for (const src of targets) {
    const dur = Math.max(MIN_CLIP_LEN, roundTo(src.outPoint - src.inPoint, 3));
    let nextIn = roundTo(src.outPoint, 3);
    // If duplicating the same source repeatedly, step beside already-occupied matching slots
    // so duplicates remain visibly distinct and never overlap identically.
    let guard = 0;
    while (
      guard < 64 &&
      occupied.some(
        (slot) =>
          Math.abs(slot.inPoint - nextIn) < 0.05 &&
          Math.abs(slot.outPoint - (nextIn + dur)) < 0.05,
      )
    ) {
      nextIn = roundTo(nextIn + dur, 3);
      guard += 1;
    }

    const nextOut = roundTo(nextIn + dur, 3);
    occupied.push({ inPoint: nextIn, outPoint: nextOut });

    const copy = structuredClone(src);
    copy.id = createId(src.type);
    copy.name = nextCopyName(src.name, usedNames);
    copy.inPoint = nextIn;
    copy.outPoint = nextOut;
    copy.keyframes = shiftAndCloneKeyframes(src.keyframes, nextIn - src.inPoint);
    duplicated.push(copy);
  }

  const maxOut = Math.max(...duplicated.map((l) => l.outPoint));
  return {
    duplicated,
    layers: [...layers, ...duplicated],
    maxOut,
  };
}

export function pasteAttributesToLayers(
  sourceLayer: Layer,
  layers: readonly Layer[],
  targetIds: readonly string[],
): { layers: Layer[]; updatedCount: number } {
  const idSet = new Set(targetIds);
  if (idSet.size === 0) return { layers: [...layers], updatedCount: 0 };

  let updatedCount = 0;
  const srcContent = sourceLayer.content as unknown as Record<string, unknown>;

  const nextLayers = layers.map((target) => {
    if (!idSet.has(target.id)) return target;
    updatedCount += 1;

    const deltaTime = roundTo(target.inPoint - sourceLayer.inPoint, 3);
    const nextKeyframes: Layer['keyframes'] = {};
    for (const prop of Object.keys(sourceLayer.keyframes) as LayerAnimatableProperty[]) {
      const track = sourceLayer.keyframes[prop];
      if (!track || track.length === 0) continue;
      nextKeyframes[prop] = track
        .map((kf): Keyframe => ({
          ...structuredClone(kf),
          id: createId('kf'),
          time: Math.max(0, roundTo(kf.time + deltaTime, 3)),
        }))
        .sort((a, b) => a.time - b.time);
    }

    const nextContent: Record<string, unknown> = {
      ...(target.content as unknown as Record<string, unknown>),
    };

    if ('shadow' in srcContent && 'shadow' in nextContent) {
      nextContent.shadow = srcContent.shadow;
    }
    if ('fit' in srcContent && 'fit' in nextContent) {
      nextContent.fit = srcContent.fit;
    }
    if ('borderRadius' in nextContent) {
      if (typeof srcContent.borderRadius === 'number') {
        nextContent.borderRadius = srcContent.borderRadius;
      } else if (typeof srcContent.cornerRadius === 'number') {
        nextContent.borderRadius = srcContent.cornerRadius;
      }
    }
    if ('cornerRadius' in nextContent) {
      if (typeof srcContent.cornerRadius === 'number') {
        nextContent.cornerRadius = srcContent.cornerRadius;
      } else if (typeof srcContent.borderRadius === 'number') {
        nextContent.cornerRadius = srcContent.borderRadius;
      }
    }
    if ('borderColor' in srcContent && 'borderColor' in nextContent) {
      nextContent.borderColor = srcContent.borderColor;
    }
    if ('borderWidth' in srcContent && 'borderWidth' in nextContent) {
      nextContent.borderWidth = srcContent.borderWidth;
    }

    const merged = {
      ...target,
      transform: structuredClone(sourceLayer.transform),
      keyframes: nextKeyframes,
      ...(sourceLayer.blendMode ? { blendMode: sourceLayer.blendMode } : {}),
      content: nextContent,
    };
    return merged as unknown as Layer;
  });

  return { layers: nextLayers, updatedCount };
}

export function createGroupFromSelectionOrNew(
  layers: readonly Layer[],
  selectedIds: readonly string[],
  insertAtTime: number,
  options: { fps?: number; snap?: boolean; defaultDuration?: number } = {},
): {
  layers: Layer[];
  groupId: string;
  groupedCount: number;
  createdLayerId?: string;
  maxOut?: number;
} {
  const validSet = new Set(layers.map((l) => l.id));
  const targetIds = selectedIds.filter((id) => validSet.has(id));
  const groupId = createId('grp');

  if (targetIds.length >= 1) {
    const targetSet = new Set(targetIds);
    return {
      groupId,
      groupedCount: targetIds.length,
      layers: layers.map((l) => (targetSet.has(l.id) ? { ...l, groupId } : l)),
    };
  }

  const fps = options.fps ?? 30;
  const snap = options.snap ?? true;
  const dur = Math.max(1, options.defaultDuration ?? 5);
  const inPoint = snapTimeToFrame(Math.max(0, insertAtTime), fps, snap);
  const outPoint = roundTo(inPoint + dur, 3);
  const existingGroupCount = layers.filter((l) => l.groupId).length + 1;

  const groupLayer = createCompositionLayer({
    name: `Group ${existingGroupCount}`,
    inPoint,
    outPoint,
    groupId,
    content: {
      accentColor: '#23E2B8',
      subtitle: 'Layer Group',
      width: 5.2,
      height: 3.1,
      borderRadius: 22,
      shadow: true,
    },
  });

  return {
    groupId,
    groupedCount: 1,
    createdLayerId: groupLayer.id,
    maxOut: outPoint,
    layers: [...layers, groupLayer],
  };
}

export function splitLayerAtTime(
  layers: readonly Layer[],
  layerId: string,
  time: number,
): { layers: Layer[]; newLayerId: string } | null {
  const idx = layers.findIndex((l) => l.id === layerId);
  if (idx === -1) return null;
  const src = layers[idx];
  const splitTime = roundTo(time, 3);
  if (splitTime <= src.inPoint + MIN_CLIP_LEN || splitTime >= src.outPoint - MIN_CLIP_LEN) {
    return null;
  }

  const firstPart: Layer = {
    ...structuredClone(src),
    outPoint: splitTime,
  };

  const secondPart: Layer = {
    ...structuredClone(src),
    id: createId(src.type),
    name: `${src.name} (2)`,
    inPoint: splitTime,
    outPoint: src.outPoint,
  };

  if (src.type === 'video' && firstPart.type === 'video' && secondPart.type === 'video') {
    const speed = Math.max(0.25, Math.min(4, src.content.playbackRate || 1));
    const offsetInSource = (splitTime - src.inPoint) * speed;
    const splitSource = Math.max(
      src.content.trimStart + 0.05,
      Math.min(src.content.trimEnd - 0.05, src.content.trimStart + offsetInSource),
    );
    if (src.content.endBehavior === 'trim') {
      firstPart.content.trimEnd = roundTo(splitSource, 3);
      secondPart.content.trimStart = roundTo(splitSource, 3);
    }
  } else if (src.type === 'audio' && firstPart.type === 'audio' && secondPart.type === 'audio') {
    const offsetInSource = splitTime - src.inPoint;
    const splitSource = Math.max(
      src.content.trimStart + 0.05,
      Math.min(src.content.trimEnd - 0.05, src.content.trimStart + offsetInSource),
    );
    firstPart.content.trimEnd = roundTo(splitSource, 3);
    secondPart.content.trimStart = roundTo(splitSource, 3);
  }

  // Partition keyframes cleanly so each half keeps its relevant keys (and unique IDs)
  for (const prop of Object.keys(src.keyframes) as (keyof Layer['keyframes'])[]) {
    const track = src.keyframes[prop];
    if (!track) continue;
    firstPart.keyframes[prop] = track.filter((k) => k.time <= splitTime + 1e-4);
    secondPart.keyframes[prop] = track
      .filter((k) => k.time >= splitTime - 1e-4)
      .map((k) => ({ ...k, id: createId('kf') }));
  }

  const next = [...layers];
  next.splice(idx, 1, firstPart, secondPart);
  return { layers: next, newLayerId: secondPart.id };
}

export function groupLayers(
  layers: readonly Layer[],
  layerIds: readonly string[],
): { layers: Layer[]; groupId: string } | null {
  const targetSet = new Set(layerIds);
  const matching = layers.filter((l) => targetSet.has(l.id));
  if (matching.length < 2) return null;
  const groupId = createId('grp');
  return {
    groupId,
    layers: layers.map((l) => (targetSet.has(l.id) ? { ...l, groupId } : l)),
  };
}

export function ungroupLayers(
  layers: readonly Layer[],
  layerIds: readonly string[],
): { layers: Layer[]; ungroupedCount: number } {
  const targetSet = new Set(layerIds);
  const groupIds = new Set<string>();
  for (const l of layers) {
    if (targetSet.has(l.id) && l.groupId) groupIds.add(l.groupId);
  }
  if (groupIds.size === 0) return { layers: [...layers], ungroupedCount: 0 };

  let ungroupedCount = 0;
  const next = layers.map((l) => {
    if (l.groupId && groupIds.has(l.groupId)) {
      ungroupedCount += 1;
      const { groupId: _removed, ...rest } = l;
      return rest as Layer;
    }
    return l;
  });
  return { layers: next, ungroupedCount };
}

export function findAdjacentKeyframeTime(
  project: Project,
  selectedLayerId: string | null,
  currentTime: number,
  direction: -1 | 1,
): number | null {
  const eps = 0.015;
  let times: number[] = [];

  if (selectedLayerId) {
    const layer = project.layers.find((l) => l.id === selectedLayerId);
    if (layer) times = getLayerKeyframeTimes(layer);
  }
  // Fallback to camera keyframes if selected layer has none (or no layer selected)
  if (times.length === 0) {
    times = getCameraKeyframeTimes(project.camera);
  }
  // Deduplicate sorted timestamps
  const unique = [...new Set(times.map((t) => roundTo(t, 3)))].sort((a, b) => a - b);
  if (unique.length === 0) return null;

  if (direction === 1) {
    return unique.find((t) => t > currentTime + eps) ?? null;
  }
  for (let i = unique.length - 1; i >= 0; i--) {
    if (unique[i] < currentTime - eps) return unique[i];
  }
  return null;
}

/**
 * Reorders `layerId` inside the project's stacking array (`0` = bottom/back, `length - 1` = top/front)
 * while preserving every layer property (timeline range, keyframes, effects, masks, transitions, audio sync).
 */
export function reorderLayerToIndex(
  layers: readonly Layer[],
  layerId: string,
  targetArrayIndex: number,
): { layers: Layer[]; changed: boolean; targetArrayIndex: number } {
  const fromIndex = layers.findIndex((l) => l.id === layerId);
  if (fromIndex === -1 || layers.length <= 1) {
    return { layers: [...layers], changed: false, targetArrayIndex: fromIndex };
  }
  const clamped = Math.max(0, Math.min(layers.length - 1, Math.round(targetArrayIndex)));
  if (clamped === fromIndex) {
    return { layers: [...layers], changed: false, targetArrayIndex: fromIndex };
  }
  const next = [...layers];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(clamped, 0, moved);
  return { layers: next, changed: true, targetArrayIndex: clamped };
}

/**
 * Maps a UI display insertion slot (where display index `0` is top-most row in timeline/stack
 * and `layers.length` is bottom-most insertion line) into the underlying `layers` array index.
 */
export function reorderLayerByDisplaySlot(
  layers: readonly Layer[],
  layerId: string,
  targetDisplayInsertionIndex: number,
): { layers: Layer[]; changed: boolean; targetArrayIndex: number } {
  const n = layers.length;
  const fromArrayIndex = layers.findIndex((l) => l.id === layerId);
  if (fromArrayIndex === -1 || n <= 1) {
    return { layers: [...layers], changed: false, targetArrayIndex: fromArrayIndex };
  }
  const fromDisplayIndex = n - 1 - fromArrayIndex;
  const clampedSlot = Math.max(0, Math.min(n, Math.round(targetDisplayInsertionIndex)));
  // Dropping on the boundary immediately above or below itself leaves stack unchanged.
  if (clampedSlot === fromDisplayIndex || clampedSlot === fromDisplayIndex + 1) {
    return { layers: [...layers], changed: false, targetArrayIndex: fromArrayIndex };
  }
  // Display index after removing `moved`:
  const finalDisplayIndex = clampedSlot > fromDisplayIndex ? clampedSlot - 1 : clampedSlot;
  const targetArrayIndex = n - 1 - finalDisplayIndex;
  return reorderLayerToIndex(layers, layerId, targetArrayIndex);
}

export interface AdjacentClipPair {
  id: string;
  leftLayer: Layer;
  rightLayer: Layer;
  boundaryTime: number;
  overlapSeconds: number;
  gapSeconds: number;
}

/**
 * Finds chronological visual clip pairs that touch or nearly touch (or have a small overlap),
 * used by Between Clips transitions.
 */
export function findAdjacentClipPairs(
  layers: readonly Layer[],
  maxGapSeconds = 1.5,
): AdjacentClipPair[] {
  const visual = layers
    .filter((l) => l.type !== 'audio')
    .slice()
    .sort((a, b) => a.inPoint - b.inPoint || a.outPoint - b.outPoint);

  const pairs: AdjacentClipPair[] = [];
  for (let i = 0; i < visual.length; i++) {
    const left = visual[i];
    let bestRight: Layer | null = null;
    let bestDist = Infinity;

    for (let j = 0; j < visual.length; j++) {
      if (i === j) continue;
      const candidate = visual[j];
      if (candidate.inPoint < left.inPoint - 0.05) continue;
      const gap = candidate.inPoint - left.outPoint;
      const overlap = Math.max(0, left.outPoint - candidate.inPoint);
      const dist = Math.abs(gap);
      if (gap <= maxGapSeconds && overlap <= Math.min(left.outPoint - left.inPoint, candidate.outPoint - candidate.inPoint) * 0.75) {
        if (dist < bestDist) {
          bestDist = dist;
          bestRight = candidate;
        }
      }
    }

    if (bestRight) {
      const gap = bestRight.inPoint - left.outPoint;
      const overlap = Math.max(0, left.outPoint - bestRight.inPoint);
      pairs.push({
        id: `${left.id}__${bestRight.id}`,
        leftLayer: left,
        rightLayer: bestRight,
        boundaryTime: overlap > 0 ? (bestRight.inPoint + left.outPoint) / 2 : left.outPoint,
        overlapSeconds: Number(overlap.toFixed(3)),
        gapSeconds: Number(Math.max(0, gap).toFixed(3)),
      });
    }
  }
  return pairs;
}

