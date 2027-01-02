#!/usr/bin/env bash
# Opens a repo folder in the Windows file manager from WSL.
# explorer.exe returns 1 even on success and mishandles UNC arguments, so we
# cd into the directory and pass "." — the reliable idiom.
# Usage: bash tools/open_files.sh [release|submission|shots]
set -uo pipefail
cd "$(dirname "$0")/.."
case "${1:-release}" in
  release)    DIR=".dev/release" ;;
  submission) DIR=".dev/submission" ;;
  shots)      DIR=".dev/shots" ;;
  *)          DIR="$1" ;;
esac
[[ -d "$DIR" ]] || { echo "No such directory: $DIR"; exit 1; }
ABS=$(cd "$DIR" && pwd)
echo "Windows path: $(wslpath -w "$ABS" 2>/dev/null || echo "$ABS")"
if command -v wslview >/dev/null 2>&1; then wslview "$ABS" && exit 0; fi
if command -v explorer.exe >/dev/null 2>&1; then
  (cd "$ABS" && explorer.exe .) >/dev/null 2>&1
  echo "Opened in Explorer (explorer.exe exits 1 even on success — check your taskbar)."
  exit 0
fi
echo "No Windows opener. Paste the Windows path above into Explorer's address bar."
