#!/usr/bin/env bash
# Run with bash from a Linux terminal that has JDK 17 and the Android SDK.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK folder}"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
out="$PWD/out"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{java,classes,dex,res/drawable-nodpi,test} "$out"
cp ../src/main/resources/static/assets/tally-192.png "$work/res/drawable-nodpi/wallet.png"
javac -encoding UTF-8 --release 8 -d "$work/test" Bill.java BillTest.java
java -ea -cp "$work/test" io.github.pramodj99.tally.preview.BillTest
"$tools/aapt2" compile --dir "$work/res" -o "$work/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest AndroidManifest.xml --java "$work/java" \
  -o "$work/package.apk" "$work/resources.zip"
javac -encoding UTF-8 --release 8 -cp "$platform" -d "$work/classes" \
  MainActivity.java Bill.java "$work/java/io/github/pramodj99/tally/preview/R.java"
jar cf "$work/app.jar" -C "$work/classes" .
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/app.jar"
(cd "$work/dex" && zip -q -0 "$work/package.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/package.apk" "$work/aligned.apk"
# One-time preview signature. Never use this identity for a store release.
export PREVIEW_PASS="$(openssl rand -hex 32)"
keytool -genkeypair -alias preview -keystore "$work/test.p12" -storetype PKCS12 \
  -storepass:env PREVIEW_PASS -keypass:env PREVIEW_PASS -keyalg RSA -keysize 3072 \
  -validity 3650 -dname "CN=Tally Android Test Build"
"$tools/apksigner" sign --ks "$work/test.p12" --ks-pass env:PREVIEW_PASS \
  --out "$out/Tally-Preview.apk" "$work/aligned.apk"
cd "$out"
"$tools/apksigner" verify --verbose --print-certs Tally-Preview.apk
"$tools/zipalign" -c 4 Tally-Preview.apk
"$tools/aapt2" dump badging Tally-Preview.apk | grep -E '^(package:|sdkVersion|targetSdkVersion|launchable-activity:)'
sha256sum Tally-Preview.apk | tee SHA256SUMS.txt
