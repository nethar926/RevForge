#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
work=$(mktemp -d "${TMPDIR:-/tmp}/RevForge.XXXXXX")
echo "Retaining archive in $work"
xcodebuild -project RevForge.xcodeproj -scheme RevForge -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$work/RevForge.xcarchive" \
  -allowProvisioningUpdates archive
xcodebuild -exportArchive -archivePath "$work/RevForge.xcarchive" \
  -exportOptionsPlist ExportOptions.plist -exportPath "$work/export" -allowProvisioningUpdates
echo 'Upload finished. Check processing status in TestFlight.'
open 'https://appstoreconnect.apple.com/apps/6849991345/testflight'
