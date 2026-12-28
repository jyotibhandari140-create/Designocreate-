import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Project } from '../engine/types';
import {
  APP_VERSION,
  checkLatestGitHubRelease,
  clearLastUpdateStatusText,
  consumePendingPostUpdateVerification,
  detectClientPlatformAndArch,
  evaluatePostUpdateVerification,
  getAutoUpdateEnabled,
  getDismissedUpdateVersion,
  getLastUpdateCheckTime,
  getLastUpdateStatusText,
  getUpdateChannel,
  isDesktopApp,
  markPendingPostUpdateVerification,
  resolveBestAssetForPlatform,
  resolveInstalledVersion,
  setAutoUpdateEnabled,
  setDismissedUpdateVersion,
  setLastUpdateCheckTime,
  setLastUpdateStatusText,
  setUpdateChannel,
  shouldClearStaleLastStatus,
  UPDATE_CHECK_INTERVAL_MS,
  type ClientRuntimePlatform,
  type DesktopArch,
  type DesktopUpdateProgress,
  type ReleaseAssetCheckEntry,
  type ReleaseCheckResult,
  type UpdateChannel,
} from '../services/updateManager';
import {
  applyPreparedPwaUpdate,
  getPwaUpdateState,
  subscribePwaUpdate,
  triggerPwaUpdateCheck,
  type PwaUpdateState,
} from '../services/pwaUpdater';
import {
  createPreUpdateBackup,
  flushAndVerifyProjectSaved,
  listBackupsFromDb,
  restoreBackupFromDb,
  runSafeProjectMigrations,
  saveUpdateStateRecord,
  type BackupSummary,
} from '../storage/indexedDb';

export interface DesktopUpdaterInfo {
  version: string;
  platform: string;
  arch: string;
  isPackaged: boolean;
  previousVersion?: string;
  rollbackAvailable: boolean;
  signingStatus: 'signed' | 'unsigned_requires_gatekeeper' | 'not_applicable';
  stagingDir: string;
}

export interface AutoUpdaterController {
  currentVersion: string;
  platform: ClientRuntimePlatform;
  arch: DesktopArch;
  isDesktop: boolean;
  autoUpdateEnabled: boolean;
  channel: UpdateChannel;
  checking: boolean;
  lastCheckedAt: number | null;
  lastStatusText: string | null;
  release: ReleaseCheckResult | null;
  matchingAsset: ReleaseAssetCheckEntry | null;
  pwaState: PwaUpdateState;
  desktopInfo: DesktopUpdaterInfo | null;
  desktopProgress: DesktopUpdateProgress;
  backups: BackupSummary[];
  backupBusy: boolean;
  installing: boolean;
  actionMessage: { tone: 'ok' | 'warn' | 'error'; text: string } | null;
  postUpdateNotice: string | null;
  hasReadyUpdate: boolean;
  showNotification: boolean;
  checkNow: (overrideChannel?: UpdateChannel) => Promise<void>;
  toggleAutoUpdate: (enabled: boolean) => void;
  changeChannel: (next: UpdateChannel) => void;
  startDesktopDownload: () => Promise<void>;
  cancelDesktopDownload: () => Promise<void>;
  installAndRestart: () => Promise<void>;
  deferUpdate: () => void;
  dismissPostUpdateNotice: () => void;
  createManualBackup: () => Promise<void>;
  restoreLatestBackup: (backupId?: string) => Promise<void>;
  openRollbackFolder: () => Promise<void>;
  refreshBackups: () => Promise<void>;
}

interface UseAutoUpdaterOptions {
  activeProject: Project | null;
  isInEditor: boolean;
  hasUnsavedChanges: boolean;
  onAfterSaveFlushed?: (saved: Project) => void;
  onAfterRestore?: () => Promise<void>;
}

const INITIAL_PROGRESS: DesktopUpdateProgress = {
  phase: 'idle',
  receivedBytes: 0,
  totalBytes: 0,
  percent: 0,
};

function summarizeCheckResult(res: ReleaseCheckResult): string {
  switch (res.status) {
    case 'update_available':
      return `Update available: v${res.latestVersion}`;
    case 'up_to_date':
      return `Up to date (v${res.currentVersion})`;
    case 'asset_missing':
      return `v${res.latestVersion} published, installer missing for this platform`;
    case 'no_release':
      return res.channel === 'beta'
        ? 'No published beta or stable release yet'
        : 'No published stable release yet';
    case 'error':
      return `Check failed: ${res.errorMessage ?? 'Unable to reach GitHub'}`;
  }
}

export function useAutoUpdater({
  activeProject,
  isInEditor,
  hasUnsavedChanges,
  onAfterSaveFlushed,
  onAfterRestore,
}: UseAutoUpdaterOptions): AutoUpdaterController {
  const isDesktop = useMemo(() => isDesktopApp(), []);
  const { platform, arch } = useMemo(() => detectClientPlatformAndArch(), []);

  const [autoUpdateEnabled, setAutoUpdateEnabledState] = useState<boolean>(() =>
    getAutoUpdateEnabled(),
  );
  const [channel, setChannelState] = useState<UpdateChannel>(() => getUpdateChannel());
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(() =>
    getLastUpdateCheckTime(),
  );
  const [lastStatusText, setLastStatusTextState] = useState<string | null>(() =>
    getLastUpdateStatusText(),
  );
  const [release, setRelease] = useState<ReleaseCheckResult | null>(null);
  const [pwaState, setPwaState] = useState<PwaUpdateState>(() => getPwaUpdateState());
  const [desktopInfo, setDesktopInfo] = useState<DesktopUpdaterInfo | null>(null);
  const [desktopInfoLoaded, setDesktopInfoLoaded] = useState<boolean>(
    () => !isDesktop || typeof window === 'undefined' || !window.designocreateDesktop?.updater,
  );
  const [desktopProgress, setDesktopProgress] = useState<DesktopUpdateProgress>(INITIAL_PROGRESS);
  const [backups, setBackups] = useState<BackupSummary[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [actionMessage, setActionMessage] = useState<{
    tone: 'ok' | 'warn' | 'error';
    text: string;
  } | null>(null);
  const [postUpdateNotice, setPostUpdateNotice] = useState<string | null>(null);
  const [migrationSummary, setMigrationSummary] = useState<{
    checked: number;
    migrated: number;
    restoredOnError: number;
  } | null>(null);
  const [dismissedVersion, setDismissedVersionState] = useState<string | null>(() =>
    getDismissedUpdateVersion(),
  );

  const installedVersion = useMemo(
    () =>
      resolveInstalledVersion({
        bundleVersion: APP_VERSION,
        desktopVersion:
          desktopInfo?.version ??
          (typeof window !== 'undefined' ? window.designocreateDesktop?.version : undefined),
        isDesktop,
      }),
    [desktopInfo?.version, isDesktop],
  );

  const installedVersionRef = useRef(installedVersion);
  installedVersionRef.current = installedVersion;
  const postVerifyConsumedRef = useRef(false);
  const activeProjectRef = useRef(activeProject);
  activeProjectRef.current = activeProject;
  const isInEditorRef = useRef(isInEditor);
  isInEditorRef.current = isInEditor;
  const hasUnsavedRef = useRef(hasUnsavedChanges);
  hasUnsavedRef.current = hasUnsavedChanges;
  const channelRef = useRef(channel);
  channelRef.current = channel;
  const autoDownloadStartedRef = useRef<string | null>(null);
  const checkingRef = useRef(false);

  const matchingAsset = useMemo(() => {
    if (!release) return null;
    return resolveBestAssetForPlatform(release.assets, platform, arch);
  }, [release, platform, arch]);

  const refreshBackups = useCallback(async () => {
    const list = await listBackupsFromDb();
    setBackups(list);
  }, []);

  const persistStatus = useCallback((text: string, checkedAt?: number) => {
    setLastStatusTextState(text);
    setLastUpdateStatusText(text);
    if (typeof checkedAt === 'number') {
      setLastCheckedAt(checkedAt);
      setLastUpdateCheckTime(checkedAt);
    }
    void saveUpdateStateRecord('lastCheck', {
      statusText: text,
      checkedAt: checkedAt ?? Date.now(),
    });
  }, []);

  const startDesktopDownloadForRelease = useCallback(
    async (targetRelease: ReleaseCheckResult, asset: ReleaseAssetCheckEntry) => {
      const updater = window.designocreateDesktop?.updater;
      if (!updater) return;
      if (!asset.downloadUrl) {
        setActionMessage({
          tone: 'error',
          text: 'No valid HTTPS GitHub installer URL is available for this platform.',
        });
        return;
      }
      setActionMessage(null);
      setDesktopProgress({
        phase: 'downloading',
        fileName: asset.fileName,
        receivedBytes: 0,
        totalBytes: asset.sizeBytes,
        percent: 0,
      });
      const res = await updater.download({
        version: targetRelease.latestVersion,
        fileName: asset.fileName,
        downloadUrl: asset.downloadUrl,
        expectedSizeBytes: asset.sizeBytes || undefined,
        expectedSha256: asset.sha256,
      });
      if (!res.ok) {
        setDesktopProgress((prev) => ({
          ...prev,
          phase: 'error',
          errorMessage: res.error || 'Download failed or integrity verification did not pass.',
        }));
        setActionMessage({
          tone: 'error',
          text: res.error || 'Update download could not be verified and was discarded.',
        });
        return;
      }
      setDesktopProgress({
        phase: 'ready',
        fileName: asset.fileName,
        receivedBytes: asset.sizeBytes,
        totalBytes: asset.sizeBytes,
        percent: 100,
        filePath: res.filePath,
        verifiedSha256: res.verifiedSha256,
      });
    },
    [],
  );

  const checkNow = useCallback(
    async (overrideChannel?: UpdateChannel) => {
      if (checkingRef.current) return;
      checkingRef.current = true;
      setChecking(true);
      setActionMessage(null);
      const effectiveChannel = overrideChannel ?? channelRef.current;
      try {
        const res = await checkLatestGitHubRelease(installedVersionRef.current, {
          channel: effectiveChannel,
          requirePlatformAsset: isDesktop,
        });
        setRelease(res);
        persistStatus(summarizeCheckResult(res), res.checkedAt);

        if (!isDesktop) {
          await triggerPwaUpdateCheck();
        } else if (
          res.status === 'update_available' &&
          autoUpdateEnabled &&
          autoDownloadStartedRef.current !== res.latestVersion
        ) {
          const asset = resolveBestAssetForPlatform(res.assets, platform, arch);
          if (asset) {
            autoDownloadStartedRef.current = res.latestVersion;
            void startDesktopDownloadForRelease(res, asset);
          }
        }
      } finally {
        checkingRef.current = false;
        setChecking(false);
      }
    },
    [autoUpdateEnabled, isDesktop, persistStatus, platform, arch, startDesktopDownloadForRelease],
  );

  // Subscribe to background PWA updates and desktop IPC progress.
  useEffect(() => {
    const unsubPwa = subscribePwaUpdate((state) => {
      setPwaState(state);
    });

    let unsubDesktop: (() => void) | undefined;
    if (isDesktop && window.designocreateDesktop?.updater) {
      window.designocreateDesktop.updater
        .getInfo()
        .then((info) => setDesktopInfo(info))
        .catch(() => {
          // Non-fatal
        })
        .finally(() => {
          setDesktopInfoLoaded(true);
        });
      unsubDesktop = window.designocreateDesktop.updater.onProgress((progress) => {
        setDesktopProgress(progress);
      });
    }

    return () => {
      unsubPwa();
      unsubDesktop?.();
    };
  }, [isDesktop]);

  // Clear stale cached status text (e.g. "Update available: v1.2.1" after already running v1.2.1).
  useEffect(() => {
    const saved = getLastUpdateStatusText();
    if (shouldClearStaleLastStatus(saved, installedVersion)) {
      clearLastUpdateStatusText();
      setLastStatusTextState(null);
    }
  }, [installedVersion]);

  // Run non-destructive schema migrations and load backup summaries on startup.
  useEffect(() => {
    let active = true;
    (async () => {
      const migrationResult = await runSafeProjectMigrations();
      await refreshBackups();
      if (!active) return;
      setMigrationSummary({
        checked: migrationResult.checked,
        migrated: migrationResult.migrated,
        restoredOnError: migrationResult.restoredOnError,
      });
    })();
    return () => {
      active = false;
    };
  }, [refreshBackups]);

  // Verify post-update version activation once runtime version (including Electron IPC) is resolved.
  useEffect(() => {
    if (!desktopInfoLoaded || !migrationSummary || postVerifyConsumedRef.current) return;
    postVerifyConsumedRef.current = true;
    const pendingVerify = consumePendingPostUpdateVerification();
    if (pendingVerify) {
      const evalResult = evaluatePostUpdateVerification({
        pending: pendingVerify,
        runningVersion: installedVersion,
        migrationErrors: migrationSummary.restoredOnError,
        projectCount: migrationSummary.checked,
      });
      if (evalResult.clearStaleStatus) {
        clearLastUpdateStatusText();
        setLastStatusTextState(null);
      }
      setPostUpdateNotice(evalResult.message);
    } else if (migrationSummary.migrated > 0) {
      setPostUpdateNotice(
        `Upgraded ${migrationSummary.migrated} local project(s) safely with zero data loss.`,
      );
    }
  }, [desktopInfoLoaded, installedVersion, migrationSummary]);

  // Automatic startup check + periodic 4-hour background checks.
  useEffect(() => {
    if (!autoUpdateEnabled) return;
    const startupTimer = window.setTimeout(() => {
      void checkNow();
    }, 1800);
    const interval = window.setInterval(() => {
      void checkNow();
    }, UPDATE_CHECK_INTERVAL_MS);
    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(interval);
    };
  }, [autoUpdateEnabled, checkNow]);

  const toggleAutoUpdate = useCallback((enabled: boolean) => {
    setAutoUpdateEnabledState(enabled);
    setAutoUpdateEnabled(enabled);
    void saveUpdateStateRecord('preferences', { autoUpdateEnabled: enabled });
  }, []);

  const changeChannel = useCallback(
    (next: UpdateChannel) => {
      channelRef.current = next;
      setChannelState(next);
      setUpdateChannel(next);
      setDismissedVersionState(null);
      setDismissedUpdateVersion(null);
      autoDownloadStartedRef.current = null;
      void saveUpdateStateRecord('channel', next);
      if (autoUpdateEnabled) {
        void checkNow(next);
      }
    },
    [autoUpdateEnabled, checkNow],
  );

  const startDesktopDownload = useCallback(async () => {
    if (!release || !matchingAsset) return;
    await startDesktopDownloadForRelease(release, matchingAsset);
  }, [matchingAsset, release, startDesktopDownloadForRelease]);

  const cancelDesktopDownload = useCallback(async () => {
    const updater = window.designocreateDesktop?.updater;
    if (!updater) return;
    await updater.cancelDownload();
    setDesktopProgress(INITIAL_PROGRESS);
    setActionMessage({ tone: 'warn', text: 'Update download cancelled. Current version remains unchanged.' });
  }, []);

  const prepareSafeSaveAndBackup = useCallback(
    async (reason: 'pre_update' | 'manual'): Promise<boolean> => {
      setBackupBusy(true);
      try {
        const shouldSaveProject = isInEditorRef.current && Boolean(activeProjectRef.current);
        if (shouldSaveProject && activeProjectRef.current) {
          const flushed = await flushAndVerifyProjectSaved(activeProjectRef.current);
          if (!flushed.ok) {
            setActionMessage({
              tone: 'error',
              text: flushed.error,
            });
            return false;
          }
          onAfterSaveFlushed?.(flushed.project);
        }

        const backupRes = await createPreUpdateBackup({
          reason,
          appVersion: installedVersionRef.current,
          activeProject: shouldSaveProject ? activeProjectRef.current : null,
        });
        if (!backupRes.ok) {
          setActionMessage({
            tone: 'error',
            text: `Backup failed: ${backupRes.error}. Update paused to protect your work.`,
          });
          return false;
        }
        await refreshBackups();
        return true;
      } finally {
        setBackupBusy(false);
      }
    },
    [onAfterSaveFlushed, refreshBackups],
  );

  const installAndRestart = useCallback(async () => {
    setInstalling(true);
    setActionMessage(null);
    try {
      const safe = await prepareSafeSaveAndBackup('pre_update');
      if (!safe) return;

      if (isDesktop && window.designocreateDesktop?.updater) {
        if (!desktopProgress.filePath || desktopProgress.phase !== 'ready') {
          setActionMessage({
            tone: 'warn',
            text: 'Download and verify the update package before installing.',
          });
          return;
        }
        const runningVer = installedVersionRef.current;
        const targetVer = release?.latestVersion ?? runningVer;
        markPendingPostUpdateVerification(runningVer, targetVer);
        const installRes = await window.designocreateDesktop.updater.installAndRestart({
          backupConfirmed: true,
          filePath: desktopProgress.filePath,
          version: targetVer,
          expectedSha256: desktopProgress.verifiedSha256,
        });
        if (!installRes.ok) {
          setActionMessage({
            tone: 'error',
            text: installRes.error || 'Installer could not be started safely. Your projects remain intact.',
          });
          return;
        }
        setActionMessage({
          tone: 'ok',
          text:
            installRes.message ||
            'Projects saved and backed up. Follow the installer prompt to complete the update.',
        });
        return;
      }

      // Web / PWA safe update path
      if (pwaState.status === 'update_ready') {
        const runningVer = installedVersionRef.current;
        markPendingPostUpdateVerification(runningVer, release?.latestVersion ?? runningVer);
        await applyPreparedPwaUpdate();
        return;
      }

      if (release?.status === 'update_available' && matchingAsset?.downloadUrl) {
        window.open(matchingAsset.downloadUrl, '_blank', 'noopener,noreferrer');
        setActionMessage({
          tone: 'ok',
          text: 'Projects saved and backed up before downloading the desktop installer.',
        });
        return;
      }

      setActionMessage({
        tone: 'warn',
        text: 'No downloaded update is ready to apply right now.',
      });
    } finally {
      setInstalling(false);
    }
  }, [
    desktopProgress.filePath,
    desktopProgress.phase,
    desktopProgress.verifiedSha256,
    isDesktop,
    matchingAsset,
    prepareSafeSaveAndBackup,
    pwaState.status,
    release,
  ]);

  const deferUpdate = useCallback(() => {
    const versionKey =
      release?.status === 'update_available'
        ? release.latestVersion
        : pwaState.status === 'update_ready'
          ? 'pwa-ready'
          : null;
    if (versionKey) {
      setDismissedVersionState(versionKey);
      setDismissedUpdateVersion(versionKey);
    }
  }, [pwaState.status, release]);

  const dismissPostUpdateNotice = useCallback(() => {
    setPostUpdateNotice(null);
  }, []);

  const createManualBackup = useCallback(async () => {
    setActionMessage(null);
    const ok = await prepareSafeSaveAndBackup('manual');
    if (ok) {
      setActionMessage({
        tone: 'ok',
        text: hasUnsavedRef.current
          ? 'Pending edits saved and verified recovery backup created.'
          : 'Verified recovery backup created in local storage.',
      });
    }
  }, [prepareSafeSaveAndBackup]);

  const restoreLatestBackup = useCallback(
    async (backupId?: string) => {
      const targetId = backupId ?? backups[0]?.id;
      if (!targetId) {
        setActionMessage({ tone: 'warn', text: 'No recovery backup is available yet.' });
        return;
      }
      setBackupBusy(true);
      setActionMessage(null);
      try {
        const res = await restoreBackupFromDb(targetId);
        if (!res.ok) {
          setActionMessage({ tone: 'error', text: res.error });
          return;
        }
        await onAfterRestore?.();
        setActionMessage({
          tone: 'ok',
          text: `Restored ${res.restoredCount} project(s) safely from verified backup.`,
        });
      } finally {
        setBackupBusy(false);
      }
    },
    [backups, onAfterRestore],
  );

  const openRollbackFolder = useCallback(async () => {
    await window.designocreateDesktop?.updater?.openRollbackFolder();
  }, []);

  const hasReadyUpdate =
    (isDesktop && desktopProgress.phase === 'ready') ||
    (!isDesktop && pwaState.status === 'update_ready');

  const notificationVersionKey =
    release?.status === 'update_available'
      ? release.latestVersion
      : !isDesktop && pwaState.status === 'update_ready'
        ? 'pwa-ready'
        : null;

  const showNotification = Boolean(
    notificationVersionKey &&
      dismissedVersion !== notificationVersionKey &&
      (release?.status === 'update_available' ||
        pwaState.status === 'update_ready' ||
        desktopProgress.phase === 'downloading' ||
        desktopProgress.phase === 'verifying' ||
        desktopProgress.phase === 'ready'),
  );

  return {
    currentVersion: installedVersion,
    platform,
    arch,
    isDesktop,
    autoUpdateEnabled,
    channel,
    checking,
    lastCheckedAt,
    lastStatusText,
    release,
    matchingAsset,
    pwaState,
    desktopInfo,
    desktopProgress,
    backups,
    backupBusy,
    installing,
    actionMessage,
    postUpdateNotice,
    hasReadyUpdate,
    showNotification,
    checkNow,
    toggleAutoUpdate,
    changeChannel,
    startDesktopDownload,
    cancelDesktopDownload,
    installAndRestart,
    deferUpdate,
    dismissPostUpdateNotice,
    createManualBackup,
    restoreLatestBackup,
    openRollbackFolder,
    refreshBackups,
  };
}
