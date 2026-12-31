#!/usr/bin/env bash
# Replaces each site's runtime with an UNCHANGED copy of the vendored runtime, verifies, then gates.
set -euo pipefail
cd "$(dirname "$0")/.."
V=vendor/agentic-web/skills/agentify-website/runtime
[[ -d "$V" ]] || { echo "MISSING $V"; exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ); BK=".dev/runtime-backup-$STAMP"; mkdir -p "$BK"
for s in creator brand dev; do
  if [[ -d "sites/$s/runtime" ]]; then
    mkdir -p "$BK/$s"; cp -R "sites/$s/runtime/." "$BK/$s/"
    rm -rf "sites/$s/runtime"; mkdir -p "sites/$s/runtime"; cp -R "$V/." "sites/$s/runtime/"
    if diff -rq "$V" "sites/$s/runtime" >/dev/null; then echo "refreshed+verified sites/$s/runtime (backup $BK/$s)";
    else echo "DRIFT after refresh sites/$s/runtime"; exit 1; fi
  fi
done
bash tools/p7_gate.sh
