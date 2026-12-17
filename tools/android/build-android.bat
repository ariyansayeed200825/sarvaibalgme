@echo off
rem Island Survival: 100 Days - Android build (Windows PC with Android Studio / SDK + JDK 17 + Node 18)
rem Output: IslandSurvival100-debug.apk, IslandSurvival100.apk (signed release), IslandSurvival100.aab (Google Play)
setlocal
if "%ANDROID_HOME%%ANDROID_SDK_ROOT%"=="" (echo Set ANDROID_HOME to your Android SDK folder first, e.g. %%LOCALAPPDATA%%\Android\Sdk& exit /b 1)
call npm install || exit /b 1
if not exist android (call npx cap add android || exit /b 1)
call npx cap sync android || exit /b 1
node scripts\apply-android.js || exit /b 1
pushd android
call gradlew.bat assembleDebug || (popd & exit /b 1)
if exist ..\keystore.properties (
  call gradlew.bat assembleRelease bundleRelease || (popd & exit /b 1)
) else (
  echo No keystore.properties - release APK/AAB skipped. Run create-keystore.bat first.
)
popd
copy /y android\app\build\outputs\apk\debug\app-debug.apk IslandSurvival100-debug.apk >nul
if exist android\app\build\outputs\apk\release\app-release.apk copy /y android\app\build\outputs\apk\release\app-release.apk IslandSurvival100.apk >nul
if exist android\app\build\outputs\bundle\release\app-release.aab copy /y android\app\build\outputs\bundle\release\app-release.aab IslandSurvival100.aab >nul
echo.
dir /b IslandSurvival100*.apk IslandSurvival100*.aab
