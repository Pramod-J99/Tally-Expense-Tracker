#!/bin/bash
set -eu
cd "$(dirname "$0")"
icons="Tally/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$icons"
echo '{"info":{"author":"xcode","version":1}}' > Tally/Assets.xcassets/Contents.json
echo '{"images":[{"filename":"Tally.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$icons/Contents.json"
sips -z 1024 1024 -s format jpeg ../../src/main/resources/static/assets/tally-512m.png --out "$icons/opaque.jpg"
sips -s format png "$icons/opaque.jpg" --out "$icons/Tally.png"
rm "$icons/opaque.jpg"
xcodegen generate
