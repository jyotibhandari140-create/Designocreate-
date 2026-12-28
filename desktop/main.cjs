const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const path = require('node:path');

const APP_SCHEME = 'app';
const APP_HOST = 'designocreate';
const WEB_DIST = path.join(__dirname, 'web-dist');

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

// Register a privileged secure scheme so WebCodecs, WebGL, Clipboard, and IndexedDB
// operate in a stable secure context across desktop app updates.
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;
let activeDownloadRequest = null;
let activeDownloadPartPath = null;

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isAllowedUpdateUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function getUpdatesRootDir() {
  const dir = path.join(app.getPath('userData'), 'updates');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getUpdateStatePath() {
  return path.join(getUpdatesRootDir(), 'state.json');
}

function readUpdateState() {
  try {
    const raw = fs.readFileSync(getUpdateStatePath(), 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeUpdateState(patch) {
  try {
    const next = { ...readUpdateState(), ...patch, updatedAt: Date.now() };
    fs.writeFileSync(getUpdateStatePath(), JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function sanitizeSegment(segment) {
  return String(segment || '').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function resolveSafeStagingPath(version, fileName) {
  const stagingBase = path.resolve(getUpdatesRootDir(), 'staging');
  const safeVersion = sanitizeSegment(version);
  const safeFile = sanitizeSegment(fileName);
  const target = path.resolve(stagingBase, safeVersion, safeFile);
  if (!target.startsWith(stagingBase + path.sep)) {
    throw new Error('Rejected unsafe update staging path.');
  }
  return target;
}

function isInsideStagingDir(filePath) {
  const stagingBase = path.resolve(getUpdatesRootDir(), 'staging');
  const resolved = path.resolve(String(filePath || ''));
  return resolved.startsWith(stagingBase + path.sep);
}

function detectSigningStatus() {
  if (process.platform === 'darwin') {
    // Honest status: packaged unsigned builds require Gatekeeper confirmation on macOS.
    return app.isPackaged ? 'unsigned_requires_gatekeeper' : 'not_applicable';
  }
  return 'not_applicable';
}

function emitProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('designocreate:update-progress', payload);
  }
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
  });
}

function downloadFileWithRedirects(url, destPath, expectedSizeBytes, onBytes, redirectCount = 0) {
  return new Promise((resolve, reject) => {
    if (redirectCount > 5) {
      return reject(new Error('Too many redirects while downloading update.'));
    }
    if (!isAllowedUpdateUrl(url)) {
      return reject(new Error('Blocked untrusted update download URL.'));
    }

    const req = https.get(
      url,
      { headers: { 'User-Agent': `Designocreate/${app.getVersion()}` } },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, url).toString();
          downloadFileWithRedirects(nextUrl, destPath, expectedSizeBytes, onBytes, redirectCount + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`Update server returned HTTP ${res.statusCode}.`));
        }

        const totalBytes = Number(res.headers['content-length']) || expectedSizeBytes || 0;
        let receivedBytes = 0;
        const tempPath = `${destPath}.part`;
        activeDownloadPartPath = tempPath;
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        const fileStream = fs.createWriteStream(tempPath);

        res.on('data', (chunk) => {
          receivedBytes += chunk.length;
          onBytes(receivedBytes, totalBytes);
        });
        res.on('error', (err) => {
          fileStream.destroy();
          fs.rmSync(tempPath, { force: true });
          activeDownloadPartPath = null;
          reject(err);
        });
        fileStream.on('error', (err) => {
          fs.rmSync(tempPath, { force: true });
          activeDownloadPartPath = null;
          reject(err);
        });
        fileStream.on('finish', () => {
          fileStream.close(() => {
            try {
              fs.renameSync(tempPath, destPath);
              activeDownloadPartPath = null;
              resolve({ receivedBytes, totalBytes });
            } catch (err) {
              fs.rmSync(tempPath, { force: true });
              activeDownloadPartPath = null;
              reject(err);
            }
          });
        });

        res.pipe(fileStream);
      },
    );

    activeDownloadRequest = req;
    req.setTimeout(60000, () => {
      req.destroy(new Error('Update download timed out due to inactivity.'));
    });
    req.on('error', (err) => {
      fs.rmSync(`${destPath}.part`, { force: true });
      activeDownloadPartPath = null;
      reject(err);
    });
  });
}

function registerUpdaterIpc() {
  ipcMain.on('designocreate:get-app-version', (event) => {
    event.returnValue = app.getVersion();
  });

  ipcMain.handle('designocreate:updater-get-info', () => {
    const state = readUpdateState();
    return {
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
      previousVersion: state.previousVersion,
      rollbackAvailable: Boolean(state.rollbackPath && fs.existsSync(state.rollbackPath)),
      signingStatus: detectSigningStatus(),
      stagingDir: path.join(getUpdatesRootDir(), 'staging'),
    };
  });

  function fetchSmallTextWithRedirects(url, redirectCount = 0) {
    return new Promise((resolve, reject) => {
      if (redirectCount > 5) return reject(new Error('Too many redirects.'));
      if (!isAllowedUpdateUrl(url)) return reject(new Error('Blocked untrusted metadata URL.'));
      const req = https.get(
        url,
        { headers: { 'User-Agent': `Designocreate/${app.getVersion()}` } },
        (res) => {
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            const nextUrl = new URL(res.headers.location, url).toString();
            fetchSmallTextWithRedirects(nextUrl, redirectCount + 1).then(resolve).catch(reject);
            return;
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`Metadata request returned HTTP ${res.statusCode}.`));
          }
          const chunks = [];
          let total = 0;
          const maxBytes = 256 * 1024;
          res.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
              req.destroy(new Error('Metadata response exceeded size limit.'));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
          res.on('error', reject);
        },
      );
      req.on('error', reject);
      req.setTimeout(15000, () => req.destroy(new Error('Metadata request timed out.')));
    });
  }

  ipcMain.handle('designocreate:updater-fetch-text', async (_event, url) => {
    if (typeof url !== 'string' || !isAllowedUpdateUrl(url)) {
      return { ok: false, error: 'Untrusted metadata URL.' };
    }
    try {
      const text = await fetchSmallTextWithRedirects(url);
      return { ok: true, text };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Unable to fetch release metadata.' };
    }
  });

  ipcMain.handle('designocreate:updater-download', async (_event, payload) => {
    const { version, fileName, downloadUrl, expectedSizeBytes, expectedSha256 } = payload || {};
    if (!version || !fileName || !downloadUrl || !isAllowedUpdateUrl(downloadUrl)) {
      return { ok: false, error: 'Invalid or untrusted update package parameters.' };
    }

    let destPath;
    try {
      destPath = resolveSafeStagingPath(version, fileName);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid staging path.' };
    }

    emitProgress({
      phase: 'downloading',
      fileName,
      receivedBytes: 0,
      totalBytes: expectedSizeBytes || 0,
      percent: 0,
      signingStatus: detectSigningStatus(),
    });

    try {
      await downloadFileWithRedirects(downloadUrl, destPath, expectedSizeBytes || 0, (received, total) => {
        const pct = total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0;
        emitProgress({
          phase: 'downloading',
          fileName,
          receivedBytes: received,
          totalBytes: total,
          percent: pct,
          signingStatus: detectSigningStatus(),
        });
      });

      emitProgress({
        phase: 'verifying',
        fileName,
        receivedBytes: expectedSizeBytes || 0,
        totalBytes: expectedSizeBytes || 0,
        percent: 99,
        signingStatus: detectSigningStatus(),
      });

      const stat = fs.statSync(destPath);
      if (stat.size === 0 || (expectedSizeBytes > 0 && stat.size !== expectedSizeBytes)) {
        fs.rmSync(destPath, { force: true });
        const msg = 'Downloaded update size did not match expected release size. File removed for safety.';
        emitProgress({ phase: 'error', fileName, receivedBytes: 0, totalBytes: 0, percent: 0, errorMessage: msg });
        return { ok: false, error: msg };
      }

      const actualSha256 = await computeFileSha256(destPath);
      if (expectedSha256) {
        const cleanExpected = String(expectedSha256).trim().toLowerCase();
        if (!/^[a-f0-9]{64}$/.test(cleanExpected) || actualSha256 !== cleanExpected) {
          fs.rmSync(destPath, { force: true });
          const msg = 'SHA-256 package verification failed. Corrupted or tampered download discarded.';
          emitProgress({ phase: 'error', fileName, receivedBytes: 0, totalBytes: 0, percent: 0, errorMessage: msg });
          return { ok: false, error: msg };
        }
      }

      writeUpdateState({
        stagedVersion: version,
        stagedPath: destPath,
        stagedSha256: actualSha256,
      });

      emitProgress({
        phase: 'ready',
        fileName,
        receivedBytes: stat.size,
        totalBytes: stat.size,
        percent: 100,
        verifiedSha256: actualSha256,
        filePath: destPath,
        signingStatus: detectSigningStatus(),
      });

      return { ok: true, filePath: destPath, verifiedSha256: actualSha256 };
    } catch (err) {
      fs.rmSync(`${destPath}.part`, { force: true });
      fs.rmSync(destPath, { force: true });
      const msg = err instanceof Error ? err.message : 'Download failed.';
      emitProgress({ phase: 'error', fileName, receivedBytes: 0, totalBytes: 0, percent: 0, errorMessage: msg });
      return { ok: false, error: msg };
    } finally {
      activeDownloadRequest = null;
      activeDownloadPartPath = null;
    }
  });

  ipcMain.handle('designocreate:updater-cancel', () => {
    if (activeDownloadRequest) {
      activeDownloadRequest.destroy();
      activeDownloadRequest = null;
    }
    if (activeDownloadPartPath) {
      fs.rmSync(activeDownloadPartPath, { force: true });
      activeDownloadPartPath = null;
    }
    emitProgress({ phase: 'idle', receivedBytes: 0, totalBytes: 0, percent: 0 });
  });

  ipcMain.handle('designocreate:updater-install', async (_event, payload) => {
    const { backupConfirmed, filePath, version, expectedSha256 } = payload || {};
    if (!backupConfirmed) {
      return { ok: false, error: 'Project backup must be confirmed before installing an update.' };
    }
    if (!filePath || !isInsideStagingDir(filePath) || !fs.existsSync(filePath)) {
      return { ok: false, error: 'Verified update package was not found on disk.' };
    }

    const state = readUpdateState();
    const shaToVerify = expectedSha256 || (state.stagedPath === filePath ? state.stagedSha256 : undefined);
    if (shaToVerify) {
      const actual = await computeFileSha256(filePath);
      if (actual !== String(shaToVerify).trim().toLowerCase()) {
        return { ok: false, error: 'Package checksum changed before installation. Update aborted.' };
      }
    }

    emitProgress({
      phase: 'installing',
      fileName: path.basename(filePath),
      receivedBytes: 0,
      totalBytes: 0,
      percent: 100,
      filePath,
      signingStatus: detectSigningStatus(),
    });

    const previousVersion = app.getVersion();

    try {
      // Linux AppImage atomic replace via staging sibling + renameSync to avoid ETXTBSY
      if (process.platform === 'linux' && process.env.APPIMAGE && filePath.toLowerCase().endsWith('.appimage')) {
        const currentAppImage = process.env.APPIMAGE;
        const backupPath = `${currentAppImage}.bak`;
        const tempNewPath = `${currentAppImage}.new`;
        fs.copyFileSync(currentAppImage, backupPath);
        try {
          fs.copyFileSync(filePath, tempNewPath);
          fs.chmodSync(tempNewPath, 0o755);
          fs.renameSync(tempNewPath, currentAppImage);
        } catch (swapErr) {
          fs.rmSync(tempNewPath, { force: true });
          throw swapErr;
        }
        writeUpdateState({ previousVersion, rollbackPath: backupPath, targetVersion: version });

        const child = spawn(currentAppImage, [], { detached: true, stdio: 'ignore' });
        child.unref();
        app.quit();
        return { ok: true, launched: true };
      }

      // Windows NSIS installer or macOS DMG
      writeUpdateState({ previousVersion, rollbackPath: filePath, targetVersion: version });
      const errMsg = await shell.openPath(filePath);
      if (errMsg) {
        return { ok: false, error: errMsg };
      }

      if (process.platform === 'darwin') {
        // Unsigned DMG on macOS opens safely for user drag-and-drop & Gatekeeper review.
        return {
          ok: true,
          launched: true,
          requiresManualOpen: true,
          message:
            'Installer image opened. Drag Designocreate to Applications to finish updating. If macOS shows a Gatekeeper warning for an unsigned build, right-click the app and choose Open.',
        };
      }

      setTimeout(() => app.quit(), 400);
      return { ok: true, launched: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to launch verified installer.',
      };
    }
  });

  ipcMain.handle('designocreate:updater-open-folder', async () => {
    await shell.openPath(getUpdatesRootDir());
  });
}

function resolveDistFile(requestUrl) {
  const parsed = new URL(requestUrl);
  let pathname = decodeURIComponent(parsed.pathname || '/');
  if (pathname === '/' || pathname === '') {
    pathname = '/index.html';
  }
  const candidate = path.resolve(WEB_DIST, `.${pathname}`);
  const rootPrefix = WEB_DIST.endsWith(path.sep) ? WEB_DIST : `${WEB_DIST}${path.sep}`;
  if (!candidate.startsWith(rootPrefix) && candidate !== WEB_DIST) {
    return null;
  }
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  // SPA fallback for extensionless routes.
  if (!path.extname(pathname)) {
    const fallback = path.join(WEB_DIST, 'index.html');
    if (fs.existsSync(fallback)) return fallback;
  }
  return null;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#090D16',
    title: 'Designocreate',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_SCHEME}://${APP_HOST}`)) {
      event.preventDefault();
      if (isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  void mainWindow.loadURL(`${APP_SCHEME}://${APP_HOST}/index.html`);
}

app.whenReady().then(() => {
  protocol.handle(APP_SCHEME, (request) => {
    const filePath = resolveDistFile(request.url);
    if (!filePath) {
      return new Response('Not Found', { status: 404 });
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const data = fs.readFileSync(filePath);
    const baseName = path.basename(filePath).toLowerCase();
    const noCache =
      ext === '.html' || ext === '.json' || ext === '.webmanifest' || baseName === 'sw.js';
    const headers = {
      'Content-Type': contentType,
      ...(noCache ? { 'Cache-Control': 'no-store, no-cache, must-revalidate' } : {}),
    };
    return new Response(data, {
      status: 200,
      headers,
    });
  });

  registerUpdaterIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
