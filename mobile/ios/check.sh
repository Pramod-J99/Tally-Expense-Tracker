#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
swiftc Tally/Amounts.swift ../tests/main.swift -o "$RUNNER_TEMP/money"
"$RUNNER_TEMP/money"
bash prepare.sh
mkdir -p ../out
xcodebuild -project Tally.xcodeproj -scheme Tally -configuration Release -destination 'generic/platform=iOS' -archivePath "$RUNNER_TEMP/Tally.xcarchive" CODE_SIGNING_ALLOWED=NO archive -quiet
ditto -c -k --keepParent "$RUNNER_TEMP/Tally.xcarchive" ../out/Tally-unsigned.xcarchive.zip
zip -qr ../out/Tally-Xcode.zip Tally Tally.xcodeproj project.yml
