# voxvow-convo

Dependency-free full-duplex conversation for open agentic websites: STT → agent → TTS with barge-in.

- Mic stays hot; interrupt the assistant mid-sentence and it stops instantly and takes your new request.
- Echo-guarded energy VAD with adjustable sensitivity, sentence-chunked speech, auto-restarting continuous STT (en-IN / hi-IN), typing fallback.
- The assistant never sends its own voice as a user turn: transcripts are ignored while it speaks unless a real interruption was detected.
- Confirmation cards are sacred: the conversation pauses and requires your physical Confirm/Cancel click. It never clicks for you.
- Default OFF; microphone only after an explicit click. No audio is stored; STT uses the browser vendor's speech service.

## Use

```html
<div data-voxvow-convo></div>
<script type="module" src="node_modules/voxvow-convo/index.mjs"></script>
```

```js
import { mountConvo, createProtocol, createVad } from 'voxvow-convo';
mountConvo(document.querySelector('#assistant'), {
  replySelector: '.my-assistant-message',   // if your chat markup differs
  confirmSelector: 'dialog[open]',          // optional override
});
```

Pure helpers are exported separately: `protocol.mjs` (state machine, sentence chunker) and `vad.mjs` (energy VAD).

## Test

```bash
npm test
```

`node:test` + `node:assert` only; injected clocks and stub DOM, so results never depend on the current date.

## License

Apache-2.0 © Siddhant Kumar.
