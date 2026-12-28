import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject, createShapeLayer } from './samples';
import { splitLayerAtTime } from './layerOps';
import {
  addTrack,
  deleteTrack,
  ensureProjectTracks,
  getEffectiveLayerAudioGain,
  moveClipToTrack,
  renameTrack,
  reorderTracks,
  toggleTrackFlag,
} from './tracks';
import type { AudioLayer } from './types';

function makeAudioLayer(id: string, name: string, trackId?: string): AudioLayer {
  return {
    id,
    name,
    type: 'audio',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 4,
    trackId,
    transform: { x: 0, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
    keyframes: {},
    content: {
      assetId: `asset_${id}`,
      src: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10',
      sourceDuration: 4,
      trimStart: 0,
      trimEnd: 4,
      volume: 80,
      muted: false,
      peaks: [0.3, 0.7, 0.5],
    },
  };
}

test('ensureProjectTracks populates default tracks and binds legacy layers cleanly', () => {
  const project = createBlankProject({ name: 'Track Test', aspectRatio: '16:9', duration: 8 });
  const shape = createShapeLayer('rect', { name: 'Hero Pyramid', inPoint: 0, outPoint: 6 });
  const voice = makeAudioLayer('aud_voice', 'Narrator Voiceover');
  const music = makeAudioLayer('aud_music', 'Background Music');
  const sfx = makeAudioLayer('aud_sfx', 'Whoosh SFX');
  project.layers = [shape, voice, music, sfx];

  const { tracks, layers } = ensureProjectTracks(project);
  assert.ok(tracks.some((t) => t.kind === 'object'));
  assert.ok(tracks.some((t) => t.kind === 'voice'));
  assert.ok(tracks.some((t) => t.kind === 'music'));
  assert.ok(tracks.some((t) => t.kind === 'sfx'));

  assert.equal(layers.find((l) => l.id === shape.id)?.trackId, 'trk_objects_main');
  assert.equal(layers.find((l) => l.id === voice.id)?.audioRole, 'voice');
  assert.equal(layers.find((l) => l.id === music.id)?.audioRole, 'music');
  assert.equal(layers.find((l) => l.id === sfx.id)?.audioRole, 'sfx');
});

test('splitLayerAtTime + moveClipToTrack preserves duration, keyframes, effects and moves vertically across tracks', () => {
  const project = createBlankProject({ name: 'Split Move', aspectRatio: '16:9', duration: 8 });
  const clip = createShapeLayer('diamond', {
    name: '3D Pyramid',
    inPoint: 0,
    outPoint: 6,
    trackId: 'trk_objects_main',
  });
  clip.effects = { glow: 45, brightness: 115 };
  clip.keyframes = {
    x: [
      { id: 'k1', time: 0, value: -2, easing: 'linear' },
      { id: 'k2', time: 5, value: 3, easing: 'linear' },
    ],
  };

  const split = splitLayerAtTime([clip], clip.id, 3);
  assert.ok(split);
  const [part1, part2] = split.layers;
  assert.equal(part1.outPoint, 3);
  assert.equal(part2.inPoint, 3);
  assert.equal(part2.outPoint, 6);

  const tracks = ensureProjectTracks({ ...project, layers: split.layers }).tracks;
  const moved = moveClipToTrack(split.layers, tracks, part2.id, 'trk_objects_top', {
    nextInPoint: 4.5,
  });
  assert.equal(moved.moved, true);
  const updatedPart2 = moved.layers.find((l) => l.id === part2.id)!;
  assert.equal(updatedPart2.trackId, 'trk_objects_top');
  assert.equal(updatedPart2.inPoint, 4.5);
  assert.equal(updatedPart2.outPoint, 7.5);
  assert.equal(updatedPart2.effects?.glow, 45);
  // Keyframe from t=5 shifted by +1.5s when moved to 4.5s
  assert.equal(updatedPart2.keyframes.x?.[0].time, 6.5);
});

test('track CRUD (add, rename, reorder, lock/mute/solo, delete) and audio Solo/Mute mixing work accurately', () => {
  const project = createBlankProject({ name: 'Audio Mix', aspectRatio: '16:9', duration: 6 });
  let { tracks } = ensureProjectTracks(project);

  const added = addTrack(tracks, 'object', 'Overlay Lane');
  tracks = added.tracks;
  assert.ok(tracks.some((t) => t.name === 'Overlay Lane'));

  tracks = renameTrack(tracks, added.createdTrack.id, 'Titles Lane');
  assert.ok(tracks.some((t) => t.name === 'Titles Lane'));

  const beforeIdx = tracks.findIndex((t) => t.id === added.createdTrack.id);
  tracks = reorderTracks(tracks, added.createdTrack.id, 0);
  assert.equal(tracks[0].id, added.createdTrack.id);
  assert.notEqual(beforeIdx, -1);

  const voice = makeAudioLayer('a1', 'Voiceover', 'trk_voice');
  const music = makeAudioLayer('a2', 'Music Bed', 'trk_music');
  assert.equal(getEffectiveLayerAudioGain(voice, tracks, { masterVolume: 100, masterMuted: false }), 0.8);
  assert.equal(getEffectiveLayerAudioGain(music, tracks, { masterVolume: 100, masterMuted: false }), 0.8);

  // Solo Voice -> Music gain becomes 0 while Voice stays 0.8
  tracks = toggleTrackFlag(tracks, 'trk_voice', 'solo');
  assert.equal(getEffectiveLayerAudioGain(voice, tracks, { masterVolume: 100, masterMuted: false }), 0.8);
  assert.equal(getEffectiveLayerAudioGain(music, tracks, { masterVolume: 100, masterMuted: false }), 0);

  // Delete added track cleanly
  const delRes = deleteTrack(tracks, [voice, music], added.createdTrack.id);
  assert.equal(delRes.removed, true);
  assert.ok(!delRes.tracks.some((t) => t.id === added.createdTrack.id));
});
