#!/usr/bin/env bash
# HUMAN-ONLY. Run as ONE command: bash tools/realkey_check.sh
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p .dev/logs
CHROME=$(find .dev/browsers -name chrome -type f 2>/dev/null | head -1)
if [[ -z "$CHROME" ]]; then
  npx --yes @puppeteer/browsers install chrome@stable --path .dev/browsers
  CHROME=$(find .dev/browsers -name chrome -type f | head -1)
fi
[[ -x "$CHROME" ]] || { echo "No Chrome binary; aborting."; exit 1; }
KEY=""
while [[ ! "$KEY" =~ ^otk_ ]]; do
  read -rs -p "Otari key (starts with otk_, input hidden): " KEY; echo
  [[ "$KEY" =~ ^otk_ ]] || echo "Expected an otk_… key. Try again (Ctrl+C to abort)."
done
export CONFORMANCE_OTARI_API_KEY="$KEY"
trap 'unset CONFORMANCE_OTARI_API_KEY' EXIT
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-creator-realkey.log
node vendor/agentic-web/conformance/check_site.mjs https://voxvow.github.io/brand/ --chrome "$CHROME" 2>&1 | tee .dev/logs/conformance-brand-realkey.log
echo "--- P2 lines ---"
grep -h 'P2 page.model' .dev/logs/conformance-*-realkey.log || true
echo "Key unset. P2 must read PASS in both logs."
