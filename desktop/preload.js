const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('qalibDesktop', {
  onUpdate: cb => ipcRenderer.on('update', (e, d) => cb(d)),
  install: () => ipcRenderer.send('install'),
  browse: url => ipcRenderer.send('browse', String(url)),
  fetch: url => ipcRenderer.invoke('fetch', String(url)),
  onDownload: cb => ipcRenderer.on('download', (e, d) => cb(d)),
});
