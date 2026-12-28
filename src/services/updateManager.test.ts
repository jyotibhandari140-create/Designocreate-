import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GITHUB_REPO,
  classifyReleaseAssets,
  compareVersions,
  formatBytes,
  parseGitHubReleasePayload,
} from './updateManager';

test('GITHUB_REPO points to jyotibhandari140-create/Designocreate-', () => {
  assert.equal(GITHUB_REPO, 'jyotibhandari140-create/Designocreate-');
});

test('formatBytes formats valid file sizes accurately and rejects invalid sizes', () => {
  assert.equal(formatBytes(0), 'Unknown size');
  assert.equal(formatBytes(-10), 'Unknown size');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1024 * 12), '12.0 KB');
  assert.equal(formatBytes(1024 * 1024 * 48.25), '48.3 MB');
});

test('classifyReleaseAssets detects only genuine binary installer extensions and ignores metadata', () => {
  const assets = classifyReleaseAssets([
    {
      name: 'latest.yml',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/latest.yml',
      size: 320,
    },
    {
      name: 'update.json',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/update.json',
      size: 200,
    },
    {
      name: 'Designocreate-Setup-1.0.0.exe.blockmap',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-Setup-1.0.0.exe.blockmap',
      size: 50000,
    },
    {
      name: 'Designocreate-Setup-1.0.0.exe',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-Setup-1.0.0.exe',
      size: 92_000_000,
    },
    {
      name: 'Designocreate-1.0.0-arm64.dmg',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-1.0.0-arm64.dmg',
      size: 105_000_000,
    },
    {
      name: 'Designocreate-1.0.0.AppImage',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-1.0.0.AppImage',
      size: 98_000_000,
    },
    {
      name: 'Designocreate-1.0.0-debug.apk',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-1.0.0-debug.apk',
      size: 12_000_000,
    },
    {
      name: 'Designocreate-1.0.0-release.apk',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/Designocreate-1.0.0-release.apk',
      size: 11_500_000,
    },
    {
      name: 'malicious.exe',
      browser_download_url: 'https://evil.example.com/malicious.exe',
      size: 1000,
    },
  ]);

  assert.equal(assets.windows?.name, 'Designocreate-Setup-1.0.0.exe');
  assert.equal(assets.macos?.name, 'Designocreate-1.0.0-arm64.dmg');
  assert.equal(assets.macosArm64?.name, 'Designocreate-1.0.0-arm64.dmg');
  assert.equal(assets.linux?.name, 'Designocreate-1.0.0.AppImage');
  assert.equal(assets.android?.name, 'Designocreate-1.0.0-release.apk');
});

test('classifyReleaseAssets returns empty object when no binaries exist', () => {
  const assets = classifyReleaseAssets([
    {
      name: 'update.json',
      browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.0.0/update.json',
      size: 200,
    },
  ]);
  assert.deepEqual(assets, {});
});

test('parseGitHubReleasePayload maps genuine release metadata and asset URLs', () => {
  const info = parseGitHubReleasePayload({
    tag_name: 'v1.2.0',
    name: 'Designocreate 1.2.0',
    published_at: '2026-12-25T10:00:00Z',
    body: 'Release notes here',
    html_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/tag/v1.2.0',
    assets: [
      {
        name: 'Designocreate-1.2.0.apk',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.2.0/Designocreate-1.2.0.apk',
        size: 8_388_608,
      },
    ],
  });

  assert.equal(info.version, '1.2.0');
  assert.equal(info.hasPublishedRelease, true);
  assert.equal(info.assets.android?.formattedSize, '8.0 MB');
  assert.equal(info.windowsInstallerUrl, undefined);
  assert.equal(compareVersions('1.0.0', info.version) < 0, true);
});
