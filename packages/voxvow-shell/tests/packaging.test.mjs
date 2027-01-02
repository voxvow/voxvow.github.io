import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const pj = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const shipped = f => pj.files.includes(f);

test('every module shell.mjs imports is shipped', () => {
  const src = readFileSync(new URL('../shell.mjs', import.meta.url), 'utf8');
  const specs = [...src.matchAll(/from\s+'(\.\/[^']+)'/g)].map(m => m[1].replace('./', ''));
  assert.ok(specs.length > 0, 'no relative imports found — parser drift');
  for (const s of specs) {
    assert.ok(shipped(s), `${s} is imported by shell.mjs but missing from "files"`);
    assert.ok(existsSync(new URL('../' + s, import.meta.url)), `${s} missing on disk`);
  }
});

test('the OIDC modules are shipped and exported', () => {
  for (const f of ['oidc.mjs', 'auth-config.mjs']) assert.ok(shipped(f), `${f} not in "files"`);
  assert.equal(pj.exports['./oidc'], './oidc.mjs');
  assert.equal(pj.exports['./auth-config'], './auth-config.mjs');
});

test('license, readme and theme are shipped', () => {
  for (const f of ['LICENSE', 'README.md', 'theme.css']) assert.ok(shipped(f), `${f} not in "files"`);
  assert.equal(pj.license, 'Apache-2.0');
});

test('mountShell accepts an injected auth config so consumers need not edit node_modules', () => {
  const src = readFileSync(new URL('../shell.mjs', import.meta.url), 'utf8');
  assert.match(src, /authConfig\s*:\s*configOverride/);
  assert.match(src, /configOverride\s*\|\|\s*authConfig/);
});
