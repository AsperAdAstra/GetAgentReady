#!/usr/bin/env bash
# build.sh — Package GetAgentReady for Chrome Web Store submission
# Usage: ./build.sh [version]
# Output: dist/getagentready-<version>.zip

set -euo pipefail

VERSION="${1:-$(node -p "require('./manifest.json').version")}"
DIST_DIR="dist"
ZIP_NAME="getagentready-${VERSION}.zip"

echo "📦  Building GetAgentReady v${VERSION}..."

# Clean and recreate dist dir
rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}"

# Files/dirs to include in the extension zip
INCLUDE=(
  manifest.json
  icons
  background
  content
  audit
  shared
  popup
  devtools
  options
)

# Create the zip from the project root, only including extension files
zip -r "${DIST_DIR}/${ZIP_NAME}" "${INCLUDE[@]}" \
  --exclude "*.DS_Store" \
  --exclude "__MACOSX/*"

echo "✅  Done: ${DIST_DIR}/${ZIP_NAME}"
echo ""
echo "   $(du -sh "${DIST_DIR}/${ZIP_NAME}" | cut -f1)  ${ZIP_NAME}"
echo ""
echo "Next: upload ${DIST_DIR}/${ZIP_NAME} at"
echo "      https://chrome.google.com/webstore/devconsole"
