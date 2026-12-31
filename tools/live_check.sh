#!/usr/bin/env bash
# Waits until Pages serves all key assets (200), then runs FULL live conformance for both URLs.
# Prevents post-push 503 races. Run AFTER git push: bash tools/live_check.sh
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p .dev/logs
unset CONFORMANCE_OTARI_API_KEY
CHROME=$(find .dev/browsers -name chrome -type f 2>/dev/null | head -1)
if [[ -z "$CHROME" ]]; then
  npx --yes @puppeteer/browsers install chrome@stable --path .dev/browsers
  CHROME=$(find .dev/browsers -name chrome -type f | head -1)
fi
[[ -x "$CHROME" ]] || { echo "No Chrome binary; aborting."; exit 1; }
ASSETS=(
  "https://voxvow.github.io/"
  "https://voxvow.github.io/brand/"
  "https://voxvow.github.io/dev/"
  "https://voxvow.github.io/runtime/cruse.js"
  "https://voxvow.github.io/brand/runtime/cruse.js"
  "https://voxvow.github.io/shell/index.mjs"
  "https://voxvow.github.io/brand/shell/index.mjs"
  "https://voxvow.github.io/dev/shell/index.mjs"
  "https://voxvow.github.io/providers/index.mjs"
  "https://voxvow.github.io/brand/providers/index.mjs"
  "https://voxvow.github.io/dev/providers/index.mjs"
)
ready=0
for i in $(seq 1 24); do
  ready=1
  for u in "${ASSETS[@]}"; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$u" || echo 000)
    if [[ "$code" != "200" ]]; then ready=0; echo "waiting ($i/24): $u -> $code"; break; fi
  done
  [[ "$ready" == "1" ]] && break
  sleep 5
done
if [[ "$ready" != "1" ]]; then echo "Pages not ready after ~2 minutes. Try again later; do not treat as code failure."; exit 1; fi
echo "All assets 200. Running full conformance (key unset -> P2 INFO-skip)..."
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-creator-live.log
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/brand/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-brand-live.log
echo "--- Results (deduped) ---"
grep -h '^Result:' .dev/logs/conformance-creator-live.log .dev/logs/conformance-brand-live.log | sort -u
