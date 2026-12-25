import React, { useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FolderOpen,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { JsonPresetManifest, Project } from '../engine/types';
import type { ProjectSummary } from '../storage/indexedDb';

interface ProjectsModalProps {
  currentProject: Project;
  savedProjects: ProjectSummary[];
  onClose: () => void;
  onNewProject: () => void;
  onLoadProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onExportJson: () => void;
  onImportProjectJson: (file: File) => Promise<void>;
  onImportPresetJson: (file: File) => Promise<JsonPresetManifest | null>;
}

export const ProjectsModal: React.FC<ProjectsModalProps> = ({
  currentProject,
  savedProjects,
  onClose,
  onNewProject,
  onLoadProject,
  onDeleteProject,
  onExportJson,
  onImportProjectJson,
  onImportPresetJson,
}) => {
  const projectFileRef = useRef<HTMLInputElement>(null);
  const presetFileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const handleImportProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      await onImportProjectJson(file);
      setMessage({ kind: 'ok', text: `Imported "${file.name}" successfully.` });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to import project file.',
      });
    }
  };

  const handleImportPreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const preset = await onImportPresetJson(file);
      if (preset) {
        setMessage({ kind: 'ok', text: `Registered JSON preset "${preset.name}".` });
      }
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Invalid JSON preset.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Projects and files"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#121A2B] border border-[#23314C] overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#23314C] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#23E2B8]" />
            <h2 className="font-display font-semibold text-base text-[#EEF2F7]">
              Projects & Files
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close projects manager"
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={onNewProject}
              className="h-10 px-2.5 rounded-lg bg-[#23E2B8] hover:bg-[#3BEAC3] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="h-10 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span>Save File</span>
            </button>
            <button
              type="button"
              onClick={() => projectFileRef.current?.click()}
              className="h-10 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[#F59E22]" />
              <span>Open File</span>
            </button>
            <button
              type="button"
              onClick={() => presetFileRef.current?.click()}
              aria-label="Import JSON preset"
              className="h-10 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
              <span>Preset</span>
            </button>
            <input
              ref={projectFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportProject}
              className="hidden"
            />
            <input
              ref={presetFileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportPreset}
              className="hidden"
            />
          </div>

          {message && (
            <div
              className={`rounded-lg px-3 py-2 text-xs border ${
                message.kind === 'ok'
                  ? 'bg-[#23E2B8]/10 border-[#23E2B8]/40 text-[#9CF7E3]'
                  : 'bg-[#EF4444]/10 border-[#EF4444]/40 text-[#FCA5A5]'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* IndexedDB Saved Projects List */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#93A3BD]">
              Saved in This Browser ({savedProjects.length})
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
              {savedProjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#23314C] p-6 text-center text-xs text-[#93A3BD]">
                  No saved projects yet. Changes autosave locally in IndexedDB.
                </div>
              ) : (
                savedProjects.map((p) => {
                  const isCurrent = p.id === currentProject.id;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 ${
                        isCurrent
                          ? 'bg-[#182338] border-[#23E2B8]/60'
                          : 'bg-[#0E1422] border-[#23314C]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onLoadProject(p.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="text-xs font-medium text-[#EEF2F7] truncate flex items-center gap-1.5">
                          <span>{p.name}</span>
                          {isCurrent && (
                            <span className="text-[10px] text-[#23E2B8] font-normal">
                              · Active
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#93A3BD] font-mono tabular-nums mt-0.5">
                          {p.aspectRatio} · {p.duration}s · {p.layerCount} layers
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(p.id)}
                        aria-label={`Delete project ${p.name}`}
                        className="p-1.5 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#090D16]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#93A3BD] flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-[#23E2B8] shrink-0" />
            <span>
              Projects are saved offline in IndexedDB. JSON preset imports only allow declarative motion data.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
};
