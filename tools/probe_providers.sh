#!/usr/bin/env bash
# Measures which providers actually accept browser calls (CORS preflight) from this machine.
# No keys are sent. Usage: bash tools/probe_providers.sh [origin]
set -uo pipefail
ORIGIN="${1:-https://voxvow.github.io}"
probe(){ # label url
  local label="$1" url="$2" hdr code acao
  hdr=$(curl -s -o /dev/null -D - --max-time 12 -X OPTIONS \
        -H "Origin: $ORIGIN" -H 'Access-Control-Request-Method: POST' \
        -H 'Access-Control-Request-Headers: authorization,content-type' "$url" 2>/dev/null)
  code=$(printf '%s' "$hdr" | awk 'NR==1{print $2}')
  acao=$(printf '%s' "$hdr" | grep -i '^access-control-allow-origin' | tr -d '\r')
  if [[ -n "$acao" ]]; then printf '%-12s %-6s BROWSER OK   %s\n' "$label" "${code:-???}" "$acao"
  else printf '%-12s %-6s NO CORS      (needs a relay or a local engine)\n' "$label" "${code:-timeout}"; fi
}
echo "Origin under test: $ORIGIN"
echo "--- hosted ---"
probe NVIDIA      https://integrate.api.nvidia.com/v1/chat/completions
probe Otari       https://api.otari.ai/api/v1/chat/completions
probe OpenRouter  https://openrouter.ai/api/v1/chat/completions
probe OpenAI      https://api.openai.com/v1/chat/completions
probe Groq        https://api.groq.com/openai/v1/chat/completions
probe Google      https://generativelanguage.googleapis.com/v1beta/models
probe Anthropic   https://api.anthropic.com/v1/messages
echo "--- local engines (only answer if you started them) ---"
probe Ollama      http://127.0.0.1:11434/v1/chat/completions
probe LMStudio    http://127.0.0.1:1234/v1/chat/completions
probe llama.cpp   http://127.0.0.1:8080/v1/chat/completions
echo
echo "Notes: Ollama needs OLLAMA_ORIGINS to include your site origin. Local engines are"
echo "reachable from the local http site; from the public https site the browser may block"
echo "loopback requests. NVIDIA stays behind tools/nvidia-relay.mjs."
