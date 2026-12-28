import React, { useEffect } from 'react';
import {
  BookOpen,
  Camera,
  Clapperboard,
  Film,
  Keyboard,
  Layers,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';

interface LearnModalProps {
  onClose: () => void;
  onOpenShortcuts: () => void;
  onOpenDirectorMode: () => void;
}

const GUIDE_SECTIONS = [
  {
    icon: Clapperboard,
    title: 'Director Workflow & Scenes / Shots',
    color: '#23E2B8',
    body: 'Use Scene & Director Mode in the top bar to divide compositions into Scenes and Shots. Each shot can override camera framing and preview individually or across a full scene.',
  },
  {
    icon: Layers,
    title: 'Multi-Track Timeline & Drag-and-Drop',
    color: '#38BDF8',
    body: 'Drag clips horizontally to time them (hold Alt to bypass snapping temporarily). Drag clips vertically across Object tracks to transfer tracks while preserving timing, keyframes, effects, and masks.',
  },
  {
    icon: Sparkles,
    title: '2.5D Depth Relief, Materials & Rigging',
    color: '#F59E22',
    body: 'Under Selected Object, tilt planes in 2.5D (X/Y Tilt), enable luminance Depth Map Relief on images/videos for sculptural surface displacement, adjust surface roughness/specular, and link child layers to a Parent Object.',
  },
  {
    icon: Camera,
    title: 'Camera Focal Length & Presets',
    color: '#23E2B8',
    body: 'Control Focal Length (mm) synced with FOV, use Pan / Tilt / Dolly / Orbit quick step buttons, animate keyframe diamonds, or apply any of the 20 cinematic Camera Moves.',
  },
  {
    icon: Sun,
    title: 'Lighting, World Depth & Stage Quality',
    color: '#F59E22',
    body: 'Configure Key, Rim, Spotlight, and Cast Shadows alongside World Depth Fog and Camera Parallax. Switch Preview Quality (Draft to Ultra) independently from export resolution.',
  },
  {
    icon: Film,
    title: 'Offline Projects & Real MP4/WebM Export',
    color: '#38BDF8',
    body: 'Projects save locally in IndexedDB with zero mandatory login. Export renders real WebGL frames plus mixed Voice/Music/SFX audio respecting track Mute and Solo states.',
  },
];

export const LearnModal: React.FC<LearnModalProps> = ({
  onClose,
  onOpenShortcuts,
  onOpenDirectorMode,
}) => {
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
      aria-label="Learn Designocreate"
      data-testid="learn-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col rounded-2xl bg-[#0E1422] border border-[#23314C] shadow-2xl overflow-hidden text-[#EEF2F7]">
        <div className="px-5 py-3.5 border-b border-[#23314C] bg-[#0B101C] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#23E2B8]" />
            <h2 className="font-display font-bold text-sm">Learn Designocreate Studio</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Learn Guide"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {GUIDE_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              return (
                <div
                  key={sec.title}
                  className="p-3.5 rounded-xl bg-[#101829] border border-[#23314C] space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" style={{ color: sec.color }} />
                    <h3 className="text-xs font-bold text-[#EEF2F7]">{sec.title}</h3>
                  </div>
                  <p className="text-[11px] text-[#93A3BD] leading-relaxed">{sec.body}</p>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 rounded-xl bg-[#0B101C] border border-[#23314C] flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#CBD5E1]">
              Ready to try the guided 15-step workflow or customize keyboard bindings?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenShortcuts();
                }}
                className="h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center gap-1.5"
              >
                <Keyboard className="w-3.5 h-3.5 text-[#23E2B8]" />
                <span>Keyboard Shortcuts</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDirectorMode();
                }}
                className="h-8 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Open Director Mode</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
