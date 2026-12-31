#!/usr/bin/env bash
# All gates. Regenerates networks, verifies, runs all tests, computes counts,
# appends an ACCURATE dated line to CLAUDE.md (append-only). Run as: bash tools/p7_gate.sh [--fix]
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .dev/logs
SKILL=vendor/agentic-web/skills/agentify-website
STAMP=$(date -u +%F)
fail(){ printf -- '- %s: P7 gate FAILED (%s). See .dev/logs. Sources may be auto-restored. No commit.\n' "$STAMP" "$1" >> CLAUDE.md; exit 1; }
trap 'fail "line $LINENO"' ERR
if [[ "${1:-}" == "--fix" ]]; then node tools/fix_hocon_tools.mjs; fi
node tools/sync_providers_kit.mjs
for site in creator brand; do
  hocon="sites/$site/voxvow_$site.hocon"; man="sites/$site/agent-manifest.json"
  node "$SKILL/scripts/build_network.mjs" "$hocon" --manifest "$man" 2>&1 | tee ".dev/logs/gate-$site-regen.log"
  node "$SKILL/scripts/build_network.mjs" "$hocon" --manifest "$man" --check 2>&1 | tee ".dev/logs/gate-$site-build.log"
  grep -q 'FAILED' ".dev/logs/gate-$site-build.log" && fail "$site build"
done
node --test "sites/creator/tests/*.test.mjs" 2>&1 | tee .dev/logs/gate-creator-test.log
node --test "sites/brand/tests/*.test.mjs"   2>&1 | tee .dev/logs/gate-brand-test.log
node --test "sites/dev/tests/*.test.mjs"     2>&1 | tee .dev/logs/gate-dev-test.log
node --test "packages/voxvow-voice/tests/*.test.mjs"     2>&1 | tee .dev/logs/gate-voice-test.log
node --test "packages/voxvow-providers/tests/*.test.mjs" 2>&1 | tee .dev/logs/gate-providers-test.log
node tools/sync_providers_kit.mjs --check
PASS=$(grep -h '^ℹ pass' .dev/logs/gate-*-test.log | awk '{s+=$3} END{print s+0}')
FAIL=$(grep -h '^ℹ fail' .dev/logs/gate-*-test.log | awk '{s+=$3} END{print s+0}')
[[ "$FAIL" == "0" ]] || fail "tests fail=$FAIL"
trap - ERR
printf -- '- %s: P7 gates GREEN — hocon website_* tools fixed, networks regenerated, builds --check OK, tests %s/%s pass (fail 0), providers kit synced to sites/*/providers. Live re-conformance + real-key P2 pending human deploy.\n' "$STAMP" "$PASS" "$((PASS+FAIL))" >> CLAUDE.md
echo "GATES GREEN ($PASS tests). Human: review git diff, commit, push, then re-run live conformance + bash tools/realkey_check.sh."
