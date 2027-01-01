import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage, createAuth, validateUsername, validatePassword, hashPassword, randomSalt } from '../auth.mjs';
import { navModel } from '../shell.mjs';
const NOW = 1_700_000_000_000;
const now = () => NOW;
function mk(opts={}){ return createAuth({ store:new MemoryStorage(), sessionStore:new MemoryStorage(), now, ...opts }); }
test('validateUsername accepts a-z0-9_.- 3..32, rejects others', () => {
  assert.equal(validateUsername('sid_200ok'), true);
  for (const bad of ['ab','UPPER','has space','x'.repeat(33),'']) assert.equal(validateUsername(bad), false);
});
test('validatePassword requires >=10 chars, letter and digit', () => {
  assert.equal(validatePassword('voxvow12345'), true);
  for (const bad of ['short1','allletterslong','12345678901','']) assert.equal(validatePassword(bad), false);
});
test('hashPassword is 64-hex, salt-dependent, deterministic per salt', async () => {
  const a=await hashPassword('pw12345678','saltA'), b=await hashPassword('pw12345678','saltA'), c=await hashPassword('pw12345678','saltB');
  assert.equal(a,b); assert.notEqual(a,c); assert.match(a,/^[0-9a-f]{64}$/);
  assert.match(randomSalt(),/^[0-9a-f]{32}$/);
});
test('register stores salted hash, never plaintext', async () => {
  const store=new MemoryStorage(); const a=createAuth({ store, sessionStore:new MemoryStorage(), now });
  await a.register('demo_user','voxvow12345');
  const raw=store.getItem('voxvow.shell.v1.users');
  assert.ok(!raw.includes('voxvow12345'));
  const u=JSON.parse(raw).demo_user;
  assert.match(u.hash,/^[0-9a-f]{64}$/); assert.match(u.salt,/^[0-9a-f]{32}$/);
});
test('duplicate register rejects with exists', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345');
  await assert.rejects(a.register('demo_user','voxvow12345'), e=>e.code==='exists');
});
test('login sets session; currentUser returns username', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345');
  await a.login('demo_user','voxvow12345');
  assert.equal(a.currentUser(),'demo_user');
});
test('wrong password rejects and leaves no session', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345');
  await assert.rejects(a.login('demo_user','wrongpass123'), e=>e.code==='bad-credentials');
  assert.equal(a.currentUser(),null);
});
test('unknown user login rejects', async () => {
  const a=mk(); await assert.rejects(a.login('nobody','voxvow12345'), e=>e.code==='bad-credentials');
});
test('logout clears session', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345'); await a.login('demo_user','voxvow12345');
  a.logout(); assert.equal(a.currentUser(),null);
});
test('session expires after TTL (fixed clock)', async () => {
  const store=new MemoryStorage(), ss=new MemoryStorage();
  const a=createAuth({ store, sessionStore:ss, now, ttlMs:1000 });
  await a.register('demo_user','voxvow12345'); await a.login('demo_user','voxvow12345');
  const later=createAuth({ store, sessionStore:ss, now:()=>NOW+1001, ttlMs:1000 });
  assert.equal(later.currentUser(),null);
});
test('changePassword verifies old, then old fails and new works', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345');
  await a.changePassword('demo_user','voxvow12345','newpass12345');
  await assert.rejects(a.login('demo_user','voxvow12345'), e=>e.code==='bad-credentials');
  await a.login('demo_user','newpass12345'); assert.equal(a.currentUser(),'demo_user');
});
test('forget removes user and session', async () => {
  const a=mk(); await a.register('demo_user','voxvow12345'); await a.login('demo_user','voxvow12345');
  a.forget('demo_user');
  assert.equal(a.currentUser(),null);
  await assert.rejects(a.login('demo_user','voxvow12345'), e=>e.code==='bad-credentials');
});
test('signed-out nav offers Sign in and Register, never Sign out', () => {
  const m=navModel(false);
  assert.deepEqual(m.actions.map(a=>a.label), ['Sign in','Register']);
  assert.equal(m.actions.find(a=>a.action==='signup').primary, true);
});
test('signed-in nav offers Account link and Sign out', () => {
  const m=navModel(true);
  assert.deepEqual(m.actions.map(a=>a.label), ['Account','Sign out']);
  assert.equal(m.actions[0].href, '/account/');
  assert.ok(m.links.length>=4);
});
test('nav links are root-absolute so subpages do not 404', () => {
  const hrefs=navModel(false).links.map(l=>l.href);
  assert.ok(hrefs.includes('/')); assert.ok(hrefs.includes('/brand/')); assert.ok(hrefs.includes('/dev/'));
  assert.ok(!hrefs.includes('brand/')); assert.ok(!hrefs.includes('dev/'));
});
test('Assistant is a separate page by default, not an in-page anchor', () => {
  const hrefs=navModel(false).links.map(l=>l.href);
  assert.ok(hrefs.includes('/assistant/'));
  assert.ok(!hrefs.includes('#assistant'));
});
test('Services is its own page in the nav', () => {
  assert.ok(navModel(false).links.some(l=>l.label==='Services' && l.href==='/services/'));
});
test('assistantHref can be overridden or removed', () => {
  assert.ok(navModel(true,{ assistantHref:'/#assistant' }).links.some(l=>l.href==='/#assistant'));
  assert.ok(!navModel(true,{ assistantHref:'' }).links.some(l=>l.label==='Assistant'));
});
test('activePath marks exactly one current link, ignoring trailing slash and hash', () => {
  const m=navModel(false,{ activePath:'/assistant' });
  const cur=m.links.filter(l=>l.current);
  assert.equal(cur.length,1); assert.equal(cur[0].label,'Assistant');
  assert.equal(navModel(false,{ activePath:'/' }).links.filter(l=>l.current)[0].label,'Home');
  assert.equal(navModel(false,{ activePath:'/brand/#x' }).links.filter(l=>l.current)[0].label,'Brand desk');
  assert.equal(navModel(false).links.filter(l=>l.current).length,0);
});
test('no auth UI when the provider is not configured (never fake auth)', () => {
  assert.equal(navModel(false,{ authEnabled:false }).actions.length, 0);
  assert.equal(navModel(true,{ authEnabled:false }).actions.length, 0);
});
test('explicit hideAuth suppresses auth actions on both states', () => {
  assert.equal(navModel(false,{ authOff:true }).actions.length, 0);
  assert.equal(navModel(true,{ authOff:true }).actions.length, 0);
});
