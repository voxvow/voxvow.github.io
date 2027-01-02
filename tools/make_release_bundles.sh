#!/usr/bin/env bash
# Builds shareable artifacts for a GitHub Release — no npm auth required.
# Stages, validates and verifies BEFORE replacing any existing release.
# Usage: bash tools/make_release_bundles.sh
set -uo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/.dev/release"
STAGE="$PWD/.dev/release-stage"
KITS=(voxvow-voice voxvow-providers voxvow-shell voxvow-convo)

echo "== pre-flight (existing artifacts untouched) =="
node tools/check_package_files.mjs --self-test || exit 1
node tools/check_package_files.mjs || { echo "FIX PACKAGING FIRST — nothing was deleted."; exit 1; }

rm -rf "$STAGE"; mkdir -p "$STAGE"
fail=0
for d in "${KITS[@]}"; do
  if (cd "packages/$d" && npm pack --pack-destination "$STAGE" >/dev/null); then
    echo "packed $d"
  else
    echo "PACK FAILED $d"; fail=1
  fi
done
[[ "$fail" == "0" ]] || { echo "Staging failed; existing release left intact."; exit 1; }

echo "== verifying tarball contents =="
for t in "$STAGE"/*.tgz; do
  for must in package/LICENSE package/README.md package/package.json; do
    if ! tar -tzf "$t" | grep -qx "$must"; then
      echo "MISSING $must in $(basename "$t")"; fail=1
    fi
  done
done
[[ "$fail" == "0" ]] || { echo "Verification failed; existing release left intact."; exit 1; }

mkdir -p "$OUT"
rm -f "$OUT"/*.tgz "$OUT"/SHA256SUMS.txt
mv "$STAGE"/*.tgz "$OUT"/
rm -rf "$STAGE"
(cd "$OUT" && sha256sum ./*.tgz > SHA256SUMS.txt)

COMMIT=$(git rev-parse --short HEAD 2>/dev/null || echo unknown)
DATE=$(date -u +%F)
cat > "$OUT/RELEASE-NOTES.md" <<NOTES
# VoxVow kits — ${DATE} (commit ${COMMIT})

Dependency-free building blocks from VoxVow, a voice-first open agentic website
conforming to the Worldwide Agentic Web MVP specification (Profile 0.3).

- **voxvow-voice** — Web Speech STT/TTS, ARIA live regions, typing fallback (hi-IN / en-IN).
- **voxvow-providers** — BYOK cloud provider panel, model catalog, opt-in silent model tester.
- **voxvow-shell** — production navbar, hero/workspace headers, theme, mobile drawer, OIDC PKCE sign-in.
- **voxvow-convo** — full-duplex conversation with barge-in and echo-guarded VAD.

No build step. No runtime dependencies. Node 22+ for the test suites.

## Install from a tarball
    npm install ./voxvow-convo-0.1.0.tgz

## Verify integrity
    sha256sum -c SHA256SUMS.txt

## Source
https://github.com/voxvow/voxvow.github.io — commit ${COMMIT}
Apache-2.0 (c) Siddhant Kumar.
NOTES

echo
ls -la "$OUT"
echo
echo "Upload EVERY file in .dev/release/ to a GitHub Release (tag: kits-v0.1.0)."
echo "The repo is public, so this satisfies community sharing without npm."
