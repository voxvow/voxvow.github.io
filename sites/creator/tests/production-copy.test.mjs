import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('public page never claims to be a demo', () => {
  assert.ok(!/this is a demo/i.test(html), 'demo language found on the public page');
  assert.ok(!/demo only/i.test(html), '"demo only" language found on the public page');
  assert.ok(!/>Demo Note</.test(html), 'Demo Note card found on the public page');
});

test('public page publishes no placeholder contact details', () => {
  assert.ok(!html.includes('book@voxvow.example'), 'placeholder email still published');
  assert.ok(!html.includes('+91-98765-43210'), 'placeholder phone still published');
  assert.ok(!html.includes('123 Creator Lane'), 'placeholder address still published');
});

test('header navigation targets real pages, not in-page anchors', () => {
  const nav = html.slice(html.indexOf('class="main-nav"'), html.indexOf('</nav>'));
  assert.ok(nav.includes('href="/services/"'), 'Services must link to /services/');
  assert.ok(nav.includes('href="/assistant/"'), 'Book must link to /assistant/');
  assert.ok(nav.includes('href="/account/"'), 'Account must link to /account/');
  assert.ok(!/href="#/.test(nav), 'header nav must not use in-page anchors');
});

test('the assistant mount point stays on the landing page (conformance drives /)', () => {
  assert.ok(html.includes('id="assistant"'), 'assistant section removed from /');
  assert.ok(html.includes('id="agent-app"'), 'agent mount slot removed from /');
  assert.ok(html.includes('id="availability-form"') && html.includes('id="booking-form"'),
    'booking element ids removed — script.js binds them at load');
});
