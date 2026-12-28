import React, { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Laptop,
  Monitor,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { getInstalledAppVersion, GITHUB_REPO_URL } from '../services/updateManager';
import { BrandMark } from './BrandMark';

export const UnsupportedMobileScreen: React.FC = () => {
  const installedVersion = getInstalledAppVersion();
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    try {
      const url = typeof window !== 'undefined' ? window.location.href.split('?')[0] : '';
      if (url && navigator.clipboard) {
        navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // fallback
    }
  };

  return (
    <div
      data-testid="unsupported-mobile-screen"
      className="min-h-dvh w-full bg-[#090D16] text-[#EEF2F7] flex flex-col justify-between p-6 sm:p-10 select-none overflow-y-auto"
    >
      {/* Ambient background styling */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-30"
        style={{
          background:
            'radial-gradient(60% 50% at 50% 20%, rgba(35, 226, 184, 0.12) 0%, rgba(9, 13, 22, 0) 70%)',
        }}
      />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between border-b border-[#1E2B44]/70 pb-5">
        <div className="flex items-center gap-3">
          <BrandMark size={32} />
          <div>
            <span className="font-display font-semibold text-lg text-[#EEF2F7] tracking-tight">
              Designocreate
            </span>
            <span className="ml-2 font-mono text-xs text-[#64748B]">v{installedVersion}</span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#162136] border border-[#23314C] text-[11px] font-mono text-[#23E2B8]">
          <Monitor className="w-3.5 h-3.5" />
          <span>Desktop Only</span>
        </div>
      </header>

      {/* Main Content Card */}
      <main className="relative z-10 my-auto py-8 max-w-xl mx-auto w-full">
        <div className="rounded-2xl bg-[#0E1422] border border-[#23314C] p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.6)] space-y-6">
          {/* Status Badge */}
          <div className="w-12 h-12 rounded-xl bg-[#23E2B8]/10 border border-[#23E2B8]/30 flex items-center justify-center text-[#23E2B8]">
            <Laptop className="w-6 h-6" />
          </div>

          {/* Heading */}
          <div className="space-y-3">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#EEF2F7] leading-snug tracking-tight">
              Designocreate is currently available on Desktop and Laptop devices only.
            </h1>
            <p className="text-sm text-[#93A3BD] leading-relaxed">
              Designocreate is a professional 2.5D motion graphics studio featuring multi-track
              timeline animation, Bezier curve sculpting, 3D camera staging, and hardware WebCodecs
              video export. To provide precision control and maximum performance, the editor is
              engineered specifically for desktop and laptop environments.
            </p>
          </div>

          {/* Platform Status Breakdown */}
          <div className="rounded-xl bg-[#090D16] border border-[#1E2B44] p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between text-[#CBD5E1]">
              <span className="text-[#93A3BD]">Supported Devices:</span>
              <span className="font-medium text-[#23E2B8] flex items-center gap-1">
                <Laptop className="w-3.5 h-3.5" />
                Windows, macOS, Linux
              </span>
            </div>
            <div className="flex items-center justify-between text-[#CBD5E1] pt-2 border-t border-[#1E2B44]">
              <span className="text-[#93A3BD]">Mobile Phone Access:</span>
              <span className="text-[#F59E22] flex items-center gap-1 font-medium">
                <ShieldAlert className="w-3.5 h-3.5" />
                Disabled on Android &amp; iPhone
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="w-full h-11 px-4 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_4px_16px_rgba(35,226,184,0.35)]"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Studio Link Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Studio Link for Desktop</span>
                </>
              )}
            </button>

            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full h-11 px-4 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#384E78] text-xs sm:text-sm font-medium text-[#CBD5E1] hover:text-[#EEF2F7] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span>View GitHub Releases &amp; Info</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <p className="text-[11px] text-[#64748B] text-center leading-normal">
            Open this URL on your PC, Mac, or Linux laptop to create and export 2.5D motion graphics.
          </p>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#1E2B44]/70 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Designocreate · Engineered for Local Desktop Speed</span>
        </div>
        <div>Free &amp; Open Source Motion Studio</div>
      </footer>
    </div>
  );
};
