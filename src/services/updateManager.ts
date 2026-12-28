export interface ReleaseAsset {
  name: string;
  url: string;
  sizeBytes: number;
  formattedSize: string;
  contentType?: string;
  sha256?: string;
}

export interface PlatformAssets {
  windows?: ReleaseAsset;
  macos?: ReleaseAsset;
  macosArm64?: ReleaseAsset;
  macosX64?: ReleaseAsset;
  linux?: ReleaseAsset;
}

export type UpdateChannel = 'stable' | 'beta';
export type DesktopArch = 'arm64' | 'x64' | 'unknown';
export type InstallerPlatform = 'windows' | 'macos' | 'macosArm64' | 'macosX64' | 'linux';
export type ClientRuntimePlatform = 'windows' | 'macos' | 'linux' | 'web';

export interface ReleaseInfo {
  version: string;
  tagName: string;
  name: string;
  publishedAt: string;
  body: string;
  htmlUrl: string;
  hasPublishedRelease: boolean;
  draft: boolean;
  prerelease: boolean;
  channel: UpdateChannel;
  macSigned?: boolean;
  assets: PlatformAssets;
  checksumUrl?: string;
  updateManifestUrl?: string;
  windowsInstallerUrl?: string;
  macosInstallerUrl?: string;
  linuxInstallerUrl?: string;
}

export interface ReleaseAssetCheckEntry {
  available: boolean;
  fileName: string;
  downloadUrl: string;
  sizeBytes: number;
  sha256?: string;
}

export interface ReleaseCheckResult {
  status: 'update_available' | 'up_to_date' | 'no_release' | 'asset_missing' | 'error';
  channel: UpdateChannel;
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseUrl: string;
  releaseNotes?: string;
  publishedAt?: string;
  prerelease?: boolean;
  macSigned?: boolean;
  checksumUrl?: string;
  updateManifestUrl?: string;
  checkedAt: number;
  errorMessage?: string;
  assets: Partial<Record<InstallerPlatform, ReleaseAssetCheckEntry>>;
}

export interface DesktopUpdateProgress {
  phase: 'idle' | 'downloading' | 'verifying' | 'ready' | 'installing' | 'error';
  fileName?: string;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  verifiedSha256?: string;
  filePath?: string;
  errorMessage?: string;
  signingStatus?: 'signed' | 'unsigned_requires_gatekeeper' | 'not_applicable';
  rollbackAvailable?: boolean;
}

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  arch?: string;
  version?: string;
  updater?: {
    getInfo: () => Promise<{
      version: string;
      platform: string;
      arch: string;
      isPackaged: boolean;
      previousVersion?: string;
      rollbackAvailable: boolean;
      signingStatus: 'signed' | 'unsigned_requires_gatekeeper' | 'not_applicable';
      stagingDir: string;
    }>;
    download: (payload: {
      version: string;
      fileName: string;
      downloadUrl: string;
      expectedSizeBytes?: number;
      expectedSha256?: string;
    }) => Promise<{ ok: boolean; filePath?: string; verifiedSha256?: string; error?: string }>;
    cancelDownload: () => Promise<void>;
    installAndRestart: (payload: {
      backupConfirmed: boolean;
      filePath: string;
      version: string;
      expectedSha256?: string;
    }) => Promise<{ ok: boolean; launched?: boolean; requiresManualOpen?: boolean; message?: string; error?: string }>;
    openRollbackFolder: () => Promise<void>;
    fetchText?: (url: string) => Promise<{ ok: boolean; text?: string; error?: string }>;
    onProgress: (callback: (progress: DesktopUpdateProgress) => void) => () => void;
  };
}

declare global {
  interface Window {
    designocreateDesktop?: DesktopBridge;
  }
}

export const CURRENT_VERSION = '1.2.1';
export const APP_VERSION = CURRENT_VERSION;
export const GITHUB_REPO = 'jyotibhandari140-create/Designocreate-';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;
export const UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4 hours

const METADATA_EXTENSIONS = ['.json', '.yml', '.yaml', '.blockmap', '.sig', '.sha256', '.sha512', '.txt', '.md'];
const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

export function parseSemverFull(raw: string): ParsedSemver {
  const clean = raw.replace(/^v/i, '').split('+')[0].trim();
  const dashIdx = clean.indexOf('-');
  const corePart = dashIdx === -1 ? clean : clean.slice(0, dashIdx);
  const prePart = dashIdx === -1 ? '' : clean.slice(dashIdx + 1);
  const nums = corePart.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return {
    major: nums[0] ?? 0,
    minor: nums[1] ?? 0,
    patch: nums[2] ?? 0,
    prerelease: prePart ? prePart.split('.').filter(Boolean) : [],
  };
}

export function parseSemver(v: string): [number, number, number] {
  const p = parseSemverFull(v);
  return [p.major, p.minor, p.patch];
}

export function isPrereleaseVersion(v: string): boolean {
  return parseSemverFull(v).prerelease.length > 0;
}

export function compareVersions(v1: string, v2: string): number {
  const a = parseSemverFull(v1);
  const b = parseSemverFull(v2);
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;

  const aPre = a.prerelease;
  const bPre = b.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1; // stable > prerelease
  if (bPre.length === 0) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i++) {
    const x = aPre[i];
    const y = bPre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xNum = /^\d+$/.test(x) ? Number(x) : null;
    const yNum = /^\d+$/.test(y) ? Number(y) : null;
    if (xNum !== null && yNum !== null) {
      if (xNum !== yNum) return xNum - yNum;
    } else if (xNum !== null) {
      return -1;
    } else if (yNum !== null) {
      return 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Unknown size';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return unitIndex === 0 ? `${Math.round(value)} ${units[unitIndex]}` : `${value.toFixed(1)} ${units[unitIndex]}`;
}

export function isSafeGitHubDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export interface RawGitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
  content_type?: unknown;
  digest?: unknown;
}

/**
 * Classifies genuine desktop installer binaries (Windows, macOS ARM64/x64, Linux).
 * Android packages (.apk / .aab) are intentionally excluded.
 */
export function classifyReleaseAssets(
  rawAssets: unknown,
  checksums?: Map<string, string>,
): PlatformAssets {
  if (!Array.isArray(rawAssets)) return {};
  const result: PlatformAssets = {};

  for (const item of rawAssets as RawGitHubAsset[]) {
    if (!item || typeof item !== 'object') continue;
    const rawName = typeof item.name === 'string' ? item.name.trim() : '';
    const lower = rawName.toLowerCase();
    const url = typeof item.browser_download_url === 'string' ? item.browser_download_url.trim() : '';
    const sizeBytes = typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : 0;
    const contentType = typeof item.content_type === 'string' ? item.content_type : undefined;

    if (!rawName || !url || !isSafeGitHubDownloadUrl(url)) continue;
    if (METADATA_EXTENSIONS.some((ext) => lower.endsWith(ext))) continue;
    // Android support and Android updates are intentionally excluded.
    if (lower.endsWith('.apk') || lower.endsWith('.aab')) continue;

    const rawDigest = typeof item.digest === 'string' ? item.digest.trim().toLowerCase() : '';
    const apiSha256 = rawDigest.startsWith('sha256:') && /^[a-f0-9]{64}$/.test(rawDigest.slice(7))
      ? rawDigest.slice(7)
      : undefined;
    const sha256 = checksums?.get(rawName) ?? checksums?.get(lower) ?? apiSha256;
    const asset: ReleaseAsset = {
      name: rawName,
      url,
      sizeBytes,
      formattedSize: formatBytes(sizeBytes),
      contentType,
      ...(sha256 ? { sha256 } : {}),
    };

    if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
      if (!result.windows || (lower.endsWith('.exe') && !result.windows.name.toLowerCase().endsWith('.exe'))) {
        result.windows = asset;
      }
    } else if (lower.endsWith('.dmg')) {
      if (lower.includes('arm64') || lower.includes('aarch64')) {
        result.macosArm64 = asset;
      } else if (lower.includes('x64') || lower.includes('intel') || lower.includes('x86_64')) {
        result.macosX64 = asset;
      }
      if (!result.macos || lower.includes('arm64')) {
        result.macos = asset;
      }
    } else if (lower.endsWith('.appimage') || lower.endsWith('.deb')) {
      if (!result.linux || (lower.endsWith('.appimage') && !result.linux.name.toLowerCase().endsWith('.appimage'))) {
        result.linux = asset;
      }
    }
  }

  return result;
}

export function parseSha256Sums(text: string): Map<string, string> {
  const map = new Map<string, string>();
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([a-fA-F0-9]{64})\s+\*?(.+)$/);
    if (!match) continue;
    const hash = match[1].toLowerCase();
    const fileName = match[2].trim();
    if (fileName) {
      map.set(fileName, hash);
      map.set(fileName.toLowerCase(), hash);
    }
  }
  return map;
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Web Crypto SHA-256 verification is unavailable in this environment.');
  }
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPackageIntegrity(input: {
  buffer: ArrayBuffer;
  expectedSha256?: string;
  expectedSizeBytes?: number;
}): Promise<{ ok: true; sha256: string } | { ok: false; error: string }> {
  if (input.buffer.byteLength === 0) {
    return { ok: false, error: 'Downloaded update package is empty.' };
  }
  if (
    typeof input.expectedSizeBytes === 'number' &&
    input.expectedSizeBytes > 0 &&
    input.buffer.byteLength !== input.expectedSizeBytes
  ) {
    return {
      ok: false,
      error: `Downloaded file size mismatch (expected ${input.expectedSizeBytes} bytes, received ${input.buffer.byteLength} bytes).`,
    };
  }
  const computed = await computeSha256Hex(input.buffer);
  if (input.expectedSha256) {
    const expected = input.expectedSha256.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expected)) {
      return { ok: false, error: 'Release checksum metadata is malformed.' };
    }
    if (computed !== expected) {
      return { ok: false, error: 'Package SHA-256 integrity verification failed. Installation aborted.' };
    }
  }
  return { ok: true, sha256: computed };
}

export function buildEmptyReleaseInfo(reason: string): ReleaseInfo {
  return {
    version: CURRENT_VERSION,
    tagName: `v${CURRENT_VERSION}`,
    name: `Designocreate v${CURRENT_VERSION}`,
    publishedAt: '',
    body: reason,
    htmlUrl: GITHUB_RELEASES_URL,
    hasPublishedRelease: false,
    draft: false,
    prerelease: false,
    channel: 'stable',
    assets: {},
  };
}

export function parseGitHubReleasePayload(
  data: Record<string, unknown>,
  checksums?: Map<string, string>,
): ReleaseInfo {
  const assets = classifyReleaseAssets(data.assets, checksums);
  const rawAssets = Array.isArray(data.assets) ? (data.assets as RawGitHubAsset[]) : [];
  const checksumAsset = rawAssets.find((a) => {
    const n = typeof a?.name === 'string' ? a.name.toLowerCase() : '';
    const u = typeof a?.browser_download_url === 'string' ? a.browser_download_url : '';
    return (n.includes('sha256') || n.includes('checksum')) && isSafeGitHubDownloadUrl(u);
  });
  const manifestAsset = rawAssets.find((a) => {
    const n = typeof a?.name === 'string' ? a.name.toLowerCase() : '';
    const u = typeof a?.browser_download_url === 'string' ? a.browser_download_url : '';
    return n === 'update.json' && isSafeGitHubDownloadUrl(u);
  });

  const tagName = typeof data.tag_name === 'string' && data.tag_name.trim()
    ? data.tag_name.trim()
    : `v${CURRENT_VERSION}`;
  const version = tagName.replace(/^v/i, '');
  const draft = data.draft === true;
  const prerelease = data.prerelease === true || isPrereleaseVersion(version);
  const htmlUrl = typeof data.html_url === 'string' && isSafeGitHubDownloadUrl(data.html_url)
    ? data.html_url
    : GITHUB_RELEASES_URL;

  return {
    version,
    tagName,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : `Release ${tagName}`,
    publishedAt: typeof data.published_at === 'string' ? data.published_at : '',
    body: typeof data.body === 'string' && data.body.trim() ? data.body : 'No release notes provided.',
    htmlUrl,
    hasPublishedRelease: !draft,
    draft,
    prerelease,
    channel: prerelease ? 'beta' : 'stable',
    assets,
    checksumUrl:
      typeof checksumAsset?.browser_download_url === 'string'
        ? checksumAsset.browser_download_url
        : undefined,
    updateManifestUrl:
      typeof manifestAsset?.browser_download_url === 'string'
        ? manifestAsset.browser_download_url
        : undefined,
    windowsInstallerUrl: assets.windows?.url,
    macosInstallerUrl: assets.macos?.url,
    linuxInstallerUrl: assets.linux?.url,
  };
}

export function selectLatestReleaseForChannel(
  releases: readonly ReleaseInfo[],
  channel: UpdateChannel,
): ReleaseInfo | null {
  const eligible = releases.filter((rel) => {
    if (!rel.hasPublishedRelease || rel.draft) return false;
    if (channel === 'stable' && rel.prerelease) return false;
    return true;
  });
  if (eligible.length === 0) return null;
  return [...eligible].sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}

export function resolveBestAssetForPlatform(
  assets: Partial<Record<InstallerPlatform, ReleaseAssetCheckEntry>>,
  platform: ClientRuntimePlatform,
  arch: DesktopArch = 'unknown',
): ReleaseAssetCheckEntry | null {
  if (platform === 'windows') return assets.windows?.available ? assets.windows : null;
  if (platform === 'linux') return assets.linux?.available ? assets.linux : null;
  if (platform === 'macos') {
    if (arch === 'arm64' && assets.macosArm64?.available) return assets.macosArm64;
    if (arch === 'x64' && assets.macosX64?.available) return assets.macosX64;
    if (assets.macosArm64?.available) return assets.macosArm64;
    if (assets.macosX64?.available) return assets.macosX64;
    return assets.macos?.available ? assets.macos : null;
  }
  return null;
}

export async function fetchLatestRelease(channel: UpdateChannel = 'stable'): Promise<ReleaseInfo> {
  try {
    const endpoint =
      channel === 'stable'
        ? `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`
        : `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`;
    const res = await fetch(endpoint, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) {
      return buildEmptyReleaseInfo(
        res.status === 404
          ? 'No published release is available on GitHub yet. Use the web app or installable PWA right now.'
          : 'Unable to check GitHub Releases right now.',
      );
    }
    const data = await res.json();
    if (channel === 'stable') {
      if (!data || typeof data !== 'object') {
        return buildEmptyReleaseInfo('No release metadata returned by GitHub.');
      }
      const parsed = parseGitHubReleasePayload(data as Record<string, unknown>);
      return parsed.draft || parsed.prerelease
        ? buildEmptyReleaseInfo('No stable release is published yet.')
        : parsed;
    }
    if (!Array.isArray(data)) {
      return buildEmptyReleaseInfo('No release list returned by GitHub.');
    }
    const list = data
      .filter((rel): rel is Record<string, unknown> => Boolean(rel && typeof rel === 'object'))
      .map((rel) => parseGitHubReleasePayload(rel));
    return (
      selectLatestReleaseForChannel(list, 'beta') ??
      buildEmptyReleaseInfo('No beta or stable releases are published yet.')
    );
  } catch {
    return buildEmptyReleaseInfo('Offline or unable to reach GitHub Releases. The app remains available locally.');
  }
}

export async function fetchReleaseHistory(): Promise<ReleaseInfo[]> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data
      .filter((rel): rel is Record<string, unknown> => Boolean(rel && typeof rel === 'object'))
      .map((rel) => parseGitHubReleasePayload(rel))
      .filter((rel) => !rel.draft);
  } catch {
    return [];
  }
}

export function getAutoUpdateEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const val = localStorage.getItem('designocreate:auto_update_enabled');
  if (val === null) return true;
  return val === 'true';
}

export function setAutoUpdateEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('designocreate:auto_update_enabled', String(enabled));
}

export const getAutoUpdateCheckEnabled = getAutoUpdateEnabled;
export const setAutoUpdateCheckEnabled = setAutoUpdateEnabled;

export function getUpdateChannel(): UpdateChannel {
  if (typeof window === 'undefined') return 'stable';
  const val = localStorage.getItem('designocreate:update_channel');
  return val === 'beta' ? 'beta' : 'stable';
}

export function setUpdateChannel(channel: UpdateChannel): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('designocreate:update_channel', channel);
}

export function getDismissedUpdateVersion(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('designocreate:dismissed_update_version');
}

export function setDismissedUpdateVersion(version: string | null): void {
  if (typeof window === 'undefined') return;
  if (!version) localStorage.removeItem('designocreate:dismissed_update_version');
  else localStorage.setItem('designocreate:dismissed_update_version', version);
}

export function getLastUpdateCheckTime(): number | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('designocreate:last_update_check');
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function setLastUpdateCheckTime(timestamp: number): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('designocreate:last_update_check', String(timestamp));
}

export function getLastUpdateStatusText(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('designocreate:last_update_status');
}

export function setLastUpdateStatusText(text: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('designocreate:last_update_status', text);
}

export function clearLastUpdateStatusText(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('designocreate:last_update_status');
}

function isValidSemverString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const cleaned = value.trim().replace(/^v/i, '');
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(cleaned);
}

/**
 * Resolves the authoritative running app version.
 * On Electron desktop, prefers the live native runtime version from Electron
 * (`app.getVersion()`) over the static web bundle constant so an outdated
 * cached bundle can never mask the newly installed desktop version.
 */
export function resolveInstalledVersion(input?: {
  bundleVersion?: string;
  desktopVersion?: string | null;
  isDesktop?: boolean;
}): string {
  const bundle = isValidSemverString(input?.bundleVersion)
    ? input!.bundleVersion!.trim().replace(/^v/i, '')
    : CURRENT_VERSION;
  if (input?.isDesktop && isValidSemverString(input.desktopVersion)) {
    return input.desktopVersion.trim().replace(/^v/i, '');
  }
  return bundle;
}

export function getInstalledAppVersion(): string {
  if (typeof window === 'undefined') return CURRENT_VERSION;
  const bridge = window.designocreateDesktop;
  return resolveInstalledVersion({
    bundleVersion: CURRENT_VERSION,
    desktopVersion: bridge?.version,
    isDesktop: Boolean(bridge?.isDesktop),
  });
}

export function shouldClearStaleLastStatus(
  savedStatusText: string | null,
  runningVersion: string,
): boolean {
  if (!savedStatusText) return false;
  const availMatch = savedStatusText.match(/Update available:\s*v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/i);
  if (availMatch && compareVersions(runningVersion, availMatch[1]) >= 0) {
    return true;
  }
  const upToDateMatch = savedStatusText.match(/Up to date\s*\(v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\)/i);
  if (upToDateMatch && compareVersions(runningVersion, upToDateMatch[1]) !== 0) {
    return true;
  }
  return false;
}

export function evaluatePostUpdateVerification(input: {
  pending: { fromVersion: string; toVersion: string; markedAt: number };
  runningVersion: string;
  migrationErrors: number;
  projectCount: number;
}): { activated: boolean; message: string; clearStaleStatus: boolean } {
  const { pending, runningVersion, migrationErrors, projectCount } = input;
  const activated = compareVersions(runningVersion, pending.toVersion) >= 0;
  if (!activated) {
    return {
      activated: false,
      clearStaleStatus: false,
      message: `Update to v${pending.toVersion} did not complete. Still running v${runningVersion} — your projects remain safe.`,
    };
  }
  const message =
    migrationErrors > 0
      ? `Updated to v${runningVersion}. ${migrationErrors} project record(s) were preserved untouched for recovery.`
      : `Updated to v${runningVersion} safely — ${projectCount} project(s) verified intact.`;
  return {
    activated: true,
    clearStaleStatus: true,
    message,
  };
}

export function markPendingPostUpdateVerification(fromVersion: string, toVersion: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    'designocreate:pending_update_verify',
    JSON.stringify({ fromVersion, toVersion, markedAt: Date.now() }),
  );
}

export function consumePendingPostUpdateVerification(): {
  fromVersion: string;
  toVersion: string;
  markedAt: number;
} | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('designocreate:pending_update_verify');
    if (!raw) return null;
    localStorage.removeItem('designocreate:pending_update_verify');
    const parsed = JSON.parse(raw) as { fromVersion?: string; toVersion?: string; markedAt?: number };
    if (parsed.fromVersion && parsed.toVersion) {
      return {
        fromVersion: parsed.fromVersion,
        toVersion: parsed.toVersion,
        markedAt: parsed.markedAt ?? Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function isDesktopApp(): boolean {
  return typeof window !== 'undefined' && Boolean(window.designocreateDesktop?.isDesktop);
}

export function detectClientPlatformAndArch(): {
  platform: ClientRuntimePlatform;
  arch: DesktopArch;
} {
  if (typeof window !== 'undefined' && window.designocreateDesktop?.isDesktop) {
    const p = window.designocreateDesktop.platform;
    const rawArch = (window.designocreateDesktop.arch || '').toLowerCase();
    const arch: DesktopArch =
      rawArch.includes('arm64') || rawArch.includes('aarch64')
        ? 'arm64'
        : rawArch.includes('x64') || rawArch.includes('x86_64') || rawArch.includes('amd64')
          ? 'x64'
          : 'unknown';
    if (p === 'win32') return { platform: 'windows', arch };
    if (p === 'darwin') return { platform: 'macos', arch };
    if (p === 'linux') return { platform: 'linux', arch };
  }
  if (typeof navigator === 'undefined') return { platform: 'web', arch: 'unknown' };
  const ua = navigator.userAgent.toLowerCase();
  const arch: DesktopArch =
    ua.includes('arm64') || ua.includes('aarch64') || ua.includes('apple silicon')
      ? 'arm64'
      : ua.includes('x86_64') || ua.includes('win64') || ua.includes('wow64') || ua.includes('intel')
        ? 'x64'
        : 'unknown';
  if (ua.includes('win')) return { platform: 'windows', arch };
  if (ua.includes('mac') && !ua.includes('iphone') && !ua.includes('ipad')) {
    return { platform: 'macos', arch };
  }
  if (ua.includes('linux') && !ua.includes('android')) return { platform: 'linux', arch };
  return { platform: 'web', arch: 'unknown' };
}

export function detectClientPlatform(): ClientRuntimePlatform {
  return detectClientPlatformAndArch().platform;
}

function toCheckEntry(asset?: ReleaseAsset): ReleaseAssetCheckEntry | undefined {
  if (!asset) return undefined;
  return {
    available: Boolean(asset.url),
    fileName: asset.name,
    downloadUrl: asset.url,
    sizeBytes: asset.sizeBytes,
    ...(asset.sha256 ? { sha256: asset.sha256 } : {}),
  };
}

export async function checkLatestGitHubRelease(
  currentVersion = APP_VERSION,
  options?: { channel?: UpdateChannel; requirePlatformAsset?: boolean },
): Promise<ReleaseCheckResult> {
  const checkedAt = Date.now();
  const channel: UpdateChannel = options?.channel ?? getUpdateChannel();
  const { platform, arch } = detectClientPlatformAndArch();
  const requirePlatformAsset = options?.requirePlatformAsset ?? isDesktopApp();

  try {
    const endpoint =
      channel === 'stable'
        ? `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`
        : `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=20`;

    const res = await fetch(endpoint, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (res.status === 404) {
      return {
        status: 'no_release',
        channel,
        currentVersion,
        latestVersion: currentVersion,
        tagName: `v${currentVersion}`,
        releaseUrl: GITHUB_RELEASES_URL,
        checkedAt,
        assets: {},
      };
    }
    if (!res.ok) {
      return {
        status: 'error',
        channel,
        currentVersion,
        latestVersion: currentVersion,
        tagName: `v${currentVersion}`,
        releaseUrl: GITHUB_RELEASES_URL,
        checkedAt,
        errorMessage: `GitHub returned ${res.status}`,
        assets: {},
      };
    }

    const rawJson = await res.json();
    let targetRaw: Record<string, unknown> | null = null;
    if (channel === 'stable') {
      if (rawJson && typeof rawJson === 'object' && !Array.isArray(rawJson)) {
        const obj = rawJson as Record<string, unknown>;
        if (obj.draft !== true && obj.prerelease !== true) {
          targetRaw = obj;
        }
      }
    } else if (Array.isArray(rawJson)) {
      const candidates = rawJson.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).draft !== true),
      );
      candidates.sort((a, b) => {
        const va = String(a.tag_name ?? '0.0.0');
        const vb = String(b.tag_name ?? '0.0.0');
        return compareVersions(vb, va);
      });
      targetRaw = candidates[0] ?? null;
    }

    if (!targetRaw) {
      return {
        status: 'no_release',
        channel,
        currentVersion,
        latestVersion: currentVersion,
        tagName: `v${currentVersion}`,
        releaseUrl: GITHUB_RELEASES_URL,
        checkedAt,
        assets: {},
      };
    }

    const initialInfo = parseGitHubReleasePayload(targetRaw);
    const isNewer = compareVersions(currentVersion, initialInfo.version) < 0;
    const desktopFetchText =
      typeof window !== 'undefined' ? window.designocreateDesktop?.updater?.fetchText : undefined;

    let checksums: Map<string, string> | undefined;
    let macSigned: boolean | undefined;
    // Only fetch release asset metadata via Electron main process (browser fetch to
    // github.com/releases/download is blocked by CORS and unnecessary on Web/PWA).
    if (desktopFetchText && isNewer) {
      if (initialInfo.checksumUrl && isSafeGitHubDownloadUrl(initialInfo.checksumUrl)) {
        try {
          const csRes = await desktopFetchText(initialInfo.checksumUrl);
          if (csRes.ok && csRes.text) {
            checksums = parseSha256Sums(csRes.text);
          }
        } catch {
          // Checksum file unavailable; verification will fall back to API digest or report honestly.
        }
      }
      if (initialInfo.updateManifestUrl && isSafeGitHubDownloadUrl(initialInfo.updateManifestUrl)) {
        try {
          const mfRes = await desktopFetchText(initialInfo.updateManifestUrl);
          if (mfRes.ok && mfRes.text) {
            const mf = JSON.parse(mfRes.text) as { macSigned?: unknown };
            if (typeof mf.macSigned === 'boolean') macSigned = mf.macSigned;
          }
        } catch {
          // Ignore optional metadata fetch failure
        }
      }
    }

    const info = checksums ? parseGitHubReleasePayload(targetRaw, checksums) : initialInfo;
    const assets: Partial<Record<InstallerPlatform, ReleaseAssetCheckEntry>> = {
      windows: toCheckEntry(info.assets.windows),
      macos: toCheckEntry(info.assets.macos),
      macosArm64: toCheckEntry(info.assets.macosArm64),
      macosX64: toCheckEntry(info.assets.macosX64),
      linux: toCheckEntry(info.assets.linux),
    };

    const matchingDesktopAsset = resolveBestAssetForPlatform(assets, platform, arch);
    let status: ReleaseCheckResult['status'] = isNewer ? 'update_available' : 'up_to_date';
    // Never advertise a desktop update if its required installer asset is missing.
    if (isNewer && requirePlatformAsset && platform !== 'web' && !matchingDesktopAsset) {
      status = 'asset_missing';
    }

    return {
      status,
      channel,
      currentVersion,
      latestVersion: info.version,
      tagName: info.tagName,
      releaseUrl: info.htmlUrl,
      releaseNotes: info.body,
      publishedAt: info.publishedAt,
      prerelease: info.prerelease,
      macSigned,
      checksumUrl: info.checksumUrl,
      updateManifestUrl: info.updateManifestUrl,
      checkedAt,
      assets,
    };
  } catch (err) {
    return {
      status: 'error',
      channel,
      currentVersion,
      latestVersion: currentVersion,
      tagName: `v${currentVersion}`,
      releaseUrl: GITHUB_RELEASES_URL,
      checkedAt,
      errorMessage: err instanceof Error ? err.message : 'Network request failed.',
      assets: {},
    };
  }
}

export async function checkForPwaUpdate(): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return false;
    await reg.update();
    return Boolean(reg.waiting || reg.installing);
  } catch {
    return false;
  }
}

export function applyPwaUpdate(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.getRegistration().then((reg) => {
    const waiting = reg?.waiting;
    if (!waiting) {
      window.location.reload();
      return;
    }
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };
    const timer = window.setTimeout(reloadOnce, 4000);
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        window.clearTimeout(timer);
        reloadOnce();
      },
      { once: true },
    );
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
}
