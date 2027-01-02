import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toMinutes, slotId, canHold, overlaps, findConflicts, makeBooking,
         cosmosAuthHeader, validateClaims, DEFAULT_WINDOW } from '../shared/booking-core.mjs';

const NOW = Date.parse('2027-03-01T08:00:00');
const now = NOW;
const cand = (o={}) => ({ serviceId:'brand-strategy', date:'2027-03-02', startTime:'10:00', durationMin:90, ...o });

test('window defaults are sane', () => {
  assert.equal(DEFAULT_WINDOW.openHour, 9);
  assert.equal(DEFAULT_WINDOW.stepMinutes, 30);
});
test('toMinutes parses and rejects malformed times', () => {
  assert.equal(toMinutes('09:30'), 570);
  for (const bad of ['9:30','25:00','10:61','',null]) assert.equal(toMinutes(bad), null);
});
test('slotId is deterministic and Cosmos-id safe', () => {
  const a = slotId({ serviceId:'brand-strategy', date:'2027-03-02', startTime:'10:00' });
  assert.equal(a, slotId({ serviceId:'brand-strategy', date:'2027-03-02', startTime:'10:00' }));
  assert.match(a, /^[A-Za-z0-9_-]+$/);
});
test('canHold refuses a past slot', () => {
  assert.equal(canHold({ date:'2027-03-01', startTime:'07:00', now }).ok, false);
});
test('canHold enforces the minimum advance hours', () => {
  const r = canHold({ date:'2027-03-01', startTime:'09:00', now, minAdvanceHours:2 });
  assert.equal(r.ok, false);
  assert.match(r.reason, /2 hours ahead/);
});
test('canHold enforces the maximum advance days', () => {
  assert.equal(canHold({ date:'2027-06-01', startTime:'10:00', now, maxAdvanceDays:60 }).ok, false);
});
test('canHold accepts a valid future slot', () => {
  assert.equal(canHold({ date:'2027-03-02', startTime:'10:00', now }).ok, true);
});
test('overlaps detects the identical start', () => {
  assert.equal(overlaps(cand(), cand({ durationMin:30 })), true);
});
test('a 90-minute session overlaps the following half-hour slots', () => {
  assert.equal(overlaps(cand(), cand({ startTime:'10:30', durationMin:30 })), true);
  assert.equal(overlaps(cand(), cand({ startTime:'11:00', durationMin:30 })), true);
});
test('adjacent sessions do not overlap', () => {
  assert.equal(overlaps(cand(), cand({ startTime:'11:30', durationMin:30 })), false);
});
test('findConflicts ignores cancelled bookings and other services or days', () => {
  const existing = [
    { ...cand(), status:'cancelled' },
    { ...cand({ serviceId:'quick-consult' }), status:'confirmed' },
    { ...cand({ date:'2027-03-03' }), status:'confirmed' },
  ];
  assert.equal(findConflicts(existing, cand()).length, 0);
});
test('findConflicts catches a real overlap from another customer', () => {
  const existing = [{ ...cand({ startTime:'10:30', durationMin:30 }), status:'confirmed', email:'other@example.com' }];
  assert.equal(findConflicts(existing, cand()).length, 1);
});
test('makeBooking derives end time, id and a stable idempotency key', () => {
  const b = makeBooking({ ...cand(), serviceName:'Brand Strategy', rate:15000, name:'Asha', email:'Asha@Example.com', now });
  assert.equal(b.endTime, '11:30');
  assert.equal(b.id, slotId(cand()));
  assert.equal(b.email, 'asha@example.com');
  assert.equal(b.idempotencyKey, `asha@example.com|${b.id}`);
});
test('cosmosAuthHeader is deterministic, url-encoded and key-dependent', () => {
  const key = Buffer.from('super-secret-key').toString('base64');
  const args = { key, verb:'POST', resourceType:'docs', resourceLink:'dbs/voxvow/colls/bookings', date:'Tue, 02 Mar 2027 10:00:00 GMT' };
  const a = cosmosAuthHeader(args), b = cosmosAuthHeader(args);
  assert.equal(a, b);
  assert.match(a, /^type%3Dmaster%26ver%3D1.0%26sig%3D/);
  assert.notEqual(a, cosmosAuthHeader({ ...args, key: Buffer.from('other').toString('base64') }));
});
test('validateClaims rejects wrong audience, issuer, expiry and email; accepts a good token', () => {
  const good = { aud:'client-1', iss:'https://voxvow.ciamlogin.com/t/v2.0', exp:Math.floor(now/1000)+600, email:'asha@example.com', sub:'u1' };
  const opts = { aud:'client-1', iss:'https://voxvow.ciamlogin.com/t/v2.0/', now, email:'asha@example.com' };
  assert.equal(validateClaims(good, opts).ok, true);
  assert.equal(validateClaims({ ...good, aud:'other' }, opts).reason, 'wrong audience');
  assert.equal(validateClaims({ ...good, iss:'https://evil.example' }, opts).reason, 'wrong issuer');
  assert.equal(validateClaims({ ...good, exp:Math.floor(now/1000)-600 }, opts).reason, 'expired');
  assert.equal(validateClaims(good, { ...opts, email:'someone@else.com' }).reason, 'email mismatch');
});
