import React from 'react';
import studioWorkspaceImg from '../assets/designocreate-studio-workspace.png';
import { useScrollReveal } from '../hooks/useScrollReveal';

interface StudioWorkspacePreviewProps {
  onLaunchApp: () => void;
}

export const StudioWorkspacePreview: React.FC<StudioWorkspacePreviewProps> = ({
  onLaunchApp,
}) => {
  const reveal = useScrollReveal<HTMLElement>(0.08);

  return (
    <section
      id="preview"
      ref={reveal.ref}
      aria-label="Designocreate Studio Workspace"
      className={`space-y-6 dc-reveal ${reveal.isVisible ? 'dc-reveal-visible' : ''}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#1E2B44]">
        <div className="space-y-1.5">
          <h2 className="font-display font-semibold text-2xl sm:text-[28px] tracking-tight text-[#EEF2F7]">
            Studio Workspace
          </h2>
          <p className="text-sm text-[#93A3BD] max-w-2xl">
            Left tools and asset library, center 2.5D composition canvas, right transform and
            depth inspector, and bottom multi-layer animation timeline in one unified workspace.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onLaunchApp}
            className="dc-cta-primary h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <span>Open Live Editor</span>
          </button>
        </div>
      </div>

      {/* Static Studio Workspace Image with Premium Frame & Subtle Glow */}
      <div className="relative" data-testid="studio-workspace-preview">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-4 sm:-inset-6 rounded-3xl opacity-75 blur-2xl"
          style={{
            background:
              'radial-gradient(65% 55% at 50% 45%, rgba(35, 226, 184, 0.16) 0%, rgba(56, 189, 248, 0.09) 48%, transparent 80%)',
          }}
        />

        <div
          className={`relative rounded-2xl bg-gradient-to-b from-[#1A253B] via-[#0E1524] to-[#0A0F1B] p-1.5 sm:p-2.5 border border-[#263656] shadow-[0_28px_80px_-22px_rgba(0,0,0,0.9),0_0_0_1px_rgba(35,226,184,0.08)] transition-transform duration-700 ease-out ${
            reveal.isVisible ? 'scale-100' : 'scale-[0.985]'
          }`}
        >
          <div className="rounded-xl overflow-hidden border border-[#1E2B44] bg-[#090D16]">
            <img
              src={studioWorkspaceImg}
              alt="Designocreate Studio Workspace showing left tools and asset library, central 2.5D composition preview, right transform and depth properties panel, and bottom multi-layer animation timeline"
              width={1440}
              height={860}
              loading="eager"
              decoding="async"
              draggable={false}
              className="w-full h-auto block select-none pointer-events-none"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
