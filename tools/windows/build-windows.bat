@echo off
rem Island Survival: 100 Days - Windows build (Windows 10/11 x64, Node 18+, internet for npm install)
rem Output: release\IslandSurvival100-Setup.exe (installer) and release\IslandSurvival100-Portable.exe
call npm install || exit /b 1
call npx electron-builder --win nsis portable --x64 || exit /b 1
echo.
dir /b release\*.exe
