import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Columns2,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Info,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  PersonStanding,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Sparkles,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_STICKMAN_POSE,
  STICKMAN_ANIMATION_PRESETS,
  STICKMAN_JOINT_GROUPS,
  STICKMAN_JOINT_LABELS,
  buildPoseAnimationKeyframes,
  clonePose,
  evaluateStickmanPose,
  mirrorPoseHorizontally,
  updatePoseJoint,
  type PersonSketchMode,
  type StickmanPresetId,
} from '../engine/stickman';
import {
  hasPoseChanged,
  renderWarpedPhotoDataUrl,
  type PhotoWarpConfig,
} from '../engine/photoWarp';
import type { StickmanJointId, StickmanPose, StickmanPoseKeyframe } from '../engine/types';
import { POSE_DETECTION_INFO, detectPoseInImage } from '../services/poseDetection';
import { PoseCanvasEditor } from './PoseCanvasEditor';

export interface PersonSketchCommitPayload {
  mode: PersonSketchMode;
  photo: {
    name: string;
    src: string; // untouched original photograph
    warpedSrc?: string; // rendered warped photograph when pose was modified
    width: number;
    height: number;
  };
  baseDetectedPose: StickmanPose;
  photoPose: StickmanPose;
  characterPose: StickmanPose;
  photoPoseKeyframes: StickmanPoseKeyframe[];
  characterPoseKeyframes: StickmanPoseKeyframe[];
  warpConfig?: PhotoWarpConfig;
  detectionSource: 'mediapipe' | 'manual';
  style: {
    photoStrokeColor: string;
    charStrokeColor: string;
    jointColor: string;
    strokeWidth: number;
    headFilled: boolean;
    showLabels: boolean;
  };
}

interface PersonSketchModalProps {
  open: boolean;
  initialPhoto?: { name: string; src: string; width: number; height: number } | null;
  projectDuration: number;
  currentTime: number;
  onClose: () => void;
  onCommit: (payload: PersonSketchCommitPayload) => void;
}

const MODE_CARDS: readonly {
  id: PersonSketchMode;
  badge: string;
  title: string;
  description: string;
  bullets: readonly string[];
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'photo-pose',
    badge: 'OPTION A',
    title: 'Edit Photo Pose',
    description:
      'Detect the person’s body pose and visibly warp their pose inside the photo using editable joints.',
    bullets: [
      'Moves the actual person in the photo via live 2D mesh warp',
      'Original photograph stays preserved for Undo, Compare & Reset',
      'Zoom, pan & thin guides keep the face and body unobstructed',
    ],
    icon: ScanFace,
  },
  {
    id: 'separate-stickman',
    badge: 'OPTION B',
    title: 'Create Separate Stickman',
    description:
      'Generate a standalone, editable stickman character based on the uploaded person’s pose.',
    bullets: [
      'Independent of the original photograph',
      'Customize color, line weight, head style & joints',
      'Apply Wave, Walk, Jump, Cheer & Dance animations',
    ],
    icon: PersonStanding,
  },
  {
    id: 'both',
    badge: 'OPTION C',
    title: 'Both',
    description:
      'Edit the actual photo pose and a separate editable stickman character together.',
    bullets: [
      'Live warped photo pose + standalone animated stickman',
      'Each keeps its own independent joints, history & edits',
      'Switch between modes anytime without losing work',
    ],
    icon: Columns2,
  },
];

type StepId = 'upload' | 'mode' | 'studio';

export const PersonSketchModal: React.FC<PersonSketchModalProps> = ({
  open,
  initialPhoto = null,
  projectDuration,
  currentTime,
  onClose,
  onCommit,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<StepId>(initialPhoto ? 'mode' : 'upload');
  const [photo, setPhoto] = useState<{ name: string; src: string; width: number; height: number } | null>(
    initialPhoto,
  );
  const [selectedMode, setSelectedMode] = useState<PersonSketchMode | null>(null);
  const [activeMode, setActiveMode] = useState<PersonSketchMode>('photo-pose');

  // Detection status
  const [detectState, setDetectState] = useState<
    'idle' | 'detecting' | 'detected' | 'no_person' | 'unavailable' | 'manual'
  >('idle');
  const [detectMessage, setDetectMessage] = useState<string>('');
  const [detectConfidence, setDetectConfidence] = useState<number | null>(null);
  const [detectionSource, setDetectionSource] = useState<'mediapipe' | 'manual'>('mediapipe');

  // Independent preserved states so switching modes NEVER loses user work
  const [baseDetectedPose, setBaseDetectedPose] = useState<StickmanPose>(() =>
    clonePose(DEFAULT_STICKMAN_POSE),
  );
  const [photoPose, setPhotoPose] = useState<StickmanPose>(() => clonePose(DEFAULT_STICKMAN_POSE));
  const [characterPose, setCharacterPose] = useState<StickmanPose>(() =>
    clonePose(DEFAULT_STICKMAN_POSE),
  );
  const [photoUndoStack, setPhotoUndoStack] = useState<StickmanPose[]>([]);
  const [charUndoStack, setCharUndoStack] = useState<StickmanPose[]>([]);
  const [photoPoseKeyframes, setPhotoPoseKeyframes] = useState<StickmanPoseKeyframe[]>([]);
  const [characterPoseKeyframes, setCharacterPoseKeyframes] = useState<StickmanPoseKeyframe[]>([]);
  const [editTarget, setEditTarget] = useState<'photo' | 'character'>('photo');
  const [selectedJointId, setSelectedJointId] = useState<StickmanJointId | null>('rightHand');

  // Photo Warp Controls (non-destructive; original photo stays untouched)
  const [warpStrength, setWarpStrength] = useState(100); // 0..140 %
  const [warpFalloff, setWarpFalloff] = useState(1.25); // 0.8..2.2
  const [pinBorders, setPinBorders] = useState(true);
  const [compareOriginal, setCompareOriginal] = useState(false);

  // Layout controls: keep photo unobstructed! Side panel is collapsible & starts collapsed on mobile/tablet
  const [controlsOpen, setControlsOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [mobileCanvasTab, setMobileCanvasTab] = useState<'photo' | 'character'>('photo');

  // Display & style options
  const [showPhoto, setShowPhoto] = useState(true);
  const [photoOpacity, setPhotoOpacity] = useState(100);
  const [skeletonOpacity, setSkeletonOpacity] = useState(80);
  const [photoStrokeColor, setPhotoStrokeColor] = useState('#23E2B8');
  const [charStrokeColor, setCharStrokeColor] = useState('#38BDF8');
  const [jointColor, setJointColor] = useState('#F59E22');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [headFilled, setHeadFilled] = useState(false);
  const [showLabels, setShowLabels] = useState(false);

  // Live animation preview inside modal
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const lastDetectedSrcRef = useRef<string | null>(null);
  const dragStartPoseRef = useRef<{ target: 'photo' | 'character'; pose: StickmanPose } | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialPhoto && initialPhoto.src !== photo?.src) {
      setPhoto(initialPhoto);
      setStep('mode');
      setDetectState('idle');
      setDetectMessage('');
      setDetectConfidence(null);
      setPhotoUndoStack([]);
      setCharUndoStack([]);
      setCompareOriginal(false);
      lastDetectedSrcRef.current = null;
    }
  }, [open, initialPhoto]);

  useEffect(() => {
    if (!open || step !== 'studio') return;
    const onResize = () => {
      if (window.innerWidth < 1024) {
        setControlsOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, step]);

  // Ctrl+Z undo inside modal
  useEffect(() => {
    if (!open || step !== 'studio') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndoActive();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, step, activeMode, editTarget, charUndoStack, photoUndoStack]);

  useEffect(() => {
    if (!previewPlaying || !open) return;
    let raf = 0;
    const startWall = performance.now();
    const startT = previewTime;
    const tick = (now: number) => {
      const elapsed = (now - startWall) / 1000;
      const nextT = (startT + elapsed) % Math.max(0.8, Math.min(2.4, projectDuration));
      setPreviewTime(nextT);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [previewPlaying, open, projectDuration]);

  if (!open) return null;

  const imageAspect = photo && photo.height > 0 ? photo.width / photo.height : 4 / 5;
  const isEditingCharacter =
    activeMode === 'separate-stickman' || (activeMode === 'both' && editTarget === 'character');
  const activeUndoStack = isEditingCharacter ? charUndoStack : photoUndoStack;
  const photoIsWarped = hasPoseChanged(baseDetectedPose, photoPose);

  const pushUndoSnapshot = (target: 'photo' | 'character', snapshot: StickmanPose) => {
    if (target === 'photo') {
      setPhotoUndoStack((prev) => [...prev.slice(-24), clonePose(snapshot)]);
    } else {
      setCharUndoStack((prev) => [...prev.slice(-24), clonePose(snapshot)]);
    }
  };

  const handleUndoActive = () => {
    setPreviewPlaying(false);
    if (isEditingCharacter) {
      if (charUndoStack.length === 0) return;
      const next = charUndoStack[charUndoStack.length - 1];
      setCharacterPose(clonePose(next));
      setCharUndoStack((prev) => prev.slice(0, -1));
    } else {
      if (photoUndoStack.length === 0) return;
      const next = photoUndoStack[photoUndoStack.length - 1];
      setPhotoPose(clonePose(next));
      setPhotoUndoStack((prev) => prev.slice(0, -1));
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        setPhoto({
          name: file.name.replace(/\.[^.]+$/, '') || 'Person Photo',
          src,
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 1000,
        });
        setDetectState('idle');
        setDetectMessage('');
        setDetectConfidence(null);
        setPhotoUndoStack([]);
        setCharUndoStack([]);
        setCompareOriginal(false);
        lastDetectedSrcRef.current = null;
        setStep('mode');
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const runPoseDetection = async (targetPhoto: { src: string }, force = false) => {
    if (!force && lastDetectedSrcRef.current === targetPhoto.src && detectState === 'detected') {
      return;
    }
    setDetectState('detecting');
    setDetectMessage('Loading @mediapipe/tasks-vision PoseLandmarker locally in your browser...');
    const res = await detectPoseInImage(targetPhoto.src);
    if (res.status === 'detected') {
      lastDetectedSrcRef.current = targetPhoto.src;
      setBaseDetectedPose(clonePose(res.pose));
      setPhotoPose(clonePose(res.pose));
      setCharacterPose(clonePose(res.pose));
      setPhotoUndoStack([]);
      setCharUndoStack([]);
      setPhotoPoseKeyframes([]);
      setCharacterPoseKeyframes([]);
      setDetectConfidence(res.averageConfidence);
      setDetectionSource('mediapipe');
      setDetectState('detected');
      setDetectMessage(
        `Detected ${res.landmarkCount} landmarks (${Math.round(res.averageConfidence * 100)}% avg). Drag any joint to warp the photo pose.`,
      );
    } else if (res.status === 'no_person') {
      setDetectState('no_person');
      setDetectMessage(res.message);
    } else {
      setDetectState('unavailable');
      setDetectMessage(res.message);
    }
  };

  const handleStartWithMode = async (mode: PersonSketchMode) => {
    if (!photo) return;
    setSelectedMode(mode);
    setActiveMode(mode);
    setEditTarget(mode === 'separate-stickman' ? 'character' : 'photo');
    setMobileCanvasTab(mode === 'separate-stickman' ? 'character' : 'photo');
    setCompareOriginal(false);
    setControlsOpen(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);
    setStep('studio');
    if (detectState === 'idle') {
      setDetectState('detecting');
      setDetectMessage(
        'Loading @mediapipe/tasks-vision PoseLandmarker locally in your browser...',
      );
      window.setTimeout(() => {
        void runPoseDetection(photo);
      }, 60);
    }
  };

  const handleSwitchMode = (nextMode: PersonSketchMode) => {
    setActiveMode(nextMode);
    setSelectedMode(nextMode);
    setCompareOriginal(false);
    if (nextMode === 'photo-pose') {
      setEditTarget('photo');
      setMobileCanvasTab('photo');
    } else if (nextMode === 'separate-stickman') {
      setEditTarget('character');
      setMobileCanvasTab('character');
    }
  };

  const handleStartManualSkeleton = () => {
    setBaseDetectedPose(clonePose(DEFAULT_STICKMAN_POSE));
    setPhotoPose(clonePose(DEFAULT_STICKMAN_POSE));
    setCharacterPose(clonePose(DEFAULT_STICKMAN_POSE));
    setPhotoUndoStack([]);
    setCharUndoStack([]);
    setPhotoPoseKeyframes([]);
    setCharacterPoseKeyframes([]);
    setDetectionSource('manual');
    setDetectConfidence(null);
    setDetectState('manual');
    setDetectMessage(
      'Manual skeleton placed. Drag joints to bend & warp the person in your photo.',
    );
  };

  const handleResetActive = () => {
    setPreviewPlaying(false);
    setPreviewTime(0);
    setCompareOriginal(false);
    if (isEditingCharacter) {
      pushUndoSnapshot('character', characterPose);
      setCharacterPose(clonePose(baseDetectedPose));
      setCharacterPoseKeyframes([]);
    } else {
      pushUndoSnapshot('photo', photoPose);
      setPhotoPose(clonePose(baseDetectedPose));
      setPhotoPoseKeyframes([]);
    }
  };

  const handleBack = () => {
    setPreviewPlaying(false);
    if (step === 'studio') setStep('mode');
    else if (step === 'mode') setStep('upload');
    else onClose();
  };

  const currentPoseForControls = isEditingCharacter ? characterPose : photoPose;

  const updateCurrentPose = (next: StickmanPose, recordUndo = true) => {
    setPreviewPlaying(false);
    if (isEditingCharacter) {
      if (recordUndo) pushUndoSnapshot('character', characterPose);
      setCharacterPose(next);
    } else {
      if (recordUndo) pushUndoSnapshot('photo', photoPose);
      setPhotoPose(next);
    }
  };

  const handlePoseDragUpdate = (target: 'photo' | 'character', next: StickmanPose) => {
    setPreviewPlaying(false);
    setEditTarget(target);
    if (!dragStartPoseRef.current) {
      dragStartPoseRef.current = {
        target,
        pose: clonePose(target === 'photo' ? photoPose : characterPose),
      };
    }
    if (target === 'photo') setPhotoPose(next);
    else setCharacterPose(next);
  };

  const handlePoseDragCommit = (target: 'photo' | 'character') => {
    if (dragStartPoseRef.current && dragStartPoseRef.current.target === target) {
      pushUndoSnapshot(target, dragStartPoseRef.current.pose);
    }
    dragStartPoseRef.current = null;
  };

  const handleApplyPreset = (preset: StickmanPresetId) => {
    const kfs = buildPoseAnimationKeyframes(
      currentPoseForControls,
      preset,
      0,
      Math.max(2.4, projectDuration),
    );
    if (isEditingCharacter) {
      setCharacterPoseKeyframes(kfs);
    } else {
      setPhotoPoseKeyframes(kfs);
    }
    setPreviewTime(0);
    setPreviewPlaying(kfs.length > 0);
  };

  const handleCommit = async () => {
    if (!photo) return;
    setPreviewPlaying(false);

    const shiftKfs = (kfs: StickmanPoseKeyframe[]) =>
      kfs.map((kf) => ({
        ...kf,
        time: Math.min(projectDuration, Math.round((currentTime + kf.time) * 1000) / 1000),
      }));

    const warpOptions = {
      strength: warpStrength / 100,
      falloffPower: warpFalloff,
      pinBorders,
    };

    let warpedSrc: string | undefined;
    let warpConfig: PhotoWarpConfig | undefined;

    if (
      (activeMode === 'photo-pose' || activeMode === 'both') &&
      hasPoseChanged(baseDetectedPose, photoPose)
    ) {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = photo.src;
        });
        warpedSrc = renderWarpedPhotoDataUrl(img, baseDetectedPose, photoPose, warpOptions, 1280);
        warpConfig = {
          basePose: clonePose(baseDetectedPose),
          pose: clonePose(photoPose),
          strength: warpOptions.strength,
          falloffPower: warpOptions.falloffPower,
          pinBorders: warpOptions.pinBorders,
        };
      } catch {
        warpedSrc = undefined;
      }
    }

    onCommit({
      mode: activeMode,
      photo: {
        ...photo,
        warpedSrc,
      },
      baseDetectedPose: clonePose(baseDetectedPose),
      photoPose,
      characterPose,
      photoPoseKeyframes: shiftKfs(photoPoseKeyframes),
      characterPoseKeyframes: shiftKfs(characterPoseKeyframes),
      warpConfig,
      detectionSource,
      style: {
        photoStrokeColor,
        charStrokeColor,
        jointColor,
        strokeWidth,
        headFilled,
        showLabels,
      },
    });
    onClose();
  };

  const displayedPhotoPose =
    previewPlaying && photoPoseKeyframes.length > 0
      ? evaluateStickmanPose({ pose: photoPose, poseKeyframes: photoPoseKeyframes }, previewTime)
      : photoPose;

  const displayedCharPose =
    previewPlaying && characterPoseKeyframes.length > 0
      ? evaluateStickmanPose(
          { pose: characterPose, poseKeyframes: characterPoseKeyframes },
          previewTime,
        )
      : characterPose;

  const activeKeyframes = isEditingCharacter ? characterPoseKeyframes : photoPoseKeyframes;

  const warpOptions = {
    strength: warpStrength / 100,
    falloffPower: warpFalloff,
    pinBorders,
  };

  return (
    <div
      data-testid="person-sketch-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-1 sm:p-2.5"
      role="dialog"
      aria-modal="true"
      aria-label="Create a Person Sketch"
    >
      <div className="w-full max-w-[1440px] h-[96dvh] rounded-2xl border border-[#23314C] bg-[#0B101C] shadow-2xl flex flex-col overflow-hidden">
        {/* Compact Top Header */}
        <header className="px-3 sm:px-4 py-2.5 border-b border-[#23314C] bg-[#0E1422] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="person-sketch-back-btn"
              onClick={handleBack}
              className="h-8 px-2.5 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[#EEF2F7] truncate flex items-center gap-1.5">
                <PersonStanding className="w-4 h-4 text-[#23E2B8] shrink-0" />
                <span className="hidden sm:inline">Create a Person Sketch</span>
                <span className="sm:hidden">Sketch</span>
              </h2>
              <p className="text-[10px] text-[#93A3BD] truncate hidden sm:block">
                {step === 'upload' && 'Step 1 of 3 — Upload a person’s photograph'}
                {step === 'mode' && 'Step 2 of 3 — Choose how to edit this person'}
                {step === 'studio' &&
                  (isEditingCharacter
                    ? 'Editing: Separate Stickman Character (independent from photo)'
                    : 'Editing: Original Photo Pose (live 2D mesh warp)')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {step === 'studio' && (
              <>
                <button
                  type="button"
                  data-testid="person-sketch-undo-btn"
                  disabled={activeUndoStack.length === 0}
                  onClick={handleUndoActive}
                  title="Undo last pose change (Ctrl+Z)"
                  aria-label="Undo pose edit"
                  className="h-8 px-2 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] disabled:opacity-40 text-[#CBD5E1] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Undo</span>
                </button>
                <button
                  type="button"
                  data-testid="person-sketch-reset-btn"
                  onClick={handleResetActive}
                  title="Reset active pose to original"
                  className="h-8 px-2 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Reset</span>
                </button>
                <button
                  type="button"
                  data-testid="person-toggle-controls-btn"
                  aria-expanded={controlsOpen}
                  onClick={() => setControlsOpen((v) => !v)}
                  className={`h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    controlsOpen
                      ? 'border-[#23E2B8]/50 bg-[#23E2B8]/15 text-[#23E2B8]'
                      : 'border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1]'
                  }`}
                >
                  {controlsOpen ? (
                    <PanelRightClose className="w-3.5 h-3.5" />
                  ) : (
                    <PanelRightOpen className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {controlsOpen ? 'Hide Controls' : 'Controls'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="person-sketch-commit-btn"
                  onClick={() => void handleCommit()}
                  className="h-8 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] text-[#090D16] text-xs font-bold inline-flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span className="hidden sm:inline">Add to Timeline</span>
                  <span className="sm:hidden">Add</span>
                </button>
              </>
            )}
            <button
              type="button"
              data-testid="person-sketch-close-btn"
              onClick={onClose}
              aria-label="Close Create a Person Sketch"
              className="w-8 h-8 rounded-lg border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* STEP 1: Upload Photo */}
        {step === 'upload' && (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center gap-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                const file = e.dataTransfer.files?.[0];
                if (file) handleFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`w-full max-w-xl rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
                isDragOver
                  ? 'border-[#23E2B8] bg-[#23E2B8]/10'
                  : 'border-[#23314C] bg-[#0E1422] hover:border-[#23E2B8]/60 hover:bg-[#111A2C]'
              }`}
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#182338] border border-[#23E2B8]/30 flex items-center justify-center text-[#23E2B8]">
                <Upload className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[#EEF2F7] mb-1">
                Upload a Person’s Photograph
              </h3>
              <p className="text-xs text-[#93A3BD] max-w-sm mx-auto mb-4">
                Drag and drop a JPG, PNG, or WebP photo here, or click to browse. Your original
                photograph stays preserved so you can undo or reset any pose edit.
              </p>
              <button
                type="button"
                data-testid="person-sketch-upload-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] text-[#090D16] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Choose Photograph
              </button>
              <input
                ref={fileInputRef}
                data-testid="person-sketch-file-input"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="w-full max-w-xl rounded-xl border border-[#1E2B44] bg-[#0E1422]/80 px-4 py-3 flex items-start gap-2.5 text-[11px] text-[#93A3BD]">
              <Info className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[#CBD5E1]">Local Pose Engine: </span>
                Uses <span className="font-mono text-[#23E2B8]">{POSE_DETECTION_INFO.library}</span>{' '}
                ({POSE_DETECTION_INFO.model}) for body joint detection and a real-time 2D Moving
                Least Squares mesh warp for editing the photo’s pose.{' '}
                {POSE_DETECTION_INFO.privacy} First-time WASM/model loading requires internet/CDN
                access; a Manual Skeleton fallback works offline.
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Three Clear Selectable Mode Cards */}
        {step === 'mode' && photo && (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-4 p-3 rounded-xl border border-[#23314C] bg-[#0E1422]">
              <div className="w-20 h-20 rounded-lg overflow-hidden border border-[#23314C] bg-[#060910] shrink-0 flex items-center justify-center">
                <img
                  src={photo.src}
                  alt={photo.name}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex-1 min-w-0 text-center sm:text-left">
                <div className="text-xs font-bold text-[#EEF2F7] truncate">{photo.name}</div>
                <div className="text-[11px] text-[#93A3BD]">
                  {photo.width} × {photo.height}px · Original photo preserved untouched
                </div>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-3 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-xs font-medium shrink-0"
              >
                Replace Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                  e.target.value = '';
                }}
              />
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#EEF2F7] mb-1">
                Choose how you want to edit this person
              </h3>
              <p className="text-xs text-[#93A3BD]">
                Select an option to start pose detection. You can switch between Option A, B, and C
                later without losing your edits.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {MODE_CARDS.map((card) => {
                const Icon = card.icon;
                const isSelected = selectedMode === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={`person-mode-card-${card.id}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedMode(card.id)}
                    className={`text-left rounded-2xl border p-4 flex flex-col gap-3 transition-all ${
                      isSelected
                        ? 'border-[#23E2B8] bg-[#132531] ring-1 ring-[#23E2B8]/40 shadow-lg'
                        : 'border-[#23314C] bg-[#0E1422] hover:border-[#3A4F75] hover:bg-[#121A2B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded ${
                          isSelected
                            ? 'bg-[#23E2B8] text-[#090D16]'
                            : 'bg-[#182338] text-[#93A3BD]'
                        }`}
                      >
                        {card.badge}
                      </span>
                      <div
                        className={`w-6 h-6 rounded-full border flex items-center justify-center ${
                          isSelected
                            ? 'border-[#23E2B8] bg-[#23E2B8] text-[#090D16]'
                            : 'border-[#334155]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    <div className="w-10 h-10 rounded-xl bg-[#182338] border border-[#23314C] flex items-center justify-center text-[#23E2B8]">
                      <Icon className="w-5 h-5" />
                    </div>

                    <div>
                      <div className="text-sm font-bold text-[#EEF2F7] mb-1">{card.title}</div>
                      <p className="text-xs text-[#93A3BD] leading-relaxed">{card.description}</p>
                    </div>

                    <ul className="space-y-1.5 mt-auto pt-2 border-t border-[#1E2B44]">
                      {card.bullets.map((b) => (
                        <li
                          key={b}
                          className="text-[11px] text-[#CBD5E1] flex items-start gap-1.5"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#23E2B8] shrink-0 mt-1.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-[#1E2B44]">
              <div className="text-[11px] text-[#93A3BD] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                Powered by{' '}
                <span className="font-mono text-[#CBD5E1]">{POSE_DETECTION_INFO.library}</span> +
                local 2D Similarity MLS image warping.
              </div>
              <button
                type="button"
                data-testid="person-mode-start-btn"
                disabled={!selectedMode}
                onClick={() => selectedMode && handleStartWithMode(selectedMode)}
                className="w-full sm:w-auto h-10 px-6 rounded-xl bg-[#23E2B8] hover:bg-[#3CEEC7] disabled:bg-[#1E2B44] disabled:text-[#64748B] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Start Pose Detection
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Unobstructed Photo Pose & Stickman Studio */}
        {step === 'studio' && photo && (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Compact Mode Switcher Bar — clearly distinguishes Photo Pose vs Stickman Character */}
            <div className="px-3 py-1.5 border-b border-[#1E2B44] bg-[#0B101C] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex rounded-lg border border-[#23314C] bg-[#0E1422] p-0.5 gap-0.5">
                  {(
                    [
                      { id: 'photo-pose', label: 'A · Photo Pose' },
                      { id: 'separate-stickman', label: 'B · Stickman' },
                      { id: 'both', label: 'C · Both' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`person-switch-mode-${m.id}`}
                      aria-pressed={activeMode === m.id}
                      onClick={() => handleSwitchMode(m.id)}
                      className={`h-7 px-2.5 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        activeMode === m.id
                          ? 'bg-[#23E2B8] text-[#090D16]'
                          : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Clear Active Mode Indicator */}
                {activeMode === 'both' && (
                  <div className="inline-flex rounded-lg border border-[#23314C] bg-[#0E1422] p-0.5 text-[10px]">
                    <button
                      type="button"
                      data-testid="person-target-photo-btn"
                      onClick={() => {
                        setEditTarget('photo');
                        setMobileCanvasTab('photo');
                      }}
                      className={`h-6 px-2 rounded font-semibold transition-colors ${
                        editTarget === 'photo'
                          ? 'bg-[#23E2B8]/20 text-[#23E2B8]'
                          : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                      }`}
                    >
                      Editing Photo
                    </button>
                    <button
                      type="button"
                      data-testid="person-target-character-btn"
                      onClick={() => {
                        setEditTarget('character');
                        setMobileCanvasTab('character');
                      }}
                      className={`h-6 px-2 rounded font-semibold transition-colors ${
                        editTarget === 'character'
                          ? 'bg-[#38BDF8]/20 text-[#38BDF8]'
                          : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                      }`}
                    >
                      Editing Stickman
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(activeMode === 'photo-pose' || activeMode === 'both') && (
                  <button
                    type="button"
                    data-testid="person-compare-original-btn"
                    aria-pressed={compareOriginal}
                    onClick={() => setCompareOriginal((v) => !v)}
                    className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                      compareOriginal
                        ? 'border-[#F59E22] bg-[#F59E22]/20 text-[#FDE68A]'
                        : 'border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1]'
                    }`}
                  >
                    {compareOriginal ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>{compareOriginal ? 'Showing Original' : 'Compare Original'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="person-detect-retry-btn"
                  disabled={detectState === 'detecting'}
                  onClick={() => runPoseDetection(photo, true)}
                  className="h-7 px-2.5 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-50"
                >
                  {detectState === 'detecting' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span className="hidden sm:inline">Re-detect</span>
                </button>
              </div>
            </div>

            {/* Slim Honest Status Bar (never overlays the photo!) */}
            <div
              data-testid="person-detect-status"
              className={`px-3 py-1.5 border-b text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0 ${
                detectState === 'detected'
                  ? 'border-[#23E2B8]/25 bg-[#23E2B8]/10 text-[#A7F3D0]'
                  : detectState === 'detecting'
                    ? 'border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#BAE6FD]'
                    : detectState === 'manual'
                      ? 'border-[#F59E22]/25 bg-[#F59E22]/10 text-[#FDE68A]'
                      : 'border-[#F87171]/25 bg-[#F87171]/10 text-[#FECACA]'
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {detectState === 'detecting' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                )}
                {detectState === 'detected' && <Check className="w-3.5 h-3.5 shrink-0" />}
                {(detectState === 'no_person' || detectState === 'unavailable') && (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">{detectMessage || 'Ready to edit pose joints.'}</span>
                {detectConfidence !== null && detectState === 'detected' && (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25 shrink-0">
                    {Math.round(detectConfidence * 100)}%
                  </span>
                )}
              </div>
              {(detectState === 'no_person' || detectState === 'unavailable') && (
                <button
                  type="button"
                  data-testid="person-manual-skeleton-btn"
                  onClick={handleStartManualSkeleton}
                  className="h-6 px-2.5 rounded bg-[#F59E22] hover:bg-[#FBBF24] text-[#090D16] font-bold text-[10px] shrink-0"
                >
                  Start Manual Skeleton
                </button>
              )}
            </div>

            {/* Dedicated Main Workspace: Full Unobstructed Composition Preview + Separate Collapsible Side Panel */}
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
              {/* Dedicated Photo / Stickman Preview Area */}
              <div className="flex-1 min-h-0 flex flex-col bg-[#05080F] overflow-hidden">
                {/* On narrow screens in Option C, tab cleanly between Photo and Stickman so neither is squished */}
                {activeMode === 'both' && (
                  <div className="md:hidden px-3 pt-2 pb-1 flex items-center gap-1.5 shrink-0 bg-[#05080F]">
                    <button
                      type="button"
                      onClick={() => {
                        setMobileCanvasTab('photo');
                        setEditTarget('photo');
                      }}
                      className={`flex-1 h-7 rounded-md text-[11px] font-semibold border ${
                        mobileCanvasTab === 'photo'
                          ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                          : 'border-[#23314C] bg-[#0E1422] text-[#93A3BD]'
                      }`}
                    >
                      Photo Pose
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileCanvasTab('character');
                        setEditTarget('character');
                      }}
                      className={`flex-1 h-7 rounded-md text-[11px] font-semibold border ${
                        mobileCanvasTab === 'character'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'border-[#23314C] bg-[#0E1422] text-[#93A3BD]'
                      }`}
                    >
                      Stickman
                    </button>
                  </div>
                )}

                <div className="flex-1 min-h-0 p-2 sm:p-3 grid gap-2.5 overflow-hidden grid-cols-1 md:grid-cols-2">
                  {(activeMode === 'photo-pose' || activeMode === 'both') && (
                    <div
                      className={`${
                        activeMode === 'photo-pose' ? 'md:col-span-2' : ''
                      } ${
                        activeMode === 'both' && mobileCanvasTab !== 'photo'
                          ? 'hidden md:block'
                          : 'block'
                      } h-full min-h-0`}
                    >
                      <PoseCanvasEditor
                        testIdPrefix="pose-photo-canvas"
                        title="Photo Pose Editor"
                        modeBadge="Live Photo Warp"
                        modeBadgeTone="emerald"
                        pose={displayedPhotoPose}
                        basePose={baseDetectedPose}
                        imageSrc={photo.src}
                        imageAspect={imageAspect}
                        showPhoto={showPhoto}
                        photoOpacity={photoOpacity}
                        enablePhotoWarp={true}
                        warpOptions={warpOptions}
                        compareOriginal={compareOriginal}
                        skeletonOpacity={skeletonOpacity}
                        strokeColor={photoStrokeColor}
                        strokeWidth={strokeWidth}
                        jointColor={jointColor}
                        headFilled={false}
                        showLabels={showLabels}
                        selectedJointId={editTarget === 'photo' ? selectedJointId : null}
                        onSelectJoint={(j) => {
                          setEditTarget('photo');
                          setSelectedJointId(j);
                        }}
                        onChangePose={(next) => handlePoseDragUpdate('photo', next)}
                        onCommitPose={() => handlePoseDragCommit('photo')}
                        compact={activeMode === 'both'}
                      />
                    </div>
                  )}

                  {(activeMode === 'separate-stickman' || activeMode === 'both') && (
                    <div
                      className={`${
                        activeMode === 'separate-stickman' ? 'md:col-span-2' : ''
                      } ${
                        activeMode === 'both' && mobileCanvasTab !== 'character'
                          ? 'hidden md:block'
                          : 'block'
                      } h-full min-h-0`}
                    >
                      <PoseCanvasEditor
                        testIdPrefix="pose-char-canvas"
                        title="Separate Stickman"
                        modeBadge="Stickman Only"
                        modeBadgeTone="sky"
                        pose={displayedCharPose}
                        imageAspect={imageAspect}
                        showPhoto={false}
                        strokeColor={charStrokeColor}
                        strokeWidth={strokeWidth}
                        jointColor={jointColor}
                        headFilled={headFilled}
                        showLabels={showLabels}
                        selectedJointId={editTarget === 'character' ? selectedJointId : null}
                        onSelectJoint={(j) => {
                          setEditTarget('character');
                          setSelectedJointId(j);
                        }}
                        onChangePose={(next) => handlePoseDragUpdate('character', next)}
                        onCommitPose={() => handlePoseDragCommit('character')}
                        compact={activeMode === 'both'}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Separate Collapsible Controls Panel — NEVER overlaps the person's photo */}
              {controlsOpen && (
                <aside
                  data-testid="person-controls-sidebar"
                  className="w-full lg:w-[296px] max-h-[42dvh] lg:max-h-none shrink-0 border-t lg:border-t-0 lg:border-l border-[#23314C] bg-[#0E1422] overflow-y-auto p-3 space-y-4"
                >
                  {/* Active Target Banner */}
                  <div
                    className={`rounded-lg border px-2.5 py-2 text-[11px] flex items-center justify-between gap-2 ${
                      isEditingCharacter
                        ? 'border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#BAE6FD]'
                        : 'border-[#23E2B8]/40 bg-[#23E2B8]/10 text-[#A7F3D0]'
                    }`}
                  >
                    <span className="font-semibold">
                      {isEditingCharacter ? 'Stickman Character' : 'Photo Pose Warp'}
                    </span>
                    <span className="text-[10px] opacity-80 font-mono">
                      {isEditingCharacter
                        ? 'Independent'
                        : photoIsWarped
                          ? 'Modified'
                          : 'Original'}
                    </span>
                  </div>

                  {/* Photo Pose Warping Settings */}
                  {!isEditingCharacter && (activeMode === 'photo-pose' || activeMode === 'both') && (
                    <section className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#93A3BD]">
                          Photo Pose Warp
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPhoto((s) => !s)}
                          className="text-[10px] font-semibold text-[#23E2B8] inline-flex items-center gap-1"
                        >
                          {showPhoto ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {showPhoto ? 'Photo ON' : 'Hidden'}
                        </button>
                      </div>

                      <div className="space-y-2 rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5">
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>Warp Strength</span>
                            <span className="font-mono">{warpStrength}%</span>
                          </div>
                          <input
                            type="range"
                            data-testid="person-warp-strength"
                            min={0}
                            max={140}
                            value={warpStrength}
                            onChange={(e) => setWarpStrength(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>Local Tightness</span>
                            <span className="font-mono">{warpFalloff.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            data-testid="person-warp-falloff"
                            min={0.8}
                            max={2.2}
                            step={0.05}
                            value={warpFalloff}
                            onChange={(e) => setWarpFalloff(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>Guide Opacity</span>
                            <span className="font-mono">{skeletonOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={100}
                            value={skeletonOpacity}
                            onChange={(e) => setSkeletonOpacity(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>Photo Opacity</span>
                            <span className="font-mono">{photoOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={25}
                            max={100}
                            value={photoOpacity}
                            onChange={(e) => setPhotoOpacity(Number(e.target.value))}
                            className="w-full"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => setPinBorders((v) => !v)}
                          aria-pressed={pinBorders}
                          className={`w-full h-7 rounded-md border text-[10px] font-semibold transition-colors ${
                            pinBorders
                              ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                              : 'border-[#23314C] bg-[#141E33] text-[#CBD5E1]'
                          }`}
                        >
                          Pin Photo Borders: {pinBorders ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C]/70 p-2 flex items-start gap-2 text-[10px] text-[#93A3BD] leading-relaxed">
                        <Info className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                        <span>
                          Uses client-side 2D Moving Least Squares mesh warping. It bends the real
                          photo around joints without uploading your image, but cannot synthesize
                          hidden background pixels behind large limb moves or full 3D turns.
                        </span>
                      </div>
                    </section>
                  )}

                  {/* Style Controls */}
                  <section className="space-y-2.5 pt-2 border-t border-[#1E2B44]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#93A3BD]">
                      Guide & Style
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="space-y-1 text-[10px] text-[#93A3BD]">
                        <span>Photo Rig</span>
                        <input
                          type="color"
                          value={photoStrokeColor}
                          onChange={(e) => setPhotoStrokeColor(e.target.value)}
                          className="w-full h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] text-[#93A3BD]">
                        <span>Character</span>
                        <input
                          type="color"
                          value={charStrokeColor}
                          onChange={(e) => setCharStrokeColor(e.target.value)}
                          className="w-full h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="space-y-1 text-[10px] text-[#93A3BD]">
                        <span>Joints</span>
                        <input
                          type="color"
                          value={jointColor}
                          onChange={(e) => setJointColor(e.target.value)}
                          className="w-full h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[#93A3BD]">
                        <span>Line Thickness</span>
                        <span className="font-mono">{strokeWidth}px</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={12}
                        value={strokeWidth}
                        onChange={(e) => setStrokeWidth(Number(e.target.value))}
                        className="w-full"
                      />
                    </label>

                    <div className="flex items-center gap-2 text-[10px]">
                      {isEditingCharacter && (
                        <button
                          type="button"
                          onClick={() => setHeadFilled((v) => !v)}
                          className={`flex-1 h-7 rounded-md border font-medium ${
                            headFilled
                              ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                              : 'border-[#23314C] bg-[#141E33] text-[#CBD5E1]'
                          }`}
                        >
                          {headFilled ? 'Filled Head' : 'Outline Head'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowLabels((v) => !v)}
                        className={`flex-1 h-7 rounded-md border font-medium ${
                          showLabels
                            ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                            : 'border-[#23314C] bg-[#141E33] text-[#CBD5E1]'
                        }`}
                      >
                        Joint Labels {showLabels ? 'ON' : 'OFF'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => updateCurrentPose(mirrorPoseHorizontally(currentPoseForControls))}
                      className="w-full h-7 rounded-md border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-[11px] font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      Mirror Active Pose
                    </button>
                  </section>

                  {/* Animation Presets */}
                  <section className="space-y-2 pt-2 border-t border-[#1E2B44]">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#93A3BD]">
                        Animate Pose
                      </span>
                      {activeKeyframes.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPreviewPlaying((p) => !p)}
                          className="h-6 px-2 rounded bg-[#F59E22] text-[#090D16] text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          {previewPlaying ? 'Stop' : 'Preview'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {STICKMAN_ANIMATION_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`person-anim-${preset.id}`}
                          onClick={() => handleApplyPreset(preset.id)}
                          title={preset.description}
                          className="h-7 rounded-md border border-[#23314C] bg-[#141E33] hover:border-[#23E2B8]/60 hover:text-[#23E2B8] text-[10px] font-semibold text-[#CBD5E1] transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                    {activeKeyframes.length > 0 && (
                      <div className="text-[10px] text-[#23E2B8]">
                        {activeKeyframes.length} pose keyframes queued for timeline
                      </div>
                    )}
                  </section>

                  {/* Selected Joint Fine-Tuning */}
                  <section className="space-y-2 pt-2 border-t border-[#1E2B44]">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#93A3BD]">
                      Joint Fine-Tuning
                    </div>
                    <div className="space-y-2">
                      {STICKMAN_JOINT_GROUPS.map((group) => (
                        <div key={group.id} className="space-y-1">
                          <div className="text-[10px] text-[#64748B] font-medium">{group.label}</div>
                          <div className="flex flex-wrap gap-1">
                            {group.joints.map((jId) => (
                              <button
                                key={jId}
                                type="button"
                                onClick={() => setSelectedJointId(jId)}
                                className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                                  selectedJointId === jId
                                    ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8] font-semibold'
                                    : 'border-[#23314C] bg-[#0B101C] text-[#93A3BD] hover:text-[#EEF2F7]'
                                }`}
                              >
                                {STICKMAN_JOINT_LABELS[jId]
                                  .replace('Left ', 'L ')
                                  .replace('Right ', 'R ')}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {selectedJointId && (
                      <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 space-y-2 mt-2">
                        <div className="text-[11px] font-semibold text-[#EEF2F7]">
                          {STICKMAN_JOINT_LABELS[selectedJointId]}
                        </div>
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>X Position</span>
                            <span className="font-mono">
                              {Math.round(currentPoseForControls[selectedJointId].x * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={99}
                            value={Math.round(currentPoseForControls[selectedJointId].x * 100)}
                            onChange={(e) =>
                              updateCurrentPose(
                                updatePoseJoint(
                                  currentPoseForControls,
                                  selectedJointId,
                                  Number(e.target.value) / 100,
                                  currentPoseForControls[selectedJointId].y,
                                ),
                                false,
                              )
                            }
                            className="w-full"
                          />
                        </label>
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[10px] text-[#93A3BD]">
                            <span>Y Position</span>
                            <span className="font-mono">
                              {Math.round(currentPoseForControls[selectedJointId].y * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={99}
                            value={Math.round(currentPoseForControls[selectedJointId].y * 100)}
                            onChange={(e) =>
                              updateCurrentPose(
                                updatePoseJoint(
                                  currentPoseForControls,
                                  selectedJointId,
                                  currentPoseForControls[selectedJointId].x,
                                  Number(e.target.value) / 100,
                                ),
                                false,
                              )
                            }
                            className="w-full"
                          />
                        </label>
                      </div>
                    )}
                  </section>
                </aside>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
