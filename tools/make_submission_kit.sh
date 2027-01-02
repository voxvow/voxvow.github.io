#!/usr/bin/env bash
# Generates the submission text assets into .dev/submission (gitignored).
# Writes nothing into README.md, CLAUDE.md or docs/ — those are human-edited.
# Usage: bash tools/make_submission_kit.sh
set -uo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/.dev/submission"
mkdir -p "$OUT"

bash tools/make_release_bundles.sh || exit 1

COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
TESTS=$(grep -h '^ℹ pass' .dev/logs/gate-*-test.log 2>/dev/null | awk '{s+=$3} END{print s+0}')
[[ "$TESTS" -gt 0 ]] || { echo "No gate logs found. Run: bash tools/p7_gate.sh"; exit 1; }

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
- Cloud API providers only. Free tiers (NVIDIA via your own relay, Groq, Google
  AI Studio, OpenRouter free models) are first-class; model testing is opt-in so
  nobody's credits are spent implicitly.
- No fake accounts: real sign-in appears only when an identity provider is
  configured (OIDC Authorization Code + PKCE).

Verification: ${TESTS} automated tests pass; the official browser conformance check
returns PASS for both https://voxvow.github.io/ and /brand/.

Community: four dependency-free Apache-2.0 kits (voice, providers, shell, convo)
released from this public repository.

Build: ${COMMIT}
TXT

cat > "$OUT/VIDEO-STORYBOARD.md" <<'TXT'
# Demo video — under 2 minutes, public YouTube

Rules: your own narration, real browser footage, no copyrighted music,
no third-party trademarks. Judges are not required to watch past 2 minutes.

0:00-0:12  Landing page. Say what VoxVow is in one sentence. Show mobile drawer.
0:12-0:30  Open /assistant/. Paste a FREE provider key (Groq or Google).
           Load models. Pick a working model. Save and start.
0:30-0:50  Start full-duplex conversation. Ask: "What services do you offer?"
0:50-1:10  INTERRUPT mid-answer: "Actually book a quick consultation tomorrow."
           Speech stops instantly; the new request is taken.
1:10-1:30  Confirmation card appears. Say: only I can confirm this. Click Confirm.
1:30-1:45  REFRESH the page. The booking is still there. Open /account/ — history.
1:45-2:00  Show /brand/ consent card, then the conformance PASS lines and test count.

Record in one take if possible. Headphones on to avoid the assistant hearing itself.
TXT

cat > "$OUT/DIRECTORY-PR.md" <<'TXT'
# Agentic Websites directory — pull request

Target repo: cognizant-ai-labs/agentic-web
File: docs/agentic_websites.md
Add one row to the existing table (match the column order already in that file):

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

cat > "$OUT/CHECKLIST.md" <<'TXT'
# Submission checklist — deadline Jan 11 2027, 16:00 UTC

[x] Public site live and conforming (/ and /brand/ PASS)
[x] Automated tests green
[ ] GitHub Release created with every file from .dev/release/  (tag kits-v0.1.0)
[ ] Demo video recorded, under 2 minutes, uploaded PUBLIC on YouTube
[ ] Screenshots: desktop landing, mobile 390px, confirm card, account history
[ ] Directory PR opened (see DIRECTORY-PR.md)
[ ] Devpost form filled (see DEVPOST.md) + video link + screenshots
[ ] Submitted before the deadline

Optional, not required for submission:
[ ] npm publish (blocked on npm 2FA recovery — the GitHub Release already
    satisfies community sharing)
[ ] Microsoft Entra External ID tenant -> real Register/Sign in appears
TXT

for f in DEVPOST.md VIDEO-STORYBOARD.md DIRECTORY-PR.md CHECKLIST.md; do
  [[ -s "$OUT/$f" ]] || { echo "VERIFY FAILED: $f empty"; exit 1; }
done
echo
echo "VERIFIED: submission text assets written to .dev/submission/"
ls -la "$OUT"
