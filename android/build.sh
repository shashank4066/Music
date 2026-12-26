#!/usr/bin/env bash
# Builds Music.apk from the packaged web app using only the Android command-line tools.
# Needs a JDK (17+), an Android SDK with platform android-35 and build-tools 35.0.0, and zip.
# Usage: bash android/build.sh [output-dir]   (default: build/android)
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
tools="$sdk/build-tools/35.0.0"
platform="$sdk/platforms/android-35/android.jar"
out="${1:-$root/build/android}"

if [ -n "${JAVA_HOME:-}" ]; then
  javac="$JAVA_HOME/bin/javac"; jar="$JAVA_HOME/bin/jar"; java="$JAVA_HOME/bin/java"; keytool="$JAVA_HOME/bin/keytool"
else
  javac=javac; jar=jar; java=java; keytool=keytool
fi
[ -x "$tools/aapt2" ] || { echo "aapt2 missing at $tools/aapt2" >&2; exit 1; }
[ -f "$platform" ] || { echo "android.jar missing at $platform" >&2; exit 1; }

rm -rf "$out"
mkdir -p "$out/res/drawable-nodpi" "$out/classes" "$out/dex"
cp "$root/docs/icon192.png" "$out/res/drawable-nodpi/music.png"

"$tools/aapt2" compile --dir "$out/res" -o "$out/res.zip"
"$tools/aapt2" link --version-code "${GITHUB_RUN_NUMBER:-3}" -I "$platform" --manifest "$root/android/AndroidManifest.xml" -A "$root/docs" -o "$out/base.apk" "$out/res.zip"
"$javac" --release 8 -encoding UTF-8 -classpath "$platform" -d "$out/classes" "$root/android/MainActivity.java"
"$jar" cf "$out/classes.jar" -C "$out/classes" .
"$java" -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$platform" --output "$out/dex" "$out/classes.jar"
"$jar" uf "$out/base.apk" -C "$out/dex" classes.dex
"$tools/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"

# Test-signing key only, matching build.ps1. Use a private keystore for any store release.
if [ ! -f "$out/debug.keystore" ]; then
  "$keytool" -genkeypair -storetype JKS -keystore "$out/debug.keystore" -storepass android -keypass android \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 9000 -dname 'CN=Android Debug,O=Android,C=US'
fi
"$java" -jar "$tools/lib/apksigner.jar" sign --ks "$out/debug.keystore" --ks-pass pass:android --out "$out/Music.apk" "$out/aligned.apk"
"$java" -jar "$tools/lib/apksigner.jar" verify --verbose "$out/Music.apk"
echo "Built $out/Music.apk"
