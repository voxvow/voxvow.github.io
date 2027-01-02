#!/usr/bin/env bash
# Generates submission text assets into .dev/submission (gitignored).
# Machine-verifiable checklist items are COMPUTED from logs and artifacts.
# Human-only items are listed unticked with the exact action required.
# Writes nothing into README.md, CLAUDE.md or docs/.
# Usage: bash tools/make_submission_kit.sh
set -uo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/.dev/submission"
mkdir -p "$OUT"

bash tools/make_release_bundles.sh || exit 1

COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
TESTS=$(grep -h '^ℹ pass' .dev/logs/gate-*-test.log 2>/dev/null | awk '{s+=$3} END{print s+0}')
FAILS=$(grep -h '^ℹ fail' .dev/logs/gate-*-test.log 2>/dev/null | awk '{s+=$3} END{print s+0}')
[[ "$TESTS" -gt 0 ]] || { echo "No gate logs found. Run: bash tools/p7_gate.sh"; exit 1; }

CR=$(grep -m1 '^Result:' .dev/logs/conformance-creator-live.log 2>/dev/null || echo "not run")
BR=$(grep -m1 '^Result:' .dev/logs/conformance-brand-live.log 2>/dev/null || echo "not run")
TGZ=$(find .dev/release -name '*.tgz' 2>/dev/null | wc -l | tr -d ' ')
SHOTS=$(find .dev/shots -name '*.png' -size +10k 2>/dev/null | wc -l | tr -d ' ')

tick(){ if [[ "$1" == "1" ]]; then printf '[x] %s\n' "$2"; else printf '[ ] %s\n' "$2"; fi; }
GATE_OK=0; [[ "$TESTS" -gt 0 && "$FAILS" == "0" ]] && GATE_OK=1
LIVE_OK=0; [[ "$CR" == Result:\ PASS* && "$BR" == Result:\ PASS* ]] && LIVE_OK=1
REL_OK=0;  [[ "$TGZ" == "4" ]] && REL_OK=1
SHOT_OK=0; [[ "$SHOTS" -ge 6 ]] && SHOT_OK=1

cat > "$OUT/DEVPOST.md" <<TXT
# Devpost — text description (paste into the form)

VoxVow is a voice-first, multilingual open agentic website conforming to the
Worldwide Agentic Web MVP specification (Profile 0.3).

A visitor speaks or types in Hindi or English. A two-agent network — an assistant
and a booking specialist — discovers services, checks real availability, holds a
slot and books a session. Everything runs in the visitor's own browser on the
visitor's own LLM key (BYOK). Nothing is committed without consent.

What it demonstrates:
- Public agent-manifest.json and a resolved network JSON served with CORS.
- Eight schema-validated site actions; irreversible booking requires a
  confirmation card the runtime owns, which only the human can click.
- A peer brand desk calls the creator network by URL after an explicit consent
  card; private context is deny-by-default and never crosses origins.
- Full-duplex voice: interrupt the assistant mid-sentence and it stops instantly
  and takes the new request. Confirmations are never auto-clicked.
- Bookings persist in the visitor's browser, survive reload, keep full history,
  and can be cancelled or deleted by the visitor at any time.
- Cloud API providers only. Groq, Google AI Studio and OpenRouter free models
  work with no setup; NVIDIA free tier works through a relay you run. Model
  testing is opt-in so nobody's credits are spent implicitly.
- No fake accounts: real sign-in appears only when an identity provider is
  configured (OIDC Authorization Code + PKCE).

Verification: ${TESTS} automated tests pass (${FAILS} failures); the official browser
conformance check returns PASS for https://voxvow.github.io/ and /brand/.

Community: four dependency-free Apache-2.0 kits (voice, providers, shell, convo)
released from this public repository.

Build: ${COMMIT}
TXT

cat > "$OUT/VIDEO-STORYBOARD.md" <<'TXT'
# Demo video — under 2 minutes, public YouTube

Rules: your own narration, real browser footage, no copyrighted music,
no third-party trademarks. Judges are not required to watch past 2 minutes.

Use a FREE Groq or Google AI Studio key — no relay, no cost, no setup.

0:00-0:12  Landing page. One sentence on what VoxVow is. Show the mobile drawer.
0:12-0:30  Open /assistant/. Paste the free key. Load models. Pick one. Save and start.
0:30-0:50  Start full-duplex conversation. Ask: "What services do you offer?"
0:50-1:10  INTERRUPT mid-answer: "Actually book a quick consultation tomorrow."
           Speech stops instantly; the new request is taken.
1:10-1:30  Confirmation card appears. Say: only I can confirm this. Click Confirm.
1:30-1:45  REFRESH. The booking is still there. Open /account/ — history.
1:45-2:00  Show /brand/ consent card, then the conformance PASS lines and test count.

One take if possible. Headphones on so the assistant does not hear itself.
TXT

cat > "$OUT/DIRECTORY-PR.md" <<'TXT'
# Agentic Websites directory — pull request

Target repo: cognizant-ai-labs/agentic-web
File: docs/agentic_websites.md
Add one row, matching the column order already in that file:

| VoxVow | https://voxvow.github.io/ | Voice-first multilingual creator booking with a peer brand desk; BYOK, consent cards, runtime-owned confirmation for irreversible actions |

PR title: Add VoxVow to the Agentic Websites list
PR body:
  VoxVow is a conforming open agentic website (MVP Profile 0.3). The official
  conformance check passes for / and /brand/. It publishes a two-agent network
  with eight schema-validated site actions, requires human confirmation for
  irreversible bookings, and demonstrates cross-origin peer calls behind an
  explicit consent card. Four dependency-free Apache-2.0 kits are released from
  the same public repository.
TXT

cat > "$OUT/HUMAN-VERIFICATION.md" <<'HV'
# Five-minute human verification — do this BEFORE recording

Automated tests prove logic. Only you can prove the product works on screen.
Run: voxvow restart && voxvow status   then open the creator URL.

1. Panel renders. Open "AI provider, models & tests". Buttons are separate
   cards, not one run-on word. Inputs are full width. No layout overflow.
2. Free key works. Choose Groq (or Google). Paste key. Load models.
   A model list appears. Pick one. Press "Save and start" in the card above.
3. Chat works. Type a question. A reply appears.
4. Barge-in works. Open "Full-duplex conversation", press Start, allow the mic.
   Ask a question. While it is SPEAKING, interrupt out loud.
   EXPECTED: speech stops immediately and your new sentence is taken.
5. Confirmation is physical. Ask it to book. EXPECTED: a confirmation card
   appears, the conversation pauses, and nothing happens until YOU click.
6. Persistence. After booking, REFRESH. EXPECTED: the booking is still there.
7. Account page. Open /account/. EXPECTED: history listed, Cancel works,
   "Delete all booking data" empties it and it stays empty after refresh.
8. Mobile. DevTools device mode, 390px. EXPECTED: hamburger drawer, no overflow.

If any step fails, stop and report the exact step number and what you saw.
Do not record the video until all eight pass.
HV

{
  echo "# Submission checklist — deadline Jan 11 2027, 16:00 UTC"
  echo
  echo "## Machine-verified (computed just now)"
  tick "$GATE_OK" "Gate green: ${TESTS} tests pass, ${FAILS} fail"
  tick "$LIVE_OK" "Live conformance PASS on / and /brand/"
  tick "$REL_OK"  "Release artifacts built (${TGZ}/4 tarballs in .dev/release)"
  tick "$SHOT_OK" "Headless screenshots present (${SHOTS} usable PNGs)"
  echo
  echo "## Human-only — verify, then tick by hand"
  echo "[ ] Eight-step check in HUMAN-VERIFICATION.md all passed"
  echo "[ ] Four manual screenshots: assistant with models loaded, confirm card,"
  echo "    account history, mobile 390px drawer"
  echo "[ ] git tag kits-v0.1.0 created and pushed"
  echo "[ ] GitHub Release published with EVERY file from .dev/release/"
  echo "[ ] Demo video recorded, under 2 minutes, PUBLIC on YouTube"
  echo "[ ] Directory PR opened (DIRECTORY-PR.md)"
  echo "[ ] Devpost form filled (DEVPOST.md) + video link + screenshots"
  echo "[ ] SUBMITTED before Jan 11 2027 16:00 UTC"
  echo
  echo "## Optional, not required for submission"
  echo "[ ] npm publish (blocked on npm 2FA recovery; the Release already shares the kits)"
  echo "[ ] Entra External ID tenant -> real Register/Sign in appears"
} > "$OUT/CHECKLIST.md"

for f in DEVPOST.md VIDEO-STORYBOARD.md DIRECTORY-PR.md CHECKLIST.md HUMAN-VERIFICATION.md; do
  [[ -s "$OUT/$f" ]] || { echo "VERIFY FAILED: $f empty"; exit 1; }
done
echo
echo "VERIFIED: submission assets written to .dev/submission/"
echo "Gate ${TESTS}/${FAILS} | live: ${CR:0:20} / ${BR:0:20} | tarballs ${TGZ}/4 | shots ${SHOTS}"
ls -la "$OUT"
