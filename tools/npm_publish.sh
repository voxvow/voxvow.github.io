#!/usr/bin/env bash
# OPTIONAL. Publishes the four kits to npm. Run as ONE command: bash tools/npm_publish.sh
# npm 2FA uses a TOTP authenticator app — the code is NOT emailed or texted.
# You do NOT need this for the hackathon: bash tools/make_release_bundles.sh instead.
set -uo pipefail
cd "$(dirname "$0")/.."

echo "== packaging pre-flight =="
node tools/check_package_files.mjs --self-test || exit 1
node tools/check_package_files.mjs || { echo "FIX PACKAGING FIRST — npm versions are immutable."; exit 1; }

echo
USER_NAME=$(npm whoami 2>/dev/null)
if [[ -z "$USER_NAME" ]]; then
  cat <<'MSG'
Not logged in to npm.

The OTP is a 6-digit code from YOUR authenticator app (enrolled when 2FA was
enabled). It is not emailed or texted, and it rotates every 30 seconds.

  1) Open the authenticator app, find the npm / npmjs.com entry.
  2) Run:  npm login --auth-type=legacy
  3) Enter username, password, then the CURRENT 6-digit code.

Lost the authenticator? Sign in at npmjs.com and on the Two-Factor Authentication
page choose "Use a recovery code or request a reset". No recovery codes either?
Open npm Support -> Account issues / 2FA login problems.

Bypass-2FA tokens are not a workaround: they are already restricted and npm
expires publishing bypass tokens on 28 February 2027.

You do not need npm to share the kits:
  bash tools/make_submission_kit.sh
then upload .dev/release/* to a GitHub Release.
MSG
  exit 1
fi
echo "Logged in as: $USER_NAME"

KITS=(voxvow-voice voxvow-providers voxvow-shell voxvow-convo)
FAILED=()
for d in "${KITS[@]}"; do
  echo
  echo "== $d =="
  LOCAL=$(node -p "require('./packages/$d/package.json').version")
  REMOTE=$(npm view "$d" version 2>/dev/null || true)
  if [[ -n "$REMOTE" && "$REMOTE" == "$LOCAL" ]]; then
    echo "Version $LOCAL already published — skipping (versions are immutable)."
    continue
  fi
  [[ -n "$REMOTE" ]] && echo "Published: $REMOTE -> publishing local $LOCAL"
  echo "npm will ask for a fresh OTP; codes rotate every 30s."
  if (cd "packages/$d" && npm publish --access public); then
    echo "PUBLISHED $d@$LOCAL"
  else
    echo "PUBLISH FAILED $d"; FAILED+=("$d")
  fi
done

echo
echo "== registry verification =="
for d in "${KITS[@]}"; do
  printf '%-18s ' "$d"
  npm view "$d" version 2>/dev/null || echo "NOT PUBLISHED"
done

if ((${#FAILED[@]})); then
  echo
  echo "Failed: ${FAILED[*]} — if the OTP expired, re-run: bash tools/npm_publish.sh"
  exit 1
fi
echo
echo "PUBLISH COMPLETE. Update the README roadmap line yourself (human-edited file)."
