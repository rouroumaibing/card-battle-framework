const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isElectron: true,
  readAsset: (rel) => ipcRenderer.invoke('cf:read-asset', rel),
  getAppRoot: () => ipcRenderer.invoke('cf:get-app-root'),
});