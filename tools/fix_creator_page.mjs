// Removes demo language and placeholder contacts from the public creator page,
// retargets header/hero links to real pages, adds booking-history links, collapses
// blank runs. Keeps every section and element id intact (script.js binds them and
// the conformance checker drives /).
// CRLF-safe: normalises for matching, restores the original line endings on write.
// Idempotent + self-verifying. Usage: node tools/fix_creator_page.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const f = 'sites/creator/index.html';
if (!existsSync(f)) { console.error('MISSING ' + f); process.exit(1); }

const raw = readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');

const edits = [
  {
    name: 'demo policy card',
    done: '<h3>Your data</h3>',
    re: /([ \t]*)<article class="policy-card">\s*<h3>Demo Note<\/h3>\s*<p>This is a demo\.[\s\S]*?<\/p>\s*<\/article>/,
    out: p => `${p}<article class="policy-card">\n${p}  <h3>Your data</h3>\n${p}  <p>Bookings are stored in your own browser. Delete them any time from your account page.</p>\n${p}</article>`,
  },
  {
    name: 'footer contact',
    done: 'mailto:stjl093@gmail.com',
    re: /([ \t]*)<p>&copy; 2026 VoxVow Creator\.[\s\S]*?<\/p>/,
    out: p => `${p}<p>&copy; 2026–2027 VoxVow. <a href="/#policies">Policies</a> · <a href="/account/">Account</a> · <a href="mailto:stjl093@gmail.com">Contact</a></p>`,
  },
  {
    name: 'empty booking copy',
    done: 'See your booking history',
    re: /([ \t]*)<p>No booking in this session\.<\/p>/,
    out: p => `${p}<p>No bookings yet. <a href="/account/">See your booking history</a>.</p>`,
  },
  {
    name: 'header nav',
    done: 'href="/account/" class="nav-link"',
    re: /([ \t]*)<a href="#services" class="nav-link">Services<\/a>\s*\n[ \t]*<a href="#booking" class="nav-link">Book<\/a>\s*\n[ \t]*<a href="#assistant" class="nav-link">Ask<\/a>/,
    out: p => `${p}<a href="/services/" class="nav-link">Services</a>\n${p}<a href="/assistant/" class="nav-link">Book</a>\n${p}<a href="/account/" class="nav-link">Account</a>`,
  },
  {
    name: 'hero actions',
    done: 'href="/assistant/" class="btn btn-secondary"',
    re: /([ \t]*)<a href="#services" class="btn btn-primary">View Services<\/a>\s*\n[ \t]*<a href="#booking" class="btn btn-secondary">Book a Session<\/a>/,
    out: p => `${p}<a href="/services/" class="btn btn-primary">View Services</a>\n${p}<a href="/assistant/" class="btn btn-secondary">Book a Session</a>`,
  },
  {
    name: 'history link',
    done: 'View all bookings',
    re: /([ \t]*)<button type="button" id="btn-cancel-booking" class="btn btn-danger">Cancel Booking<\/button>/,
    out: p => `${p}<button type="button" id="btn-cancel-booking" class="btn btn-danger">Cancel Booking</button>\n${p}<p style="margin-top:.75rem"><a href="/account/">View all bookings</a></p>`,
  },
];

let applied = 0;
for (const e of edits) {
  if (s.includes(e.done)) { console.log('SKIP (already applied): ' + e.name); continue; }
  const m = e.re.exec(s);
  if (!m) { console.error('ANCHOR MISSING: ' + e.name); process.exit(1); }
  s = s.replace(m[0], e.out(m[1]));
  applied++;
  console.log('APPLIED: ' + e.name);
}

s = s.replace(/\n{3,}/g, '\n\n');
writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s);

const after = readFileSync(f, 'utf8');
for (const [label, re] of [
  ['demo claim', /this is a demo/i],
  ['demo only', /demo only/i],
  ['placeholder email', /book@voxvow\.example/],
  ['placeholder phone', /\+91-98765-43210/],
  ['placeholder address', /123 Creator Lane/],
]) {
  if (re.test(after)) { console.error('VERIFY FAILED: ' + label + ' still present'); process.exit(1); }
}
const nav = after.slice(after.indexOf('class="main-nav"'), after.indexOf('</nav>'));
if (/href="#/.test(nav)) { console.error('VERIFY FAILED: header nav still uses anchors'); process.exit(1); }
for (const id of ['id="assistant"', 'id="agent-app"', 'id="availability-form"', 'id="booking-form"', 'id="btn-cancel-booking"', 'id="latest-booking"']) {
  if (!after.includes(id)) { console.error('VERIFY FAILED: lost ' + id); process.exit(1); }
}
console.log(`VERIFIED: ${applied} edit(s) applied; line endings ${crlf ? 'CRLF' : 'LF'} preserved; all required ids intact.`);
