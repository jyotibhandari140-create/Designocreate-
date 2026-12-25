import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import {
  CURRENT_VERSION,
  applyPwaUpdate,
  checkForPwaUpdate,
  compareVersions,
  fetchLatestRelease,
  fetchReleaseHistory,
  getAutoUpdateEnabled,
  setAutoUpdateEnabled,
  type ReleaseInfo,
} from '../services/updateManager';

interface UpdateSettingsModalProps {
  onClose: () => void;
}

export const UpdateSettingsModal: React.FC<UpdateSettingsModalProps> = ({ onClose }) => {
  const [autoUpdate, setAutoUpdate] = useState<boolean>(getAutoUpdateEnabled());
  const [checking, setChecking] = useState<boolean>(false);
  const [latestRelease, setLatestRelease] = useState<ReleaseInfo | null>(null);
  const [history, setHistory] = useState<ReleaseInfo[]>([]);
  const [pwaUpdateAvailable, setPwaUpdateAvailable] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'status' | 'history'>('status');

  useEffect(() => {
    let active = true;
    fetchLatestRelease().then((rel) => {
      if (!active || !rel) return;
      setLatestRelease(rel);
    });
    fetchReleaseHistory().then((list) => {
      if (!active) return;
      setHistory(list);
    });
    checkForPwaUpdate().then((hasUpdate) => {
      if (!active) return;
      setPwaUpdateAvailable(hasUpdate);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleAutoUpdate = (val: boolean) => {
    setAutoUpdate(val);
    setAutoUpdateEnabled(val);
  };

  const handleCheckNow = async () => {
    setChecking(true);
    setStatusMessage('Checking GitHub releases and PWA service worker...');
    try {
      const [rel, hasPwa] = await Promise.all([fetchLatestRelease(), checkForPwaUpdate()]);
      setLatestRelease(rel);
      setPwaUpdateAvailable(hasPwa);
      if (rel && compareVersions(CURRENT_VERSION, rel.version) < 0) {
        setStatusMessage(`New version v${rel.version} is available!`);
      } else if (hasPwa) {
        setStatusMessage('New web update available. Click apply to refresh.');
      } else {
        setStatusMessage(`You are running the latest version (v${CURRENT_VERSION}).`);
      }
    } catch {
      setStatusMessage('Unable to reach update server. Check your connection.');
    } finally {
      setChecking(false);
    }
  };

  const hasNewer = latestRelease ? compareVersions(CURRENT_VERSION, latestRelease.version) < 0 : false;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Software updates and version settings"
    >
      <div className="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#121A2B] border border-[#23314C] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#23314C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#23E2B8]" />
            <div>
              <h2 className="font-display font-semibold text-base text-[#EEF2F7]">
                Software Updates &amp; Version
              </h2>
              <p className="text-xs text-[#93A3BD]">
                Designocreate automated release &amp; update manager
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close updates modal"
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 border-b border-[#23314C] bg-[#0E1422] flex items-center gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`py-3 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'status'
                ? 'border-[#23E2B8] text-[#23E2B8]'
                : 'border-transparent text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            Update Status
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`py-3 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === 'history'
                ? 'border-[#23E2B8] text-[#23E2B8]'
                : 'border-transparent text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            Release History &amp; Notes
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {activeTab === 'status' ? (
            <>
              {/* Version Card */}
              <div className="grid grid-cols-2 gap-3 bg-[#090D16] border border-[#23314C] rounded-xl p-4">
                <div>
                  <div className="text-[11px] text-[#93A3BD]">Current Installed Version</div>
                  <div className="font-mono text-sm font-semibold text-[#EEF2F7] mt-1 flex items-center gap-2">
                    <span>v{CURRENT_VERSION}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#23E2B8]/15 text-[#23E2B8] text-[10px]">
                      Stable
                    </span>
                  </div>
                </div>
                <div className="border-l border-[#23314C] pl-3">
                  <div className="text-[11px] text-[#93A3BD]">Latest Available Version</div>
                  <div className="font-mono text-sm font-semibold text-[#EEF2F7] mt-1 flex items-center gap-2">
                    <span>{latestRelease ? `v${latestRelease.version}` : 'Checking...'}</span>
                    {hasNewer && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F59E22]/15 text-[#F59E22] text-[10px]">
                        Update Ready
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Auto Update Setting */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-[#0E1422] border border-[#23314C]">
                <div>
                  <div className="text-xs font-medium text-[#EEF2F7]">Automatic Updates</div>
                  <div className="text-[11px] text-[#93A3BD] mt-0.5">
                    Automatically check for and notify when signed updates are ready
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoUpdate}
                  onClick={() => handleToggleAutoUpdate(!autoUpdate)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    autoUpdate ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[#090D16] transition-transform ${
                      autoUpdate ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Check Now Action */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleCheckNow}
                    disabled={checking}
                    className="h-10 px-4 rounded-xl bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-semibold text-[#EEF2F7] inline-flex items-center gap-2 disabled:opacity-50 transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                    <span>{checking ? 'Checking for updates...' : 'Check for Updates'}</span>
                  </button>

                  {pwaUpdateAvailable && (
                    <button
                      type="button"
                      onClick={applyPwaUpdate}
                      className="h-10 px-4 rounded-xl bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Apply Web Update &amp; Restart</span>
                    </button>
                  )}
                </div>

                {statusMessage && (
                  <div className="text-xs text-[#CBD5E1] bg-[#0E1422] border border-[#23314C] rounded-lg p-3 flex items-start gap-2">
                    {hasNewer ? (
                      <AlertCircle className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0 mt-0.5" />
                    )}
                    <div>{statusMessage}</div>
                  </div>
                )}
              </div>

              {/* Platform Installers & Downloads */}
              {latestRelease &&
                (latestRelease.windowsInstallerUrl ||
                  latestRelease.macosInstallerUrl ||
                  latestRelease.linuxInstallerUrl ||
                  latestRelease.androidApkUrl) && (
                <div className="space-y-2.5 pt-2 border-t border-[#23314C]">
                  <div className="text-xs font-medium text-[#93A3BD]">
                    Official Platform Packages (GitHub Releases)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {latestRelease.windowsInstallerUrl && (
                      <a
                        href={latestRelease.windowsInstallerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-3 rounded-xl bg-[#090D16] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-[#23E2B8]" />
                          <span>Windows Installer (.exe)</span>
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#93A3BD]" />
                      </a>
                    )}
                    {latestRelease.macosInstallerUrl && (
                      <a
                        href={latestRelease.macosInstallerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-3 rounded-xl bg-[#090D16] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-[#23E2B8]" />
                          <span>macOS Installer (.dmg)</span>
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#93A3BD]" />
                      </a>
                    )}
                    {latestRelease.linuxInstallerUrl && (
                      <a
                        href={latestRelease.linuxInstallerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-3 rounded-xl bg-[#090D16] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Terminal className="w-4 h-4 text-[#23E2B8]" />
                          <span>Linux Package (.AppImage)</span>
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#93A3BD]" />
                      </a>
                    )}
                    {latestRelease.androidApkUrl && (
                      <a
                        href={latestRelease.androidApkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-3 rounded-xl bg-[#090D16] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-between transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Smartphone className="w-4 h-4 text-[#23E2B8]" />
                          <span>Android APK (.apk)</span>
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#93A3BD]" />
                      </a>
                    )}
                  </div>
                  <div className="text-[11px] text-[#93A3BD] pt-1">
                    Downloads come directly from GitHub Releases. Local IndexedDB project files remain stored on your device.
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="text-xs font-medium text-[#93A3BD]">
                Published Releases &amp; Changelog
              </div>
              {history.length === 0 ? (
                <div className="text-xs text-[#93A3BD] py-6 text-center">
                  Loading release history from GitHub repository...
                </div>
              ) : (
                history.map((rel) => (
                  <div
                    key={rel.tagName}
                    className="p-4 rounded-xl bg-[#090D16] border border-[#23314C] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-[#EEF2F7]">
                          {rel.name}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#182338] text-[#23E2B8] font-mono text-[10px]">
                          {rel.tagName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] text-[#93A3BD]">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(rel.publishedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                    <p className="text-xs text-[#CBD5E1] whitespace-pre-line leading-relaxed">
                      {rel.body}
                    </p>
                    <div className="pt-1 flex items-center justify-end">
                      <a
                        href={rel.htmlUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-[#23E2B8] hover:underline inline-flex items-center gap-1"
                      >
                        <span>View on GitHub</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#23314C] bg-[#0E1422] flex items-center justify-between shrink-0">
          <div className="text-[11px] text-[#93A3BD]">
            Semantic Versioning: v{CURRENT_VERSION}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
