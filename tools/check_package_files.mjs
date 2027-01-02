// Verifies every kit ships the files it actually imports. A published npm version is
// immutable, so a missing file must be caught BEFORE publish.
// Checks: "files" entries exist, main/exports targets shipped, transitive relative
// imports shipped, LICENSE and README present.
// Usage: node tools/check_package_files.mjs [--self-test]
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, normalize, sep } from 'node:path';
import assert from 'node:assert/strict';

const posix = p => p.split(sep).join('/');
const normEntry = e => posix(normalize(String(e))).replace(/^\.\//, '').replace(/\/+$/, '');

// Only real module statements, and the specifier MUST be a path (./ or ../).
// A CSS selector such as '.voxvow-providers' is NOT an import.
export function relativeImports(src) {
  const out = new Set();
  const FROM = /(?:^|\n)[ \t]*(?:import|export)\b(?:(?!;|\bimport\b|\bexport\b)[\s\S]){0,400}?\bfrom\s*['"](\.\.?\/[^'"]+)['"]/g;
  const BARE = /(?:^|\n)[ \t]*import\s*['"](\.\.?\/[^'"]+)['"]/g;
  for (const re of [FROM, BARE]) { let m; while ((m = re.exec(src)) !== null) out.add(m[1]); }
  return [...out];
}

function selfTest() {
  assert.deepEqual(
    relativeImports("import { a } from './a.mjs';\nexport * from './b.mjs';\nimport './c.mjs';"),
    ['./a.mjs', './b.mjs', './c.mjs']);
  assert.deepEqual(relativeImports("import {\n  a,\n  b,\n} from './multi.mjs';"), ['./multi.mjs']);
  assert.deepEqual(relativeImports("import x from '../up.mjs';"), ['../up.mjs']);
  assert.deepEqual(relativeImports("import fs from 'node:fs';"), []);
  assert.deepEqual(relativeImports(
    "export function filterPanelInputs(inputs){\n  return [...inputs].filter(i=>!(i.closest && i.closest('.voxvow-providers')));\n}"), []);
  assert.deepEqual(relativeImports("const PANEL='.voxvow-providers,.voxvow-convo';\nexport const X=1;"), []);
  console.log('SELF-TEST OK (6 fixtures, including the CSS-selector trap)');
}

if (process.argv.includes('--self-test')) { selfTest(); process.exit(0); }

const ROOT = 'packages';
let problems = 0;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.endsWith('.tgz')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function covered(rel, files) {
  const r = normEntry(rel);
  return files.some(f => { const e = normEntry(f); return r === e || r.startsWith(e + '/'); });
}

function resolveSpecifier(fromFull, spec) {
  const cand = join(dirname(fromFull), spec);
  for (const c of [cand, cand + '.mjs', cand + '.js', join(cand, 'index.mjs'), join(cand, 'index.js')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

for (const kit of readdirSync(ROOT)) {
  const dir = join(ROOT, kit);
  if (!statSync(dir).isDirectory()) continue;
  const pjPath = join(dir, 'package.json');
  if (!existsSync(pjPath)) { console.error(`SKIP ${kit}: no package.json`); continue; }
  const pj = JSON.parse(readFileSync(pjPath, 'utf8'));
  const files = Array.isArray(pj.files) ? pj.files : null;
  if (!files) { console.error(`FAIL ${kit}: no "files" allowlist — npm would ship everything`); problems++; continue; }

  const errs = [];
  for (const f of files) if (!existsSync(join(dir, f))) errs.push(`"files" lists ${f} but it does not exist on disk`);
  for (const must of ['LICENSE', 'README.md']) {
    if (!existsSync(join(dir, must))) errs.push(`missing ${must} on disk`);
    else if (!covered(must, files)) errs.push(`${must} not in "files"`);
  }

  const entryPoints = [];
  const collect = v => {
    if (typeof v === 'string') entryPoints.push(v);
    else if (v && typeof v === 'object') for (const x of Object.values(v)) collect(x);
  };
  if (pj.main) entryPoints.push(pj.main);
  if (pj.exports) collect(pj.exports);
  for (const ep of entryPoints) {
    const rel = normEntry(ep);
    if (!existsSync(join(dir, rel))) errs.push(`entry target missing on disk: ${ep}`);
    else if (!covered(rel, files)) errs.push(`entry target not shipped: ${ep}`);
  }

  const shipped = walk(dir).filter(f =>
    /\.(mjs|js)$/.test(f) &&
    !posix(relative(dir, f)).startsWith('tests/') &&
    covered(posix(relative(dir, f)), files));

  const seen = new Set();
  const queue = [...shipped];
  while (queue.length) {
    const full = queue.pop();
    if (seen.has(full)) continue;
    seen.add(full);
    const selfRel = posix(relative(dir, full));
    for (const spec of relativeImports(readFileSync(full, 'utf8'))) {
      const target = resolveSpecifier(full, spec);
      if (!target) { errs.push(`${selfRel}: cannot resolve import "${spec}"`); continue; }
      const rel = posix(relative(dir, target));
      if (!covered(rel, files)) errs.push(`${selfRel}: imports "${spec}" but ${rel} is NOT in "files"`);
      else if (!seen.has(target)) queue.push(target);
    }
  }

  if (errs.length) { problems += errs.length; console.error(`FAIL ${kit}`); for (const e of errs) console.error('   - ' + e); }
  else console.log(`OK   ${kit} — ${shipped.length} source file(s), all imports shipped`);
}

if (problems) { console.error(`\n${problems} packaging problem(s). FIX BEFORE npm publish — versions are immutable.`); process.exit(1); }
console.log('\nPACKAGING CHECK OK');
