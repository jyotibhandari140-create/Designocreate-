import React, { useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Film,
  Globe,
  HelpCircle,
  Layers,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import {
  CURRENT_VERSION,
  GITHUB_RELEASES_URL,
  fetchLatestRelease,
  fetchReleaseHistory,
  type ReleaseInfo,
} from '../services/updateManager';

interface DownloadWebsiteProps {
  onLaunchApp: () => void;
}

type WebsitePage = 'home' | 'features' | 'download' | 'releases' | 'about' | 'faq';

export const DownloadWebsite: React.FC<DownloadWebsiteProps> = ({ onLaunchApp }) => {
  const [currentPage, setCurrentPage] = useState<WebsitePage>('home');
  const [latestRelease, setLatestRelease] = useState<ReleaseInfo | null>(null);
  const [releaseHistory, setReleaseHistory] = useState<ReleaseInfo[]>([]);
  const [loadingReleases, setLoadingReleases] = useState<boolean>(true);
  const [showIosModal, setShowIosModal] = useState(false);

  const loadReleases = React.useCallback(async () => {
    setLoadingReleases(true);
    try {
      const [latest, history] = await Promise.all([fetchLatestRelease(), fetchReleaseHistory()]);
      setLatestRelease(latest);
      setReleaseHistory(history);
    } finally {
      setLoadingReleases(false);
    }
  }, []);

  React.useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const handleNavigate = (page: WebsitePage) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-dvh w-full bg-[#080C15] text-[#EEF2F7] flex flex-col font-sans selection:bg-[#23E2B8] selection:text-[#090D16]">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#0E1422]/90 backdrop-blur-md border-b border-[#23314C] px-4 sm:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-2.5 text-left group"
          >
            <BrandMark size={32} />
            <div>
              <span className="font-display font-bold text-base tracking-tight text-[#EEF2F7] group-hover:text-[#23E2B8] transition-colors">
                Designocreate
              </span>
              <span className="block text-[10px] text-[#93A3BD] font-mono">v{CURRENT_VERSION} Official</span>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1 lg:gap-2">
            {(
              [
                ['home', 'Home'],
                ['features', 'Features'],
                ['download', 'Download'],
                ['releases', 'Release Notes'],
                ['about', 'About'],
                ['faq', 'FAQ'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleNavigate(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  currentPage === id
                    ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/40'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#121A2B]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onLaunchApp}
            className="h-10 px-4 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-[#23E2B8]/20 transition-all hover:scale-[1.02]"
          >
            <span>Launch Web App</span>
            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>
      </header>

      {/* Mobile Nav Bar */}
      <div className="md:hidden flex items-center overflow-x-auto gap-1 px-4 py-2 bg-[#0B101C]/95 backdrop-blur-md border-b border-[#23314C] shrink-0 no-scrollbar sticky top-16 z-30">
        {(
          [
            ['home', 'Home'],
            ['features', 'Features'],
            ['download', 'Download'],
            ['releases', 'Release Notes'],
            ['about', 'About'],
            ['faq', 'FAQ'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => handleNavigate(id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              currentPage === id
                ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/40'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content Area */}
      <main className="flex-1">
        {currentPage === 'home' && (
          <div className="space-y-20 pb-20">
            {/* Hero Section */}
            <section className="relative pt-16 pb-20 px-4 sm:px-8 max-w-5xl mx-auto text-center space-y-6">
              <div className="absolute inset-0 -z-10 pointer-events-none flex items-center justify-center">
                <div className="w-[600px] h-[350px] bg-gradient-to-r from-[#23E2B8]/15 to-[#38BDF8]/15 blur-[120px] rounded-full" />
              </div>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#121A2B] border border-[#23314C] text-[#23E2B8] text-xs font-medium animate-pulse">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Designocreate v{CURRENT_VERSION} Released — 4K 60 FPS Export &amp; Graph Editor</span>
              </div>

              <h1 className="font-display font-extrabold text-4xl sm:text-6xl lg:text-7xl tracking-tight text-[#EEF2F7] leading-[1.1]">
                Welcome to Designocreate
              </h1>

              <p className="text-lg sm:text-xl text-[#93A3BD] max-w-2xl mx-auto leading-relaxed">
                Create. Animate. Design. Bring Your Imagination to Life with professional offline-first 2.5D motion graphics.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => handleNavigate('download')}
                  className="h-12 px-7 rounded-xl bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] text-sm font-bold inline-flex items-center gap-2 shadow-xl shadow-[#F59E22]/20 transition-all hover:scale-[1.02]"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Download Now</span>
                </button>
                <button
                  type="button"
                  onClick={onLaunchApp}
                  className="h-12 px-7 rounded-xl bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-sm font-semibold text-[#EEF2F7] inline-flex items-center gap-2 transition-colors"
                >
                  <span>Open in Browser</span>
                  <Globe className="w-4 h-4 text-[#23E2B8]" />
                </button>
              </div>

              {/* Hero Preview Card */}
              <div className="mt-12 rounded-2xl bg-[#121A2B] border border-[#23314C] p-3 shadow-2xl overflow-hidden max-w-4xl mx-auto">
                <div className="bg-[#090D16] rounded-xl aspect-[16/9] flex flex-col items-center justify-center relative border border-[#23314C] p-6 text-center">
                  <Film className="w-16 h-16 text-[#23E2B8]/40 mb-3 animate-bounce" />
                  <div className="font-display font-semibold text-lg text-[#EEF2F7]">
                    Professional 2.5D Composition &amp; Timeline Preview
                  </div>
                  <p className="text-xs text-[#93A3BD] max-w-md mt-1">
                    Layer-based motion graphics with custom keyframes, bezier easing, graph editor curves, and Pen Tool paths.
                  </p>
                </div>
              </div>
            </section>

            {/* Feature Highlights Grid */}
            <section className="px-4 sm:px-8 max-w-6xl mx-auto space-y-12">
              <div className="text-center space-y-3">
                <h2 className="font-display font-bold text-3xl text-[#EEF2F7]">
                  Everything You Need for Pro Motion Design
                </h2>
                <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                  Engineered with WebCodecs and Three.js hardware acceleration for lightning-fast rendering.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  {
                    title: 'Graph Editor',
                    desc: 'Fine-tune animation curves with precise cubic bezier handles and keyframe interpolation controls.',
                    icon: Sparkles,
                  },
                  {
                    title: 'Advanced Pen Tool',
                    desc: 'Draw custom vector paths, smooth curves, and anchor point handles directly inside your composition.',
                    icon: Layers,
                  },
                  {
                    title: 'Director Mode & 2.5D',
                    desc: 'Position layers across 3D depth, animate camera rigs, and build immersive parallax scenes.',
                    icon: Film,
                  },
                  {
                    title: 'Unlock 4K 60 FPS Export',
                    desc: 'Export buttery-smooth 60 FPS video up to 4K UHD with hardware-accelerated MP4 and WebM encoding.',
                    icon: Download,
                  },
                  {
                    title: 'Offline-First & PWA',
                    desc: 'Works completely offline without cloud uploads. IndexedDB secure local storage keeps your work private.',
                    icon: ShieldCheck,
                  },
                  {
                    title: 'Professional Shortcuts',
                    desc: 'CapCut and Motion-inspired keyboard shortcuts system with global undo and redo history.',
                    icon: Terminal,
                  },
                ].map((f, i) => (
                  <div
                    key={i}
                    className="p-6 rounded-2xl bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8]/50 transition-colors space-y-3 group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#0E1422] border border-[#23314C] flex items-center justify-center text-[#23E2B8] group-hover:scale-110 transition-transform">
                      <f.icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display font-semibold text-lg text-[#EEF2F7]">{f.title}</h3>
                    <p className="text-xs text-[#93A3BD] leading-relaxed">{f.desc}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {currentPage === 'features' && (
          <div className="py-16 px-4 sm:px-8 max-w-5xl mx-auto space-y-12">
            <div className="text-center space-y-3">
              <h1 className="font-display font-extrabold text-4xl text-[#EEF2F7]">Features Overview</h1>
              <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                Explore the complete set of professional motion design capabilities built into Designocreate.
              </p>
            </div>

            <div className="space-y-6">
              {[
                {
                  title: '1. Professional Graph Editor',
                  desc: 'Take complete control over your motion timing. Switch seamlessly between the timeline view and graph editor to manipulate ease-in, ease-out, linear, hold, and custom bezier velocity curves for every property.',
                },
                {
                  title: '2. Vector Pen Tool & Paths',
                  desc: 'Draw custom vector shapes, lines, and animated paths with interactive anchor points and smooth Bézier curve handles.',
                },
                {
                  title: '3. Multi-Layer 2.5D Composition',
                  desc: 'Combine images, videos, audio waveforms, text, vector shapes, and nested compositions with true Z-depth positioning and camera rig animations.',
                },
                {
                  title: '4. Unlimited Duration & Extended Clips',
                  desc: 'Extend image clips for seconds, minutes, or hours. Trim source videos with frame-accurate precision and loop or freeze frames effortlessly.',
                },
                {
                  title: '5. Ultra HD 4K 60 FPS Export Engine',
                  desc: 'Render out pristine videos from 360p up to 4K UHD at 20 to 60 FPS using browser WebCodecs with zero data uploads.',
                },
              ].map((feat, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-[#121A2B] border border-[#23314C] space-y-2">
                  <h2 className="font-display font-bold text-xl text-[#23E2B8]">{feat.title}</h2>
                  <p className="text-sm text-[#93A3BD] leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}


        {currentPage === 'download' && (() => {
          const releaseDateLabel = latestRelease?.hasPublishedRelease && latestRelease.publishedAt
            ? new Date(latestRelease.publishedAt).toLocaleDateString()
            : 'Pending release';
          const releaseVersionLabel = latestRelease?.hasPublishedRelease
            ? latestRelease.tagName
            : `v${CURRENT_VERSION}`;

          const windowsAsset = latestRelease?.assets.windows;
          const macosAsset = latestRelease?.assets.macos;
          const linuxAsset = latestRelease?.assets.linux;
          const androidAsset = latestRelease?.assets.android;

          const cards: Array<{
            platform: string;
            desc: string;
            version: string;
            size: string;
            date: string;
            icon: React.ComponentType<{ className?: string }>;
            url?: string;
            fileName?: string;
            onClick?: () => void;
            available: boolean;
            buttonText?: string;
            statusNote?: string;
          }> = [
            {
              platform: 'Windows',
              desc: 'Windows 10 / 11 (64-bit) · .exe installer',
              version: windowsAsset ? releaseVersionLabel : 'Not published',
              size: windowsAsset ? windowsAsset.formattedSize : loadingReleases ? 'Checking...' : 'Unavailable',
              date: windowsAsset ? releaseDateLabel : loadingReleases ? 'Checking GitHub...' : 'Pending release',
              icon: Monitor,
              url: windowsAsset?.url,
              fileName: windowsAsset?.name,
              available: Boolean(windowsAsset),
              buttonText: windowsAsset ? 'Download (.exe)' : undefined,
              statusNote: windowsAsset?.name,
            },
            {
              platform: 'macOS',
              desc: 'macOS Apple Silicon & Intel · .dmg image',
              version: macosAsset ? releaseVersionLabel : 'Not published',
              size: macosAsset ? macosAsset.formattedSize : loadingReleases ? 'Checking...' : 'Unavailable',
              date: macosAsset ? releaseDateLabel : loadingReleases ? 'Checking GitHub...' : 'Pending release',
              icon: Terminal,
              url: macosAsset?.url,
              fileName: macosAsset?.name,
              available: Boolean(macosAsset),
              buttonText: macosAsset ? 'Download (.dmg)' : undefined,
              statusNote: macosAsset?.name,
            },
            {
              platform: 'Linux',
              desc: 'Linux 64-bit · .AppImage package',
              version: linuxAsset ? releaseVersionLabel : 'Not published',
              size: linuxAsset ? linuxAsset.formattedSize : loadingReleases ? 'Checking...' : 'Unavailable',
              date: linuxAsset ? releaseDateLabel : loadingReleases ? 'Checking GitHub...' : 'Pending release',
              icon: Globe,
              url: linuxAsset?.url,
              fileName: linuxAsset?.name,
              available: Boolean(linuxAsset),
              buttonText: linuxAsset ? 'Download (.AppImage)' : undefined,
              statusNote: linuxAsset?.name,
            },
            {
              platform: 'Android',
              desc: 'Android package · .apk installer',
              version: androidAsset ? releaseVersionLabel : 'Not published',
              size: androidAsset ? androidAsset.formattedSize : loadingReleases ? 'Checking...' : 'Unavailable',
              date: androidAsset ? releaseDateLabel : loadingReleases ? 'Checking GitHub...' : 'Pending release',
              icon: Smartphone,
              url: androidAsset?.url,
              fileName: androidAsset?.name,
              available: Boolean(androidAsset),
              buttonText: androidAsset ? 'Download (.apk)' : undefined,
              statusNote: androidAsset?.name,
            },
            {
              platform: 'iPhone / iPad',
              desc: 'Installable PWA via Safari',
              version: `v${CURRENT_VERSION}`,
              size: 'Instant',
              date: 'PWA Web App',
              icon: Smartphone,
              onClick: () => setShowIosModal(true),
              available: true,
              buttonText: 'View Instructions',
            },
            {
              platform: 'Web Browser',
              desc: 'Run instantly with zero install',
              version: `v${CURRENT_VERSION}`,
              size: 'No Download',
              date: 'Always Up to Date',
              icon: Globe,
              onClick: onLaunchApp,
              available: true,
              buttonText: 'Launch App',
            },
          ];

          const hasAnyNativeBinary = Boolean(windowsAsset || macosAsset || linuxAsset || androidAsset);

          return (
            <div className="py-16 px-4 sm:px-8 max-w-6xl mx-auto space-y-10">
              <div className="text-center space-y-3">
                <h1 className="font-display font-extrabold text-4xl text-[#EEF2F7]">Download Center</h1>
                <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                  Download buttons connect directly to verified GitHub Release assets. Platforms without a published build show Coming Soon.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void loadReleases()}
                    disabled={loadingReleases}
                    className="h-9 px-3.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-2 disabled:opacity-60 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#23E2B8] ${loadingReleases ? 'animate-spin' : ''}`} />
                    <span>{loadingReleases ? 'Checking GitHub Releases...' : 'Refresh Release Status'}</span>
                  </button>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="h-9 px-3.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>View GitHub Releases</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {!loadingReleases && !hasAnyNativeBinary && (
                <div className="max-w-3xl mx-auto rounded-xl bg-[#121A2B] border border-[#23314C] px-5 py-3.5 text-center text-xs text-[#CBD5E1]">
                  {latestRelease?.body ||
                    'Native desktop and Android installers have not been published to GitHub Releases yet. You can launch the Web Browser editor or install the PWA right now.'}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {cards.map((card) => (
                  <div
                    key={card.platform}
                    className="p-6 rounded-2xl bg-[#121A2B] border border-[#23314C] flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="w-10 h-10 rounded-xl bg-[#090D16] border border-[#23314C] flex items-center justify-center text-[#23E2B8] shrink-0">
                          <card.icon className="w-5 h-5" />
                        </div>
                        <span
                          className={`font-mono text-xs px-2.5 py-1 rounded-full ${
                            card.available
                              ? 'bg-[#182338] text-[#23E2B8]'
                              : 'bg-[#182338] text-[#93A3BD]'
                          }`}
                        >
                          {card.version}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xl text-[#EEF2F7]">{card.platform}</h3>
                      <p className="text-xs text-[#93A3BD]">{card.desc}</p>
                      {card.statusNote && (
                        <p className="text-[11px] font-mono text-[#93A3BD] truncate" title={card.statusNote}>
                          {card.statusNote}
                        </p>
                      )}
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#93A3BD] pt-2 border-t border-[#23314C]">
                        <span>{card.size}</span>
                        <span>{card.date}</span>
                      </div>
                    </div>

                    {card.available ? (
                      card.onClick ? (
                        <button
                          type="button"
                          onClick={card.onClick}
                          className="w-full h-10 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <span>{card.buttonText ?? 'Open'}</span>
                          <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      ) : (
                        <a
                          href={card.url}
                          download={card.fileName}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full h-10 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5 stroke-[2.5]" />
                          <span>{card.buttonText ?? 'Download Installer'}</span>
                        </a>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full h-10 rounded-xl bg-[#182338] border border-[#23314C] text-xs font-medium text-[#93A3BD] cursor-not-allowed"
                      >
                        Coming Soon
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

        {currentPage === 'releases' && (
          <div className="py-16 px-4 sm:px-8 max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-3">
              <h1 className="font-display font-extrabold text-4xl text-[#EEF2F7]">Release Notes</h1>
              <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                Changelog and version history published on GitHub Releases for Designocreate.
              </p>
            </div>

            <div className="space-y-6">
              {loadingReleases ? (
                <div className="p-8 rounded-2xl bg-[#121A2B] border border-[#23314C] text-center text-sm text-[#93A3BD]">
                  Loading release history from GitHub...
                </div>
              ) : releaseHistory.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#121A2B] border border-[#23314C] text-center space-y-4">
                  <p className="text-sm text-[#CBD5E1]">
                    No GitHub Releases have been published yet.
                  </p>
                  <a
                    href={GITHUB_RELEASES_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="h-10 px-4 rounded-xl bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center gap-2 transition-colors"
                  >
                    <span>Open GitHub Releases Page</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : (
                releaseHistory.map((rel) => (
                  <div key={rel.tagName} className="p-6 rounded-2xl bg-[#121A2B] border border-[#23314C] space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-lg text-[#EEF2F7]">{rel.name}</span>
                        <span className="px-2.5 py-0.5 rounded bg-[#182338] text-[#23E2B8] font-mono text-xs">
                          {rel.tagName}
                        </span>
                      </div>
                      {rel.publishedAt && (
                        <span className="text-xs text-[#93A3BD] font-mono">
                          {new Date(rel.publishedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-[#CBD5E1] whitespace-pre-line leading-relaxed">
                      {rel.body}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {currentPage === 'about' && (
          <div className="py-16 px-4 sm:px-8 max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-3">
              <h1 className="font-display font-extrabold text-4xl text-[#EEF2F7]">About Designocreate</h1>
              <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                Built for creators, animators, and motion designers who demand local-first speed and pro performance.
              </p>
            </div>

            <div className="p-8 rounded-2xl bg-[#121A2B] border border-[#23314C] space-y-4 text-sm text-[#CBD5E1] leading-relaxed">
              <p>
                Designocreate is a professional 2.5D motion graphics and animation application designed to give creators full offline capability and hardware-accelerated rendering directly in the browser or via desktop/mobile packages.
              </p>
              <p>
                With advanced features like a Bézier graph editor, vector pen tool, multi-layer Z-depth camera animation, and 4K 60 FPS WebCodecs export, Designocreate provides desktop-class power without cloud lock-in or subscription bloat.
              </p>
            </div>
          </div>
        )}

        {currentPage === 'faq' && (
          <div className="py-16 px-4 sm:px-8 max-w-4xl mx-auto space-y-8">
            <div className="text-center space-y-3">
              <h1 className="font-display font-extrabold text-4xl text-[#EEF2F7]">Frequently Asked Questions</h1>
              <p className="text-sm text-[#93A3BD] max-w-xl mx-auto">
                Got questions? We have answers.
              </p>
            </div>

            <div className="space-y-4">
              {[
                {
                  q: 'Is Designocreate really free?',
                  a: 'Yes! Designocreate is open and free to use for all creators.',
                },
                {
                  q: 'Where are my project files stored?',
                  a: 'All projects are stored securely on your device using browser IndexedDB storage. Your files never leave your computer unless you explicitly export or share them.',
                },
                {
                  q: 'How do automatic updates work?',
                  a: 'Designocreate checks GitHub Releases for new versions and updates automatically for the web PWA while keeping your IndexedDB project data safe.',
                },
                {
                  q: 'Can I export 4K 60 FPS video?',
                  a: 'Yes, Designocreate features a high-performance WebCodecs export engine supporting up to 4K UHD at 60 FPS with MP4 and WebM containers.',
                },
              ].map((faq, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-[#121A2B] border border-[#23314C] space-y-2">
                  <h3 className="font-display font-bold text-base text-[#EEF2F7] flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-[#23E2B8]" />
                    <span>{faq.q}</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-[#93A3BD] pl-6 leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#23314C] bg-[#0B101C] py-8 px-4 sm:px-8 text-center text-xs text-[#93A3BD] space-y-3">
        <div className="flex items-center justify-center gap-2">
          <BrandMark size={20} />
          <span className="font-display font-semibold text-[#EEF2F7]">Designocreate</span>
        </div>
        <p>&copy; {new Date().getFullYear()} Designocreate. Open-source motion graphics &amp; animation system.</p>
      </footer>

      {/* iPhone Install Modal */}
      {showIosModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install on iPhone instructions"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#121A2B] border border-[#23314C] p-6 text-[#EEF2F7] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Install on iPhone or iPad</h3>
              <button
                type="button"
                onClick={() => setShowIosModal(false)}
                className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#93A3BD] leading-relaxed">
              1. Open this website in <strong className="text-[#EEF2F7]">Safari</strong> on your iOS device.
              <br /><br />
              2. Tap the <strong className="text-[#EEF2F7]">Share</strong> button in the browser toolbar.
              <br /><br />
              3. Scroll down and select <strong className="text-[#EEF2F7]">Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIosModal(false)}
              className="w-full h-10 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-bold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
