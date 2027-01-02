// Makes the developer console private: removes it from the public deploy and marks
// it noindex. It stays available locally at the URL the voxvow CLI prints.
// A client-side password on a static host is NOT real security — this is why the
// console is not published at all. Idempotent + self-verifying.
// Usage: node tools/private_admin.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const WF = '.github/workflows/deploy-creator.yml';
const DEV = 'sites/dev/index.html';
let changed = 0;

if (!existsSync(WF)) { console.error('MISSING ' + WF); process.exit(1); }
let wf = readFileSync(WF, 'utf8');
const before = wf;
// Remove any block that copies sites/dev into dist/dev (2- or 4-line if-form).
wf = wf.replace(/\n[ \t]*if \[ -f sites\/dev\/index\.html \]; then[\s\S]*?\n[ \t]*fi(?=\n)/g, '');
wf = wf.replace(/\n[ \t]*mkdir -p dist\/dev[ \t]*\n[ \t]*cp -R sites\/dev\/\. dist\/dev\/[ \t]*\n/g, '\n');
if (wf !== before) { writeFileSync(WF, wf); changed++; console.log('APPLIED: dev removed from public deploy'); }
else console.log('SKIP: deploy already excludes dev');

if (!existsSync(DEV)) { console.error('MISSING ' + DEV); process.exit(1); }
const raw = readFileSync(DEV, 'utf8');
const crlf = raw.includes('\r\n');
let html = raw.replace(/\r\n/g, '\n');
if (!/name="robots"/i.test(html)) {
  html = html.replace(/(<head[^>]*>)/i, '$1\n  <meta name="robots" content="noindex,nofollow">');
  writeFileSync(DEV, crlf ? html.replace(/\n/g, '\r\n') : html);
  changed++; console.log('APPLIED: noindex on dev console');
} else console.log('SKIP: dev already noindex');

const wfAfter = readFileSync(WF, 'utf8');
if (/dist\/dev/.test(wfAfter)) { console.error('VERIFY FAILED: workflow still publishes dist/dev'); process.exit(1); }
if (!/name="robots"/i.test(readFileSync(DEV, 'utf8'))) { console.error('VERIFY FAILED: noindex missing'); process.exit(1); }
console.log(`VERIFIED: developer console is private (${changed} change(s)).`);
console.log('NOTE: /dev/ will 404 on the public site after the next deploy. Use the local URL from `voxvow status`.');
