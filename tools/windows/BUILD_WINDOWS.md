# Island Survival: 100 Days — Windows build

This folder is the **Windows desktop app project**. It wraps the same game files as the
Android version (`app/`) in an [Electron](https://www.electronjs.org) window and packages it
with [electron-builder](https://www.electron.build).

## What you need (once)
| Tool | Version |
|---|---|
| Windows 10/11 x64 (recommended build machine) | — |
| Node.js | 18 or newer (from nodejs.org) |
| Internet access during `npm install` | downloads Electron (~100 MB) and electron-builder |

(Building the Windows installer on Linux/macOS also works but needs Wine for the icon/version
resource step.)

## Run and build
```bat
npm install
npm start                 :: runs the game in the desktop window (development)
build-windows.bat         :: → release\IslandSurvival100-Setup.exe     (installer)
                          ::   release\IslandSurvival100-Portable.exe  (no install)
```
The installer lets the player choose the folder and creates Desktop and Start-menu shortcuts.
Saves live in `%APPDATA%\Island Survival 100 Days` (shown in Settings › Performance) and are kept when the game is uninstalled.
Closing the window (X, Alt+F4, SAVE & EXIT, Windows shutdown) saves the game first. If the page ever crashes it reloads and continues from the last save.

## Code signing (optional, recommended for public release)
Without a code-signing certificate Windows SmartScreen shows "unknown publisher".
Set `CSC_LINK` (path to .pfx) and `CSC_KEY_PASSWORD` before `npm run dist:win` to sign.

## Runtime dependencies
None for players: Electron bundles Chromium (WebGL 2) and its runtime. A GPU driver with
OpenGL / DirectX 11 support is required (practically every PC since 2012).

## Multiplayer server
Set at build time (`node tools/build.js --server wss://your.domain/ws`) or in the game under
**Account › server**.
