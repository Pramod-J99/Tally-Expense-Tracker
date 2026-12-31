#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
xcodebuild -project Tally.xcodeproj -scheme Tally -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$RUNNER_TEMP/Build" CODE_SIGNING_ALLOWED=NO build -quiet
device=$(xcrun simctl list devices available -j | python3 -c 'import json,sys; print(next(d["udid"] for items in json.load(sys.stdin)["devices"].values() for d in items if d["name"] in ("iPhone 17 Pro Max","iPhone 16 Pro Max","iPhone 15 Pro Max")))')
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$RUNNER_TEMP/Build/Build/Products/Release-iphonesimulator/Tally.app"
xcrun simctl launch "$device" io.github.pramodj99.tally
sleep 6
xcrun simctl io "$device" screenshot ../out/Tracker.png
xcrun simctl spawn "$device" launchctl list | grep io.github.pramodj99.tally
