import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  CheckCircle2,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatRelativeDate } from '../engine/projectMeta';
import type { AutoUpdaterController } from '../hooks/useAutoUpdater';
import {
  checkLatestGitHubRelease,
  detectClientPlatformAndArch,
  formatBytes,
  getAutoUpdateEnabled,
  getInstalledAppVersion,
  getLastUpdateCheckTime,
  getUpdateChannel,
  GITHUB_RELEASES_URL,
  GITHUB_REPO,
  resolveBestAssetForPlatform,
  setAutoUpdateEnabled,
  setLastUpdateCheckTime,
  setUpdateChannel,
  type ReleaseCheckResult,
  type UpdateChannel,
} from '../services/updateManager';

interface UpdateSettingsModalProps {
  onClose: () => void;
  updater?: AutoUpdaterController;
}

export const UpdateSettingsModal: React.FC<UpdateSettingsModalProps> = ({ onClose, updater }) => {
  const fallbackMeta = detectClientPlatformAndArch();
  const installedVersion = updater?.currentVersion ?? getInstalledAppVersion();
  const [fbAuto, setFbAuto] = useState<boolean>(() => getAutoUpdateEnabled());
  const [fbChannel, setFbChannel] = useState<UpdateChannel>(() => getUpdateChannel());
  const [fbLastChecked, setFbLastChecked] = useState<number | null>(() => getLastUpdateCheckTime());
  const [fbChecking, setFbChecking] = useState<boolean>(false);
  const [fbRelease, setFbRelease] = useState<ReleaseCheckResult | null>(null);

  const runFallbackCheck = async (override?: UpdateChannel) => {
    setFbChecking(true);
    const res = await checkLatestGitHubRelease(installedVersion, { channel: override ?? fbChannel });
    setFbRelease(res);
    setLastUpdateCheckTime(res.checkedAt);
    setFbLastChecked(res.checkedAt);
    setFbChecking(false);
  };

  useEffect(() => {
    if (!updater && fbAuto) {
      void runFallbackCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const platform = updater?.platform ?? fallbackMeta.platform;
  const arch = updater?.arch ?? fallbackMeta.arch;
  const isDesktop = updater?.isDesktop ?? false;
  const autoEnabled = updater?.autoUpdateEnabled ?? fbAuto;
  const channel = updater?.channel ?? fbChannel;
  const checking = updater?.checking ?? fbChecking;
  const lastCheckedAt = updater?.lastCheckedAt ?? fbLastChecked;
  const release = updater?.release ?? fbRelease;
  const matchingAsset =
    updater?.matchingAsset ??
    (release ? resolveBestAssetForPlatform(release.assets, platform, arch) : null);
  const progress = updater?.desktopProgress;
  const pwaState = updater?.pwaState;
  const backups = updater?.backups ?? [];
  const latestBackup = backups[0] ?? null;

  const isMacUnsigned =
    platform === 'macos' &&
    (release?.macSigned === false ||
      updater?.desktopInfo?.signingStatus === 'unsigned_requires_gatekeeper' ||
      (release?.macSigned === undefined && isDesktop));

  const handleToggleAuto = () => {
    const next = !autoEnabled;
    if (updater) {
      updater.toggleAutoUpdate(next);
    } else {
      setFbAuto(next);
      setAutoUpdateEnabled(next);
    }
  };

  const handleChannelChange = (next: UpdateChannel) => {
    if (next === channel) return;
    if (updater) {
      updater.changeChannel(next);
    } else {
      setFbChannel(next);
      setUpdateChannel(next);
      void runFallbackCheck(next);
    }
  };

  const handleCheckNow = () => {
    if (updater) {
      void updater.checkNow();
    } else {
      void runFallbackCheck();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Software updates"
      data-testid="update-settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#121A2B] border border-[#23314C] overflow-hidden shadow-2xl dc-modal-in">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] flex items-center justify-between shrink-0">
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

        {/* Scrollable Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Installed Version & Runtime */}
          <div className="rounded-xl bg-[#090D16] border border-[#23314C] p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-[#93A3BD]">Current Version</div>
              <div className="font-mono text-sm font-semibold text-[#EEF2F7] mt-0.5">
                Designocreate v{installedVersion}
              </div>
              <div className="text-[10px] text-[#64748B] mt-0.5">
                Source: {GITHUB_REPO}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#93A3BD]">Runtime</div>
              <div className="font-mono text-xs text-[#23E2B8] capitalize mt-0.5">
                {isDesktop ? `${platform} desktop` : `${platform} web / PWA`}
                {arch !== 'unknown' ? ` · ${arch}` : ''}
              </div>
            </div>
          </div>

          {/* Automatic Updates Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={autoEnabled}
            data-testid="toggle-auto-updates"
            onClick={handleToggleAuto}
            className="w-full rounded-xl bg-[#0E1422] border border-[#23314C] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#3A4F73] transition-colors"
          >
            <div>
              <div className="text-xs font-medium text-[#EEF2F7]">
                Automatic updates
              </div>
              <div className="text-[11px] text-[#93A3BD] mt-0.5">
                Check on startup and every 4 hours without interrupting editing.
              </div>
            </div>
            <span
              className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                autoEnabled ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                  autoEnabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* Release Channel Selector */}
          <div className="rounded-xl bg-[#0E1422] border border-[#23314C] p-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#EEF2F7]">Release Channel</div>
              <div className="text-[11px] text-[#93A3BD] mt-0.5">
                {channel === 'stable'
                  ? 'Stable releases only (drafts & prereleases ignored).'
                  : 'Includes beta and prerelease builds for testing.'}
              </div>
            </div>
            <div className="inline-flex rounded-lg bg-[#090D16] border border-[#23314C] p-0.5 shrink-0">
              <button
                type="button"
                data-testid="channel-stable"
                onClick={() => handleChannelChange('stable')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  channel === 'stable'
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Stable
              </button>
              <button
                type="button"
                data-testid="channel-beta"
                onClick={() => handleChannelChange('beta')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  channel === 'beta'
                    ? 'bg-[#23E2B8] text-[#090D16]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Beta
              </button>
            </div>
          </div>

          {/* Release Check & Download Status */}
          <div className="rounded-xl bg-[#090D16] border border-[#23314C] p-3.5 space-y-2.5 text-xs">
            {checking ? (
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <Loader2 className="w-4 h-4 text-[#23E2B8] animate-spin shrink-0" />
                <span>Checking GitHub Releases ({channel})...</span>
              </div>
            ) : pwaState?.status === 'update_ready' && !isDesktop ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-[#23E2B8] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>New web version ready to apply safely</span>
                </div>
                <p className="text-[11px] text-[#93A3BD] leading-relaxed">
                  Your active project will be saved and backed up before reloading. Offline cache and
                  local projects are preserved.
                </p>
                {updater && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void updater.installAndRestart()}
                      disabled={updater.installing || updater.backupBusy}
                      className="h-9 px-3.5 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] disabled:opacity-60 text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${updater.installing ? 'animate-spin' : ''}`} />
                      <span>Save, Backup &amp; Reload</span>
                    </button>
                    <button
                      type="button"
                      onClick={updater.deferUpdate}
                      className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs text-[#CBD5E1]"
                    >
                      Install Later
                    </button>
                  </div>
                )}
              </div>
            ) : !release ? (
              <div className="text-[#93A3BD]">
                Click &ldquo;Check for Updates&rdquo; to inspect official GitHub Releases.
              </div>
            ) : release.status === 'update_available' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#23E2B8] font-medium">
                    <Download className="w-4 h-4 shrink-0" />
                    <span>
                      Version {release.latestVersion} available
                      {release.prerelease ? ' (Beta)' : ''}
                    </span>
                  </div>
                  {release.publishedAt && (
                    <span className="text-[10px] text-[#64748B] font-mono">
                      {formatRelativeDate(new Date(release.publishedAt).getTime())}
                    </span>
                  )}
                </div>

                {release.releaseNotes && (
                  <div className="rounded-lg bg-[#0E1422] border border-[#23314C] p-2.5 max-h-28 overflow-y-auto text-[11px] text-[#CBD5E1] whitespace-pre-wrap leading-relaxed">
                    {release.releaseNotes}
                  </div>
                )}

                {isDesktop && progress && (progress.phase === 'downloading' || progress.phase === 'verifying') ? (
                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded-full bg-[#182338] overflow-hidden">
                      <div
                        className="h-full bg-[#23E2B8] transition-all duration-200"
                        style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#93A3BD]">
                      <span>
                        {progress.phase === 'verifying'
                          ? 'Verifying SHA-256 checksum...'
                          : `${progress.percent}% (${formatBytes(progress.receivedBytes)} / ${formatBytes(progress.totalBytes)})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => void updater?.cancelDesktopDownload()}
                        className="text-[#FDE68A] hover:underline"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : isDesktop && progress?.phase === 'ready' && updater ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void updater.installAndRestart()}
                      disabled={updater.installing || updater.backupBusy}
                      className="h-9 px-3.5 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] disabled:opacity-60 text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${updater.installing ? 'animate-spin' : ''}`} />
                      <span>Install &amp; Restart</span>
                    </button>
                    <button
                      type="button"
                      onClick={updater.deferUpdate}
                      className="h-9 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs text-[#CBD5E1]"
                    >
                      Install Later
                    </button>
                  </div>
                ) : isDesktop && matchingAsset && updater ? (
                  <button
                    type="button"
                    onClick={() => void updater.startDesktopDownload()}
                    className="w-full h-9 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Download {matchingAsset.fileName}
                      {matchingAsset.sizeBytes ? ` (${formatBytes(matchingAsset.sizeBytes)})` : ''}
                    </span>
                  </button>
                ) : matchingAsset?.available && matchingAsset.downloadUrl ? (
                  <a
                    href={matchingAsset.downloadUrl}
                    target="_blank"
                    rel="noreferrer"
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
                    href={release.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#23E2B8] hover:underline"
                  >
                    <span>Open release notes on GitHub</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ) : release.status === 'asset_missing' ? (
              <div className="flex items-start gap-2 text-[#FDE68A]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Version {release.latestVersion} is published, but an installer matching {platform}
                  {arch !== 'unknown' ? ` (${arch})` : ''} is missing from this release.
                </span>
              </div>
            ) : release.status === 'up_to_date' ? (
              <div className="flex items-center gap-2 text-[#CBD5E1]">
                <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0" />
                <span>
                  You are running the latest {channel} version ({release.tagName || `v${installedVersion}`}).
                </span>
              </div>
            ) : release.status === 'no_release' ? (
              <div className="text-[#93A3BD]">
                No published {channel === 'beta' ? 'beta or stable' : 'stable'} GitHub Release exists yet for {GITHUB_REPO}.
              </div>
            ) : (
              <div className="text-[#FDE68A]">
                Unable to check updates: {release.errorMessage ?? 'Network request failed.'}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-[#64748B]">
              <span>
                {lastCheckedAt ? `Last checked: ${formatRelativeDate(lastCheckedAt)}` : 'Not checked yet'}
              </span>
              {updater?.lastStatusText && (
                <span className="truncate max-w-[200px] text-right">{updater.lastStatusText}</span>
              )}
            </div>
          </div>

          {/* Unsigned macOS Gatekeeper notice */}
          {isMacUnsigned && (
            <div className="rounded-xl bg-[#1E1A0E] border border-[#6E561C] p-3 text-[11px] text-[#FDE68A] leading-relaxed flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                This macOS release is unsigned because Apple Developer signing credentials are not
                configured. After opening the DMG and moving Designocreate to Applications, right-click
                and choose Open if Gatekeeper displays a warning.
              </span>
            </div>
          )}

          {/* Project Safety & Local Backups */}
          {updater && (
            <div className="rounded-xl bg-[#0E1422] border border-[#23314C] p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium text-[#EEF2F7]">
                  <ArchiveRestore className="w-4 h-4 text-[#23E2B8]" />
                  <span>Project Backup &amp; Recovery</span>
                </div>
                <span
                  data-testid="backup-count"
                  className="font-mono text-[11px] text-[#93A3BD]"
                >
                  {backups.length} backup{backups.length === 1 ? '' : 's'}
                </span>
              </div>
              <p className="text-[11px] text-[#93A3BD] leading-relaxed">
                Every update automatically saves your active project and verifies a SHA-256 local
                recovery snapshot before replacing app files.
                {latestBackup
                  ? ` Latest backup: ${formatRelativeDate(latestBackup.createdAt)} (${latestBackup.projectCount} project${latestBackup.projectCount === 1 ? '' : 's'}).`
                  : ''}
              </p>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  data-testid="create-backup-btn"
                  disabled={updater.backupBusy}
                  onClick={() => void updater.createManualBackup()}
                  className="h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] disabled:opacity-60 border border-[#23314C] text-[11px] font-medium text-[#EEF2F7]"
                >
                  {updater.backupBusy ? 'Backing up...' : 'Create Backup Now'}
                </button>
                <button
                  type="button"
                  disabled={updater.backupBusy || backups.length === 0}
                  onClick={() => void updater.restoreLatestBackup()}
                  className="h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] disabled:opacity-50 border border-[#23314C] text-[11px] font-medium text-[#CBD5E1]"
                >
                  Restore Latest Backup
                </button>
                {isDesktop && (
                  <button
                    type="button"
                    onClick={() => void updater.openRollbackFolder()}
                    className="h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] text-[#93A3BD] inline-flex items-center gap-1"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Updates Folder</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Action feedback */}
          {updater?.actionMessage && (
            <div
              role="status"
              data-testid="update-action-message"
              className={`rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${
                updater.actionMessage.tone === 'ok'
                  ? 'bg-[#0C2622] border-[#23E2B8]/40 text-[#99F6E4]'
                  : updater.actionMessage.tone === 'warn'
                    ? 'bg-[#1E1A0E] border-[#6E561C] text-[#FDE68A]'
                    : 'bg-[#2B1217] border-[#7F1D1D] text-[#FECACA]'
              }`}
            >
              {updater.actionMessage.text}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#23314C] bg-[#0E1422] flex items-center justify-between gap-2 shrink-0">
          <a
            href={release?.releaseUrl || GITHUB_RELEASES_URL}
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
              data-testid="check-updates-btn"
              onClick={handleCheckNow}
              disabled={checking}
              className="h-9 px-3.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>Check for Updates</span>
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
