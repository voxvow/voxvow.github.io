// Wires the page Cancel button to App.page.cancelBooking. Idempotent and self-verifying.
// Tolerates indentation and CRLF; refuses to guess if the target line is absent.
// Usage: node tools/wire_cancel_button.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const f = 'sites/creator/js/script.js';
if (!existsSync(f)) { console.error('MISSING ' + f); process.exit(1); }
let s = readFileSync(f, 'utf8');

if (s.includes('App.page.cancelBooking')) { console.log('ALREADY WIRED — nothing to do.'); process.exit(0); }

const re = /^([ \t]*)alert\("Cancellation would be processed here\.[^\n]*?\);[ \t\r]*$/m;
const m = re.exec(s);
if (!m) {
  console.error('TARGET NOT FOUND. Run: grep -n "Cancellation would be\\|cancelBooking" sites/creator/js/script.js');
  process.exit(1);
}
const pad = m[1];
const block = [
  pad + 'const cancelled = await App.page.cancelBooking({',
  pad + '  code: state.latestBooking.code,',
  pad + '  email: state.latestBooking.email,',
  pad + '  expectedVersion: state.version,',
  pad + '});',
  pad + 'if (!cancelled.ok) { alert(cancelled.reason); return; }',
  pad + 'renderAll();',
  pad + 'alert("Booking " + cancelled.booking.code + " cancelled." +',
  pad + '  (cancelled.fee > 0 ? " Fee " + cancelled.feeDisplay + " (" + cancelled.policy + ")." : " No fee."));',
].join('\n');

s = s.replace(m[0], block);
s = s.replace(/^[ \t]*\/\/ Note: The demo doesn't have a cancel action exposed to the page UI\r?\n/m, '');
s = s.replace(/^[ \t]*\/\/ In a real app, you'd call a cancel action here\r?\n/m, '');
writeFileSync(f, s);

const after = readFileSync(f, 'utf8');
if (!after.includes('App.page.cancelBooking') || /Cancellation would be processed here/.test(after)) {
  console.error('VERIFY FAILED — file did not end up in the expected state.');
  process.exit(1);
}
if (!/async function handleCancelBooking/.test(after)) {
  console.error('WARNING: handleCancelBooking is not async — await would be invalid. Paste the function.');
  process.exit(1);
}
console.log('WIRED + VERIFIED: the Cancel button now calls App.page.cancelBooking.');
