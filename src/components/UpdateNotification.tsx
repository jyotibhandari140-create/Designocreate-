import React from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { AutoUpdaterController } from '../hooks/useAutoUpdater';

interface UpdateNotificationProps {
  updater: AutoUpdaterController;
  onOpenSettings: () => void;
}

export const UpdateNotification: React.FC<UpdateNotificationProps> = ({
  updater,
  onOpenSettings,
}) => {
  if (updater.postUpdateNotice && !updater.showNotification) {
    const isIncomplete = updater.postUpdateNotice.toLowerCase().includes('did not complete');
    return (
      <div
        role="status"
        data-testid="post-update-notice"
        className={`fixed bottom-4 right-4 z-40 w-[320px] max-w-[calc(100vw-2rem)] rounded-xl bg-[#0E1422] shadow-2xl p-3.5 text-xs text-[#EEF2F7] border ${
          isIncomplete ? 'border-[#F59E22]/50' : 'border-[#23E2B8]/40'
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isIncomplete ? (
            <AlertTriangle className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-[#EEF2F7]">
              {isIncomplete ? 'Update Not Completed' : 'Projects Verified Safe'}
            </div>
            <p className="text-[11px] text-[#93A3BD] mt-0.5 leading-relaxed">
              {updater.postUpdateNotice}
            </p>
          </div>
          <button
            type="button"
            onClick={updater.dismissPostUpdateNotice}
            aria-label="Dismiss update confirmation"
            className="p-1 rounded-md text-[#64748B] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (!updater.showNotification) return null;

  const isDownloading =
    updater.desktopProgress.phase === 'downloading' ||
    updater.desktopProgress.phase === 'verifying';
  const isReady = updater.hasReadyUpdate;
  const targetLabel =
    updater.release?.status === 'update_available'
      ? `v${updater.release.latestVersion}`
      : 'New Web Version';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="update-notification"
      className="fixed bottom-4 right-4 z-40 w-[330px] max-w-[calc(100vw-2rem)] rounded-xl bg-[#0E1422] border border-[#23314C] shadow-2xl p-3.5 text-xs text-[#EEF2F7]"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-[#121A2B] border border-[#23314C] flex items-center justify-center shrink-0">
          {isDownloading ? (
            <Loader2 className="w-3.5 h-3.5 text-[#23E2B8] animate-spin" />
          ) : isReady ? (
            <ShieldCheck className="w-3.5 h-3.5 text-[#23E2B8]" />
          ) : (
            <Download className="w-3.5 h-3.5 text-[#23E2B8]" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#EEF2F7] truncate">
              {isReady
                ? 'Update Ready to Install'
                : isDownloading
                  ? 'Downloading Update'
                  : 'Update Available'}
            </span>
            <button
              type="button"
              onClick={updater.deferUpdate}
              aria-label="Remind me later"
              className="p-0.5 rounded text-[#64748B] hover:text-[#EEF2F7]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="font-mono text-[10px] text-[#93A3BD] mt-0.5">
            v{updater.currentVersion} → {targetLabel}
          </div>

          {isDownloading && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-[#182338] overflow-hidden">
                <div
                  className="h-full bg-[#23E2B8] transition-all duration-200"
                  style={{ width: `${Math.max(4, Math.min(100, updater.desktopProgress.percent))}%` }}
                />
              </div>
              <div className="text-[10px] text-[#93A3BD]">
                {updater.desktopProgress.phase === 'verifying'
                  ? 'Verifying package integrity...'
                  : `${updater.desktopProgress.percent}% downloaded in background`}
              </div>
            </div>
          )}

          {!isDownloading && updater.release?.releaseNotes && (
            <p className="mt-1.5 text-[11px] text-[#93A3BD] line-clamp-2 leading-relaxed">
              {updater.release.releaseNotes}
            </p>
          )}

          <div className="mt-2.5 flex items-center gap-1.5">
            {isReady ? (
              <button
                type="button"
                onClick={() => void updater.installAndRestart()}
                disabled={updater.installing || updater.backupBusy}
                className="h-7 px-2.5 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] disabled:opacity-60 text-[#090D16] text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${updater.installing ? 'animate-spin' : ''}`} />
                <span>Install &amp; Restart</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-7 px-2.5 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-[11px] font-semibold"
              >
                Details
              </button>
            )}
            <button
              type="button"
              onClick={updater.deferUpdate}
              className="h-7 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] text-[#CBD5E1]"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
