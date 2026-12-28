export interface ReleaseAsset {
  name: string;
  url: string;
  sizeBytes: number;
  formattedSize: string;
  contentType?: string;
}

export interface PlatformAssets {
  windows?: ReleaseAsset;
  macos?: ReleaseAsset;
  macosArm64?: ReleaseAsset;
  macosX64?: ReleaseAsset;
  linux?: ReleaseAsset;
  android?: ReleaseAsset;
}

export interface ReleaseInfo {
  version: string;
  tagName: string;
  name: string;
  publishedAt: string;
  body: string;
  htmlUrl: string;
  hasPublishedRelease: boolean;
  assets: PlatformAssets;
  windowsInstallerUrl?: string;
  macosInstallerUrl?: string;
  linuxInstallerUrl?: string;
  androidApkUrl?: string;
}

export const CURRENT_VERSION = '1.2.0';
export const APP_VERSION = CURRENT_VERSION;
export const GITHUB_REPO = 'jyotibhandari140-create/Designocreate-';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO}`;
export const GITHUB_RELEASES_URL = `${GITHUB_REPO_URL}/releases`;

export type InstallerPlatform = 'windows' | 'macos' | 'macosArm64' | 'macosX64' | 'linux' | 'android';

export interface ReleaseAssetCheckEntry {
  available: boolean;
  fileName: string;
  downloadUrl: string;
  sizeBytes: number;
}

export interface ReleaseCheckResult {
  status: 'update_available' | 'up_to_date' | 'no_release' | 'error';
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseUrl: string;
  checksumUrl?: string;
  checkedAt: number;
  errorMessage?: string;
  assets: Partial<Record<InstallerPlatform, ReleaseAssetCheckEntry>>;
}

const METADATA_EXTENSIONS = ['.json', '.yml', '.yaml', '.blockmap', '.sig', '.sha256', '.sha512', '.txt', '.md'];

export function parseSemver(v: string): [number, number, number] {
  const clean = v.replace(/^v/, '').trim();
  const parts = clean.split('.').map((p) => parseInt(p, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareVersions(v1: string, v2: string): number {
  const [a1, b1, c1] = parseSemver(v1);
  const [a2, b2, c2] = parseSemver(v2);
  if (a1 !== a2) return a1 - a2;
  if (b1 !== b2) return b1 - b2;
  return c1 - c2;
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

function isSafeGitHubDownloadUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'github.com';
  } catch {
    return false;
  }
}

export interface RawGitHubAsset {
  name?: unknown;
  browser_download_url?: unknown;
  size?: unknown;
  content_type?: unknown;
}

export function classifyReleaseAssets(rawAssets: unknown): PlatformAssets {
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

    const asset: ReleaseAsset = {
      name: rawName,
      url,
      sizeBytes,
      formattedSize: formatBytes(sizeBytes),
      contentType,
    };

    if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
      // Prefer .exe NSIS installer if both exist, otherwise take first match.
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
      // Prefer .AppImage over .deb if both exist.
      if (!result.linux || (lower.endsWith('.appimage') && !result.linux.name.toLowerCase().endsWith('.appimage'))) {
        result.linux = asset;
      }
    } else if (lower.endsWith('.apk')) {
      // Prefer release APK over debug APK if both exist.
      const isDebug = lower.includes('debug');
      const existingIsDebug = result.android?.name.toLowerCase().includes('debug') ?? true;
      if (!result.android || (!isDebug && existingIsDebug)) {
        result.android = asset;
      }
    }
  }

  return result;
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
    assets: {},
  };
}

export function parseGitHubReleasePayload(data: Record<string, unknown>): ReleaseInfo {
  const assets = classifyReleaseAssets(data.assets);
  const tagName = typeof data.tag_name === 'string' && data.tag_name.trim()
    ? data.tag_name.trim()
    : `v${CURRENT_VERSION}`;
  const version = tagName.replace(/^v/, '');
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
    hasPublishedRelease: true,
    assets,
    windowsInstallerUrl: assets.windows?.url,
    macosInstallerUrl: assets.macos?.url,
    linuxInstallerUrl: assets.linux?.url,
    androidApkUrl: assets.android?.url,
  };
}

export async function fetchLatestRelease(): Promise<ReleaseInfo> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) {
      return buildEmptyReleaseInfo(
        res.status === 404
          ? 'No published release is available on GitHub yet. Use the web app or installable PWA right now.'
          : 'Unable to check GitHub Releases right now.'
      );
    }
    const data = await res.json();
    if (!data || typeof data !== 'object') {
      return buildEmptyReleaseInfo('No release metadata returned by GitHub.');
    }
    return parseGitHubReleasePayload(data as Record<string, unknown>);
  } catch {
    return buildEmptyReleaseInfo('Offline or unable to reach GitHub Releases. The web app remains available locally.');
  }
}

export async function fetchReleaseHistory(): Promise<ReleaseInfo[]> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) {
      return [];
    }
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data
      .filter((rel): rel is Record<string, unknown> => Boolean(rel && typeof rel === 'object'))
      .map((rel) => parseGitHubReleasePayload(rel));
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

export function detectClientPlatform(): InstallerPlatform | 'web' {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('win')) return 'windows';
  if (ua.includes('mac') && !ua.includes('iphone') && !ua.includes('ipad')) return 'macos';
  if (ua.includes('linux') && !ua.includes('android')) return 'linux';
  return 'web';
}

function toCheckEntry(asset?: ReleaseAsset): ReleaseAssetCheckEntry | undefined {
  if (!asset) return undefined;
  return {
    available: Boolean(asset.url),
    fileName: asset.name,
    downloadUrl: asset.url,
    sizeBytes: asset.sizeBytes,
  };
}

export async function checkLatestGitHubRelease(
  currentVersion = APP_VERSION,
): Promise<ReleaseCheckResult> {
  const checkedAt = Date.now();
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (res.status === 404) {
      return {
        status: 'no_release',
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
        currentVersion,
        latestVersion: currentVersion,
        tagName: `v${currentVersion}`,
        releaseUrl: GITHUB_RELEASES_URL,
        checkedAt,
        errorMessage: `GitHub returned ${res.status}`,
        assets: {},
      };
    }
    const data = (await res.json()) as Record<string, unknown>;
    const info = parseGitHubReleasePayload(data);
    const rawAssets = Array.isArray(data.assets) ? (data.assets as RawGitHubAsset[]) : [];
    const checksumAsset = rawAssets.find((a) => {
      const n = typeof a?.name === 'string' ? a.name.toLowerCase() : '';
      const u = typeof a?.browser_download_url === 'string' ? a.browser_download_url : '';
      return (n.includes('sha256') || n.includes('checksum')) && isSafeGitHubDownloadUrl(u);
    });
    const isNewer = compareVersions(currentVersion, info.version) < 0;
    return {
      status: isNewer ? 'update_available' : 'up_to_date',
      currentVersion,
      latestVersion: info.version,
      tagName: info.tagName,
      releaseUrl: info.htmlUrl,
      checksumUrl:
        typeof checksumAsset?.browser_download_url === 'string'
          ? checksumAsset.browser_download_url
          : undefined,
      checkedAt,
      assets: {
        windows: toCheckEntry(info.assets.windows),
        macos: toCheckEntry(info.assets.macos),
        macosArm64: toCheckEntry(info.assets.macosArm64),
        macosX64: toCheckEntry(info.assets.macosX64),
        linux: toCheckEntry(info.assets.linux),
        android: toCheckEntry(info.assets.android),
      },
    };
  } catch (err) {
    return {
      status: 'error',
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
    if (reg?.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  });
}
