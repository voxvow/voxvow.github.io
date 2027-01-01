#!/usr/bin/env bash
# Measures which CLOUD providers accept browser calls (CORS preflight). No keys are sent.
# v2: requests each provider's real required headers in the preflight (Anthropic needs
# anthropic-version + browser-access; Google needs x-goog-api-key), cloud providers only.
# Usage: bash tools/probe_providers.sh [origin]
set -uo pipefail
ORIGIN="${1:-https://voxvow.github.io}"
probe(){ # label url [extra-request-headers]
  local label="$1" url="$2" extra="${3:-}" hdr code acao
  local req='authorization,content-type'
  [[ -n "$extra" ]] && req="$req,$extra"
  hdr=$(curl -s -o /dev/null -D - --max-time 12 -X OPTIONS \
        -H "Origin: $ORIGIN" -H 'Access-Control-Request-Method: POST' \
        -H "Access-Control-Request-Headers: $req" "$url" 2>/dev/null)
  code=$(printf '%s' "$hdr" | awk 'NR==1{print $2}')
  acao=$(printf '%s' "$hdr" | grep -i '^access-control-allow-origin' | tr -d '\r')
  if [[ -n "$acao" ]]; then printf '%-12s %-6s BROWSER OK   %s\n' "$label" "${code:-???}" "$acao"
  else printf '%-12s %-6s NO CORS      (needs a relay)\n' "$label" "${code:-timeout}"; fi
}
echo "Origin under test: $ORIGIN"
probe NVIDIA      https://integrate.api.nvidia.com/v1/chat/completions
probe Groq        https://api.groq.com/openai/v1/chat/completions
probe Google      https://generativelanguage.googleapis.com/v1beta/models 'x-goog-api-key'
probe OpenRouter  https://openrouter.ai/api/v1/chat/completions
probe Otari       https://api.otari.ai/api/v1/chat/completions
probe OpenAI      https://api.openai.com/v1/chat/completions
probe Anthropic   https://api.anthropic.com/v1/messages 'x-api-key,anthropic-version,anthropic-dangerous-direct-browser-access'
echo
echo "NVIDIA stays behind tools/nvidia-relay.mjs (measured: no CORS)."
echo "Paste this output back; provider browser flags are updated only from measurements."
