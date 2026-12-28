import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GITHUB_REPO,
  classifyReleaseAssets,
  compareVersions,
  computeSha256Hex,
  evaluatePostUpdateVerification,
  formatBytes,
  isPrereleaseVersion,
  parseGitHubReleasePayload,
  parseSha256Sums,
  resolveBestAssetForPlatform,
  resolveInstalledVersion,
  selectLatestReleaseForChannel,
  shouldClearStaleLastStatus,
  verifyPackageIntegrity,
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

test('compareVersions handles stable and prerelease semantic versions accurately', () => {
  assert.equal(compareVersions('1.2.0', '1.2.1') < 0, true);
  assert.equal(compareVersions('1.2.0-beta.1', '1.2.0') < 0, true);
  assert.equal(compareVersions('1.2.0-beta.1', '1.2.0-beta.2') < 0, true);
  assert.equal(compareVersions('1.3.0-alpha.1', '1.2.9') > 0, true);
  assert.equal(isPrereleaseVersion('1.3.0-beta.1'), true);
  assert.equal(isPrereleaseVersion('1.3.0'), false);
});

test('classifyReleaseAssets accepts Windows, macOS ARM64/x64, Linux and excludes metadata, untrusted URLs, and Android APKs', () => {
  const checksums = parseSha256Sums(
    `${'a'.repeat(64)}  Designocreate-Setup-1.3.0.exe\n${'b'.repeat(64)} *Designocreate-1.3.0-arm64.dmg\n`,
  );
  const assets = classifyReleaseAssets(
    [
      {
        name: 'latest.yml',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/latest.yml',
        size: 320,
      },
      {
        name: 'Designocreate-Setup-1.3.0.exe',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/Designocreate-Setup-1.3.0.exe',
        size: 92_000_000,
      },
      {
        name: 'Designocreate-1.3.0-arm64.dmg',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/Designocreate-1.3.0-arm64.dmg',
        size: 105_000_000,
      },
      {
        name: 'Designocreate-1.3.0-x64.dmg',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/Designocreate-1.3.0-x64.dmg',
        size: 108_000_000,
      },
      {
        name: 'Designocreate-1.3.0.AppImage',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/Designocreate-1.3.0.AppImage',
        size: 98_000_000,
      },
      {
        name: 'Designocreate-1.3.0-release.apk',
        browser_download_url: 'https://github.com/jyotibhandari140-create/Designocreate-/releases/download/v1.3.0/Designocreate-1.3.0-release.apk',
        size: 11_500_000,
      },
      {
        name: 'malicious.exe',
        browser_download_url: 'https://evil.example.com/malicious.exe',
        size: 1000,
      },
    ],
    checksums,
  );

  assert.equal(assets.windows?.name, 'Designocreate-Setup-1.3.0.exe');
  assert.equal(assets.windows?.sha256, 'a'.repeat(64));
  assert.equal(assets.macosArm64?.name, 'Designocreate-1.3.0-arm64.dmg');
  assert.equal(assets.macosArm64?.sha256, 'b'.repeat(64));
  assert.equal(assets.macosX64?.name, 'Designocreate-1.3.0-x64.dmg');
  assert.equal(assets.linux?.name, 'Designocreate-1.3.0.AppImage');
  assert.equal('android' in assets, false);
});

test('selectLatestReleaseForChannel ignores drafts and prereleases on stable channel', () => {
  const stable = parseGitHubReleasePayload({ tag_name: 'v1.2.0', draft: false, prerelease: false, assets: [] });
  const beta = parseGitHubReleasePayload({ tag_name: 'v1.3.0-beta.1', draft: false, prerelease: true, assets: [] });
  const draft = parseGitHubReleasePayload({ tag_name: 'v2.0.0', draft: true, prerelease: false, assets: [] });

  assert.equal(selectLatestReleaseForChannel([draft, beta, stable], 'stable')?.version, '1.2.0');
  assert.equal(selectLatestReleaseForChannel([draft, beta, stable], 'beta')?.version, '1.3.0-beta.1');
});

test('resolveBestAssetForPlatform matches OS and CPU architecture cleanly', () => {
  const map = {
    macosArm64: { available: true, fileName: 'arm64.dmg', downloadUrl: 'https://github.com/a', sizeBytes: 10 },
    macosX64: { available: true, fileName: 'x64.dmg', downloadUrl: 'https://github.com/b', sizeBytes: 10 },
  };
  assert.equal(resolveBestAssetForPlatform(map, 'macos', 'arm64')?.fileName, 'arm64.dmg');
  assert.equal(resolveBestAssetForPlatform(map, 'macos', 'x64')?.fileName, 'x64.dmg');
  assert.equal(resolveBestAssetForPlatform(map, 'windows', 'x64'), null);
});

test('verifyPackageIntegrity verifies SHA-256 and rejects truncated or corrupted packages', async () => {
  const payload = new TextEncoder().encode('designocreate-update-bytes').buffer;
  const expected = await computeSha256Hex(payload);

  const ok = await verifyPackageIntegrity({
    buffer: payload,
    expectedSha256: expected,
    expectedSizeBytes: payload.byteLength,
  });
  assert.equal(ok.ok, true);

  const wrongSize = await verifyPackageIntegrity({
    buffer: payload,
    expectedSha256: expected,
    expectedSizeBytes: payload.byteLength + 10,
  });
  assert.equal(wrongSize.ok, false);

  const wrongHash = await verifyPackageIntegrity({
    buffer: payload,
    expectedSha256: '0'.repeat(64),
    expectedSizeBytes: payload.byteLength,
  });
  assert.equal(wrongHash.ok, false);
});

test('resolveInstalledVersion prefers live Electron runtime version on desktop and bundle version on Web/PWA', () => {
  // Completed desktop update (1.2.0 -> 1.2.1): native runtime reports 1.2.1 even if bundle is stale 1.2.0
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.0', desktopVersion: '1.2.1', isDesktop: true }),
    '1.2.1',
  );
  // Failed desktop update (native runtime still 1.2.0): displays actual 1.2.0, not target/bundle 1.2.1
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.1', desktopVersion: '1.2.0', isDesktop: true }),
    '1.2.0',
  );
  // Web/PWA ignores any stray desktopVersion value and uses bundle version
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.1', desktopVersion: '1.2.0', isDesktop: false }),
    '1.2.1',
  );
  // Invalid or empty desktop version falls back safely to valid bundle version
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.1', desktopVersion: '', isDesktop: true }),
    '1.2.1',
  );
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.1', desktopVersion: 'not-semver', isDesktop: true }),
    '1.2.1',
  );
  // Leading "v" prefix normalized cleanly
  assert.equal(
    resolveInstalledVersion({ bundleVersion: '1.2.0', desktopVersion: 'v1.2.1', isDesktop: true }),
    '1.2.1',
  );
});

test('evaluatePostUpdateVerification distinguishes completed activation from failed or incomplete updates', () => {
  const pending = { fromVersion: '1.2.0', toVersion: '1.2.1', markedAt: 1000 };

  const completed = evaluatePostUpdateVerification({
    pending,
    runningVersion: '1.2.1',
    migrationErrors: 0,
    projectCount: 4,
  });
  assert.equal(completed.activated, true);
  assert.equal(completed.clearStaleStatus, true);
  assert.match(completed.message, /Updated to v1\.2\.1/);
  assert.match(completed.message, /4 project\(s\)/);

  const completedWithMigError = evaluatePostUpdateVerification({
    pending,
    runningVersion: '1.2.1',
    migrationErrors: 1,
    projectCount: 4,
  });
  assert.equal(completedWithMigError.activated, true);
  assert.equal(completedWithMigError.clearStaleStatus, true);
  assert.match(completedWithMigError.message, /1 project record\(s\)/);

  const failed = evaluatePostUpdateVerification({
    pending,
    runningVersion: '1.2.0',
    migrationErrors: 0,
    projectCount: 4,
  });
  assert.equal(failed.activated, false);
  assert.equal(failed.clearStaleStatus, false);
  assert.match(failed.message, /did not complete/i);
  assert.match(failed.message, /Still running v1\.2\.0/);
});

test('shouldClearStaleLastStatus clears outdated update prompts without hiding newer available releases', () => {
  // Already updated to 1.2.1 -> clear stale "Update available: v1.2.1" and older
  assert.equal(shouldClearStaleLastStatus('Update available: v1.2.1', '1.2.1'), true);
  assert.equal(shouldClearStaleLastStatus('Update available: v1.2.0', '1.2.1'), true);
  // Old "Up to date (v1.2.0)" when now running 1.2.1 -> clear
  assert.equal(shouldClearStaleLastStatus('Up to date (v1.2.0)', '1.2.1'), true);
  // Matching "Up to date (v1.2.1)" -> keep
  assert.equal(shouldClearStaleLastStatus('Up to date (v1.2.1)', '1.2.1'), false);
  // Genuine newer release available -> keep
  assert.equal(shouldClearStaleLastStatus('Update available: v1.2.2', '1.2.1'), false);
  // Null/empty -> false
  assert.equal(shouldClearStaleLastStatus(null, '1.2.1'), false);
});

