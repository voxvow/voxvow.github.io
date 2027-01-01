# voxvow-voice

Dependency-free Web Speech kit for open agentic websites (hi-IN / en-IN). No build step, no runtime dependencies.

## What it does

- Speech-to-text into the page's chat input, with a **typing fallback** when recognition is unavailable.
- Text-to-speech for assistant replies; returns `false` instead of throwing when synthesis is unavailable.
- A single ARIA live region for announcements (no duplicate regions).
- **Voice proposes, the human confirms.** `bindInput` fills a field and never submits; the kit never clicks a confirmation button and never synthesises an Enter keypress.

## Use

```js
import { createVoiceKit } from 'voxvow-voice';
const kit = createVoiceKit({ lang: 'en-IN' });
```

Mount it beside your chat input; irreversible actions stay behind your own confirmation UI.

For continuous, interruptible conversation (barge-in, echo-guarded VAD, sentence-chunked speech) see **voxvow-convo**.

## Test

```bash
npm test
```

`node:test` + `node:assert` only.

## License

Apache-2.0 © Siddhant Kumar.
