#!/bin/bash
# Android TV build: the web game (web/) inside a full-screen WebView (android/).
#   tools/android.sh            -> dist/BehindYou-<version>.aab (Google Play) and dist/BehindYou-<version>.apk (sideload/testing)
#   tools/android.sh install IP -> also installs the APK on an Android TV over adb (IP:port of a paired device)
# Signed with the Play upload key in ~/.play-upload-keys/ (see android/app/build.gradle).
set -e
cd "$(dirname "$0")/.."
export JAVA_HOME=${JAVA_HOME:-/opt/homebrew/opt/openjdk@17}
tools/build-web.sh
[ -f android/local.properties ] || echo "sdk.dir=/opt/homebrew/share/android-commandlinetools" > android/local.properties
(cd android && ./gradlew -q bundleRelease assembleRelease)
v=$(grep versionName android/app/build.gradle | sed -E 's/.*"(.*)".*/\1/')
mkdir -p dist
cp android/app/build/outputs/bundle/release/app-release.aab dist/BehindYou-$v.aab
cp android/app/build/outputs/apk/release/app-release.apk dist/BehindYou-$v.apk
ls -la dist/BehindYou-$v.*
if [ "$1" = install ]; then adb -s "$2" install -r dist/BehindYou-$v.apk; fi
