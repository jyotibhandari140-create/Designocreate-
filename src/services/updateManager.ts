export interface ReleaseInfo {
  version: string;
  tagName: string;
  name: string;
  publishedAt: string;
  body: string;
  htmlUrl: string;
  windowsInstallerUrl?: string;
  macosInstallerUrl?: string;
  linuxInstallerUrl?: string;
  androidApkUrl?: string;
}

export const CURRENT_VERSION = '1.0.0';
export const GITHUB_REPO = 'designocreate/designocreate';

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

export async function fetchLatestRelease(): Promise<ReleaseInfo | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) {
      return {
        version: CURRENT_VERSION,
        tagName: `v${CURRENT_VERSION}`,
        name: `Designocreate v${CURRENT_VERSION} (Stable)`,
        publishedAt: new Date().toISOString(),
        body: 'Current stable release with professional timeline, 4K 60 FPS export, and keyboard shortcuts system.',
        htmlUrl: `https://github.com/${GITHUB_REPO}`,
      };
    }
    const data = await res.json();
    const assets = Array.isArray(data.assets) ? data.assets : [];
    
    let windowsInstallerUrl: string | undefined;
    let macosInstallerUrl: string | undefined;
    let linuxInstallerUrl: string | undefined;
    let androidApkUrl: string | undefined;

    for (const asset of assets) {
      const name = String(asset.name || '').toLowerCase();
      const url = String(asset.browser_download_url || '');
      if (name.endsWith('.exe') || name.includes('setup') || name.includes('win')) {
        windowsInstallerUrl = url;
      } else if (name.endsWith('.dmg') || name.includes('mac')) {
        macosInstallerUrl = url;
      } else if (name.endsWith('.appimage') || name.endsWith('.deb') || name.includes('linux')) {
        linuxInstallerUrl = url;
      } else if (name.endsWith('.apk') || name.includes('android')) {
        androidApkUrl = url;
      }
    }

    return {
      version: String(data.tag_name || CURRENT_VERSION).replace(/^v/, ''),
      tagName: String(data.tag_name || `v${CURRENT_VERSION}`),
      name: String(data.name || `Release ${data.tag_name}`),
      publishedAt: String(data.published_at || new Date().toISOString()),
      body: String(data.body || 'No release notes provided.'),
      htmlUrl: String(data.html_url || `https://github.com/${GITHUB_REPO}`),
      windowsInstallerUrl,
      macosInstallerUrl,
      linuxInstallerUrl,
      androidApkUrl,
    };
  } catch {
    return {
      version: CURRENT_VERSION,
      tagName: `v${CURRENT_VERSION}`,
      name: `Designocreate v${CURRENT_VERSION}`,
      publishedAt: new Date().toISOString(),
      body: 'Offline or connection limited. Running latest local version.',
      htmlUrl: `https://github.com/${GITHUB_REPO}`,
    };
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
      return [
        {
          version: CURRENT_VERSION,
          tagName: `v${CURRENT_VERSION}`,
          name: `Designocreate v${CURRENT_VERSION}`,
          publishedAt: new Date().toISOString(),
          body: 'Initial professional motion graphics release with 4K 60 FPS export and global undo/redo.',
          htmlUrl: `https://github.com/${GITHUB_REPO}`,
        },
      ];
    }
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((rel: any) => ({
      version: String(rel.tag_name || CURRENT_VERSION).replace(/^v/, ''),
      tagName: String(rel.tag_name || ''),
      name: String(rel.name || rel.tag_name || ''),
      publishedAt: String(rel.published_at || ''),
      body: String(rel.body || ''),
      htmlUrl: String(rel.html_url || ''),
    }));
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
