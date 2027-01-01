#!/usr/bin/env bash
# Captures rendered DOM and browser console for a live URL, and HEAD-checks core assets.
# Usage: bash tools/diagnose_page.sh https://voxvow.github.io/
set -uo pipefail
cd "$(dirname "$0")/.."
URL="${1:-https://voxvow.github.io/}"
BASE="${URL%/}"
mkdir -p .dev/logs
CHROME=$(find .dev/browsers -name chrome -type f 2>/dev/null | head -1)
[[ -x "$CHROME" ]] || { echo "No Chrome binary."; exit 1; }
echo "== asset status =="
for p in "" "/runtime/index.js" "/runtime/runner.js" "/runtime/cruse.js" "/runtime/byok.js" \
         "/js/app.js" "/site.js" "/site-actions.js" "/voice/index.js" \
         "/providers/index.mjs" "/shell/index.mjs" "/agent-manifest.json"; do
  u="${BASE}${p}"
  printf '%s -> %s\n' "$u" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "$u" || echo 000)"
done
echo "== rendering page (headless) =="
"$CHROME" --headless=new --no-sandbox --disable-dev-shm-usage --disable-gpu \
  --virtual-time-budget=20000 --enable-logging=stderr --log-level=0 \
  --dump-dom "$URL" > .dev/logs/page-dom.html 2> .dev/logs/page-console.log || true
echo "DOM bytes: $(wc -c < .dev/logs/page-dom.html)"
for needle in 'id="assistant"' 'vv-nav' 'voxvow-providers' 'data-voxvow-shell'; do
  printf '%-24s %s\n' "$needle" "$(grep -c -- "$needle" .dev/logs/page-dom.html || true)"
done
echo "== console errors (first 30) =="
grep -iE 'uncaught|typeerror|referenceerror|failed to load|net::|cors|404|503' .dev/logs/page-console.log | head -30 || echo "(none matched)"
echo "Saved: .dev/logs/page-dom.html , .dev/logs/page-console.log"
