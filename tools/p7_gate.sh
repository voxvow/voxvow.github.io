#!/usr/bin/env bash
# Full gate: sync kits, regenerate+verify networks, run ALL suites, compute counts.
# Appends ONE accurate dated line to CLAUDE.md ONLY on green, and only if not already present.
# Run: bash tools/p7_gate.sh [--fix]
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .dev/logs
rm -f .dev/logs/gate-*-test.log
SKILL=vendor/agentic-web/skills/agentify-website
STAMP=$(date -u +%F)
fail(){ echo "GATE FAILED: $1 (see .dev/logs)" | tee -a .dev/logs/gate-failure.log; exit 1; }
trap 'fail "line $LINENO"' ERR
append_log(){ local line="$1"; grep -qxF -- "$line" CLAUDE.md || printf '%s\n' "$line" >> CLAUDE.md; }
if [[ "${1:-}" == "--fix" ]]; then node tools/fix_hocon_tools.mjs; fi
node tools/sync_providers_kit.mjs
node tools/sync_convo_kit.mjs
node tools/sync_assistant_page.mjs
node tools/sync_pages.mjs
for site in creator brand; do
  hocon="sites/$site/voxvow_$site.hocon"; man="sites/$site/agent-manifest.json"
  node "$SKILL/scripts/build_network.mjs" "$hocon" --manifest "$man" 2>&1 | tee ".dev/logs/gate-$site-regen.log"
  node "$SKILL/scripts/build_network.mjs" "$hocon" --manifest "$man" --check 2>&1 | tee ".dev/logs/gate-$site-build.log"
  if grep -q 'FAILED' ".dev/logs/gate-$site-build.log"; then fail "$site build"; fi
done
node --test "sites/creator/tests/*.test.mjs" 2>&1 | tee .dev/logs/gate-creator-test.log
node --test "sites/brand/tests/*.test.mjs"   2>&1 | tee .dev/logs/gate-brand-test.log
node --test "sites/dev/tests/*.test.mjs"     2>&1 | tee .dev/logs/gate-dev-test.log
node --test "packages/voxvow-voice/tests/*.test.mjs"     2>&1 | tee .dev/logs/gate-voice-test.log
node --test "packages/voxvow-providers/tests/*.test.mjs" 2>&1 | tee .dev/logs/gate-providers-test.log
node --test "packages/voxvow-shell/tests/*.test.mjs"     2>&1 | tee .dev/logs/gate-shell-test.log
node --test "packages/voxvow-convo/tests/*.test.mjs" 2>&1 | tee .dev/logs/gate-convo-test.log
node tools/sync_providers_kit.mjs --check
node tools/sync_convo_kit.mjs --check
node tools/sync_assistant_page.mjs --check
node tools/sync_pages.mjs --check
PASS=$(grep -h '^ℹ pass' .dev/logs/gate-*-test.log | awk '{s+=$3} END{print s+0}')
FAIL=$(grep -h '^ℹ fail' .dev/logs/gate-*-test.log | awk '{s+=$3} END{print s+0}')
[[ "$FAIL" == "0" ]] || fail "tests fail=$FAIL"
trap - ERR
append_log "$(printf -- '- %s: P8.1 gates GREEN — builds --check OK, tests %s/%s pass (fail 0), kits synced. Shell nav root-absolute (subpage 404 fix), dev auth actions hidden, dialog fallback, no example port in placeholder. Brand live 503 was transient deploy timing; verify with tools/live_check.sh after push.' "$STAMP" "$PASS" "$((PASS+FAIL))")"
echo "GATES GREEN ($PASS tests). Human: git diff review -> commit -> push -> bash tools/live_check.sh."
