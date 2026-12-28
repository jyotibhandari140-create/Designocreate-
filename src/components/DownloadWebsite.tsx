import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Globe,
  Laptop,
  Layers,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useScrollReveal } from '../hooks/useScrollReveal';
import {
  checkLatestGitHubRelease,
  detectClientPlatform,
  formatBytes,
  getInstalledAppVersion,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  GITHUB_REPO_URL,
  type InstallerPlatform,
  type ReleaseCheckResult,
} from '../services/updateManager';
import { BrandMark } from './BrandMark';
import { StudioWorkspacePreview } from './StudioWorkspacePreview';

interface DownloadWebsiteProps {
  onLaunchApp: () => void;
}

interface PlatformCardMeta {
  id: InstallerPlatform;
  name: string;
  extension: string;
  architecture: string;
  requirement: string;
  icon: React.FC<{ className?: string }>;
}

const PLATFORM_CARDS: PlatformCardMeta[] = [
  {
    id: 'windows',
    name: 'Windows',
    extension: '.exe',
    architecture: 'x64 Installer',
    requirement: 'Windows 10 or Windows 11',
    icon: Laptop,
  },
  {
    id: 'macos',
    name: 'macOS',
    extension: '.dmg',
    architecture: 'Apple Silicon & Intel',
    requirement: 'macOS 12 Monterey or newer',
    icon: Laptop,
  },
  {
    id: 'linux',
    name: 'Linux',
    extension: '.AppImage',
    architecture: 'x86_64 AppImage',
    requirement: 'Ubuntu 22.04+, Fedora, Arch',
    icon: Laptop,
  },
];

const CAPABILITY_ITEMS = [
  {
    number: '01.',
    title: '2.5D Depth Layer Stack',
    description:
      'Compose text, vector paths, shapes, images, video clips, and audio tracks in 3D space with independent Z depth, rotation, opacity, and perspective camera framing.',
    icon: Layers,
    iconColor: 'text-[#23E2B8]',
    iconBg: 'bg-[#23E2B8]/10 border-[#23E2B8]/25',
  },
  {
    number: '02.',
    title: 'Client-Side Video Export',
    description:
      'Render frames at 360p through 4K up to 120 FPS with optional 180° motion blur and AAC or Opus audio sync using hardware WebCodecs acceleration.',
    icon: Film,
    iconColor: 'text-[#F59E22]',
    iconBg: 'bg-[#F59E22]/10 border-[#F59E22]/25',
  },
  {
    number: '03.',
    title: 'Bezier Graph Editor',
    description:
      'Inspect and sculpt cubic-Bezier curves for position, scale, rotation, opacity, and camera motion with frame-accurate timeline scrubbing.',
    icon: Sparkles,
    iconColor: 'text-[#38BDF8]',
    iconBg: 'bg-[#38BDF8]/10 border-[#38BDF8]/25',
  },
  {
    number: '04.',
    title: 'Offline-First Storage',
    description:
      'Projects autosave locally in IndexedDB and export as portable JSON files, keeping your assets private on your machine even without internet access.',
    icon: Globe,
    iconColor: 'text-[#23E2B8]',
    iconBg: 'bg-[#23E2B8]/10 border-[#23E2B8]/25',
  },
];

export const DownloadWebsite: React.FC<DownloadWebsiteProps> = ({ onLaunchApp }) => {
  const detectedPlatform = detectClientPlatform();
  const installedVersion = getInstalledAppVersion();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [release, setRelease] = useState<ReleaseCheckResult | null>(null);
  const [loading, setLoading] = useState(true);

  const downloadsReveal = useScrollReveal<HTMLElement>(0.08);
  const capabilitiesReveal = useScrollReveal<HTMLElement>(0.08);

  const loadRelease = async () => {
    setLoading(true);
    const result = await checkLatestGitHubRelease(installedVersion);
    setRelease(result);
    setLoading(false);
  };

  useEffect(() => {
    let active = true;
    checkLatestGitHubRelease(installedVersion).then((result) => {
      if (!active) return;
      setRelease(result);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const recommendedAsset =
    detectedPlatform !== 'web' && release ? release.assets[detectedPlatform] : null;

  return (
    <div className="min-h-dvh w-full bg-[#090D16] text-[#EEF2F7] overflow-x-clip">
      {/* Three-Zone Sticky Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#1E2B44]/85 bg-[#090D16]/88 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 md:px-10 h-14 sm:h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onLaunchApp}
            className="group flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#23E2B8] rounded-lg"
          >
            <BrandMark
              size={28}
              className="transition-transform duration-200 group-hover:scale-105"
            />
            <span className="font-display font-semibold text-base tracking-tight text-[#EEF2F7]">
              Designocreate
            </span>
          </button>

          <nav
            aria-label="Primary website navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#93A3BD]"
          >
            <a
              href="#preview"
              className="relative py-1 hover:text-[#EEF2F7] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-[#23E2B8] after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-200"
            >
              Studio
            </a>
            <a
              href="#downloads"
              className="relative py-1 hover:text-[#EEF2F7] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-[#23E2B8] after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-200"
            >
              Downloads
            </a>
            <a
              href="#capabilities"
              className="relative py-1 hover:text-[#EEF2F7] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-[#23E2B8] after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-200"
            >
              Capabilities
            </a>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="relative py-1 hover:text-[#EEF2F7] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-[#23E2B8] after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-200"
            >
              Releases
            </a>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="relative py-1 hover:text-[#EEF2F7] transition-colors whitespace-nowrap shrink-0 after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-px after:bg-[#23E2B8] after:scale-x-0 hover:after:scale-x-100 after:origin-left after:transition-transform after:duration-200"
            >
              GitHub
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onLaunchApp}
              className="dc-cta-primary h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-[0_6px_20px_-6px_rgba(35,226,184,0.5)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Launch Editor</span>
            </button>
          </div>
        </div>
      </header>

      {/* Atmospheric Animated Hero Section */}
      <section className="relative overflow-hidden border-b border-[#1E2B44]/80">
        {/* Ambient Compositor-Only Gradient + Glow Layer */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="dc-hero-aurora absolute -inset-x-20 -top-28 bottom-0 opacity-90"
            style={{
              background:
                'radial-gradient(62% 58% at 50% 16%, rgba(35, 226, 184, 0.14) 0%, rgba(19, 120, 124, 0.08) 38%, rgba(9, 13, 22, 0) 75%)',
            }}
          />
          <div
            className="dc-hero-orb absolute -top-24 left-1/4 w-[420px] h-[420px] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(56, 189, 248, 0.12) 0%, rgba(35, 226, 184, 0.04) 55%, transparent 75%)',
            }}
          />
          <div
            className="dc-hero-orb absolute top-12 right-[12%] w-[360px] h-[360px] rounded-full blur-3xl"
            style={{
              animationDelay: '-7s',
              background:
                'radial-gradient(circle, rgba(245, 158, 34, 0.09) 0%, rgba(19, 120, 124, 0.05) 55%, transparent 75%)',
            }}
          />
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(35, 49, 76, 0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(35, 49, 76, 0.45) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'radial-gradient(ellipse 72% 72% at 50% 24%, black 20%, transparent 80%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 72% 72% at 50% 24%, black 20%, transparent 80%)',
            }}
          />
        </div>

        <div className="relative max-w-6xl mx-auto px-5 md:px-10 pt-12 pb-14 md:pt-16 md:pb-16 text-center flex flex-col items-center">
          <div className="dc-fade-up text-xs font-mono text-[#93A3BD] flex flex-wrap items-center justify-center gap-2">
            <span>Version {installedVersion}</span>
            <span aria-hidden="true">·</span>
            <span>{GITHUB_REPO}</span>
          </div>

          <h1
            className="dc-fade-up mt-4 font-display font-bold tracking-tight text-[#EEF2F7] leading-[1.06] max-w-4xl"
            style={{
              fontSize: 'clamp(2.25rem, 4.5vw, 3.75rem)',
              textWrap: 'balance',
              animationDelay: '70ms',
            }}
          >
            2.5D motion graphics, engineered for local speed.
          </h1>

          <p
            className="dc-fade-up mt-5 text-base sm:text-lg text-[#93A3BD] leading-relaxed max-w-2xl"
            style={{ animationDelay: '130ms' }}
          >
            Animate text, vector paths, shapes, video, and audio across a depth-aware Z camera
            stage. Export MP4 and WebM directly on your device with WebCodecs — no server uploads
            or subscriptions.
          </p>

          <div
            className="dc-fade-up mt-7 flex flex-wrap items-center justify-center gap-3"
            style={{ animationDelay: '190ms' }}
          >
            <button
              type="button"
              onClick={onLaunchApp}
              className="dc-cta-primary h-11 px-6 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-[0_12px_32px_-8px_rgba(35,226,184,0.5)]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Launch Web Studio</span>
            </button>

            {recommendedAsset?.available && recommendedAsset.downloadUrl ? (
              <a
                href={recommendedAsset.downloadUrl}
                download
                className="group h-11 px-5 rounded-xl bg-[#121A2B]/90 hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 text-sm font-medium text-[#EEF2F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5"
              >
                <Download className="w-4 h-4 text-[#23E2B8] transition-transform duration-200 group-hover:translate-y-0.5" />
                <span>
                  Download {recommendedAsset.fileName?.split('.').pop()?.toUpperCase()}
                </span>
              </a>
            ) : (
              <a
                href="#downloads"
                className="group h-11 px-5 rounded-xl bg-[#121A2B]/90 hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 text-sm font-medium text-[#EEF2F7] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5"
              >
                <Download className="w-4 h-4 text-[#23E2B8] transition-transform duration-200 group-hover:translate-y-0.5" />
                <span>Desktop Installers &amp; Releases</span>
              </a>
            )}

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="h-11 px-5 rounded-xl bg-[#0E1422] hover:bg-[#182338] border border-[#23E2B8]/40 hover:border-[#23E2B8] text-sm font-medium text-[#23E2B8] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-all duration-200 hover:-translate-y-0.5"
              >
                <Globe className="w-4 h-4" />
                <span>Install PWA</span>
              </button>
            )}
          </div>

          <div
            className="dc-fade-up mt-8 pt-6 border-t border-[#1E2B44]/70 w-full max-w-3xl grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-mono text-[#93A3BD]"
            style={{ animationDelay: '250ms' }}
          >
            <span>WebCodecs MP4 &amp; WebM</span>
            <span aria-hidden="true" className="hidden sm:inline text-[#334669]">
              ·
            </span>
            <span>360p to 4K · 120 FPS</span>
            <span aria-hidden="true" className="hidden sm:inline text-[#334669]">
              ·
            </span>
            <span>Z-Depth Camera Stage</span>
            <span aria-hidden="true" className="hidden sm:inline text-[#334669]">
              ·
            </span>
            <span>Offline IndexedDB</span>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-5 md:px-10 py-14 md:py-20 space-y-24">
        {/* Large Real Designocreate Studio Workspace Preview */}
        <StudioWorkspacePreview onLaunchApp={onLaunchApp} />

        {/* Soft Gradient Section Transition Divider */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-[#23314C] to-transparent"
        />

        {/* Genuine GitHub Releases Download Section */}
        <section
          id="downloads"
          ref={downloadsReveal.ref}
          className={`space-y-6 dc-reveal ${downloadsReveal.isVisible ? 'dc-reveal-visible' : ''}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-[#1E2B44]">
            <div className="space-y-1.5">
              <h2 className="font-display font-semibold text-2xl sm:text-[28px] tracking-tight text-[#EEF2F7]">
                Official Downloads
              </h2>
              <p className="text-sm text-[#93A3BD]">
                Live asset check against GitHub Releases for{' '}
                <span className="font-mono text-[#CBD5E1]">{GITHUB_REPO}</span>. Only verified
                binaries present in the latest release show download buttons.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadRelease}
                disabled={loading}
                className="h-9 px-3.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#344A72] text-xs font-medium text-[#CBD5E1] hover:text-[#EEF2F7] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh Releases</span>
              </button>
              <a
                href={release?.releaseUrl || GITHUB_RELEASES_URL}
                target="_blank"
                rel="noreferrer"
                className="group h-9 px-3.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#344A72] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-200"
              >
                <span>GitHub Releases</span>
                <ExternalLink className="w-3.5 h-3.5 text-[#93A3BD] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            </div>
          </div>

          {/* Release Status Notice */}
          <div className="rounded-xl bg-[#0E1422] border border-[#23314C] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 text-[#93A3BD] animate-spin shrink-0" />
                  <span>Checking GitHub Releases for published installers...</span>
                </>
              ) : release?.status === 'no_release' ? (
                <span>
                  No published GitHub Release tag is live yet. Native installers will appear here
                  automatically once a release tag is built.
                </span>
              ) : release?.status === 'error' ? (
                <span className="text-[#FDE68A]">
                  Could not query GitHub Releases ({release.errorMessage}). You can check the
                  Releases page directly or run the Web Studio below.
                </span>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0" />
                  <span>
                    Latest Release:{' '}
                    <span className="font-mono text-[#EEF2F7]">
                      {release?.tagName ?? `v${installedVersion}`}
                    </span>
                  </span>
                </>
              )}
            </div>

            {release?.checksumUrl && (
              <a
                href={release.checksumUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[#23E2B8] hover:underline font-mono whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>SHA256SUMS.txt</span>
              </a>
            )}
          </div>

          {/* Platform Cards (Desktop only: Windows, macOS, Linux) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLATFORM_CARDS.map((card, index) => {
              const Icon = card.icon;
              const asset = release?.assets[card.id];
              const arm64Asset = card.id === 'macos' ? release?.assets.macosArm64 : undefined;
              const x64Asset = card.id === 'macos' ? release?.assets.macosX64 : undefined;
              const hasBothMacArchs = Boolean(
                arm64Asset?.available && arm64Asset.downloadUrl &&
                x64Asset?.available && x64Asset.downloadUrl
              );
              const isAvailable = Boolean(asset?.available && asset.downloadUrl) || hasBothMacArchs;
              const isCurrentDevice = detectedPlatform === card.id;

              return (
                <article
                  key={card.id}
                  style={{ transitionDelay: `${index * 60}ms` }}
                  className={`dc-card-interactive dc-reveal ${
                    downloadsReveal.isVisible ? 'dc-reveal-visible' : ''
                  } rounded-2xl bg-[#121A2B] border p-5 flex flex-col justify-between gap-5 ${
                    isCurrentDevice
                      ? 'border-[#23E2B8]/55 shadow-[0_14px_34px_-16px_rgba(35,226,184,0.38)] hover:border-[#23E2B8]'
                      : 'border-[#23314C] hover:border-[#374D76] hover:bg-[#151F33] hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.8)]'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-[#0E1422] border border-[#23314C] inline-flex items-center justify-center">
                          <Icon className="w-3.5 h-3.5 text-[#23E2B8] shrink-0" />
                        </span>
                        <h3 className="font-display font-semibold text-base text-[#EEF2F7]">
                          {card.name}
                        </h3>
                      </div>
                      <span className="font-mono text-xs text-[#93A3BD]">{card.extension}</span>
                    </div>

                    <div className="text-xs text-[#93A3BD] space-y-0.5">
                      <p>{card.architecture}</p>
                      <p>{card.requirement}</p>
                      {isCurrentDevice && (
                        <p className="text-[#23E2B8] pt-1 font-medium">Detected for this device</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#1E2B44]">
                    {loading ? (
                      <div className="h-9 rounded-lg bg-[#0E1422] border border-[#23314C] flex items-center justify-center text-xs text-[#93A3BD]">
                        Checking...
                      </div>
                    ) : hasBothMacArchs && arm64Asset?.downloadUrl && x64Asset?.downloadUrl ? (
                      <div className="space-y-2">
                        <a
                          href={arm64Asset.downloadUrl}
                          download
                          className="dc-cta-primary group w-full h-8 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-[0_4px_12px_-4px_rgba(35,226,184,0.45)]"
                        >
                          <Download className="w-3 h-3 transition-transform duration-200 group-hover:translate-y-0.5" />
                          <span>Apple Silicon (ARM64)</span>
                        </a>
                        <a
                          href={x64Asset.downloadUrl}
                          download
                          className="group w-full h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#202E48] border border-[#23314C] text-[#EEF2F7] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                        >
                          <Download className="w-3 h-3 text-[#23E2B8] transition-transform duration-200 group-hover:translate-y-0.5" />
                          <span>Intel (x64)</span>
                        </a>
                        <div className="text-[10px] font-mono tabular-nums text-[#93A3BD] text-center truncate">
                          {arm64Asset.fileName} · {formatBytes(arm64Asset.sizeBytes)}
                        </div>
                      </div>
                    ) : isAvailable && asset?.downloadUrl ? (
                      <>
                        <a
                          href={asset.downloadUrl}
                          download
                          className="dc-cta-primary group w-full h-9 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-[0_6px_18px_-6px_rgba(35,226,184,0.45)]"
                        >
                          <Download className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5" />
                          <span>Download {card.extension}</span>
                        </a>
                        <div className="text-[11px] font-mono tabular-nums text-[#93A3BD] truncate text-center">
                          {asset.fileName}
                          {asset.sizeBytes ? ` · ${formatBytes(asset.sizeBytes)}` : ''}
                        </div>
                      </>
                    ) : (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled
                          className="w-full h-9 px-3 rounded-lg bg-[#0E1422] border border-[#23314C] text-xs font-medium text-[#93A3BD] cursor-not-allowed"
                        >
                          Coming Soon
                        </button>
                        <p className="text-[11px] text-[#64748B] text-center">
                          Use Web Studio or PWA offline now
                        </p>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Soft Gradient Section Transition Divider */}
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-[#23314C] to-transparent"
        />

        {/* Capabilities */}
        <section
          id="capabilities"
          ref={capabilitiesReveal.ref}
          className={`space-y-6 dc-reveal ${capabilitiesReveal.isVisible ? 'dc-reveal-visible' : ''}`}
        >
          <div className="pb-4 border-b border-[#1E2B44] flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-display font-semibold text-2xl sm:text-[28px] tracking-tight text-[#EEF2F7]">
                Core Capabilities
              </h2>
              <p className="text-sm text-[#93A3BD]">
                Hardware-accelerated 2.5D compositing, curve easing, and client-side rendering built
                into one compact studio.
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchApp}
              className="group text-xs font-medium text-[#23E2B8] hover:text-[#3CEBC4] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Try in Web Studio</span>
              <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {CAPABILITY_ITEMS.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.number}
                  style={{ transitionDelay: `${index * 70}ms` }}
                  className={`dc-card-interactive dc-reveal ${
                    capabilitiesReveal.isVisible ? 'dc-reveal-visible' : ''
                  } group rounded-2xl bg-[#0E1422] hover:bg-[#121A2B] border border-[#23314C] hover:border-[#374D76] p-6 space-y-3 hover:shadow-[0_18px_36px_-18px_rgba(0,0,0,0.75)]`}
                >
                  <div className="flex items-center gap-2.5 text-[#EEF2F7] font-display font-semibold text-base">
                    <span
                      className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${item.iconBg}`}
                    >
                      <Icon className={`w-4 h-4 ${item.iconColor}`} />
                    </span>
                    <span className="font-mono text-xs text-[#64748B]">{item.number}</span>
                    <span>{item.title}</span>
                  </div>
                  <p className="text-sm text-[#93A3BD] leading-relaxed">{item.description}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#1E2B44] bg-[#090D16] py-8">
        <div className="max-w-6xl mx-auto px-5 md:px-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#93A3BD]">
          <div className="flex items-center gap-2">
            <BrandMark size={20} />
            <span className="font-display font-medium text-[#EEF2F7]">Designocreate</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">v{installedVersion}</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onLaunchApp}
              className="hover:text-[#EEF2F7] transition-colors"
            >
              Web Studio
            </button>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#EEF2F7] transition-colors"
            >
              GitHub Repository
            </a>
            <a
              href={GITHUB_RELEASES_URL}
              target="_blank"
              rel="noreferrer"
              className="hover:text-[#EEF2F7] transition-colors"
            >
              Releases
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

