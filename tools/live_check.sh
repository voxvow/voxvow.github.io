#!/usr/bin/env bash
# Waits until Pages serves all key assets (200), then runs FULL live conformance for both URLs.
# v2: exits non-zero if either check fails; per-site Result summary; unsets Otari AND OpenAI keys.
# Run AFTER git push: bash tools/live_check.sh
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p .dev/logs
unset CONFORMANCE_OTARI_API_KEY CONFORMANCE_OPENAI_API_KEY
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
echo "All assets 200. Running full conformance (keys unset -> P2 INFO-skip)..."
rc_creator=0; rc_brand=0
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-creator-live.log || rc_creator=$?
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/brand/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-brand-live.log || rc_brand=$?
echo "--- creator (exit $rc_creator) ---"
grep -m1 '^Result:' .dev/logs/conformance-creator-live.log || echo "No Result line found."
echo "--- brand (exit $rc_brand) ---"
grep -m1 '^Result:' .dev/logs/conformance-brand-live.log || echo "No Result line found."
if [[ "$rc_creator" -ne 0 || "$rc_brand" -ne 0 ]]; then
  echo "LIVE CHECK FAILED (creator=$rc_creator brand=$rc_brand). See .dev/logs/conformance-*-live.log."
  exit 1
fi
echo "LIVE CHECK GREEN: both sites PASS."
