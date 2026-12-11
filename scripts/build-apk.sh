#!/usr/bin/env bash
# Сборка debug/release APK для TaskFlow Pro (Capacitor)
set -euo pipefail
cd "$(dirname "$0")/.."

MODE="${1:-debug}"

# 1. Обновляем веб-ассеты в www/
rm -rf www && mkdir -p www
cp index.html manifest.json sw.js README.md www/
cp -r js css icons vendor www/
[ -f www/assetlinks.json ] || true

# 2. Синхронизация с Android-проектом
npx cap sync android

# 3. Keystore для release
if [ "$MODE" = "release" ]; then
  if [ ! -f keystore/taskflow.keystore ]; then
    mkdir -p keystore
    keytool -genkeypair -v -keystore keystore/taskflow.keystore \
      -alias taskflow -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "${KEYSTORE_PASSWORD:?Set KEYSTORE_PASSWORD}" \
      -keypass "${KEYSTORE_PASSWORD}" \
      -dname "CN=TaskFlow Pro, OU=Mobile, O=TaskFlow, L=, ST=, C=RU"
    echo "[i] Created keystore/taskflow.keystore — BACK IT UP!"
  fi
  cat >> android/app/build.gradle.tmp <<GRADLE
android {
  signingConfigs { release {
    storeFile file("../../keystore/taskflow.keystore")
    storePassword System.getenv("KEYSTORE_PASSWORD")
    keyAlias "taskflow"
    keyPassword System.getenv("KEYSTORE_PASSWORD")
  }}
  buildTypes { release { signingConfig signingConfigs.release } }
}
GRADLE
  # Примечание: для CI проще задать signing через android/keystore.properties
  rm -f android/app/build.gradle.tmp
fi

# 4. Gradle сборка
cd android
if [ "$MODE" = "release" ]; then
  ./gradlew assembleRelease
  echo "[✔] APK: android/app/build/outputs/apk/release/app-release.apk"
else
  ./gradlew assembleDebug
  echo "[✔] APK: android/app/build/outputs/apk/debug/app-debug.apk"
fi
