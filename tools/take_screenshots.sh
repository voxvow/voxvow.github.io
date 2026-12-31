#!/usr/bin/env bash
# Captures public-page screenshots (desktop + mobile) with the installed headless Chrome.
# Interactive states (signed-in tabs, ✓ models, confirm card, consent card) must be captured manually.
set -uo pipefail
cd "$(dirname "$0")/.."
CHROME=$(find .dev/browsers -name chrome -type f 2>/dev/null | head -1)
if [[ -z "$CHROME" ]]; then
  npx --yes @puppeteer/browsers install chrome@stable --path .dev/browsers
  CHROME=$(find .dev/browsers -name chrome -type f | head -1)
fi
[[ -x "$CHROME" ]] || { echo "No Chrome binary; aborting."; exit 1; }
mkdir -p .dev/shots
shoot(){ # name url width height
  if "$CHROME" --headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu --hide-scrollbars \
      --window-size="$3,$4" --virtual-time-budget=10000 \
      --screenshot=".dev/shots/$1.png" "$2" >/dev/null 2>&1; then
    echo "OK .dev/shots/$1.png ($3x$4)"
  else
    echo "FAILED $1"
  fi
}
shoot creator-desktop "https://voxvow.github.io/"        1440 900
shoot creator-mobile  "https://voxvow.github.io/"        390 844
shoot brand-desktop   "https://voxvow.github.io/brand/"  1440 900
shoot brand-mobile    "https://voxvow.github.io/brand/"  390 844
shoot dev-desktop     "https://voxvow.github.io/dev/"    1440 900
shoot dev-mobile      "https://voxvow.github.io/dev/"    390 844
echo "Done. Files in .dev/shots/ (gitignored). Pick the best for Devpost; capture interactive states manually."
