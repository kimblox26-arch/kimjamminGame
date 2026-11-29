const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('game', {
  capture: name => ipcRenderer.invoke('capture', name),
  quit: () => ipcRenderer.send('quit'),
});
