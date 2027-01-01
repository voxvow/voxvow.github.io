# voxvow-providers

Dependency-free BYOK provider panel for open agentic websites. No build step, no runtime dependencies.

## What it does

- Loads the model catalog from the visitor's own key (`GET /models`) and lists every model.
- Runs a **silent background tester**: concurrency 2, per-run budget, exponential backoff on 429/5xx, halt on 401/403, cancel any time. Results appear as they finish.
- Stores the key in origin-scoped browser storage, attaches it only to the selected router, never puts it in URLs, and deletes it on **Forget key & results**.
- Writes the chosen router URL / model / key into the page's existing AI model settings, excluding its own inputs so it never fills itself.

## Providers

NVIDIA NIM is listed first. NVIDIA sends no CORS headers, so browser calls must go through a relay you run yourself; the key is sent only to that relay. Other OpenAI-compatible routers work directly. Google uses header auth (never a key in the query string); Anthropic sends the browser-access header. A `custom` entry accepts any self-hosted OpenAI-compatible base URL, with the key optional for local routers.

## Use

```html
<div data-voxvow-providers></div>
<script type="module" src="node_modules/voxvow-providers/index.mjs"></script>
```

Or explicitly:

```js
import { mount } from 'voxvow-providers';
mount(document.querySelector('#assistant'));
```

Pure helpers are exported separately: `providers.mjs` (request builders), `engine.mjs` (catalog + tester), `vault.mjs` (storage, fingerprint, redaction).

## Test

```bash
npm test
```

`node:test` + `node:assert` only, with an injected clock so results never depend on the current date.

## License

Apache-2.0 © Siddhant Kumar.
