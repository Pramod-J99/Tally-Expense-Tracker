#!/usr/bin/env bash
# Requires a JDK, zip, unzip, Bundletool and Android platform/build tools 36.
set -euo pipefail
cd "$(dirname "$0")"
bt="${TALLY_TOOLS:-${ANDROID_HOME:-}/build-tools/36.0.0}"
platform="${TALLY_PLATFORM:-${ANDROID_HOME:-}/platforms/android-36/android.jar}"
d8="$bt/lib/d8.jar"
if [[ ! -f "$d8" ]]; then d8="$bt/d8.jar"; fi
: "${BUNDLETOOL:?Set BUNDLETOOL to the path of bundletool-all-1.18.2.jar}"
echo "378b5434cd1378bef6b2bc527b8c7f0ff2584b273830335bce54d6d0813c8584  $BUNDLETOOL" | sha256sum -c -
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work"/{classes,java,module/{dex,manifest},res/drawable-nodpi} ../out
cp ../../src/main/resources/static/assets/tally-512m.png "$work/res/drawable-nodpi/wallet.png"
for f in Bill BillTest; do
  sed 's/tally.preview/tally/' "../../android/$f.java" > "$work/$f.java"
done
javac --release 8 -encoding UTF-8 -d "$work/tests" "$work/Bill.java" "$work/BillTest.java"
java -ea -cp "$work/tests" io.github.pramodj99.tally.BillTest
"$bt/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$bt/aapt2" link --proto-format -I "$platform" --manifest AndroidManifest.xml --java "$work/java" -o "$work/base.apk" "$work/res.zip"
javac --release 8 -encoding UTF-8 -cp "$platform" -d "$work/classes" MainActivity.java Api.java "$work/Bill.java" "$work/java/io/github/pramodj99/tally/R.java"
jar cf "$work/code.jar" -C "$work/classes" .
java -cp "$d8" com.android.tools.r8.D8 --release --min-api 26 --lib "$platform" --output "$work/module/dex" "$work/code.jar"
(cd "$work/module" && unzip -q ../base.apk && mv AndroidManifest.xml manifest/ && zip -q -r ../base.zip .)
out="$PWD/../out/Tally-unsigned.aab"
java -jar "$BUNDLETOOL" build-bundle --modules="$work/base.zip" --output="$out" --overwrite
java -jar "$BUNDLETOOL" validate --bundle="$out"
java -jar "$BUNDLETOOL" dump manifest --bundle="$out"
