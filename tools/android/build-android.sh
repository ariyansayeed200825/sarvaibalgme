#!/bin/sh
# Island Survival: 100 Days - Android build (Android SDK + JDK 17 + Node 18). Outputs in this folder.
set -e
[ -n "$ANDROID_HOME$ANDROID_SDK_ROOT" ] || { echo "Set ANDROID_HOME to your Android SDK folder first"; exit 1; }
npm install
[ -d android ] || npx cap add android
npx cap sync android
node scripts/apply-android.js
(cd android && ./gradlew assembleDebug && if [ -f ../keystore.properties ]; then ./gradlew assembleRelease bundleRelease; else echo "No keystore.properties - release skipped (run ./create-keystore.sh)"; fi)
cp android/app/build/outputs/apk/debug/app-debug.apk IslandSurvival100-debug.apk
[ -f android/app/build/outputs/apk/release/app-release.apk ] && cp android/app/build/outputs/apk/release/app-release.apk IslandSurvival100.apk
[ -f android/app/build/outputs/bundle/release/app-release.aab ] && cp android/app/build/outputs/bundle/release/app-release.aab IslandSurvival100.aab
ls -la IslandSurvival100*
