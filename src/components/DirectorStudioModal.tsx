import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Circle,
  Clapperboard,
  Copy,
  Film,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DIRECTOR_WORKFLOW_STEPS,
  ensureProjectDirectorData,
  type DirectorWorkflowStep,
} from '../engine/director';
import { CAMERA_MOVES } from '../engine/cameraMoves';
import type {
  CameraMoveId,
  CameraState,
  DirectorModeConfig,
  DirectorScene,
  DirectorShot,
  Project,
} from '../engine/types';

interface DirectorStudioModalProps {
  project: Project;
  initialTab?: 'director' | 'scenes';
  onClose: () => void;
  onUpdateDirectorMode: (patch: Partial<DirectorModeConfig>) => void;
  onJumpToWorkflowTarget: (target: DirectorWorkflowStep['panelTarget']) => void;
  onCreateScene: (options?: { name?: string; duration?: number }) => void;
  onRenameScene: (sceneId: string, name: string) => void;
  onUpdateSceneDuration: (sceneId: string, duration: number) => void;
  onDuplicateScene: (sceneId: string) => void;
  onDeleteScene: (sceneId: string) => void;
  onReorderScene: (sceneId: string, targetIndex: number) => void;
  onCreateShot: (sceneId: string, options?: { name?: string; duration?: number }) => void;
  onUpdateShot: (shotId: string, patch: Partial<DirectorShot>) => void;
  onDuplicateShot: (shotId: string) => void;
  onDeleteShot: (shotId: string) => void;
  onReorderShot: (shotId: string, targetIndex: number) => void;
  onCaptureCameraToShot: (shotId: string) => void;
  onPreviewRange: (startTime: number, endTime: number, sceneId?: string, shotId?: string) => void;
}

export const DirectorStudioModal: React.FC<DirectorStudioModalProps> = ({
  project,
  initialTab = 'director',
  onClose,
  onUpdateDirectorMode,
  onJumpToWorkflowTarget,
  onCreateScene,
  onRenameScene,
  onUpdateSceneDuration,
  onDuplicateScene,
  onDeleteScene,
  onReorderScene,
  onCreateShot,
  onUpdateShot,
  onDuplicateShot,
  onDeleteShot,
  onReorderShot,
  onCaptureCameraToShot,
  onPreviewRange,
}) => {
  const [tab, setTab] = useState<'director' | 'scenes'>(initialTab);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const { scenes, shots, directorMode } = useMemo(
    () => ensureProjectDirectorData(project),
    [project],
  );

  const selectedSceneId = directorMode.activeSceneId && scenes.some((s) => s.id === directorMode.activeSceneId)
    ? directorMode.activeSceneId
    : scenes[0]?.id ?? '';
  const selectedScene: DirectorScene | undefined = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0];
  const sceneShots = useMemo(
    () => shots.filter((sh) => sh.sceneId === selectedScene?.id),
    [shots, selectedScene?.id],
  );

  const visibleSteps = useMemo(
    () =>
      directorMode.workflowLevel === 'basic'
        ? DIRECTOR_WORKFLOW_STEPS.filter((st) => st.level === 'basic')
        : DIRECTOR_WORKFLOW_STEPS,
    [directorMode.workflowLevel],
  );

  const completedCount = useMemo(
    () => visibleSteps.filter((st) => st.isCompleted(project)).length,
    [visibleSteps, project],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Director Mode and Scene Studio"
      data-testid="director-studio-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0E1422] border border-[#23314C] shadow-2xl overflow-hidden text-[#EEF2F7]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] bg-[#0B101C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#23E2B8]/15 border border-[#23E2B8]/40 flex items-center justify-center text-[#23E2B8]">
              <Clapperboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-[#EEF2F7] truncate">
                Director Mode &amp; Scene / Shot Production
              </h2>
              <p className="text-[11px] text-[#93A3BD] truncate">
                Plan shots, switch between Basic and Pro director workflows, and manage scenes live.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
              <button
                type="button"
                data-testid="director-tab-workflow"
                onClick={() => setTab('director')}
                className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'director'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Director Workflow
              </button>
              <button
                type="button"
                data-testid="director-tab-scenes"
                onClick={() => setTab('scenes')}
                className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors ${
                  tab === 'scenes'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Scenes ({scenes.length}) &amp; Shots ({shots.length})
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Director Studio"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-5">
          {tab === 'director' ? (
            <div className="space-y-4">
              {/* Director Mode Bar */}
              <div className="p-3.5 rounded-xl bg-[#101829] border border-[#23314C] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    data-testid="director-mode-enabled-btn"
                    aria-pressed={directorMode.enabled}
                    onClick={() => onUpdateDirectorMode({ enabled: !directorMode.enabled })}
                    className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      directorMode.enabled
                        ? 'bg-[#23E2B8] border-[#23E2B8] text-[#090D16]'
                        : 'bg-[#121A2B] border-[#23314C] text-[#EEF2F7] hover:border-[#23E2B8]/50'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{directorMode.enabled ? 'Director Mode ON' : 'Enable Director Mode'}</span>
                  </button>

                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
                    {(['basic', 'pro'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        data-testid={`director-level-${lvl}`}
                        onClick={() => onUpdateDirectorMode({ workflowLevel: lvl })}
                        className={`h-6 px-2.5 rounded text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                          directorMode.workflowLevel === lvl
                            ? 'bg-[#F59E22] text-[#090D16]'
                            : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                        }`}
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#93A3BD]">Completion:</span>
                  <span className="font-mono font-bold text-[#23E2B8]">
                    {completedCount}/{visibleSteps.length} steps
                  </span>
                </div>
              </div>

              {/* Workflow Steps */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {visibleSteps.map((step) => {
                  const done = step.isCompleted(project);
                  return (
                    <div
                      key={step.id}
                      data-testid={`director-step-${step.id}`}
                      className={`p-3 rounded-xl border flex items-start justify-between gap-3 transition-colors ${
                        done
                          ? 'bg-[#0F1F29] border-[#23E2B8]/40'
                          : 'bg-[#101829] border-[#23314C] hover:border-[#38BDF8]/50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 shrink-0">
                          {done ? (
                            <CheckCircle2 className="w-4 h-4 text-[#23E2B8]" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#64748B]" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-[#F59E22] font-bold">
                              {String(step.number).padStart(2, '0')}
                            </span>
                            <span className="text-xs font-semibold text-[#EEF2F7] truncate">
                              {step.title}
                            </span>
                            {step.level === 'pro' && (
                              <span className="px-1 py-0.2 rounded bg-[#F59E22]/15 text-[#F59E22] text-[9px] font-bold uppercase">
                                PRO
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#93A3BD] mt-0.5 leading-snug">
                            {step.description}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToWorkflowTarget(step.panelTarget);
                          onClose();
                        }}
                        className="shrink-0 h-7 px-2.5 rounded-lg bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] border border-[#23314C] text-[11px] font-semibold transition-colors"
                      >
                        Open
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Scenes Column */}
              <div className="lg:col-span-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#93A3BD]">
                    Scenes ({scenes.length})
                  </h3>
                  <button
                    type="button"
                    data-testid="add-scene-btn"
                    onClick={() => onCreateScene()}
                    className="h-7 px-2.5 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Scene</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {scenes.map((scene, idx) => {
                    const isSelected = scene.id === selectedScene?.id;
                    const countShots = shots.filter((sh) => sh.sceneId === scene.id).length;
                    return (
                      <div
                        key={scene.id}
                        data-testid={`scene-card-${scene.id}`}
                        className={`p-3 rounded-xl border space-y-2 transition-colors ${
                          isSelected
                            ? 'bg-[#152238] border-[#23E2B8]'
                            : 'bg-[#101829] border-[#23314C] hover:border-[#3B4E70]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onUpdateDirectorMode({ activeSceneId: scene.id })}
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: scene.color || '#23E2B8' }}
                            title="Select Scene"
                          />
                          <input
                            type="text"
                            aria-label={`Scene ${idx + 1} name`}
                            value={scene.name}
                            onFocus={() => onUpdateDirectorMode({ activeSceneId: scene.id })}
                            onChange={(e) => onRenameScene(scene.id, e.target.value)}
                            className="flex-1 min-w-0 h-7 px-2 rounded bg-[#090D16] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                          />
                          <button
                            type="button"
                            title="Play Full Scene"
                            onClick={() => {
                              onPreviewRange(scene.startTime, scene.startTime + scene.duration, scene.id);
                              onClose();
                            }}
                            className="h-7 px-2 rounded bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Play</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#93A3BD]">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[#23E2B8]">
                              {scene.startTime.toFixed(1)}s–{(scene.startTime + scene.duration).toFixed(1)}s
                            </span>
                            <span>· {countShots} {countShots === 1 ? 'shot' : 'shots'}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <label className="inline-flex items-center gap-1">
                              <span>Dur:</span>
                              <input
                                type="number"
                                min={1}
                                max={600}
                                step={0.5}
                                value={scene.duration}
                                onChange={(e) =>
                                  onUpdateSceneDuration(scene.id, Number(e.target.value) || 1)
                                }
                                className="w-12 h-6 px-1 rounded bg-[#090D16] border border-[#23314C] font-mono text-[11px] text-[#EEF2F7]"
                              />
                            </label>
                            <button
                              type="button"
                              disabled={idx === 0}
                              aria-label="Move scene up"
                              onClick={() => onReorderScene(scene.id, idx - 1)}
                              className="p-1 rounded hover:bg-[#182338] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === scenes.length - 1}
                              aria-label="Move scene down"
                              onClick={() => onReorderScene(scene.id, idx + 1)}
                              className="p-1 rounded hover:bg-[#182338] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Duplicate scene"
                              onClick={() => onDuplicateScene(scene.id)}
                              className="p-1 rounded hover:bg-[#182338]"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={scenes.length <= 1}
                              aria-label="Delete scene"
                              onClick={() => onDeleteScene(scene.id)}
                              className="p-1 rounded hover:bg-[#182338] hover:text-[#EF4444] disabled:opacity-30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Shots Inside Active Scene */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <Film className="w-4 h-4 text-[#F59E22] shrink-0" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#93A3BD] truncate">
                      Shots in {selectedScene?.name ?? 'Scene'} ({sceneShots.length})
                    </h3>
                  </div>
                  {selectedScene && (
                    <button
                      type="button"
                      data-testid="add-shot-btn"
                      onClick={() => onCreateShot(selectedScene.id)}
                      className="h-7 px-2.5 rounded-lg bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] border border-[#23E2B8]/40 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Shot</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {sceneShots.map((shot) => {
                    const globalIdx = shots.findIndex((s) => s.id === shot.id);
                    const hasCamOverride = Boolean(shot.cameraOverride && Object.keys(shot.cameraOverride).length > 0);
                    return (
                      <div
                        key={shot.id}
                        data-testid={`shot-card-${shot.id}`}
                        className="p-3 rounded-xl bg-[#101829] border border-[#23314C] space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            aria-label="Shot name"
                            value={shot.name}
                            onChange={(e) => onUpdateShot(shot.id, { name: e.target.value })}
                            className="flex-1 min-w-0 h-7 px-2 rounded bg-[#090D16] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                          />
                          <button
                            type="button"
                            onClick={() => onCaptureCameraToShot(shot.id)}
                            title="Save current Stage Camera framing onto this Shot"
                            className={`h-7 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 shrink-0 ${
                              hasCamOverride
                                ? 'bg-[#23E2B8]/15 border-[#23E2B8]/50 text-[#23E2B8]'
                                : 'bg-[#121A2B] border-[#23314C] text-[#CBD5E1] hover:border-[#23E2B8]'
                            }`}
                          >
                            <Camera className="w-3 h-3" />
                            <span>{hasCamOverride ? 'Update Cam' : 'Set Cam'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onPreviewRange(shot.startTime, shot.startTime + shot.duration, shot.sceneId, shot.id);
                              onClose();
                            }}
                            title="Preview Single Shot"
                            className="h-7 px-2.5 rounded bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Shot</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                          <label className="flex items-center gap-1.5 text-[#93A3BD]">
                            <span>Duration (s)</span>
                            <input
                              type="number"
                              min={0.3}
                              max={300}
                              step={0.25}
                              value={shot.duration}
                              onChange={(e) =>
                                onUpdateShot(shot.id, { duration: Number(e.target.value) || 0.5 })
                              }
                              className="w-16 h-6 px-1.5 rounded bg-[#090D16] border border-[#23314C] font-mono text-[#EEF2F7]"
                            />
                          </label>

                          <label className="flex items-center gap-1.5 text-[#93A3BD] sm:col-span-2">
                            <span className="shrink-0">Cam Move</span>
                            <select
                              value={shot.cameraMoveId ?? 'none'}
                              onChange={(e) =>
                                onUpdateShot(shot.id, { cameraMoveId: e.target.value as CameraMoveId })
                              }
                              className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[#090D16] border border-[#23314C] text-[11px] text-[#EEF2F7]"
                            >
                              {CAMERA_MOVES.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#93A3BD]">
                          <span className="font-mono">
                            Window: {shot.startTime.toFixed(2)}s → {(shot.startTime + shot.duration).toFixed(2)}s
                            {hasCamOverride
                              ? ` · Cam (${(shot.cameraOverride as Partial<CameraState>).x?.toFixed(1) ?? 0}, ${(shot.cameraOverride as Partial<CameraState>).y?.toFixed(1) ?? 0}, ${(shot.cameraOverride as Partial<CameraState>).z?.toFixed(1) ?? 10.6})`
                              : ' · Uses master camera'}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={globalIdx <= 0}
                              aria-label="Move shot earlier"
                              onClick={() => onReorderShot(shot.id, globalIdx - 1)}
                              className="p-1 rounded hover:bg-[#182338] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={globalIdx < 0 || globalIdx >= shots.length - 1}
                              aria-label="Move shot later"
                              onClick={() => onReorderShot(shot.id, globalIdx + 1)}
                              className="p-1 rounded hover:bg-[#182338] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              aria-label="Duplicate shot"
                              onClick={() => onDuplicateShot(shot.id)}
                              className="p-1 rounded hover:bg-[#182338]"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={shots.length <= 1}
                              aria-label="Delete shot"
                              onClick={() => onDeleteShot(shot.id)}
                              className="p-1 rounded hover:bg-[#182338] hover:text-[#EF4444] disabled:opacity-30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
