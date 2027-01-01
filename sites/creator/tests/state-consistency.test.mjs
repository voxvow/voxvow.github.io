import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage } from '../js/app.js';

const NOW = Date.parse('2027-03-01T08:00:00');
const now = () => NOW;

class FakeStorage {
  constructor(){ this.m = new Map(); }
  getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k,v){ this.m.set(k, String(v)); }
  removeItem(k){ this.m.delete(k); }
}
const mk = (storage = new FakeStorage(), extra = {}) =>
  createPage({ storage, now, today: '2027-03-01', ...extra });

function withTZ(tz, fn) {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  try { return fn(); } finally { if (prev === undefined) delete process.env.TZ; else process.env.TZ = prev; }
}

function book(page, startTime = '10:00') {
  const args = { serviceId: 'quick-consult', date: '2027-03-02', startTime };
  assert.equal(page.holdSlot({ ...args, expectedVersion: page.readState().version }).ok, true);
  const who = { name: 'Asha Rao', email: 'asha@example.com' };
  assert.equal(page.fillBookingForm({ ...args, ...who }).ok, true);
  const out = page.bookSlot({ ...args, ...who, expectedVersion: page.readState().version });
  assert.equal(out.ok, true, out.reason);
  return out.booking;
}

test('today is the LOCAL calendar day for visitors ahead of UTC (IST)', () => {
  withTZ('Asia/Kolkata', () => {
    const p = mk();
    assert.equal(p.readState().today, '2027-03-01');
  });
});

test('tomorrow is the next LOCAL calendar day for IST visitors', () => {
  withTZ('Asia/Kolkata', () => {
    const p = mk();
    assert.equal(p.readState().tomorrow, '2027-03-02');
  });
});

test('local dates roll correctly across a month boundary and stay correct in UTC', () => {
  withTZ('Asia/Kolkata', () => {
    const p = createPage({ storage: new FakeStorage(), now, today: '2027-03-31' });
    assert.equal(p.readState().today, '2027-03-31');
    assert.equal(p.readState().tomorrow, '2027-04-01');
  });
  withTZ('UTC', () => {
    const p = mk();
    assert.equal(p.readState().today, '2027-03-01');
    assert.equal(p.readState().tomorrow, '2027-03-02');
  });
});

test('refresh() adopts a booking written by another page sharing the same storage', () => {
  const store = new FakeStorage();
  const viewer = mk(store);
  assert.deepEqual(viewer.listBookings().bookings, []);
  const writer = mk(store);
  const b = book(writer);
  viewer.refresh();
  assert.equal(viewer.listBookings().bookings.length, 1);
  assert.equal(viewer.readState().latestBooking.code, b.code);
});

test('refresh() adopts a deletion made elsewhere (no stale in-memory copy)', () => {
  const store = new FakeStorage();
  const a = mk(store); book(a);
  const b = mk(store);
  assert.equal(b.listBookings().bookings.length, 1);
  a.clearLocalData();
  b.refresh();
  assert.deepEqual(b.listBookings().bookings, []);
  assert.equal(b.readState().latestBooking, null);
});

test('a stale tab cannot resurrect deleted bookings after it refreshes and writes', () => {
  const store = new FakeStorage();
  const a = mk(store); book(a);
  const b = mk(store);
  a.clearLocalData();
  b.refresh();
  b.searchAvailability({ date: '2027-03-02', serviceId: 'quick-consult' }); // triggers a save
  assert.deepEqual(mk(store).listBookings().bookings, []);
});
