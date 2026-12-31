#!/usr/bin/env bash
# Re-copies the vendored runtime UNCHANGED into each site that has one, then runs the gate.
# This fixes the builder/runtime mismatch (new builder emits toolbox agents; old runtime
# auto-injected website tools -> "Duplicate website tool"). Never edits runtime or vendor.
set -euo pipefail
cd "$(dirname "$0")/.."
V=vendor/agentic-web/skills/agentify-website/runtime
[[ -d "$V" ]] || { echo "MISSING $V"; exit 1; }
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
BK=".dev/runtime-backup-$STAMP"
mkdir -p "$BK"
for s in creator brand dev; do
  if [[ -d "sites/$s/runtime" ]]; then
    mkdir -p "$BK/$s"
    cp -R "sites/$s/runtime/." "$BK/$s/"
    cp -R "$V/." "sites/$s/runtime/"
    echo "refreshed sites/$s/runtime (backup $BK/$s)"
  fi
done
echo "Running full gate..."
bash tools/p7_gate.sh
