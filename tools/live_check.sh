#!/usr/bin/env bash
# Live conformance gate. v3: waits for assets, optional --free-memory, one cooldown retry
# per site, per-site exit codes. Non-zero exit if either site ultimately fails.
# Usage: bash tools/live_check.sh [--free-memory]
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
avail_kb=$(awk '/MemAvailable/{print $2}' /proc/meminfo 2>/dev/null || echo 0)
echo "MemAvailable: $((avail_kb/1024)) MiB"
if [[ "${1:-}" == "--free-memory" ]]; then
  echo "Freeing memory: stopping dev servers and stray headless Chrome..."
  voxvow stop >/dev/null 2>&1 || true
  pkill -f '.dev/browsers/chrome' 2>/dev/null || true
  sleep 3
  avail_kb=$(awk '/MemAvailable/{print $2}' /proc/meminfo 2>/dev/null || echo 0)
  echo "MemAvailable now: $((avail_kb/1024)) MiB"
fi
if (( avail_kb < 700000 )); then
  echo "WARNING: low memory (<700 MiB). Browser checks may time out. Close apps or use --free-memory."
fi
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
[[ "$ready" == "1" ]] || { echo "Pages not ready after ~2 minutes. Retry later; not a code failure."; exit 1; }
echo "All assets 200. Running full conformance (keys unset -> P2 INFO-skip)..."
run_site(){ # name url logbase -> echoes final rc
  local name="$1" url="$2" base="$3" rc=0
  node vendor/agentic-web/conformance/check_site.mjs "$url" --chrome "$CHROME" 2>&1 | tee "${base}.log" || rc=$?
  if [[ $rc -ne 0 ]]; then
    echo "[$name] attempt 1 failed (exit $rc). Cooling down 30s, then one retry."
    sleep 30
    rc=0
    node vendor/agentic-web/conformance/check_site.mjs "$url" --chrome "$CHROME" 2>&1 | tee "${base}-retry.log" || rc=$?
    echo "$rc" > "${base}.rc"; echo "${base}-retry.log" > "${base}.which"
  else
    echo "$rc" > "${base}.rc"; echo "${base}.log" > "${base}.which"
  fi
}
run_site creator "https://voxvow.github.io/"       ".dev/logs/conformance-creator-live"
run_site brand   "https://voxvow.github.io/brand/" ".dev/logs/conformance-brand-live"
rc_creator=$(cat .dev/logs/conformance-creator-live.rc)
rc_brand=$(cat .dev/logs/conformance-brand-live.rc)
echo "--- creator (exit $rc_creator) ---"; grep -m1 '^Result:' "$(cat .dev/logs/conformance-creator-live.which)" || echo "No Result line."
echo "--- brand (exit $rc_brand) ---";     grep -m1 '^Result:' "$(cat .dev/logs/conformance-brand-live.which)"   || echo "No Result line."
if [[ "$rc_creator" -ne 0 || "$rc_brand" -ne 0 ]]; then
  echo "LIVE CHECK FAILED (creator=$rc_creator brand=$rc_brand). Run: bash tools/diagnose_page.sh <failing-url>"
  exit 1
fi
echo "LIVE CHECK GREEN: both sites PASS."
