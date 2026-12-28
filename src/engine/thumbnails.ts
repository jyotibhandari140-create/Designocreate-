import { evaluateEffectiveBackground, evaluateEffectiveCamera, evaluateLayer, evaluateLighting, evaluateTrack } from './animation';
import type { DirectorScene, DirectorShot, Layer, Project } from './types';

function hasTrackVariation(track: { value: number }[] | undefined): boolean {
  if (!track || track.length < 2) return false;
  const first = track[0].value;
  return track.some((kf) => Math.abs(kf.value - first) > 1e-3);
}

export function hasAnimationInRange(
  project: Project,
  rangeStart: number,
  rangeDuration: number,
): boolean {
  const rangeEnd = rangeStart + Math.max(0.05, rangeDuration);
  const eps = 1e-3;

  for (const track of Object.values(project.camera.keyframes)) {
    if (!track || track.length < 2) continue;
    const touches = track.some((kf) => kf.time >= rangeStart - eps && kf.time <= rangeEnd + eps);
    if (touches && hasTrackVariation(track)) return true;
  }

  for (const layer of project.layers) {
    if (!layer.visible || layer.type === 'audio') continue;
    if (layer.outPoint <= rangeStart + eps || layer.inPoint >= rangeEnd - eps) continue;
    if (layer.transition?.inType && layer.transition.inType !== 'none') return true;
    if (layer.transition?.outType && layer.transition.outType !== 'none') return true;
    if (layer.motionPath?.path?.points && layer.motionPath.path.points.length >= 2) return true;
    if (layer.type === 'stickman' && (layer.content.poseKeyframes?.length ?? 0) > 1) return true;
    for (const track of Object.values(layer.keyframes)) {
      if (track && hasTrackVariation(track)) {
        const overlaps = track.some((kf) => kf.time >= rangeStart - eps && kf.time <= rangeEnd + eps);
        if (overlaps) return true;
      }
    }
  }

  return false;
}

function scoreFrameReadability(project: Project, time: number): number {
  let score = 0;
  for (const layer of project.layers) {
    if (!layer.visible || layer.type === 'audio') continue;
    const st = evaluateLayer(layer, time);
    if (!st.visibleAtTime) continue;
    const opacity = Math.max(0, Math.min(1, st.transform.opacity / 100));
    if (opacity <= 0.05) continue;
    // Favor clearly opaque visible layers with non-zero scale
    const scaleBoost = Math.min(2, Math.max(0.1, st.transform.scale / 100));
    score += opacity * (layer.type === 'text' ? 1.25 : 1) * (0.7 + 0.3 * scaleBoost);
  }
  return score;
}

export function getRepresentativeTimeForRange(
  project: Project,
  rangeStart: number,
  rangeDuration: number,
): number {
  const safeStart = Math.max(0, rangeStart);
  const safeDur = Math.max(0.05, rangeDuration);
  const safeEnd = Math.min(Math.max(safeStart + 0.01, project.duration), safeStart + safeDur);
  const span = Math.max(0.01, safeEnd - safeStart);

  // Sample candidates inside the range, avoiding edge fade-ins/outs at 0% and 100%
  const fracs = hasAnimationInRange(project, safeStart, span)
    ? [0.42, 0.55, 0.35, 0.65, 0.5]
    : [0.5, 0.4, 0.6];

  let bestTime = safeStart + span * fracs[0];
  let bestScore = scoreFrameReadability(project, bestTime);

  for (let i = 1; i < fracs.length; i++) {
    const t = safeStart + span * fracs[i];
    const score = scoreFrameReadability(project, t);
    if (score > bestScore + 0.05) {
      bestScore = score;
      bestTime = t;
    }
  }

  return Math.max(0, Math.min(project.duration, Number(bestTime.toFixed(3))));
}

export function getRepresentativeTimeForScene(
  project: Project,
  scene: DirectorScene,
  shots: readonly DirectorShot[] = [],
): number {
  const childShots = shots.filter((sh) => sh.sceneId === scene.id);
  if (childShots.length > 0) {
    // Pick the longest shot (or first with highest readability) inside this scene
    let bestShot = childShots[0];
    let bestTime = getRepresentativeTimeForRange(project, bestShot.startTime, bestShot.duration);
    let bestScore = scoreFrameReadability(project, bestTime);
    for (let i = 1; i < childShots.length; i++) {
      const sh = childShots[i];
      const t = getRepresentativeTimeForRange(project, sh.startTime, sh.duration);
      const s = scoreFrameReadability(project, t);
      if (s > bestScore + 0.1 || (Math.abs(s - bestScore) <= 0.1 && sh.duration > bestShot.duration)) {
        bestShot = sh;
        bestTime = t;
        bestScore = s;
      }
    }
    return bestTime;
  }
  return getRepresentativeTimeForRange(project, scene.startTime, scene.duration);
}

function serializeLayerVisual(layer: Layer, time: number): string {
  const st = evaluateLayer(layer, time);
  const tr = st.transform;
  const fx = layer.effects;
  const base = [
    layer.id,
    layer.type,
    layer.visible ? 1 : 0,
    Math.round(tr.x * 100),
    Math.round(tr.y * 100),
    Math.round(tr.z * 100),
    Math.round(tr.scale * 10),
    Math.round(tr.rotation * 10),
    Math.round(tr.opacity * 10),
    Math.round(st.rotationX * 10),
    Math.round(st.rotationY * 10),
    fx ? `${fx.brightness ?? 100},${fx.contrast ?? 100},${fx.saturate ?? 100},${fx.blur ?? 0},${fx.grayscale ?? 0}` : '',
    layer.transition ? `${layer.transition.inType ?? 'none'}:${layer.transition.outType ?? 'none'}` : '',
  ];

  if (layer.type === 'text') {
    base.push(layer.content.text, layer.content.color, layer.content.fontFamily ?? '', layer.content.fontSize);
  } else if (layer.type === 'shape') {
    base.push(
      layer.content.shape,
      layer.content.fill,
      layer.content.stroke,
      layer.content.strokeWidth,
      layer.content.cornerRadius,
    );
  } else if (layer.type === 'image') {
    base.push(layer.content.src.slice(0, 64), layer.content.src.length, layer.content.fit ?? 'contain');
  } else if (layer.type === 'video') {
    base.push(layer.content.src.slice(0, 64), layer.content.src.length, layer.content.fit ?? 'contain');
  } else if (layer.type === 'composition') {
    base.push(layer.content.accentColor, layer.content.subtitle, layer.content.borderRadius);
  } else if (layer.type === 'stickman') {
    base.push(
      layer.content.strokeColor,
      layer.content.jointColor,
      layer.content.strokeWidth,
      layer.content.poseKeyframes?.length ?? 0,
    );
  }

  return base.join('~');
}

export function computeRangeVisualSignature(
  project: Project,
  rangeStart: number,
  rangeDuration: number,
  sampleTime: number,
): string {
  const rangeEnd = rangeStart + Math.max(0.05, rangeDuration);
  const eps = 1e-3;
  const bg = evaluateEffectiveBackground(project, sampleTime);
  const cam = evaluateEffectiveCamera(project, sampleTime);
  const lighting = evaluateLighting(project.lighting, sampleTime);

  const bgSig = [
    bg.type,
    bg.colorA,
    bg.colorB,
    bg.colorC ?? '',
    bg.angle,
    bg.imageSrc ? `${bg.imageSrc.slice(0, 48)}:${bg.imageSrc.length}` : '',
    bg.imageFit ?? 'cover',
    bg.imageOpacity ?? 100,
    bg.imageBlur ?? 0,
    bg.overlayColor ?? '',
    bg.overlayOpacity ?? 0,
    bg.vignette ?? 0,
  ].join('|');

  const camSig = [
    Math.round(cam.x * 100),
    Math.round(cam.y * 100),
    Math.round(cam.z * 100),
    Math.round(cam.rotX * 10),
    Math.round(cam.rotY * 10),
    Math.round(cam.roll * 10),
    Math.round(cam.zoom * 10),
    Math.round(cam.fov * 10),
  ].join(',');

  const lightSig = lighting.enabled
    ? `${Math.round(lighting.exposure * 100)},${lighting.ambientColor},${Math.round(lighting.ambientIntensity * 100)}`
    : 'off';

  const layerSigs: string[] = [];
  for (const layer of project.layers) {
    if (!layer.visible || layer.type === 'audio') continue;
    if (layer.outPoint <= rangeStart + eps || layer.inPoint >= rangeEnd - eps) continue;
    const opacityAtSample = evaluateTrack(layer.keyframes.opacity, sampleTime, layer.transform.opacity);
    if (opacityAtSample <= 0.1) continue;
    layerSigs.push(serializeLayerVisual(layer, sampleTime));
  }

  return [
    project.aspectRatio,
    bgSig,
    camSig,
    lightSig,
    layerSigs.join(';'),
  ].join('##');
}
