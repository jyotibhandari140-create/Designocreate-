import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { formatRelativeDate } from '../engine/projectMeta';
import {
  APP_VERSION,
  checkLatestGitHubRelease,
  detectClientPlatform,
  formatBytes,
  getAutoUpdateCheckEnabled,
  getLastUpdateCheckTime,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  setAutoUpdateCheckEnabled,
  setLastUpdateCheckTime,
  type ReleaseCheckResult,
} from '../services/updateManager';

interface UpdateSettingsModalProps {
  onClose: () => void;
}

export const UpdateSettingsModal: React.FC<UpdateSettingsModalProps> = ({ onClose }) => {
  const clientPlatform = detectClientPlatform();
  const [autoCheck, setAutoCheck] = useState<boolean>(() => getAutoUpdateCheckEnabled());
  const [lastChecked, setLastChecked] = useState<number | null>(() => getLastUpdateCheckTime());
  const [checking, setChecking] = useState<boolean>(false);
  const [result, setResult] = useState<ReleaseCheckResult | null>(null);

  const runCheck = async () => {
    setChecking(true);
    const res = await checkLatestGitHubRelease(APP_VERSION);
    setResult(res);
    setLastUpdateCheckTime(res.checkedAt);
    setLastChecked(res.checkedAt);
    setChecking(false);
  };

  useEffect(() => {
    if (autoCheck) {
      void runCheck();
    }
  }, [autoCheck]);

  const handleToggleAutoCheck = () => {
    const next = !autoCheck;
    setAutoCheck(next);
    setAutoUpdateCheckEnabled(next);
  };

  const matchingAsset =
    clientPlatform !== 'web' && result ? result.assets[clientPlatform] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Software updates"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#121A2B] border border-[#23314C] overflow-hidden shadow-2xl dc-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#23E2B8]" />
            <h2 className="font-display font-semibold text-base text-[#EEF2F7]">
              Software Updates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close update settings"
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Installed Version */}
          <div className="rounded-xl bg-[#090D16] border border-[#23314C] p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[#93A3BD]">Current Version</div>
              <div className="font-mono text-sm font-semibold text-[#EEF2F7] mt-0.5">
                Designocreate v{APP_VERSION}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#93A3BD]">Platform</div>
              <div className="font-mono text-xs text-[#23E2B8] capitalize mt-0.5">
                {clientPlatform}
              </div>
            </div>
          </div>

          {/* Auto-check preference */}
          <button
            type="button"
            role="switch"
            aria-checked={autoCheck}
            onClick={handleToggleAutoCheck}
            className="w-full rounded-xl bg-[#0E1422] border border-[#23314C] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#3A4F73] transition-colors"
          >
            <div>
              <div className="text-xs font-medium text-[#EEF2F7]">
                Check GitHub Releases automatically
              </div>
              <div className="text-[11px] text-[#93A3BD] mt-0.5">
                Repository: {GITHUB_REPO}
              </div>
            </div>
            <span
              className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                autoCheck ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                  autoCheck ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* Release Status Result */}
          <div className="rounded-xl bg-[#090D16] border border-[#23314C] p-3.5 space-y-2.5 text-xs">
            {checking ? (
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <Loader2 className="w-4 h-4 text-[#23E2B8] animate-spin shrink-0" />
                <span>Checking GitHub Releases...</span>
              </div>
            ) : !result ? (
              <div className="text-[#93A3BD]">
                Automatic update checks are paused. Click &ldquo;Check Now&rdquo; to inspect
                GitHub Releases.
              </div>
            ) : result.status === 'update_available' ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#23E2B8] font-medium">
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Version {result.latestVersion} is available</span>
                </div>
                {matchingAsset?.available && matchingAsset.downloadUrl ? (
                  <a
                    href={matchingAsset.downloadUrl}
                    download
                    className="w-full h-9 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Download {matchingAsset.fileName}
                      {matchingAsset.sizeBytes ? ` (${formatBytes(matchingAsset.sizeBytes)})` : ''}
                    </span>
                  </a>
                ) : (
                  <a
                    href={result.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#23E2B8] hover:underline"
                  >
                    <span>Open release notes on GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ) : result.status === 'up_to_date' ? (
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0" />
                <span>
                  You are running the latest version ({result.tagName || `v${APP_VERSION}`}).
                </span>
              </div>
            ) : result.status === 'no_release' ? (
              <div className="text-[#93A3BD]">
                No published GitHub Release exists yet for {GITHUB_REPO}.
              </div>
            ) : (
              <div className="text-[#FDE68A]">
                Unable to check updates: {result.errorMessage ?? 'Network request failed.'}
              </div>
            )}

            {lastChecked && (
              <div className="text-[11px] font-mono text-[#64748B]">
                Last checked: {formatRelativeDate(lastChecked)}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#23314C] bg-[#0E1422] flex items-center justify-between gap-2">
          <a
            href={result?.releaseUrl || GITHUB_RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1"
          >
            <span>All Releases</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runCheck}
              disabled={checking}
              className="h-9 px-3.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>Check Now</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
