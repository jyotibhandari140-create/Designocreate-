import React, { useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Film,
  LayoutGrid,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CAMERA_MOVES } from '../engine/cameraMoves';
import { ensureProjectDirectorData } from '../engine/director';
import { getRepresentativeTimeForRange } from '../engine/thumbnails';
import type { CameraMoveId, DirectorShot, Project } from '../engine/types';
import { getCachedRangeThumbnail } from '../renderer/thumbnailGenerator';

interface StoryboardModalProps {
  project: Project;
  onClose: () => void;
  onCreateShot: (sceneId: string) => void;
  onUpdateShot: (shotId: string, patch: Partial<DirectorShot>) => void;
  onReorderShot: (shotId: string, targetIndex: number) => void;
  onDeleteShot: (shotId: string) => void;
  onCaptureThumbnailToShot: (shotId: string) => void;
  onJumpToShot: (shot: DirectorShot, play: boolean) => void;
}

export const StoryboardModal: React.FC<StoryboardModalProps> = ({
  project,
  onClose,
  onCreateShot,
  onUpdateShot,
  onReorderShot,
  onDeleteShot,
  onCaptureThumbnailToShot,
  onJumpToShot,
}) => {
  const { scenes, shots } = useMemo(() => ensureProjectDirectorData(project), [project]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Storyboard Planner"
      data-testid="storyboard-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0E1422] border border-[#23314C] shadow-2xl overflow-hidden text-[#EEF2F7]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] bg-[#0B101C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F59E22]/15 border border-[#F59E22]/40 flex items-center justify-center text-[#F59E22]">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-[#EEF2F7] truncate">
                Storyboard &amp; Shot Flow
              </h2>
              <p className="text-[11px] text-[#93A3BD] truncate">
                Linked directly to your Scenes, Shots, Timeline, and Camera framing.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {scenes[0] && (
              <button
                type="button"
                data-testid="storyboard-add-shot-btn"
                onClick={() => onCreateShot(scenes[scenes.length - 1].id)}
                className="h-8 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Shot</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Storyboard"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scene Groups & Storyboard Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-5 space-y-6">
          {scenes.map((scene) => {
            const sceneShots = shots.filter((sh) => sh.sceneId === scene.id);
            return (
              <section key={scene.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#1E2B44]">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: scene.color || '#23E2B8' }}
                    />
                    <h3 className="text-xs font-bold text-[#EEF2F7] uppercase tracking-wider">
                      {scene.name}
                    </h3>
                    <span className="font-mono text-[11px] text-[#93A3BD]">
                      ({scene.startTime.toFixed(1)}s – {(scene.startTime + scene.duration).toFixed(1)}s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCreateShot(scene.id)}
                    className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[10px] font-semibold text-[#23E2B8] inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Shot in {scene.name}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sceneShots.map((shot) => {
                    const globalIdx = shots.findIndex((s) => s.id === shot.id);
                    const repTime = getRepresentativeTimeForRange(project, shot.startTime, shot.duration);
                    const previewThumb =
                      shot.thumbnail ||
                      getCachedRangeThumbnail(
                        `storyboard:${shot.id}`,
                        project,
                        shot.startTime,
                        shot.duration,
                        repTime,
                      ) ||
                      project.thumbnail;
                    return (
                      <div
                        key={shot.id}
                        data-testid={`storyboard-card-${shot.id}`}
                        className="rounded-xl bg-[#101829] border border-[#23314C] overflow-hidden flex flex-col"
                      >
                        <div className="aspect-video bg-[#090D16] relative overflow-hidden border-b border-[#1E2B44] flex items-center justify-center">
                          {previewThumb ? (
                            <img
                              src={previewThumb}
                              alt={shot.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-1 text-[#64748B]">
                              <Film className="w-6 h-6" />
                              <span className="text-[10px]">No shot snapshot yet</span>
                            </div>
                          )}
                          <span className="absolute left-2 top-2 px-1.5 py-0.5 rounded bg-[#090D16]/85 border border-[#23314C] font-mono text-[10px] text-[#23E2B8]">
                            #{globalIdx + 1} · {shot.duration.toFixed(1)}s
                          </span>
                          <div className="absolute right-2 top-2 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onCaptureThumbnailToShot(shot.id)}
                              title="Capture current stage frame as shot preview & camera"
                              className="h-6 px-1.5 rounded bg-[#090D16]/85 hover:bg-[#182338] border border-[#23314C] text-[10px] text-[#EEF2F7] inline-flex items-center gap-1"
                            >
                              <Camera className="w-3 h-3 text-[#23E2B8]" />
                              <span>Snap</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToShot(shot, true);
                                onClose();
                              }}
                              title="Play this shot"
                              className="h-6 px-2 rounded bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] text-[10px] font-bold inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3 fill-current" />
                            </button>
                          </div>
                        </div>

                        <div className="p-3 space-y-2 flex-1 flex flex-col">
                          <input
                            type="text"
                            aria-label="Storyboard shot title"
                            value={shot.name}
                            onChange={(e) => onUpdateShot(shot.id, { name: e.target.value })}
                            className="h-7 px-2 rounded bg-[#090D16] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                          />
                          <textarea
                            rows={2}
                            placeholder="Shot action / script beat / notes..."
                            value={shot.scriptText ?? shot.notes ?? ''}
                            onChange={(e) =>
                              onUpdateShot(shot.id, { scriptText: e.target.value, notes: e.target.value })
                            }
                            className="w-full px-2 py-1.5 rounded bg-[#090D16] border border-[#23314C] text-[11px] text-[#CBD5E1] placeholder:text-[#64748B] resize-none focus:outline-none focus:border-[#23E2B8]"
                          />
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <select
                              aria-label="Shot camera move"
                              value={shot.cameraMoveId ?? 'none'}
                              onChange={(e) =>
                                onUpdateShot(shot.id, { cameraMoveId: e.target.value as CameraMoveId })
                              }
                              className="flex-1 min-w-0 h-6 px-1.5 rounded bg-[#090D16] border border-[#23314C] text-[10px] text-[#EEF2F7]"
                            >
                              {CAMERA_MOVES.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={globalIdx <= 0}
                              aria-label="Move shot left"
                              onClick={() => onReorderShot(shot.id, globalIdx - 1)}
                              className="p-1 rounded bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-30"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={globalIdx < 0 || globalIdx >= shots.length - 1}
                              aria-label="Move shot right"
                              onClick={() => onReorderShot(shot.id, globalIdx + 1)}
                              className="p-1 rounded bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-30"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={shots.length <= 1}
                              aria-label="Remove shot"
                              onClick={() => onDeleteShot(shot.id)}
                              className="p-1 rounded bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#EF4444] disabled:opacity-30"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
