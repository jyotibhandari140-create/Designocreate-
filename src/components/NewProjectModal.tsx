import React, { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  getResolutionDimensions,
  RESOLUTION_OPTIONS,
  type AspectRatio,
  type ResolutionPreset,
} from '../engine/types';

interface NewProjectModalProps {
  defaultName?: string;
  onClose: () => void;
  onCreate: (options: {
    name: string;
    aspectRatio: AspectRatio;
    resolution: ResolutionPreset;
  }) => void;
}

const RATIO_CARDS: {
  id: AspectRatio;
  title: string;
  subtitle: string;
  boxClass: string;
}[] = [
  {
    id: '16:9',
    title: '16:9 Landscape',
    subtitle: 'YouTube, presentations, cinema',
    boxClass: 'w-14 h-8',
  },
  {
    id: '9:16',
    title: '9:16 Portrait',
    subtitle: 'Reels, Shorts, vertical stories',
    boxClass: 'w-7 h-12',
  },
  {
    id: '1:1',
    title: '1:1 Square',
    subtitle: 'Social feeds, cards, badges',
    boxClass: 'w-10 h-10',
  },
];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  defaultName = 'Untitled Project',
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState(defaultName);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [resolution, setResolution] = useState<ResolutionPreset>('1080p');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const dims = getResolutionDimensions(aspectRatio, resolution);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = name.trim() || 'Untitled Project';
    onCreate({ name: safeName, aspectRatio, resolution });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create new project"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-[#11192A] border border-[#23314C] shadow-2xl shadow-black/70 overflow-hidden dc-modal-in"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#23314C] flex items-center justify-between bg-[#0E1422]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#23E2B8] to-[#2563EB] flex items-center justify-center text-[#090D16]">
              <Plus className="w-4 h-4 stroke-[2.6]" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base text-[#EEF2F7] leading-tight">
                New Project
              </h2>
              <p className="text-[11px] text-[#93A3BD]">
                Set up your canvas size and aspect ratio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new project dialog"
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Project Name */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#CBD5E1]">Project Name</span>
            <input
              type="text"
              autoFocus
              aria-label="New project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Launch Teaser"
              className="w-full h-10 px-3.5 rounded-xl bg-[#090D16] border border-[#23314C] text-sm text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8] transition-colors"
            />
          </label>

          {/* Aspect Ratio */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#CBD5E1] block">Aspect Ratio</span>
            <div className="grid grid-cols-3 gap-2.5">
              {RATIO_CARDS.map((card) => {
                const selected = aspectRatio === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAspectRatio(card.id)}
                    className={`relative rounded-xl border p-3 flex flex-col items-center justify-between gap-2.5 text-center transition-all duration-150 ${
                      selected
                        ? 'bg-[#18243D] border-[#23E2B8] shadow-[0_0_0_1px_rgba(35,226,184,0.3)]'
                        : 'bg-[#0C1220] border-[#23314C] hover:border-[#3A4F78] hover:bg-[#131D33]'
                    }`}
                  >
                    {selected && (
                      <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#23E2B8] text-[#090D16] flex items-center justify-center">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                    <div className="h-12 flex items-center justify-center">
                      <div
                        className={`${card.boxClass} rounded border-2 transition-colors ${
                          selected
                            ? 'border-[#23E2B8] bg-[#23E2B8]/15'
                            : 'border-[#4B6085] bg-[#182338]'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[#EEF2F7] leading-tight">
                        {card.title}
                      </div>
                      <div className="text-[10px] text-[#93A3BD] mt-0.5 leading-snug hidden sm:block">
                        {card.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resolution */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#CBD5E1]">Resolution</span>
              <span className="font-mono text-[11px] tabular-nums text-[#38BDF8]">
                {dims.width} × {dims.height} px
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {RESOLUTION_OPTIONS.map((opt) => {
                const selected = resolution === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setResolution(opt.id)}
                    className={`h-9 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[#1D2F52] border-[#38BDF8] text-[#EEF2F7]'
                        : 'bg-[#090D16] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7] hover:border-[#3A4F78]'
                    }`}
                  >
                    {opt.id}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#23314C] bg-[#0E1422] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-xs font-medium text-[#CBD5E1] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-10 px-5 rounded-xl text-xs font-semibold text-[#090D16] bg-gradient-to-r from-[#23E2B8] to-[#38BDF8] hover:brightness-110 active:scale-[0.98] transition-all inline-flex items-center gap-1.5 shadow-lg shadow-[#23E2B8]/20"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Create Project</span>
          </button>
        </div>
      </form>
    </div>
  );
};
