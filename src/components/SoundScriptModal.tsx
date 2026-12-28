import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Mic,
  Music,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ensureProjectDirectorData } from '../engine/director';
import { ensureProjectTracks } from '../engine/tracks';
import type {
  AudioLayer,
  AudioTrackRole,
  Project,
  ProjectAudioSettings,
  ScriptEntry,
} from '../engine/types';

interface SoundScriptModalProps {
  project: Project;
  currentTime: number;
  onClose: () => void;
  onAddScriptLine: (entry: {
    speaker: string;
    text: string;
    startTime: number;
    endTime: number;
    shotId?: string;
    role?: AudioTrackRole;
  }) => void;
  onUpdateScriptLine: (id: string, patch: Partial<ScriptEntry>) => void;
  onDeleteScriptLine: (id: string) => void;
  onSyncScriptToCaptions: () => void;
  onImportAudioForRole: (file: File, role: AudioTrackRole) => void;
  onUpdateAudioSettings: (patch: Partial<ProjectAudioSettings>) => void;
  onUpdateLayerVolume: (layerId: string, volume: number, muted: boolean) => void;
  onToggleTrackFlag: (trackId: string, flag: 'muted' | 'solo' | 'locked') => void;
  onSeek: (time: number) => void;
}

export const SoundScriptModal: React.FC<SoundScriptModalProps> = ({
  project,
  currentTime,
  onClose,
  onAddScriptLine,
  onUpdateScriptLine,
  onDeleteScriptLine,
  onSyncScriptToCaptions,
  onImportAudioForRole,
  onUpdateAudioSettings,
  onUpdateLayerVolume,
  onToggleTrackFlag,
  onSeek,
}) => {
  const { scenes, shots, scriptLines } = useMemo(
    () => ensureProjectDirectorData(project),
    [project],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const { tracks } = useMemo(() => ensureProjectTracks(project), [project]);
  const audioTracks = tracks.filter((t) => t.kind !== 'object');
  const audioLayers = project.layers.filter((l): l is AudioLayer => l.type === 'audio');
  const audioSettings = project.audioSettings ?? {
    masterVolume: 100,
    masterMuted: false,
    duckingAmount: 60,
    duckingEnabled: true,
  };

  const [speaker, setSpeaker] = useState('Narrator');
  const [text, setText] = useState('');
  const [role, setRole] = useState<AudioTrackRole>('voice');
  const [shotId, setShotId] = useState<string>(shots[0]?.id ?? '');
  const [importRole, setImportRole] = useState<AudioTrackRole>('voice');
  const audioFileRef = useRef<HTMLInputElement>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const shot = shots.find((s) => s.id === shotId);
    const start = shot ? shot.startTime : currentTime;
    const end = shot ? shot.startTime + Math.min(shot.duration, 4) : Math.min(project.duration, start + 3);
    onAddScriptLine({
      speaker: speaker.trim() || 'Narrator',
      text: text.trim(),
      startTime: start,
      endTime: end,
      shotId: shot?.id,
      role,
    });
    setText('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sound and Script Studio"
      data-testid="sound-script-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0E1422] border border-[#23314C] shadow-2xl overflow-hidden text-[#EEF2F7]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] bg-[#0B101C] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#23E2B8]/15 border border-[#23E2B8]/40 flex items-center justify-center text-[#23E2B8]">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-sm text-[#EEF2F7] truncate">
                Sound &amp; Script Studio
              </h2>
              <p className="text-[11px] text-[#93A3BD] truncate">
                Author timed narration beats linked to shots &amp; captions, and mix Voice, Music, and SFX tracks.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sound and Script Studio"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Script Editor */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#93A3BD]">
                Script &amp; Timing ({scriptLines.length} lines)
              </h3>
              <button
                type="button"
                data-testid="sync-script-captions-btn"
                onClick={onSyncScriptToCaptions}
                className="h-7 px-2.5 rounded-lg bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] border border-[#23E2B8]/40 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Sync Voice Lines to Captions</span>
              </button>
            </div>

            <form
              onSubmit={handleAdd}
              className="p-3 rounded-xl bg-[#101829] border border-[#23314C] space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  aria-label="Speaker name"
                  placeholder="Speaker"
                  value={speaker}
                  onChange={(e) => setSpeaker(e.target.value)}
                  className="h-8 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
                />
                <select
                  aria-label="Linked shot"
                  value={shotId}
                  onChange={(e) => setShotId(e.target.value)}
                  className="h-8 px-2 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
                >
                  <option value="">Playhead ({currentTime.toFixed(1)}s)</option>
                  {shots.map((sh) => {
                    const sc = scenes.find((s) => s.id === sh.sceneId);
                    return (
                      <option key={sh.id} value={sh.id}>
                        {sc?.name ?? 'Scene'} · {sh.name} ({sh.startTime.toFixed(1)}s)
                      </option>
                    );
                  })}
                </select>
                <select
                  aria-label="Track cue type"
                  value={role}
                  onChange={(e) => setRole(e.target.value as AudioTrackRole)}
                  className="h-8 px-2 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7]"
                >
                  <option value="voice">Voice Line</option>
                  <option value="music">Music Cue</option>
                  <option value="sfx">SFX Cue</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="script-line-input"
                  aria-label="Script line text"
                  placeholder="Enter narration line or sound cue..."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                />
                <button
                  type="submit"
                  data-testid="add-script-line-btn"
                  className="h-9 px-3.5 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Beat</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {scriptLines.length === 0 ? (
                <div className="p-6 rounded-xl bg-[#0B101C] border border-[#23314C] text-center text-xs text-[#93A3BD]">
                  No script lines yet. Add your first narration beat or cue above.
                </div>
              ) : (
                scriptLines.map((line) => (
                  <div
                    key={line.id}
                    data-testid={`script-entry-${line.id}`}
                    className="p-3 rounded-xl bg-[#101829] border border-[#23314C] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#182338] text-[10px] font-bold uppercase text-[#23E2B8]">
                          {line.role}
                        </span>
                        <input
                          type="text"
                          value={line.speaker}
                          onChange={(e) => onUpdateScriptLine(line.id, { speaker: e.target.value })}
                          className="w-28 h-6 px-2 rounded bg-[#090D16] border border-[#23314C] text-[11px] font-semibold text-[#EEF2F7]"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={line.startTime}
                          onChange={(e) =>
                            onUpdateScriptLine(line.id, { startTime: Number(e.target.value) || 0 })
                          }
                          className="w-14 h-6 px-1 rounded bg-[#090D16] border border-[#23314C] font-mono text-[10px] text-[#EEF2F7]"
                        />
                        <span className="text-[#64748B]">→</span>
                        <input
                          type="number"
                          step={0.1}
                          min={line.startTime + 0.2}
                          value={line.endTime}
                          onChange={(e) =>
                            onUpdateScriptLine(line.id, { endTime: Number(e.target.value) || line.startTime + 1 })
                          }
                          className="w-14 h-6 px-1 rounded bg-[#090D16] border border-[#23314C] font-mono text-[10px] text-[#EEF2F7]"
                        />
                        <button
                          type="button"
                          onClick={() => onSeek(line.startTime)}
                          title="Jump playhead to line"
                          className="p-1 rounded bg-[#182338] text-[#23E2B8] hover:bg-[#23E2B8] hover:text-[#090D16]"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteScriptLine(line.id)}
                          aria-label="Delete script line"
                          className="p-1 rounded hover:bg-[#182338] text-[#93A3BD] hover:text-[#EF4444]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={line.text}
                      onChange={(e) => onUpdateScriptLine(line.id, { text: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] resize-none focus:outline-none focus:border-[#23E2B8]"
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right: Real Audio Track Mixer */}
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#93A3BD]">
              Voice, Music &amp; SFX Mixer
            </h3>

            {/* Master Controls */}
            <div className="p-3.5 rounded-xl bg-[#101829] border border-[#23314C] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#EEF2F7]">Master Output</span>
                <button
                  type="button"
                  onClick={() => onUpdateAudioSettings({ masterMuted: !audioSettings.masterMuted })}
                  className={`h-7 px-2 rounded border text-[11px] inline-flex items-center gap-1 ${
                    audioSettings.masterMuted
                      ? 'bg-[#EF4444]/15 border-[#EF4444] text-[#EF4444]'
                      : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                  }`}
                >
                  {audioSettings.masterMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{audioSettings.masterMuted ? 'Muted' : 'Active'}</span>
                </button>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-[#93A3BD]">
                  <span>Master Volume</span>
                  <span className="font-mono text-[#EEF2F7]">{audioSettings.masterVolume}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={audioSettings.masterVolume}
                  onChange={(e) => onUpdateAudioSettings({ masterVolume: Number(e.target.value) })}
                  className="w-full h-1.5 accent-[#23E2B8]"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-[#93A3BD]">
                  <span>Music Ducking Under Voice</span>
                  <span className="font-mono text-[#EEF2F7]">{audioSettings.duckingAmount}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={audioSettings.duckingAmount}
                  onChange={(e) => onUpdateAudioSettings({ duckingAmount: Number(e.target.value) })}
                  className="w-full h-1.5 accent-[#38BDF8]"
                />
              </label>
            </div>

            {/* Audio Tracks */}
            <input
              ref={audioFileRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportAudioForRole(file, importRole);
                e.target.value = '';
              }}
            />

            <div className="space-y-2.5">
              {audioTracks.map((trk) => {
                const trkLayers = audioLayers.filter((l) => l.trackId === trk.id);
                return (
                  <div
                    key={trk.id}
                    className="p-3 rounded-xl bg-[#101829] border border-[#23314C] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {trk.kind === 'voice' ? (
                          <Mic className="w-3.5 h-3.5 text-[#23E2B8]" />
                        ) : (
                          <Music className="w-3.5 h-3.5 text-[#38BDF8]" />
                        )}
                        <span className="text-xs font-semibold text-[#EEF2F7] truncate">
                          {trk.name}
                        </span>
                        <span className="text-[10px] text-[#64748B]">({trkLayers.length})</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleTrackFlag(trk.id, 'muted')}
                          className={`h-6 px-1.5 rounded text-[10px] font-bold border ${
                            trk.muted
                              ? 'bg-[#EF4444]/20 border-[#EF4444] text-[#EF4444]'
                              : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleTrackFlag(trk.id, 'solo')}
                          className={`h-6 px-1.5 rounded text-[10px] font-bold border ${
                            trk.solo
                              ? 'bg-[#F59E22]/20 border-[#F59E22] text-[#F59E22]'
                              : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD]'
                          }`}
                        >
                          S
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImportRole(trk.kind === 'object' ? 'voice' : trk.kind);
                            audioFileRef.current?.click();
                          }}
                          className="h-6 px-2 rounded bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] text-[10px] font-semibold inline-flex items-center gap-1"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Import</span>
                        </button>
                      </div>
                    </div>

                    {trkLayers.map((al) => (
                      <div key={al.id} className="flex items-center gap-2 pl-2 border-l border-[#23314C]">
                        <span className="text-[11px] text-[#CBD5E1] truncate flex-1">{al.name}</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={al.content.volume ?? 100}
                          onChange={(e) =>
                            onUpdateLayerVolume(al.id, Number(e.target.value), al.content.muted)
                          }
                          className="w-20 h-1 accent-[#23E2B8]"
                        />
                        <span className="font-mono text-[10px] text-[#93A3BD] w-8 text-right">
                          {al.content.volume ?? 100}%
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
