#!/usr/bin/env bash
# Opens a URL in the Windows default browser from WSL. Usage: bash tools/open-url.sh <url>
set -uo pipefail
URL="${1:-}"
[[ -n "$URL" ]] || { echo "usage: bash tools/open-url.sh <url>"; exit 1; }
if command -v wslview >/dev/null 2>&1; then wslview "$URL"; exit $?; fi
for opener in /mnt/c/Windows/explorer.exe /mnt/c/Windows/System32/cmd.exe; do
  if [[ -x "$opener" ]]; then
    case "$opener" in
      *explorer.exe) "$opener" "$URL" >/dev/null 2>&1; exit 0 ;;
      *) "$opener" /c start "" "$URL" >/dev/null 2>&1; exit 0 ;;
    esac
  fi
done
echo "No Windows opener found. Copy this URL into your browser manually:"
echo "$URL"
