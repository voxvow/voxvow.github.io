# voxvow-shell

Dependency-free production app shell for static websites. No build step, no runtime dependencies.

## What it does

- Sticky navbar with **root-absolute** links, so navigation never 404s from a subpage.
- Hero with one primary call to action; repeated CTA pattern for landing pages.
- Mobile drawer below 720px with 44px touch targets, `aria-expanded`, and Escape-to-close.
- Additive only: it never moves or wraps existing page DOM, and opens no dialog on load.

## Accounts

The optional account module is **local-only prototyping**. Browser-only accounts cannot verify identity and are not real security, so the module is **disabled on public sites** (`data-shell-auth="off"`). For real accounts use an identity provider such as Microsoft Entra External ID.

## Use

```html
<div data-voxvow-shell data-shell-hero="on" data-shell-auth="off"></div>
<script type="module" src="node_modules/voxvow-shell/index.mjs"></script>
```

Or explicitly:

```js
import { mountShell } from 'voxvow-shell';
mountShell(document.querySelector('[data-voxvow-shell]'));
```

`navModel(authed, { assistantHref, authOff })` is exported for tests and custom navigation.

## Test

```bash
npm test
```

`node:test` + `node:assert` only, with an injected clock so results never depend on the current date.

## License

Apache-2.0 © Siddhant Kumar.
