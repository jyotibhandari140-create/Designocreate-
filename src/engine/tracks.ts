import { createId, roundTo } from './animation';
import { MIN_CLIP_DURATION, clamp } from './timelineMath';
import type { AudioLayer, AudioTrackRole, Layer, Project, TimelineTrack } from './types';

export function createDefaultTracks(): TimelineTrack[] {
  return [
    {
      id: 'trk_objects_top',
      name: 'Foreground Track',
      kind: 'object',
      locked: false,
      visible: true,
      muted: false,
      solo: false,
      order: 0,
    },
    {
      id: 'trk_objects_main',
      name: 'Main Stage Track',
      kind: 'object',
      locked: false,
      visible: true,
      muted: false,
      solo: false,
      order: 1,
    },
    {
      id: 'trk_voice',
      name: 'Voice',
      kind: 'voice',
      locked: false,
      visible: true,
      muted: false,
      solo: false,
      order: 2,
    },
    {
      id: 'trk_music',
      name: 'Music',
      kind: 'music',
      locked: false,
      visible: true,
      muted: false,
      solo: false,
      order: 3,
    },
    {
      id: 'trk_sfx',
      name: 'Sound Effects',
      kind: 'sfx',
      locked: false,
      visible: true,
      muted: false,
      solo: false,
      order: 4,
    },
  ];
}

export function getDefaultTrackIdForLayer(
  layer: Pick<Layer, 'type' | 'audioRole' | 'name'>,
  tracks: readonly TimelineTrack[],
): string {
  if (layer.type === 'audio') {
    const role: AudioTrackRole =
      layer.audioRole ??
      (/sfx|effect|whoosh|hit|click|chime/i.test(layer.name)
        ? 'sfx'
        : /music|beat|bgm|score|ambient|loop/i.test(layer.name)
          ? 'music'
          : 'voice');
    const byRole = tracks.find((t) => t.kind === role);
    if (byRole) return byRole.id;
    const anyAudio = tracks.find((t) => t.kind !== 'object');
    if (anyAudio) return anyAudio.id;
  }
  const objectTracks = tracks
    .filter((t) => t.kind === 'object')
    .sort((a, b) => a.order - b.order);
  return objectTracks[objectTracks.length - 1]?.id ?? tracks[0]?.id ?? 'trk_objects_main';
}

export function ensureProjectTracks(project: Project): {
  tracks: TimelineTrack[];
  layers: Layer[];
} {
  const existingTracks =
    project.tracks && project.tracks.length > 0
      ? project.tracks.map((t, i) => ({ ...t, order: Number.isFinite(t.order) ? t.order : i }))
      : createDefaultTracks();

  const sortedTracks = [...existingTracks].sort((a, b) => a.order - b.order).map((t, i) => ({
    ...t,
    order: i,
  }));
  const trackMap = new Map(sortedTracks.map((t) => [t.id, t]));

  const layers = project.layers.map((layer) => {
    const hasValidTrack = layer.trackId && trackMap.has(layer.trackId);
    const trackId = hasValidTrack ? layer.trackId! : getDefaultTrackIdForLayer(layer, sortedTracks);
    const track = trackMap.get(trackId);
    if (layer.type === 'audio') {
      const resolvedRole: AudioTrackRole =
        track && track.kind !== 'object'
          ? track.kind
          : layer.audioRole ?? 'voice';
      if (layer.trackId === trackId && layer.audioRole === resolvedRole) return layer;
      return { ...layer, trackId, audioRole: resolvedRole };
    }
    if (layer.trackId === trackId) return layer;
    return { ...layer, trackId };
  });

  return { tracks: sortedTracks, layers };
}

export function addTrack(
  tracks: readonly TimelineTrack[],
  kind: TimelineTrack['kind'],
  name?: string,
): { tracks: TimelineTrack[]; createdTrack: TimelineTrack } {
  const countOfKind = tracks.filter((t) => t.kind === kind).length + 1;
  const defaultName =
    kind === 'object'
      ? `Object Track ${countOfKind}`
      : kind === 'voice'
        ? `Voice ${countOfKind}`
        : kind === 'music'
          ? `Music ${countOfKind}`
          : `SFX ${countOfKind}`;
  const createdTrack: TimelineTrack = {
    id: createId('trk'),
    name: name?.trim() || defaultName,
    kind,
    locked: false,
    visible: true,
    muted: false,
    solo: false,
    order: tracks.length,
  };
  let nextTracks: TimelineTrack[];
  if (kind === 'object') {
    const firstAudioIdx = tracks.findIndex((t) => t.kind !== 'object');
    if (firstAudioIdx === -1) {
      nextTracks = [...tracks, createdTrack];
    } else {
      nextTracks = [
        ...tracks.slice(0, firstAudioIdx),
        createdTrack,
        ...tracks.slice(firstAudioIdx),
      ];
    }
  } else {
    nextTracks = [...tracks, createdTrack];
  }
  return {
    tracks: nextTracks.map((t, i) => ({ ...t, order: i })),
    createdTrack,
  };
}

export function deleteTrack(
  tracks: readonly TimelineTrack[],
  layers: readonly Layer[],
  trackId: string,
): { tracks: TimelineTrack[]; layers: Layer[]; removed: boolean } {
  const target = tracks.find((t) => t.id === trackId);
  if (!target) return { tracks: [...tracks], layers: [...layers], removed: false };
  const sameKindCount = tracks.filter((t) =>
    target.kind === 'object' ? t.kind === 'object' : t.kind !== 'object',
  ).length;
  if (sameKindCount <= 1) {
    return { tracks: [...tracks], layers: [...layers], removed: false };
  }
  const remaining = tracks
    .filter((t) => t.id !== trackId)
    .map((t, i) => ({ ...t, order: i }));

  const fallback =
    remaining.find((t) => t.kind === target.kind) ??
    remaining.find((t) => (target.kind === 'object' ? t.kind === 'object' : t.kind !== 'object')) ??
    remaining[0];

  const nextLayers = layers.map((layer) => {
    if (layer.trackId !== trackId) return layer;
    return {
      ...layer,
      trackId: fallback.id,
      ...(layer.type === 'audio' && fallback.kind !== 'object' ? { audioRole: fallback.kind } : {}),
    };
  });

  return { tracks: remaining, layers: nextLayers, removed: true };
}

export function renameTrack(
  tracks: readonly TimelineTrack[],
  trackId: string,
  name: string,
): TimelineTrack[] {
  const trimmed = name.trim();
  if (!trimmed) return [...tracks];
  return tracks.map((t) => (t.id === trackId ? { ...t, name: trimmed } : t));
}

export function reorderTracks(
  tracks: readonly TimelineTrack[],
  trackId: string,
  targetIndex: number,
): TimelineTrack[] {
  const fromIdx = tracks.findIndex((t) => t.id === trackId);
  if (fromIdx === -1 || tracks.length <= 1) return [...tracks];
  const clamped = Math.max(0, Math.min(tracks.length - 1, Math.round(targetIndex)));
  if (clamped === fromIdx) return [...tracks];
  const next = [...tracks];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(clamped, 0, moved);
  return next.map((t, i) => ({ ...t, order: i }));
}

export function toggleTrackFlag(
  tracks: readonly TimelineTrack[],
  trackId: string,
  flag: 'locked' | 'visible' | 'muted' | 'solo',
): TimelineTrack[] {
  return tracks.map((t) => (t.id === trackId ? { ...t, [flag]: !t[flag] } : t));
}

export function isTrackCompatibleWithLayer(
  track: Pick<TimelineTrack, 'kind'>,
  layer: Pick<Layer, 'type'>,
): boolean {
  if (layer.type === 'audio') return track.kind !== 'object';
  return track.kind === 'object';
}

export function moveClipToTrack(
  layers: readonly Layer[],
  tracks: readonly TimelineTrack[],
  layerId: string,
  targetTrackId: string,
  options: { nextInPoint?: number; preserveDuration?: boolean; snapTargets?: number[]; fps?: number } = {},
): { layers: Layer[]; moved: boolean } {
  const layer = layers.find((l) => l.id === layerId);
  const targetTrack = tracks.find((t) => t.id === targetTrackId);
  if (!layer || !targetTrack) return { layers: [...layers], moved: false };
  if (targetTrack.locked) return { layers: [...layers], moved: false };
  if (!isTrackCompatibleWithLayer(targetTrack, layer)) {
    return { layers: [...layers], moved: false };
  }

  const dur = Math.max(MIN_CLIP_DURATION, roundTo(layer.outPoint - layer.inPoint, 3));
  let nextIn = layer.inPoint;
  let nextOut = layer.outPoint;
  let deltaT = 0;

  if (typeof options.nextInPoint === 'number' && Number.isFinite(options.nextInPoint)) {
    nextIn = Math.max(0, roundTo(options.nextInPoint, 3));
    nextOut = roundTo(nextIn + dur, 3);
    deltaT = roundTo(nextIn - layer.inPoint, 3);
  }

  const shiftKeyframes = <T extends Record<string, { id: string; time: number; value: number; easing: any; bezier?: any }[] | undefined>>(
    map: T | undefined,
  ): T | undefined => {
    if (!map || Math.abs(deltaT) < 1e-4) return map;
    const out: Record<string, any> = {};
    for (const [k, track] of Object.entries(map)) {
      if (!track) continue;
      out[k] = track.map((kf) => ({ ...kf, time: Math.max(0, roundTo(kf.time + deltaT, 3)) }));
    }
    return out as T;
  };

  const updatedLayers = layers.map((l) => {
    if (l.id !== layerId) return l;
    return {
      ...l,
      trackId: targetTrackId,
      inPoint: nextIn,
      outPoint: nextOut,
      keyframes: Math.abs(deltaT) >= 1e-4 ? shiftKeyframes(l.keyframes) ?? l.keyframes : l.keyframes,
      effectKeyframes:
        Math.abs(deltaT) >= 1e-4 && l.effectKeyframes
          ? shiftKeyframes(l.effectKeyframes)
          : l.effectKeyframes,
      ...(l.type === 'audio' && targetTrack.kind !== 'object'
        ? { audioRole: targetTrack.kind }
        : {}),
    } as Layer;
  });

  // Also synchronize render stacking order with track order for object tracks:
  // tracks earlier in the array (order 0) represent top-most foreground tracks (higher layer index in Three.js).
  const trackOrderMap = new Map(tracks.map((t) => [t.id, t.order]));
  const nextLayer = updatedLayers.find((l) => l.id === layerId)!;
  if (nextLayer.type !== 'audio') {
    const sorted = [...updatedLayers].sort((a, b) => {
      if (a.type === 'audio' && b.type !== 'audio') return -1;
      if (a.type !== 'audio' && b.type === 'audio') return 1;
      const ordA = trackOrderMap.get(a.trackId ?? '') ?? 999;
      const ordB = trackOrderMap.get(b.trackId ?? '') ?? 999;
      // Lower track order (0 = Foreground) should render higher (later in layers array)
      if (ordA !== ordB) return ordB - ordA;
      return 0;
    });
    return { layers: sorted, moved: true };
  }

  return { layers: updatedLayers, moved: true };
}

export function isLayerEffectiveVisible(
  layer: Pick<Layer, 'visible' | 'trackId'>,
  tracks: readonly TimelineTrack[] | undefined,
): boolean {
  if (!layer.visible) return false;
  if (!tracks || !layer.trackId) return true;
  const track = tracks.find((t) => t.id === layer.trackId);
  return track ? track.visible : true;
}

export function isLayerEffectiveLocked(
  layer: Pick<Layer, 'locked' | 'trackId'>,
  tracks: readonly TimelineTrack[] | undefined,
): boolean {
  if (layer.locked) return true;
  if (!tracks || !layer.trackId) return false;
  const track = tracks.find((t) => t.id === layer.trackId);
  return track ? track.locked : false;
}

export function getEffectiveLayerAudioGain(
  layer: Pick<AudioLayer, 'type' | 'trackId' | 'content'> | Layer,
  tracks: readonly TimelineTrack[] | undefined,
  audioSettings?: { masterVolume: number; masterMuted: boolean },
): number {
  if (audioSettings?.masterMuted) return 0;
  const master = clamp((audioSettings?.masterVolume ?? 100) / 100, 0, 1);

  const isMuted =
    layer.type === 'audio' || layer.type === 'video' ? layer.content.muted : false;
  if (isMuted) return 0;

  const baseVolume =
    layer.type === 'audio' ? clamp((layer.content.volume ?? 100) / 100, 0, 1) : 1;

  if (!tracks || tracks.length === 0) return master * baseVolume;

  const anySolo = tracks.some((t) => t.kind !== 'object' && t.solo);
  const track = layer.trackId ? tracks.find((t) => t.id === layer.trackId) : undefined;
  if (track) {
    if (track.muted || !track.visible) return 0;
    if (anySolo && track.kind !== 'object' && !track.solo) return 0;
  } else if (anySolo && layer.type === 'audio') {
    return 0;
  }

  return master * baseVolume;
}
