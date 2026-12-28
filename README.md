# VoxVow

**Voice-first, multilingual open agentic web.** Speak in your language; agents discover,
negotiate and book across websites in your browser, on your own LLM key, only with your consent.

Built for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
conforming to the [Worldwide Agentic Web MVP specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) (Profile 0.3).

[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Sponsor](https://img.shields.io/badge/sponsor-sid200ok-ea4aaa)](https://github.com/sponsors/sid200ok)

## Live

- Creator: `https://voxvow.github.io/`
- Brand campaign desk: `https://voxvow.github.io/brand/`
- Developer console (demo-only gate): `https://voxvow.github.io/dev/`
- Tests: 27 creator + 11 brand + 5 dev + 5 voice kit = 48 green.

## What is here

| Path | Purpose |
|------|---------|
| `sites/creator/` | Voice-first creator portfolio + booking. Publishes its agent network as public JSON, runs it in the visitor's browser, exposes schema-validated site actions; shares a public read with peers. |
| `sites/brand/` | Peer campaign desk. Calls the creator's network by URL after explicit visitor consent; the peer network runs locally in the caller's browser. |
| `sites/dev/` | Developer console: Agent Network, Actions, Logs, Settings. Client-side, demo-only auth gate (clearly labeled, not real security). |
| `packages/voxvow-voice/` | Reusable, dependency-free Web Speech kit (hi-IN / en-IN): STT, TTS, ARIA live regions, typing fallback. Voice proposes; the human confirms irreversible actions. |
| `tools/voxvow` | Local process manager: dynamic free ports, linked sites, logs, autostart. |
| `requirements.txt` | Optional dev-only tooling note (the app has no Python runtime dependency). |

## Principles

- Agent networks are **public data** (resolved JSON), not server code.
- Execution happens **in the visitor's browser**; the site pays nothing for LLM calls.
- **BYOK**: the visitor picks router/model/key (hosted Otari default, OpenRouter one-click). The key never leaves the browser and is never sent to peer sites.
- **Consent before contact**: every third-party origin is approved on a card before any request.
- Writes are schema-validated; irreversible actions require a confirmation the runtime owns.

## Local development

Requires Node.js 22+ and a POSIX shell (Linux/macOS/WSL).

```bash
# 1. Reference repo (gitignored; provides runtime, skill, test scripts)
git clone https://github.com/cognizant-ai-labs/agentic-web.git vendor/agentic-web

# 2. Install the dev command
mkdir -p ~/.local/bin
ln -sfn "$PWD/tools/voxvow" ~/.local/bin/voxvow
export PATH="$HOME/.local/bin:$PATH"

# 3. Run (ports allocated dynamically — never fixed)
voxvow start      # start all built sites, print URLs
voxvow status     # state, PID, URL per site
voxvow logs       # follow logs (creator | brand | all); Ctrl+C to exit
voxvow restart    # stop + start on fresh free ports
voxvow stop       # stop everything (frees memory when idle)
voxvow enable     # auto-run on WSL shell startup
voxvow disable    # remove autostart hook
```

For local cross-origin checks the creator is opened as `127.0.0.1` and the brand as
`localhost` (two distinct origins; cookies ignore ports, so hostnames keep keys separate).
Committed sources carry production origins; `voxvow start` serves local copies with dynamic
local origins rewritten and networks rebuilt (state in gitignored `.dev/`).

Build and test:

```bash
node vendor/agentic-web/skills/agentify-website/scripts/build_network.mjs \
  sites/creator/voxvow_creator.hocon --manifest sites/creator/agent-manifest.json --check
node vendor/agentic-web/skills/agentify-website/scripts/build_network.mjs \
  sites/brand/voxvow_brand.hocon --manifest sites/brand/agent-manifest.json --check
node --test "sites/creator/tests/*.test.mjs"
node --test "sites/brand/tests/*.test.mjs"
node --test "sites/dev/tests/*.test.mjs"
node --test "packages/voxvow-voice/tests/*.test.mjs"
```

Use an API key with a low spending limit for local demos.

## Hosting

One repo, one public origin: `voxvow/voxvow.github.io` → `https://voxvow.github.io/`
(creator `/`, brand `/brand/`, dev `/dev/`). GitHub Pages serves all public content with
`Access-Control-Allow-Origin: *`, which the spec's public artifacts need. Per spec §3.4,
conformance does not require cross-origin deployment, so co-bundled same-origin networks are
valid; the §6 second-origin check is demonstrated locally via the dev CLI (127.0.0.1 vs
localhost). No custom headers on Pages, so no coded-tool bundles; page-level CSP via meta
where feasible.

## Browser support & privacy

- Full voice: Chrome / Edge. Safari: partial speech recognition. Firefox: typing fallback.
- The assistant sends your messages and the page data it reads to **your chosen LLM provider**.
- Speech recognition uses the browser's speech service (Chrome: Google servers).
- Your API key stays in origin-scoped browser storage, attached only to requests to your router.

## Roadmap

1. [x] Creator site: page + actions + two-agent network + tests
2. [x] `voxvow-voice` kit integration
3. [x] Brand peer site (`/brand/`) + bridge linking + cross-site checks
4. [x] Spec §6 interoperability proofs (private-context + failure paths)
5. [x] Public HTTPS hosting on GitHub Pages (automatic CORS)
6. [ ] Community: Agentic Websites directory listing; publish the voice kit (in progress)

## License

Apache-2.0 — Copyright 2026 Siddhant Kumar. See [LICENSE](LICENSE).

## Sponsor

If this project helps you, consider [sponsoring on GitHub](https://github.com/sponsors/sid200ok).
