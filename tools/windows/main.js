/* Island Survival: 100 Days — Windows desktop app (Electron main process).
   Loads the same game files as every other version from app/. The page gets a
   tiny, safe bridge (preload.js): fullscreen / windowed, window size, quit. */
const { app, BrowserWindow, ipcMain, shell, Menu } = require('electron');
const path = require('path');

app.setAppUserModelId('com.islandsurvival.days100');
// prefer the discrete GPU on laptops with two GPUs; keep WebGL2 on older-but-capable drivers
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

if (!app.requestSingleInstanceLock()) app.quit(); // one copy at a time (one save, one session)

let win = null;
function create() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 600,
    backgroundColor: '#0f3b4a', title: 'Island Survival: 100 Days',
    icon: path.join(__dirname, 'build', 'icon.ico'),
    autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // links open in the normal browser; the game window never navigates away from the game
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  const fs = () => win && !win.isDestroyed() && win.webContents.send('island:fullscreen', win.isFullScreen());
  win.on('enter-full-screen', fs); win.on('leave-full-screen', fs);
  // closing the window (X, Alt+F4, SAVE & EXIT, Windows shutdown): the game saves first, then the app closes (max 4 s wait)
  let closing = false;
  win.on('close', (e) => {
    if (closing || !win.webContents || win.webContents.isCrashed()) return;
    e.preventDefault(); closing = true;
    const done = () => { clearTimeout(t); if (win && !win.isDestroyed()) win.destroy(); };
    const t = setTimeout(done, 4000);
    ipcMain.once('island:readyToQuit', done);
    win.webContents.send('island:beforeQuit');
  });
  // a crashed or frozen page is reloaded once; the game then restores from its last save
  let crashes = 0;
  win.webContents.on('render-process-gone', (e, d) => { if (d.reason !== 'clean-exit' && crashes++ < 2) win.reload(); });
  // F11 toggles fullscreen like other PC games (the in-game Display mode setting follows)
  win.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
}
ipcMain.on('island:setFullscreen', (e, on) => { if (win) win.setFullScreen(!!on); });
ipcMain.on('island:setWindowSize', (e, w, h) => {
  if (!win || win.isFullScreen()) return;
  w = Math.max(1024, Math.min(7680, w | 0)); h = Math.max(600, Math.min(4320, h | 0));
  if (win.isMaximized()) win.unmaximize();
  win.setContentSize(w, h); win.center();
});
ipcMain.on('island:quit', () => { if (win) win.close(); else app.quit(); }); // goes through the save-before-close step
ipcMain.on('island:info', (e) => { e.returnValue = { userData: app.getPath('userData'), version: app.getVersion(), electron: process.versions.electron }; });
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
module.exports = { create }; // for the smoke test
