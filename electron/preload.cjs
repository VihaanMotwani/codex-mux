const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('codexMuxNative', Object.freeze({
  loadState: () => ipcRenderer.invoke('codex-mux:state-load'),
  saveState: (serialized) => ipcRenderer.invoke('codex-mux:state-save', serialized),
}))
