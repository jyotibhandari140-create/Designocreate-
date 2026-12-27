import { clamp, roundTo, upsertKeyframe } from './animation';
import type {
  CameraAnimatableProperty,
  CameraMoveConfig,
  CameraMoveDirection,
  CameraMoveId,
  CameraRig,
  CameraState,
  EasingType,
  Keyframe,
} from './types';

export interface CameraMoveDefinition {
  id: CameraMoveId;
  label: string;
  category: 'framing' | 'scroll' | 'depth' | 'cinematic' | 'none';
  description: string;
  supportsDirection: boolean;
  supportedDirections?: readonly CameraMoveDirection[];
  defaultDirection: CameraMoveDirection;
}

export const CAMERA_MOVES: readonly CameraMoveDefinition[] = [
  {
    id: 'none',
    label: 'None (Still)',
    category: 'none',
    description: 'Clear active camera move while keeping manual framing',
    supportsDirection: false,
    defaultDirection: 'in',
  },
  {
    id: 'dollyZoom',
    label: 'Dolly Zoom',
    category: 'cinematic',
    description: 'Vertigo effect: dolly depth while counter-scaling FOV',
    supportsDirection: true,
    supportedDirections: ['in', 'out'],
    defaultDirection: 'in',
  },
  {
    id: 'wide',
    label: 'Wide',
    category: 'framing',
    description: 'Expansive establishing wide framing across the stage',
    supportsDirection: false,
    defaultDirection: 'out',
  },
  {
    id: 'medium',
    label: 'Medium',
    category: 'framing',
    description: 'Balanced studio framing with subtle breathing drift',
    supportsDirection: false,
    defaultDirection: 'in',
  },
  {
    id: 'closeUp',
    label: 'Close-up',
    category: 'framing',
    description: 'Tight hero framing with shallow depth-of-field focus',
    supportsDirection: false,
    defaultDirection: 'in',
  },
  {
    id: 'layerStack',
    label: 'Layer Stack',
    category: 'depth',
    description: 'Descend through 3D Z-depth planes from front to back',
    supportsDirection: true,
    supportedDirections: ['in', 'out'],
    defaultDirection: 'in',
  },
  {
    id: 'layerStackBelow',
    label: 'Layer Stack from Below',
    category: 'depth',
    description: 'Low-angle upward crane sweeping past stacked depth layers',
    supportsDirection: true,
    supportedDirections: ['up', 'down'],
    defaultDirection: 'up',
  },
  {
    id: 'layerDrift',
    label: 'Layer Drift',
    category: 'depth',
    description: 'Smooth diagonal parallax float separating foreground & backdrop',
    supportsDirection: true,
    supportedDirections: ['right', 'left', 'up', 'down'],
    defaultDirection: 'right',
  },
  {
    id: 'scrollUpLeaving',
    label: 'Scroll Up, Leaving',
    category: 'scroll',
    description: 'Accelerate camera vertically upward as scene exits below',
    supportsDirection: false,
    defaultDirection: 'up',
  },
  {
    id: 'scrollUpArriving',
    label: 'Scroll Up, Arriving',
    category: 'scroll',
    description: 'Glide upward into hero framing and settle cleanly',
    supportsDirection: false,
    defaultDirection: 'up',
  },
  {
    id: 'scrollDownLeaving',
    label: 'Scroll Down, Leaving',
    category: 'scroll',
    description: 'Scroll vertically downward leaving scene above frame',
    supportsDirection: false,
    defaultDirection: 'down',
  },
  {
    id: 'scrollDownArriving',
    label: 'Scroll Down, Arriving',
    category: 'scroll',
    description: 'Descend cleanly from above into centered composition',
    supportsDirection: false,
    defaultDirection: 'down',
  },
  {
    id: 'scrollPageThenPushIn',
    label: 'Scroll a Page, Then Push In',
    category: 'scroll',
    description: 'Two-beat sequence: page scroll followed by crisp Z push-in',
    supportsDirection: true,
    supportedDirections: ['down', 'up'],
    defaultDirection: 'down',
  },
  {
    id: 'scrollDownAndPushIn',
    label: 'Scroll Down and Push In',
    category: 'scroll',
    description: 'Simultaneous downward vertical travel and forward dolly in',
    supportsDirection: false,
    defaultDirection: 'down',
  },
  {
    id: 'creepAndDrift',
    label: 'Creep and Drift',
    category: 'cinematic',
    description: 'Slow suspenseful push-in paired with subtle lateral drift',
    supportsDirection: true,
    supportedDirections: ['right', 'left', 'up', 'down'],
    defaultDirection: 'right',
  },
  {
    id: 'breathingIdle',
    label: 'Breathing Idle',
    category: 'cinematic',
    description: 'Organic gentle hover & subtle FOV/Z breathing cycle',
    supportsDirection: false,
    defaultDirection: 'in',
  },
  {
    id: 'handheldDocumentary',
    label: 'Handheld Documentary',
    category: 'cinematic',
    description: 'Authentic handheld sway, organic micro-shake, and subtle push',
    supportsDirection: false,
    defaultDirection: 'in',
  },
  {
    id: 'slowRoll',
    label: 'Slow Roll',
    category: 'cinematic',
    description: 'Continuous smooth Dutch-angle roll across shot duration',
    supportsDirection: true,
    supportedDirections: ['right', 'left'],
    defaultDirection: 'right',
  },
  {
    id: 'shakeSlowPush',
    label: 'Shake with a Slow Push',
    category: 'cinematic',
    description: 'Forward dolly push combined with energetic impact shake',
    supportsDirection: true,
    supportedDirections: ['in', 'out'],
    defaultDirection: 'in',
  },
  {
    id: 'parallaxOrbit',
    label: 'Parallax Orbit',
    category: 'depth',
    description: 'True 3D orbital arc around target across multi-depth layers',
    supportsDirection: true,
    supportedDirections: ['right', 'left'],
    defaultDirection: 'right',
  },
] as const;

export interface ApplyCameraMoveOptions {
  direction?: CameraMoveDirection;
  intensity?: number;
  speed?: number;
  startTime?: number;
  endTime?: number;
}

const DEFAULT_CAM_BASE: Required<CameraState> = {
  x: 0,
  y: 0,
  z: 10.6,
  rotX: 0,
  rotY: 0,
  targetX: 0,
  targetY: 0,
  targetZ: 0,
  fov: 45,
  zoom: 100,
  perspective: 100,
  focusDistance: 10.6,
  focusBlur: 0,
  roll: 0,
  shake: 0,
};

function takeSnapshot(cam: CameraRig): Partial<CameraState> {
  // If switching directly from an active move, reuse its original pre-move baseline
  if (cam.cameraMove && cam.cameraMove.moveId !== 'none' && cam.cameraMove.baseSnapshot) {
    return { ...cam.cameraMove.baseSnapshot };
  }
  return {
    x: cam.x,
    y: cam.y,
    z: cam.z,
    rotX: cam.rotX ?? 0,
    rotY: cam.rotY ?? 0,
    targetX: cam.targetX,
    targetY: cam.targetY,
    targetZ: cam.targetZ ?? 0,
    fov: cam.fov,
    zoom: cam.zoom ?? 100,
    perspective: cam.perspective ?? 100,
    focusDistance: cam.focusDistance ?? cam.z,
    focusBlur: cam.focusBlur ?? 0,
    roll: cam.roll ?? 0,
    shake: cam.shake ?? 0,
  };
}

function cloneKeyframesMap(
  keyframes: Partial<Record<CameraAnimatableProperty, Keyframe[]>> | undefined,
): Partial<Record<CameraAnimatableProperty, Keyframe[]>> {
  const out: Partial<Record<CameraAnimatableProperty, Keyframe[]>> = {};
  if (!keyframes) return out;
  for (const [k, track] of Object.entries(keyframes) as [CameraAnimatableProperty, Keyframe[] | undefined][]) {
    if (track && track.length > 0) {
      out[k] = track.map((kf) => ({ ...kf }));
    }
  }
  return out;
}

function takeKeyframesSnapshot(
  cam: CameraRig,
): Partial<Record<CameraAnimatableProperty, Keyframe[]>> {
  // Reuse original pre-move manual keyframes when switching directly between moves
  if (cam.cameraMove && cam.cameraMove.moveId !== 'none' && cam.cameraMove.baseKeyframes) {
    return cloneKeyframesMap(cam.cameraMove.baseKeyframes);
  }
  return cloneKeyframesMap(cam.keyframes);
}

function easeInOutCubic(u: number): number {
  const t = clamp(u, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Clears ONLY the camera move-generated tracks / move metadata cleanly without wiping
 * unrelated manual camera settings or pre-existing manual camera keyframes.
 */
export function clearCameraMoveOnly(camera: CameraRig): CameraRig {
  const prevMove = camera.cameraMove;
  const snap = prevMove?.baseSnapshot;
  const baseKf = prevMove?.baseKeyframes;
  const affected = new Set<CameraAnimatableProperty>(
    prevMove?.affectedProps ?? [],
  );

  const nextKeyframes: Partial<Record<CameraAnimatableProperty, Keyframe[]>> = {
    ...camera.keyframes,
  };
  for (const prop of affected) {
    const saved = baseKf?.[prop];
    if (saved && saved.length > 0) {
      nextKeyframes[prop] = saved.map((kf) => ({ ...kf }));
    } else {
      delete nextKeyframes[prop];
    }
  }

  return {
    ...camera,
    x: snap?.x ?? camera.x,
    y: snap?.y ?? camera.y,
    z: snap?.z ?? camera.z,
    rotX: snap?.rotX ?? camera.rotX ?? 0,
    rotY: snap?.rotY ?? camera.rotY ?? 0,
    targetX: snap?.targetX ?? camera.targetX,
    targetY: snap?.targetY ?? camera.targetY,
    targetZ: snap?.targetZ ?? camera.targetZ ?? 0,
    fov: snap?.fov ?? camera.fov,
    zoom: snap?.zoom ?? camera.zoom ?? 100,
    perspective: snap?.perspective ?? camera.perspective ?? 100,
    focusDistance: snap?.focusDistance ?? camera.focusDistance ?? camera.z,
    focusBlur: snap?.focusBlur ?? camera.focusBlur ?? 0,
    roll: snap?.roll ?? camera.roll ?? 0,
    shake: snap?.shake ?? 0,
    keyframes: nextKeyframes,
    cameraMove: {
      moveId: 'none',
      direction: prevMove?.direction ?? 'in',
      intensity: prevMove?.intensity ?? 1,
      speed: prevMove?.speed ?? 1,
      startTime: prevMove?.startTime ?? 0,
      endTime: prevMove?.endTime ?? 6,
      affectedProps: [],
    },
  };
}

/**
 * Applies any of the 20 Camera Moves inside the Camera section with real 3D keyframed motion.
 */
export function applyCameraMove(
  camera: CameraRig,
  moveId: CameraMoveId,
  projectDuration: number,
  options: ApplyCameraMoveOptions = {},
): CameraRig {
  const def = CAMERA_MOVES.find((m) => m.id === moveId);
  if (!def || moveId === 'none') {
    return clearCameraMoveOnly(camera);
  }

  const snap = takeSnapshot(camera);
  const baseKeyframes = takeKeyframesSnapshot(camera);
  const cleaned = clearCameraMoveOnly(camera);
  const safeDur = Math.max(0.5, projectDuration || 6);
  const speed = clamp(options.speed ?? camera.cameraMove?.speed ?? 1, 0.25, 3.0);
  const rawIntensity = clamp(options.intensity ?? camera.cameraMove?.intensity ?? 1, 0.25, 2.0);
  // For speed > 1, compress duration cleanly. For speed < 1, span full remaining duration with scaled travel speed.
  const intensity = speed < 1 ? rawIntensity * speed : rawIntensity;
  const direction: CameraMoveDirection = options.direction ?? def.defaultDirection;

  const rawStart = clamp(options.startTime ?? 0, 0, Math.max(0, safeDur - 0.25));
  const remaining = Math.max(0.25, safeDur - rawStart);
  const defaultSpan = clamp(remaining / Math.max(1, speed), 0.35, remaining);
  const t0 = roundTo(rawStart, 3);
  const t1 = roundTo(
    clamp(
      options.endTime !== undefined ? options.endTime : t0 + defaultSpan,
      t0 + 0.25,
      safeDur,
    ),
    3,
  );
  const span = Math.max(0.25, t1 - t0);
  const mid = roundTo(t0 + span * 0.5, 3);

  const bx = snap.x ?? DEFAULT_CAM_BASE.x;
  const by = snap.y ?? DEFAULT_CAM_BASE.y;
  const bz = snap.z ?? DEFAULT_CAM_BASE.z;
  const btx = snap.targetX ?? DEFAULT_CAM_BASE.targetX;
  const bty = snap.targetY ?? DEFAULT_CAM_BASE.targetY;
  const btz = snap.targetZ ?? DEFAULT_CAM_BASE.targetZ;
  const bfov = snap.fov ?? DEFAULT_CAM_BASE.fov;
  const brotX = snap.rotX ?? 0;
  const brotY = snap.rotY ?? 0;
  const broll = snap.roll ?? 0;

  const affectedProps = new Set<CameraAnimatableProperty>();
  const nextKf: Partial<Record<CameraAnimatableProperty, Keyframe[]>> = {
    ...cleaned.keyframes,
  };
  let nextShake = cleaned.shake ?? 0;
  let nextFocusBlur = cleaned.focusBlur ?? 0;
  let nextFocusDist = cleaned.focusDistance ?? bz;

  const setTrack = (
    prop: CameraAnimatableProperty,
    points: [number, number, EasingType?][],
  ) => {
    affectedProps.add(prop);
    let track: Keyframe[] = [];
    for (const [time, val, ease] of points) {
      track = upsertKeyframe(track, time, roundTo(val, 3), ease ?? 'easeInOut', safeDur);
    }
    nextKf[prop] = track;
  };

  const dirSign =
    direction === 'left' || direction === 'down' || direction === 'out' ? -1 : 1;

  switch (moveId) {
    case 'dollyZoom': {
      // Keep framing height constant at the Look At depth plane (targetZ): tan(fov/2) * (z - targetZ) = const
      const baseDist = Math.max(3.5, bz - btz);
      const zStart =
        direction === 'out'
          ? Math.max(btz + 5.2, bz - 3.6 * intensity)
          : Math.min(22, bz + 3.6 * intensity);
      const zEnd =
        direction === 'out'
          ? Math.min(24, bz + 4.4 * intensity)
          : Math.max(btz + 4.4, bz - 4.4 * intensity);
      const halfHeightAtTarget = Math.tan(((bfov * Math.PI) / 180) * 0.5) * baseDist;
      const samples = 12;
      const zPts: [number, number, EasingType?][] = [];
      const fovPts: [number, number, EasingType?][] = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const eased = easeInOutCubic(u);
        const tm = roundTo(t0 + span * u, 3);
        const curZ = zStart + (zEnd - zStart) * eased;
        const curDist = Math.max(2.6, curZ - btz);
        const curFov = clamp((2 * Math.atan(halfHeightAtTarget / curDist) * 180) / Math.PI, 18, 95);
        // Linear between dense eased samples prevents stop-start pulsing
        zPts.push([tm, curZ, 'linear']);
        fovPts.push([tm, curFov, 'linear']);
      }
      setTrack('z', zPts);
      setTrack('fov', fovPts);
      break;
    }

    case 'wide': {
      const targetZ = clamp(14.5 + 2.2 * (intensity - 1), 10, 24);
      setTrack('z', [
        [t0, targetZ],
        [t1, targetZ + 0.6 * intensity],
      ]);
      setTrack('fov', [
        [t0, 56],
        [t1, 58],
      ]);
      break;
    }

    case 'medium': {
      setTrack('z', [
        [t0, 10.6],
        [t1, 10.6 - 0.5 * intensity],
      ]);
      setTrack('fov', [
        [t0, 44],
        [t1, 45],
      ]);
      break;
    }

    case 'closeUp': {
      const targetZ = clamp(7.2 - 1.2 * (intensity - 1), 4.2, 9.2);
      setTrack('z', [
        [t0, targetZ + 0.5],
        [t1, targetZ],
      ]);
      setTrack('fov', [
        [t0, 38],
        [t1, 36],
      ]);
      setTrack('focusDistance', [
        [t0, targetZ],
        [t1, targetZ],
      ]);
      nextFocusBlur = 24;
      nextFocusDist = targetZ;
      setTrack('focusBlur', [
        [t0, 20],
        [t1, 26],
      ]);
      break;
    }

    case 'layerStack': {
      const reverse = direction === 'out';
      const zFar = clamp(bz + 3.2 * intensity, 7, 22);
      const zNear = clamp(bz - 4.4 * intensity, 3.6, 12);
      const zStart = reverse ? zNear : zFar;
      const zEnd = reverse ? zFar : zNear;
      const yStart = reverse ? by - 0.8 * intensity : by + 1.4 * intensity;
      const yEnd = reverse ? by + 1.4 * intensity : by - 0.8 * intensity;
      const rxStart = reverse ? brotX + 3 * intensity : brotX - 6 * intensity;
      const rxEnd = reverse ? brotX - 6 * intensity : brotX + 3 * intensity;
      setTrack('z', [
        [t0, zStart],
        [t1, zEnd],
      ]);
      setTrack('y', [
        [t0, yStart],
        [t1, yEnd],
      ]);
      setTrack('rotX', [
        [t0, rxStart],
        [t1, rxEnd],
      ]);
      setTrack('focusDistance', [
        [t0, zStart],
        [t1, zEnd],
      ]);
      nextFocusBlur = 18;
      setTrack('focusBlur', [
        [t0, 16],
        [t1, 22],
      ]);
      break;
    }

    case 'layerStackBelow': {
      const reverse = direction === 'down';
      setTrack('y', [
        [t0, reverse ? by + 0.5 * intensity : by - 3.6 * intensity],
        [t1, reverse ? by - 3.6 * intensity : by + 0.5 * intensity],
      ]);
      setTrack('z', [
        [t0, reverse ? clamp(bz + 1.6 * intensity, 6, 20) : clamp(bz - 1.8 * intensity, 4, 14)],
        [t1, reverse ? clamp(bz - 1.8 * intensity, 4, 14) : clamp(bz + 1.6 * intensity, 6, 20)],
      ]);
      setTrack('rotX', [
        [t0, reverse ? brotX - 2 * intensity : brotX + 14 * intensity],
        [t1, reverse ? brotX + 14 * intensity : brotX - 2 * intensity],
      ]);
      break;
    }

    case 'layerDrift': {
      const vertical = direction === 'up' || direction === 'down';
      if (vertical) {
        const ySign = direction === 'up' ? 1 : -1;
        const dy = 2.0 * intensity * ySign;
        setTrack('y', [
          [t0, by - dy],
          [t1, by + dy],
        ]);
        setTrack('x', [
          [t0, bx - 0.6 * intensity],
          [t1, bx + 0.6 * intensity],
        ]);
        setTrack('rotX', [
          [t0, brotX - 4 * ySign * intensity],
          [t1, brotX + 4 * ySign * intensity],
        ]);
      } else {
        const dx = 2.4 * intensity * dirSign;
        setTrack('x', [
          [t0, bx - dx],
          [t1, bx + dx],
        ]);
        setTrack('y', [
          [t0, by + 0.7 * intensity],
          [t1, by - 0.5 * intensity],
        ]);
        setTrack('rotY', [
          [t0, brotY + 4 * dirSign * intensity],
          [t1, brotY - 4 * dirSign * intensity],
        ]);
      }
      setTrack('z', [
        [t0, bz + 0.8 * intensity],
        [mid, bz - 0.6 * intensity],
        [t1, bz + 0.4 * intensity],
      ]);
      break;
    }

    case 'scrollUpLeaving': {
      setTrack('y', [
        [t0, by, 'easeIn'],
        [t1, by + 5.8 * intensity, 'easeIn'],
      ]);
      setTrack('targetY', [
        [t0, bty, 'easeIn'],
        [t1, bty + 5.8 * intensity, 'easeIn'],
      ]);
      break;
    }

    case 'scrollUpArriving': {
      setTrack('y', [
        [t0, by - 5.8 * intensity, 'easeOut'],
        [t1, by, 'easeOut'],
      ]);
      setTrack('targetY', [
        [t0, bty - 5.8 * intensity, 'easeOut'],
        [t1, bty, 'easeOut'],
      ]);
      break;
    }

    case 'scrollDownLeaving': {
      setTrack('y', [
        [t0, by, 'easeIn'],
        [t1, by - 5.8 * intensity, 'easeIn'],
      ]);
      setTrack('targetY', [
        [t0, bty, 'easeIn'],
        [t1, bty - 5.8 * intensity, 'easeIn'],
      ]);
      break;
    }

    case 'scrollDownArriving': {
      setTrack('y', [
        [t0, by + 5.8 * intensity, 'easeOut'],
        [t1, by, 'easeOut'],
      ]);
      setTrack('targetY', [
        [t0, bty + 5.8 * intensity, 'easeOut'],
        [t1, bty, 'easeOut'],
      ]);
      break;
    }

    case 'scrollPageThenPushIn': {
      const splitT = roundTo(t0 + span * 0.55, 3);
      const yShift = (direction === 'up' ? 1 : -1) * 4.4 * intensity;
      setTrack('y', [
        [t0, by - yShift, 'easeInOut'],
        [splitT, by, 'easeOut'],
        [t1, by, 'linear'],
      ]);
      setTrack('targetY', [
        [t0, bty - yShift, 'easeInOut'],
        [splitT, bty, 'easeOut'],
        [t1, bty, 'linear'],
      ]);
      setTrack('z', [
        [t0, bz + 1.4, 'linear'],
        [splitT, bz + 1.4, 'easeInOut'],
        [t1, clamp(bz - 3.0 * intensity, 4.2, 16), 'easeOut'],
      ]);
      break;
    }

    case 'scrollDownAndPushIn': {
      setTrack('y', [
        [t0, by + 4.0 * intensity, 'easeInOut'],
        [t1, by - 0.6 * intensity, 'easeOut'],
      ]);
      setTrack('targetY', [
        [t0, bty + 3.4 * intensity, 'easeInOut'],
        [t1, bty - 0.4 * intensity, 'easeOut'],
      ]);
      setTrack('z', [
        [t0, bz + 2.2 * intensity, 'easeInOut'],
        [t1, clamp(bz - 2.8 * intensity, 4.5, 16), 'easeOut'],
      ]);
      break;
    }

    case 'creepAndDrift': {
      const vertical = direction === 'up' || direction === 'down';
      setTrack('z', [
        [t0, bz + 1.2 * intensity, 'linear'],
        [t1, clamp(bz - 2.4 * intensity, 4.5, 18), 'easeInOut'],
      ]);
      if (vertical) {
        const ySign = direction === 'up' ? 1 : -1;
        setTrack('y', [
          [t0, by - 1.0 * ySign * intensity, 'linear'],
          [t1, by + 1.2 * ySign * intensity, 'easeInOut'],
        ]);
        setTrack('x', [
          [t0, bx - 0.3 * intensity, 'linear'],
          [t1, bx + 0.35 * intensity, 'easeInOut'],
        ]);
      } else {
        setTrack('x', [
          [t0, bx - 0.9 * dirSign * intensity, 'linear'],
          [t1, bx + 1.1 * dirSign * intensity, 'easeInOut'],
        ]);
        setTrack('y', [
          [t0, by - 0.35 * intensity, 'linear'],
          [t1, by + 0.4 * intensity, 'easeInOut'],
        ]);
      }
      break;
    }

    case 'breathingIdle': {
      const q1 = roundTo(t0 + span * 0.25, 3);
      const q3 = roundTo(t0 + span * 0.75, 3);
      setTrack('z', [
        [t0, bz],
        [q1, clamp(bz - 0.75 * intensity, 3.5, 22)],
        [mid, bz],
        [q3, clamp(bz + 0.65 * intensity, 3.5, 24)],
        [t1, bz],
      ]);
      setTrack('y', [
        [t0, by],
        [q1, by + 0.32 * intensity],
        [mid, by],
        [q3, by - 0.28 * intensity],
        [t1, by],
      ]);
      setTrack('roll', [
        [t0, broll],
        [q1, broll + 1.4 * intensity],
        [q3, broll - 1.4 * intensity],
        [t1, broll],
      ]);
      break;
    }

    case 'handheldDocumentary': {
      nextShake = roundTo(clamp(34 * intensity, 10, 85), 1);
      setTrack('shake', [
        [t0, nextShake * 0.8],
        [mid, nextShake],
        [t1, nextShake * 0.85],
      ]);
      setTrack('x', [
        [t0, bx - 0.6 * intensity],
        [mid, bx + 0.4 * intensity],
        [t1, bx - 0.2 * intensity],
      ]);
      setTrack('z', [
        [t0, bz],
        [t1, clamp(bz - 1.3 * intensity, 4.5, 18)],
      ]);
      break;
    }

    case 'slowRoll': {
      const rollSign = direction === 'left' ? -1 : 1;
      setTrack('roll', [
        [t0, broll - 10 * intensity * rollSign],
        [t1, broll + 14 * intensity * rollSign],
      ]);
      setTrack('z', [
        [t0, bz + 0.5],
        [t1, clamp(bz - 0.8 * intensity, 4.5, 20)],
      ]);
      break;
    }

    case 'shakeSlowPush': {
      const zStart = direction === 'out' ? Math.max(5.2, bz - 1.5) : bz + 1.8 * intensity;
      const zEnd = direction === 'out' ? bz + 2.4 * intensity : clamp(bz - 3.0 * intensity, 4.4, 18);
      nextShake = roundTo(clamp(46 * intensity, 12, 95), 1);
      setTrack('z', [
        [t0, zStart],
        [t1, zEnd],
      ]);
      setTrack('shake', [
        [t0, nextShake],
        [roundTo(t0 + span * 0.35, 3), nextShake * 0.85],
        [t1, nextShake * 0.35],
      ]);
      break;
    }

    case 'parallaxOrbit': {
      // True 3D circular orbital sweep around (btx, bty, btz) keeping subject centered
      const dx0 = bx - btx;
      const dz0 = Math.max(4.5, bz - btz);
      const radius = Math.hypot(dx0, dz0);
      const baseAngle = Math.atan2(dx0, dz0);
      const sweepRad = ((34 * intensity * Math.PI) / 180) * (direction === 'left' ? -1 : 1);
      const samples = 12;
      const xPts: [number, number, EasingType?][] = [];
      const yPts: [number, number, EasingType?][] = [];
      const zPts: [number, number, EasingType?][] = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const eased = easeInOutCubic(u);
        const tm = roundTo(t0 + span * u, 3);
        const angle = baseAngle + (-0.5 + eased) * sweepRad;
        const ox = btx + Math.sin(angle) * radius;
        const oz = clamp(btz + Math.cos(angle) * radius, 3.5, 24);
        const oy = by + Math.sin(eased * Math.PI) * 0.75 * intensity;
        // Linear between dense eased samples prevents stop-start pulsing
        xPts.push([tm, ox, 'linear']);
        yPts.push([tm, oy, 'linear']);
        zPts.push([tm, oz, 'linear']);
      }
      setTrack('x', xPts);
      setTrack('y', yPts);
      setTrack('z', zPts);
      setTrack('targetX', [
        [t0, btx],
        [t1, btx],
      ]);
      setTrack('targetY', [
        [t0, bty],
        [t1, bty],
      ]);
      setTrack('targetZ', [
        [t0, btz],
        [t1, btz],
      ]);
      break;
    }
  }

  const moveConfig: CameraMoveConfig = {
    moveId,
    direction,
    intensity: roundTo(rawIntensity, 2),
    speed: roundTo(speed, 2),
    startTime: t0,
    endTime: t1,
    affectedProps: [...affectedProps],
    baseSnapshot: snap,
    baseKeyframes,
  };

  return {
    ...cleaned,
    shake: nextShake,
    focusBlur: nextFocusBlur,
    focusDistance: nextFocusDist,
    keyframes: nextKf,
    cameraMove: moveConfig,
  };
}
