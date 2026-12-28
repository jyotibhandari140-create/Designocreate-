const { contextBridge, ipcRenderer } = require('electron');

let appVersion = '';
try {
  appVersion = ipcRenderer.sendSync('designocreate:get-app-version') || '';
} catch {
  appVersion = '';
}

contextBridge.exposeInMainWorld('designocreateDesktop', {
  isDesktop: true,
  platform: process.platform,
  arch: process.arch,
  version: appVersion,
  updater: {
    getInfo: () => ipcRenderer.invoke('designocreate:updater-get-info'),
    download: (payload) => ipcRenderer.invoke('designocreate:updater-download', payload),
    cancelDownload: () => ipcRenderer.invoke('designocreate:updater-cancel'),
    installAndRestart: (payload) => ipcRenderer.invoke('designocreate:updater-install', payload),
    openRollbackFolder: () => ipcRenderer.invoke('designocreate:updater-open-folder'),
    fetchText: (url) => ipcRenderer.invoke('designocreate:updater-fetch-text', url),
    onProgress: (callback) => {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, data) => callback(data);
      ipcRenderer.on('designocreate:update-progress', listener);
      return () => {
        ipcRenderer.removeListener('designocreate:update-progress', listener);
      };
    },
  },
});
