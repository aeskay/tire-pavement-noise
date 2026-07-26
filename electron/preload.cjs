const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  openProject: () => ipcRenderer.invoke('dialog:openProject'),
  saveProject: (data, filePath) => ipcRenderer.invoke('dialog:saveProject', data, filePath),
  openRawFile: () => ipcRenderer.invoke('dialog:openRawFile'),
  openRawFiles: () => ipcRenderer.invoke('dialog:openRawFiles'),
  openAudioFile: () => ipcRenderer.invoke('dialog:openAudioFile'),
  transcribeAudio: (params) => ipcRenderer.invoke('transcribeAudio', params),
  onTranscribeProgress: (cb) => ipcRenderer.on('transcribe:progress', (event, data) => cb(data)),
  removeTranscribeProgress: () => ipcRenderer.removeAllListeners('transcribe:progress'),
});
