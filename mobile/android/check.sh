#!/usr/bin/env bash
# A throwaway signing identity verifies packaging. Never use for public uploads.
set -eu
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
export TEST_PASSWORD="$(openssl rand -hex 24)"
keytool -genkeypair -alias test -keystore "$work/test.p12" -storetype PKCS12 -storepass:env TEST_PASSWORD -keypass:env TEST_PASSWORD -keyalg RSA -keysize 3072 -validity 365 -dname "CN=Tally temporary QA"
jarsigner -keystore "$work/test.p12" -storepass:env TEST_PASSWORD -signedjar "$work/qa.aab" ../out/Tally-unsigned.aab test
jarsigner -verify -strict -keystore "$work/test.p12" -storepass:env TEST_PASSWORD "$work/qa.aab" test
printf "%s" "$TEST_PASSWORD" > "$work/pw"
java -jar "$BUNDLETOOL" build-apks --bundle="$work/qa.aab" --output="$work/test.apks" --mode=universal --ks="$work/test.p12" --ks-key-alias=test --ks-pass=file:"$work/pw"
unzip -p "$work/test.apks" universal.apk > ../out/Tally-QA.apk
java -jar "${APKSIGNER:-$ANDROID_HOME/build-tools/36.0.0/lib/apksigner.jar}" verify --verbose ../out/Tally-QA.apk
