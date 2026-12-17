# Island Survival: 100 Days — Android build

This folder is the **Android app project**. It wraps the same game files as the PC version
(`www/`) in a native Android app with [Capacitor](https://capacitorjs.com).
App id `com.islandsurvival.days100` · landscape · OpenGL ES 3 (WebGL 2) required.

## What you need (once)
| Tool | Version | Why |
|---|---|---|
| Node.js | 18 or newer | runs the Capacitor tools |
| JDK | 17 | Gradle / Android build |
| Android Studio **or** Android SDK command-line tools | SDK Platform 34, Build-Tools 34, Platform-Tools | compiles and signs the APK/AAB |
| An Android phone (USB debugging on) or an emulator | Android 7.0+ (API 24) with WebView 100+ | testing |

Set `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) to the SDK folder.

## Quickest way (Windows PC)
```bat
create-keystore.bat      :: once: your signing key (keytool asks for the passwords)
copy keystore.properties.example keystore.properties   :: type the passwords here (never share this file)
build-android.bat        :: → IslandSurvival100-debug.apk, IslandSurvival100.apk, IslandSurvival100.aab
```
(`create-keystore.sh` / `build-android.sh` on Linux/macOS.)

## What the build sets up
- App name "Island Survival 100 Days", id `com.islandsurvival.days100`, icon, versionName/versionCode
- Landscape (sensorLandscape), fullscreen (system bars hidden, swipe to peek), screen stays on while the game is open
- Back button: closes the open window → opens the pause menu → asks before leaving
- Leaving the app (home button, call, screen off): the game saves and pauses; the next start offers CONTINUE

## Build step by step
```bash
npm install                 # Capacitor 6 + App plugin
npm run add:android         # creates android/ and applies icons, version, permissions, landscape
npm run build:debug         # → android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## Release (Play Store / sideload)
```bash
keytool -genkeypair -v -keystore island100-release.keystore -alias island100 -keyalg RSA -keysize 2048 -validity 10000
cp keystore.properties.example keystore.properties   # fill in the passwords (never commit this file)
npm run build:release
# → android/app/build/outputs/apk/release/app-release.apk   (sideload)
# → android/app/build/outputs/bundle/release/app-release.aab (Google Play)
```
After changing game files run `npm run sync` (copies `www/` and re-applies the settings).

## Multiplayer server
The app talks to the game server over WebSocket. The address is set at build time
(`node tools/build.js --server wss://your.domain/ws`) or in the game under **Account › server**.
Use `wss://` (TLS) for internet servers; plain `ws://` is only allowed for `localhost`,
`10.0.2.2` (emulator → your PC) and `*.local` addresses (see `resources/android/xml/network_security_config.xml`).

## Permissions
INTERNET, ACCESS_NETWORK_STATE (online play, cloud save) and VIBRATE (haptics).
No microphone, location, contacts or storage permission is requested.
