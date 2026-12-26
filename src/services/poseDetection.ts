import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { mapLandmarksToPoseJoints } from '../engine/stickman';
import type { StickmanPose } from '../engine/types';

export const POSE_DETECTION_INFO = {
  library: '@mediapipe/tasks-vision (v1.5.0)',
  model: 'MediaPipe Pose Landmarker Lite (float16)',
  wasmBaseUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm',
  modelUrl:
    'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  privacy: 'Runs locally in your browser via WebAssembly — your photo is never uploaded to a server.',
} as const;

export type PoseDetectionResult =
  | {
      status: 'detected';
      pose: StickmanPose;
      averageConfidence: number;
      landmarkCount: number;
    }
  | {
      status: 'no_person';
      message: string;
    }
  | {
      status: 'unavailable';
      message: string;
    };

let cachedLandmarker: PoseLandmarker | null = null;
let loadPromise: Promise<PoseLandmarker> | null = null;

async function getLandmarker(): Promise<PoseLandmarker> {
  if (cachedLandmarker) return cachedLandmarker;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(POSE_DETECTION_INFO.wasmBaseUrl);
    try {
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_DETECTION_INFO.modelUrl,
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });
      cachedLandmarker = landmarker;
      return landmarker;
    } catch {
      // Fallback to CPU delegate when WebGL/GPU delegate is unavailable
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: POSE_DETECTION_INFO.modelUrl,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        numPoses: 1,
        minPoseDetectionConfidence: 0.4,
        minPosePresenceConfidence: 0.4,
        minTrackingConfidence: 0.4,
      });
      cachedLandmarker = landmarker;
      return landmarker;
    }
  })();

  try {
    return await loadPromise;
  } catch (err) {
    loadPromise = null;
    throw err;
  }
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded photograph.'));
    img.src = src;
  });
}

/**
 * Runs genuine client-side MediaPipe PoseLandmarker detection on the given image source.
 * Never fabricates detections: returns explicit 'no_person' or 'unavailable' states on failure.
 */
export async function detectPoseInImage(src: string): Promise<PoseDetectionResult> {
  let img: HTMLImageElement;
  try {
    img = await loadImageElement(src);
  } catch (err) {
    return {
      status: 'unavailable',
      message: err instanceof Error ? err.message : 'Unable to load photograph for pose analysis.',
    };
  }

  let landmarker: PoseLandmarker;
  try {
    landmarker = await getLandmarker();
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network or WebAssembly error.';
    return {
      status: 'unavailable',
      message: `Pose detection model could not be loaded (${detail}). Check your internet connection to download ${POSE_DETECTION_INFO.model} from Google Storage / jsDelivr, or use Start Manual Skeleton to place joints yourself.`,
    };
  }

  try {
    const result = landmarker.detect(img);
    const landmarks = result.landmarks?.[0];
    if (!landmarks || landmarks.length < 29) {
      return {
        status: 'no_person',
        message:
          'No clear human body pose was detected in this photo. Try a well-lit full or upper-body photo, or switch to Manual Skeleton to position the joints yourself.',
      };
    }

    const mapped = mapLandmarksToPoseJoints(landmarks);
    return {
      status: 'detected',
      pose: mapped.pose,
      averageConfidence: mapped.averageConfidence,
      landmarkCount: landmarks.length,
    };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Unexpected inference error.';
    return {
      status: 'unavailable',
      message: `Pose inference failed (${detail}). You can retry or place joints manually.`,
    };
  }
}
