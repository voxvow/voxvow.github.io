# VoxVow

**Voice-first, multilingual open agentic web.** Speak in your language; agents discover,
negotiate and book across websites in your browser, on your own LLM key, only with your consent.

Built for the [Cognizant Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/),
conforming to the [Worldwide Agentic Web MVP specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) (Profile 0.3).

[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Sponsor](https://img.shields.io/badge/sponsor-sid200ok-ea4aaa)](https://github.com/sponsors/sid200ok)

## Live

- Creator: `https://voxvow.github.io/`
- Assistant workspace: `https://voxvow.github.io/assistant/`
- Services: `https://voxvow.github.io/services/`
- Account: `https://voxvow.github.io/account/`
- Brand campaign desk: `https://voxvow.github.io/brand/`
- Developer console (demo-only gate): `https://voxvow.github.io/dev/`
- Tests: 27 creator + 11 brand + 5 dev + 5 voice kit + 24 providers kit + 21 shell kit + 12 auth kit + 36 convo kit + 14 persistence + 6 consistency + 4 production copy + 4 packaging + 2 nav + 14 booking core = 185 green.

## What is here

| Path | Purpose |
|------|---------|
| `sites/creator/` | Voice-first creator portfolio + booking. Publishes its agent network as public JSON, runs it in the visitor's browser, exposes schema-validated site actions; shares a public read with peers. |
| `sites/brand/` | Peer campaign desk. Calls the creator's network by URL after explicit visitor consent; the peer network runs locally in the caller's browser. |
| `sites/dev/` | Developer console: Agent Network, Actions, Logs, Settings. Client-side, demo-only auth gate (clearly labeled, not real security). |
| `packages/voxvow-voice/` | Reusable, dependency-free Web Speech kit (hi-IN / en-IN): STT, TTS, ARIA live regions, typing fallback. Voice proposes; the human confirms irreversible actions. |
| `packages/voxvow-providers/` | BYOK provider panel: NVIDIA-first model catalog + silent tester; the key stays in the browser. |
| `packages/voxvow-shell/` | Production navbar with active-page state, hero/workspace headers, theme, mobile drawer, and real OIDC PKCE sign-in (off until an identity provider is configured). |
| `packages/voxvow-convo/` | Full-duplex conversation: talk and interrupt (barge-in), echo-guarded VAD, sentence-chunked speech; confirmations stay physical. |
| `tools/voxvow` | Local process manager: dynamic free ports, linked sites, logs, autostart. |
| `requirements.txt` | Optional dev-only tooling note (the app has no Python runtime dependency). |

## Principles

- Agent networks are **public data** (resolved JSON), not server code.
- Execution happens **in the visitor's browser**; the site pays nothing for LLM calls.
- **BYOK**: the visitor picks router/model/key — cloud APIs only, nothing to download. Hosted Otari stays the published default router; NVIDIA (free tier, via your relay), Groq, Google AI Studio and OpenRouter `:free` models are the measured free alternatives. The key never leaves the browser and is never sent to peer sites.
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
node --test "packages/voxvow-providers/tests/*.test.mjs"
node --test "packages/voxvow-shell/tests/*.test.mjs"
node --test "packages/voxvow-convo/tests/*.test.mjs"
```

Use an API key with a low spending limit for local demos.

## Hosting

One repo, one public origin: `voxvow/voxvow.github.io` → `https://voxvow.github.io/`
(creator `/`, assistant `/assistant/`, services `/services/`, account `/account/`, brand `/brand/`, dev `/dev/`). GitHub Pages serves all public content with
`Access-Control-Allow-Origin: *`, which the spec's public artifacts need. Per spec §3.4,
conformance does not require cross-origin deployment, so co-bundled same-origin networks are
valid; the §6 second-origin check is demonstrated locally via the dev CLI (127.0.0.1 vs
localhost). No custom headers on Pages, so no coded-tool bundles; page-level CSP via meta
where feasible.

## Browser support & privacy

- Full voice: Chrome / Edge. Safari: partial speech recognition. Firefox: typing fallback.
- The assistant sends your messages and the page data it reads to **your chosen LLM provider**.
- Speech recognition uses the browser's speech service (Chrome: Google servers).
- Conversation mode uses your microphone only after you press Start; the site stores no audio. Interrupting the assistant is safe: bookings still need your physical Confirm.
- Bookings are stored in your own browser only (no server database yet). You can delete them at any time; clearing site data removes them permanently.
- Your API key stays in origin-scoped browser storage, attached only to requests to your router.
- Accounts are off until an identity provider is configured. Real sign-up/sign-in works on this static host via OIDC Authorization Code + PKCE (e.g. Microsoft Entra External ID); no fake accounts are ever shown.
- NVIDIA NIM keys are used only via a relay you choose (NVIDIA blocks direct browser calls); background model tests send a tiny probe to that relay and store results without the key.

## Roadmap

1. [x] Creator site: page + actions + two-agent network + tests
2. [x] `voxvow-voice` kit integration
3. [x] Brand peer site (`/brand/`) + bridge linking + cross-site checks
4. [x] Spec §6 interoperability proofs (private-context + failure paths)
5. [x] Public HTTPS hosting on GitHub Pages (automatic CORS)
6. [ ] Community: Agentic Websites directory listing; publish the voice, providers, shell and convo kits (in progress)

## License

Apache-2.0 — Copyright 2026 Siddhant Kumar. See [LICENSE](LICENSE).

## Sponsor

If this project helps you, consider [sponsoring on GitHub](https://github.com/sponsors/sid200ok).

---

## About the author

**SIDDHANT KUMAR — Full-Stack Developer**
+91 8095875948 | stjl093@gmail.com | Bihar, India (remote-first)
GitHub: https://github.com/sid200ok | LinkedIn: https://linkedin.com/in/sid200ok | Portfolio: https://sid200ok.github.io
Available immediately for global remote roles | Full-time (up to 40+ hours/week)

### Open to global remote roles
- **Software Engineering** — Full-Stack / Backend / Frontend / Software / Python / API-Web / Systems & Embedded (C/C++)
- **AI & Automation** — AI System / Chat+Voice-AI Bot / AI-ML / AI Pipeline / LLM Application / Conversational-Voice / AI Agent & RAG / Speech (ASR/TTS) / Automation
- **AI Trainer** — Model Trainer / Evaluator / LLM Response Rater (RLHF) / Coding AI Trainer & Code Reviewer / AI Red-Teaming & Safety
- **VoIP & Telecom** — VoIP / Asterisk-Kamailio / SIP-Telephony / WebRTC / IVR-Contact-Centre / Voice NOC / Telecom Support
- **Infrastructure & DevOps** — DevOps-Platform / SRE / Cloud / Linux SysAdmin / Network / Build-Release Automation
- **Security** — Security / DevSecOps / Application Security / Penetration Tester
- **Operations & Support** — Technical Support (L1–L3) / Application Support / Desktop / Helpdesk / Solutions-Customer Engineer

### Professional summary
Full-stack engineer who builds, deploys and runs whole products on Linux — from SIP packets and .pcap captures at the bottom to React frontends and Stripe billing at the top. Career began Feb 2021 in enterprise technical support, deepened over 3 yrs 8 mo on carrier-grade telephony switches at TELUS Digital, and since May 2025 an independent contractor delivering production systems for clients in Switzerland, Germany and India on AWS, Hetzner Cloud and bare-metal Linux. I take products alone from an empty server to live internet traffic and stay accountable after launch. Published researcher and active open-source builder.

### What I cover
- **DevOps** — Docker/Compose, Kubernetes (K3s), Terraform, Ansible; GitHub Actions (self-hosted runners) & GitLab CI; Nginx, systemd, Prometheus/Grafana, Cloudflare Tunnel; AWS (EC2/S3/Lambda/VPC), Hetzner.
- **Coding** — Python (primary), JS/TS, Java, Go, C/C++, Bash, SQL, assembly; test-driven (pytest, xUnit, Playwright).
- **Backend** — FastAPI, Django/DRF/Channels, Flask, NestJS, Node/Express, Spring Boot; REST/WebSocket, Celery/BullMQ, durable workers; PostgreSQL/MySQL/MongoDB/Redis/Elasticsearch/Supabase; Prisma/Drizzle.
- **Frontend** — React 18, Next.js 14, Vue, strict TS, Tailwind, Radix, HTMX/Alpine, Leaflet, installable PWAs.
- **AI/ML & Voice** — real-time voice agents (Asterisk AudioSocket, WebRTC, Pipecat, LiveKit, NVIDIA Riva/NIM); speech pipelines (FFmpeg→Silero VAD→Whisper); RAG; local LLM + LoRA (PyTorch); classical ML (LightGBM/scikit-learn); model evaluation; end-to-end ML pipelines.
- **AI-assisted engineering** — daily power user of AI coding agents and LLMs (NVIDIA NIM/Nemotron, Qwen, OpenAI, local models) with ReAct loops, Tree-sitter indexing and semantic caching.
- **VoIP** — Asterisk, Kamailio, SIP/ISUP, RTP/RTCP, trunking, multilingual IVR, Python AGI, Wireshark/.pcap; 3 yrs 8 mo on GTD-5/DMS-100.
- **Security** — OWASP Top 10 attack/defense, WebAuthn+2FA, CSRF/SSRF/path-traversal defense, RLS, AES-256-GCM, scrypt/PBKDF2/SHA-256, gitleaks; Cisco Intro to Cybersecurity.
- **SysAdmin** — Ubuntu/RHEL bare-metal & cloud, systemd, WSL2, encrypted backups with proven restore, memory-pressure protection (MPS daemon).
- **Bash/automation** — installers, lifecycle CLIs, systemd units, release scripts, backup/restore, CI gates; Kamailio/Nginx load balancing, LiteLLM failover, token-bucket rate limiting.

### Experience (highlights)
- **Independent Freelance Contractor** (May 2025–present): solo zero-to-production delivery for international clients.
- **VoIP AI Integration Engineer — Basal Analytics (desible.ai), India** (Dec 2025): Asterisk AudioSocket + Python WebSocket bridge to a voice-AI engine on AWS EC2.
- **AI Backend Developer — Raiva, Germany** (Oct 2025–Jan 2026): document-intelligence portal (semantic search + Whisper + grounded chat) on Hetzner.
- **VoIP Engineer — Lancelot Technology** (Aug–Sep 2025): dual-server Asterisk+Kamailio, admin panel, multilingual IVR.
- **VoIP & PBX Engineer — IWALINK SA, Switzerland** (May–Jun 2025): Asterisk PBX from scratch, Bash/Python AGI automation.
- **Network Associate — TELUS Digital, Canada** (Jan 2022–Aug 2025): GTD-5/DMS-100 programming, SIP/ISUP fault isolation, RCA + B2B communication.
- **Technical Support Advisor I — Concentrix** (Feb–Oct 2021): hardware/OS diagnostics, remote support, SAP/MSD 365.

### Research, education & internships
- **Publication:** "Intelligent Line Follower Robot using MSP430G2ET for Industrial Applications," Helix vol.10(2), Apr 2020, DOI 10.29042/2020-10-2-232-237; presented at AICTE-sponsored ISCCS 2019.
- **B.E. ECE** — VTU Belagavi (2020); 12th (BSEB, 2015); 10th (CBSE, 2013).
- **Internships:** Renesas RL78 (SM Electronic Technologies, 2020); C & Embedded (Acharya Institute, 2017).

### Selected projects (github.com/sid200ok)
Veda (voice-AI/WebRTC infra) · Sasyashri (multi-tenant agri marketplace, WebAuthn+RAG) · OminiVoice (WebRTC voice-agent workbench, Stripe) · TranStream (local-first transcription, 62-assertion API suite) · MyCode (agentic coding CLI) · Agent API proxy (Go→NVIDIA NIM, failover) · PBX-Platform (12 microservices) · VahiNav (P2P delivery/rideshare PWAs) · Dirmile (weather-aware routing, 168 tests) · Portrox (portfolio engine powering sid200ok.github.io) · Pagez (creator PWA) · Spotter Freight ML · MPS (Linux memory-protection daemon) · Zero2Hero (10-production-build curriculum).

### Certifications
Generative AI + LLM App Development (Udemy, 2024); Introduction to Cybersecurity (Cisco, 2024); Cisco Packet Tracer; Duke/Coursera C & networking; Google IT Support; plus Forage job simulations (CommBank, Walmart, Blackbird). Full list verifiable on LinkedIn.

*Full CV, employment and certificates: https://sid200ok.github.io · https://linkedin.com/in/sid200ok · stjl093@gmail.com*
