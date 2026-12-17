/* The only things the game page may ask the Windows app to do. No file system, no Node. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('islandDesktop', {
  platform: 'windows',
  setFullscreen: (on) => ipcRenderer.send('island:setFullscreen', !!on),
  setWindowSize: (w, h) => ipcRenderer.send('island:setWindowSize', w | 0, h | 0),
  quit: () => ipcRenderer.send('island:quit'),
  onFullscreen: (fn) => ipcRenderer.on('island:fullscreen', (e, on) => fn(!!on)),
  onBeforeQuit: (fn) => ipcRenderer.on('island:beforeQuit', () => fn()),
  readyToQuit: (ok) => ipcRenderer.send('island:readyToQuit', !!ok),
  info: () => ipcRenderer.sendSync('island:info'), // save folder and version, shown in Settings › Performance
});
