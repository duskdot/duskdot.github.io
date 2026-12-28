#!/bin/sh
# Redraws icons/share.png (the link preview picture) from design/share.html.
# Needs Chrome and the dev server on 127.0.0.1:8123 (python3 scripts/dev-server.py).
set -e
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PROFILE="$(mktemp -d)"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --window-size=1200,630 --virtual-time-budget=4000 --user-data-dir="$PROFILE" \
  --screenshot="$(dirname "$0")/../icons/share.png" http://127.0.0.1:8123/design/share.html 2>/dev/null
rm -rf "$PROFILE"
echo "drew icons/share.png"
