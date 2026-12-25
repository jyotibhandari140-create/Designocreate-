const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('designocreateDesktop', {
  isDesktop: true,
  platform: process.platform,
});
