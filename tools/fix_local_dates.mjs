// The availability date picker must use the LOCAL calendar day, not toISOString()
// (which shifts the day backwards for IST visitors). Idempotent and self-verifying.
// Usage: node tools/fix_local_dates.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const f = 'sites/creator/js/script.js';
if (!existsSync(f)) { console.error('MISSING ' + f); process.exit(1); }
let s = readFileSync(f, 'utf8');

if (s.includes('today.getFullYear()')) { console.log('ALREADY FIXED — nothing to do.'); process.exit(0); }

const re = /^([ \t]*)const todayStr = today\.toISOString\(\)\.split\("T"\)\[0\];[ \t\r]*$/m;
const m = re.exec(s);
if (!m) {
  console.error('TARGET NOT FOUND. Run: grep -n "todayStr" sites/creator/js/script.js');
  process.exit(1);
}
const pad = m[1];
const line = pad + 'const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;';
writeFileSync(f, s.replace(m[0], line));

const after = readFileSync(f, 'utf8');
if (!after.includes('today.getFullYear()') || /const todayStr = today\.toISOString/.test(after)) {
  console.error('VERIFY FAILED.'); process.exit(1);
}
console.log('FIXED + VERIFIED: date picker uses the local calendar day.');
