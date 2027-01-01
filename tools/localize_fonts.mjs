// Drops the third-party Google Fonts requests (a pre-consent IP leak on a consent-first
// product) and uses a local system stack, matching /services/ and /account/ which never
// loaded those faces. Self-hosting the real fonts is a post-launch task.
// CRLF-safe, idempotent, self-verifying. Usage: node tools/localize_fonts.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const html = 'sites/creator/index.html';
const css  = 'sites/creator/fonts-local.css';
if (!existsSync(html)) { console.error('MISSING ' + html); process.exit(1); }

const raw = readFileSync(html, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');

writeFileSync(css, `/* Local typography: no third-party requests, no pre-consent IP leak. */
:root{
  --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", Arial, sans-serif;
  --font-display: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif;
}
`);

if (s.includes('fonts-local.css')) { console.log('ALREADY LOCALIZED.'); process.exit(0); }

const before = s;
s = s.replace(/^[ \t]*<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">\n/m, '');
s = s.replace(/^[ \t]*<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com" crossorigin>\n/m, '');
s = s.replace(/^[ \t]*<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]*" rel="stylesheet">\n/m, '');
if (s === before) { console.error('ANCHOR MISSING: font links not found'); process.exit(1); }

s = s.replace(/([ \t]*)(<link rel="stylesheet" href="styles\.css">)/, '$1$2\n$1<link rel="stylesheet" href="fonts-local.css">');
writeFileSync(html, crlf ? s.replace(/\n/g, '\r\n') : s);

const after = readFileSync(html, 'utf8');
if (/fonts\.(googleapis|gstatic)\.com/.test(after) || !after.includes('fonts-local.css')) {
  console.error('VERIFY FAILED.'); process.exit(1);
}
console.log('LOCALIZED + VERIFIED: no third-party font requests.');
