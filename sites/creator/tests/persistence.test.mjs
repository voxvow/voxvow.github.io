import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPage } from '../js/app.js';

const TODAY = '2027-03-01';
const NOW = Date.parse('2027-03-01T08:00:00');
const now = () => NOW;

class FakeStorage {
  constructor(){ this.m = new Map(); }
  getItem(k){ return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k,v){ this.m.set(k, String(v)); }
  removeItem(k){ this.m.delete(k); }
}
const mk = (storage = new FakeStorage(), extra = {}) =>
  createPage({ storage, now, today: TODAY, ...extra });

function book(page, { date = '2027-03-02', startTime = '10:00', serviceId = 'quick-consult',
                      name = 'Asha Rao', email = 'asha@example.com' } = {}) {
  const v0 = page.readState().version;
  const held = page.holdSlot({ serviceId, date, startTime, expectedVersion: v0 });
  assert.equal(held.ok, true, held.reason);
  const filled = page.fillBookingForm({ serviceId, date, startTime, name, email });
  assert.equal(filled.ok, true, filled.reason);
  const booked = page.bookSlot({ serviceId, date, startTime, expectedVersion: page.readState().version, name, email });
  assert.equal(booked.ok, true, booked.reason);
  return booked.booking;
}

test('a fresh page starts empty with version 0', () => {
  const p = mk();
  const s = p.readState();
  assert.equal(s.version, 0);
  assert.equal(s.latestBooking, null);
  assert.deepEqual(p.listBookings().bookings, []);
});

test('a confirmed booking survives a reload (same browser storage)', () => {
  const store = new FakeStorage();
  const a = mk(store);
  const b = book(a);
  const reloaded = mk(store);
  assert.equal(reloaded.readState().latestBooking.code, b.code);
  assert.equal(reloaded.lookUpBooking({ code: b.code, email: b.email }).ok, true);
});

test('the version counter survives a reload so stale writes are still refused', () => {
  const store = new FakeStorage();
  const a = mk(store); book(a);
  const reloaded = mk(store);
  const res = reloaded.holdSlot({ serviceId:'quick-consult', date:'2027-03-03', startTime:'11:00', expectedVersion: 0 });
  assert.equal(res.ok, false);
  assert.equal(res.field, 'expectedVersion');
});

test('an unexpired hold survives a reload; an expired one is dropped', () => {
  const store = new FakeStorage();
  const a = mk(store);
  a.holdSlot({ serviceId:'quick-consult', date:'2027-03-02', startTime:'10:00', expectedVersion: 0 });
  assert.ok(mk(store).readState().heldSlot);
  const later = createPage({ storage: store, now: () => NOW + 11 * 60 * 1000, today: TODAY });
  assert.equal(later.readState().heldSlot, null);
});

test('two bookings are both kept and both lookable (history, not just the latest)', () => {
  const p = mk();
  const one = book(p, { startTime: '10:00' });
  const two = book(p, { startTime: '11:00', email: 'asha@example.com' });
  assert.equal(p.listBookings().bookings.length, 2);
  assert.equal(p.lookUpBooking({ code: one.code, email: one.email }).ok, true);
  assert.equal(p.lookUpBooking({ code: two.code, email: two.email }).ok, true);
  assert.equal(p.readState().latestBooking.code, two.code);
});

test('a booked slot is reported unavailable, and a second booking of it is refused', () => {
  const p = mk();
  book(p, { startTime: '10:00' });
  const search = p.searchAvailability({ date: '2027-03-02', serviceId: 'quick-consult' });
  const slot = search.results[0].slots.find(s => s.start === '10:00');
  assert.equal(slot.booked, true);
  assert.equal(slot.available, false);
  const again = p.holdSlot({ serviceId:'quick-consult', date:'2027-03-02', startTime:'10:00', expectedVersion: p.readState().version });
  assert.equal(again.ok, false);
});

test('cancelling frees the slot again', () => {
  const p = mk();
  const b = book(p, { startTime: '10:00' });
  const res = p.cancelBooking({ code: b.code, email: b.email, expectedVersion: p.readState().version });
  assert.equal(res.ok, true);
  assert.equal(res.booking.status, 'cancelled');
  const search = p.searchAvailability({ date: '2027-03-02', serviceId: 'quick-consult' });
  assert.equal(search.results[0].slots.find(s => s.start === '10:00').available, true);
});

test('cancellation requires the matching code and email', () => {
  const p = mk();
  const b = book(p);
  const res = p.cancelBooking({ code: b.code, email: 'wrong@example.com', expectedVersion: p.readState().version });
  assert.equal(res.ok, false);
  assert.equal(p.listBookings().bookings[0].status, 'confirmed');
});

test('cancellation refuses a stale expectedVersion and refuses twice', () => {
  const p = mk();
  const b = book(p);
  assert.equal(p.cancelBooking({ code: b.code, email: b.email, expectedVersion: 0 }).ok, false);
  assert.equal(p.cancelBooking({ code: b.code, email: b.email, expectedVersion: p.readState().version }).ok, true);
  assert.equal(p.cancelBooking({ code: b.code, email: b.email, expectedVersion: p.readState().version }).ok, false);
});

test('booking codes are unambiguous, unique and not Math.random-shaped', () => {
  const p = mk();
  const codes = new Set();
  for (const startTime of ['10:00','11:00','12:00','13:00']) codes.add(book(p, { startTime }).code);
  assert.equal(codes.size, 4);
  for (const c of codes) assert.match(c, /^VX-[A-HJ-NP-Z2-9]{6}$/);
});

test('clearLocalData wipes the browser record and the in-page state', () => {
  const store = new FakeStorage();
  const a = mk(store); book(a);
  a.clearLocalData();
  assert.deepEqual(a.listBookings().bookings, []);
  assert.equal(mk(store).readState().latestBooking, null);
});

test('corrupt stored JSON falls back to an empty page instead of throwing', () => {
  const store = new FakeStorage();
  store.setItem('voxvow.creator.state.v1', '{not json');
  const p = mk(store);
  assert.equal(p.readState().version, 0);
  assert.deepEqual(p.listBookings().bookings, []);
});

test('a failing storage write never breaks a booking', () => {
  const store = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  const p = mk(store);
  const b = book(p);
  assert.equal(b.status, 'confirmed');
  assert.equal(p.storageInfo().persisted, false);
});

test('readState keeps its existing shape so the agent contract is unchanged', () => {
  const p = mk();
  assert.deepEqual(Object.keys(p.readState()).sort(),
    ['ok','version','today','tomorrow','services','pageFacts','heldSlot','bookingForm','latestBooking','lastSearch'].sort());
});
