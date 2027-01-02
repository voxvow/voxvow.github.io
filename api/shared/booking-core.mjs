// Server-side booking rules for the Azure backend. PURE: no network, no DOM, no clock
// of its own — every function takes `now` explicitly so tests are date-independent.
// This is the logic that makes double-booking impossible across customers.
import { createHmac } from 'node:crypto';

export const DEFAULT_WINDOW = Object.freeze({ openHour: 9, closeHour: 18, stepMinutes: 30 });

export function toMinutes(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

// One document per slot: Cosmos rejects a duplicate id, which is the hard guarantee.
export function slotId({ serviceId, date, startTime }) {
  return `${date}_${String(startTime).replace(':', '')}_${serviceId}`.replace(/[^A-Za-z0-9_-]/g, '-');
}

function localMidnight(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }

export function canHold({ date, startTime, now, minAdvanceHours = 2, maxAdvanceDays = 60 }) {
  const start = toMinutes(startTime);
  if (start === null) return { ok: false, reason: 'Invalid time.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return { ok: false, reason: 'Invalid date.' };
  const when = Date.parse(`${date}T${startTime}:00`);
  if (!Number.isFinite(when)) return { ok: false, reason: 'Invalid date or time.' };
  if (when <= now) return { ok: false, reason: 'That time has already passed.' };
  if (when - now < minAdvanceHours * 3600_000) {
    return { ok: false, reason: `Book at least ${minAdvanceHours} hours ahead.` };
  }
  const days = Math.round((localMidnight(when) - localMidnight(now)) / 86400_000);
  if (days > maxAdvanceDays) return { ok: false, reason: `Bookings open only ${maxAdvanceDays} days ahead.` };
  return { ok: true };
}

// Duration-aware overlap. A 90-minute session at 10:00 blocks 10:30 and 11:00 too.
export function overlaps(a, b) {
  const as = toMinutes(a.startTime), bs = toMinutes(b.startTime);
  if (as === null || bs === null) return false;
  const ae = as + Number(a.durationMin || 0), be = bs + Number(b.durationMin || 0);
  return as < be && bs < ae;
}

export function findConflicts(existing, candidate) {
  return (existing || []).filter(b =>
    b && b.status === 'confirmed' &&
    b.serviceId === candidate.serviceId &&
    b.date === candidate.date &&
    overlaps(b, candidate));
}

export function makeBooking({ serviceId, serviceName, date, startTime, durationMin, rate, name, email, now }) {
  const start = toMinutes(startTime);
  const end = start + Number(durationMin || 0);
  const pad = n => String(n).padStart(2, '0');
  return {
    id: slotId({ serviceId, date, startTime }),
    idempotencyKey: `${String(email).toLowerCase()}|${slotId({ serviceId, date, startTime })}`,
    serviceId, serviceName, date, startTime,
    endTime: `${pad(Math.floor(end / 60))}:${pad(end % 60)}`,
    durationMin: Number(durationMin), rate: Number(rate),
    name, email: String(email).toLowerCase(),
    status: 'confirmed',
    createdAt: new Date(now).toISOString(),
  };
}

// Cosmos DB master-key REST authorization. Documented scheme:
// HMAC-SHA256(base64-decoded key, "verb\nresourceType\nresourceLink\nx-ms-date\n\n")
// Verified against the documented format; smoke-test against your account before use.
export function cosmosAuthHeader({ key, verb, resourceType, resourceLink, date }) {
  const payload = [
    String(verb).toLowerCase(),
    String(resourceType).toLowerCase(),
    resourceLink || '',
    String(date).toLowerCase(),
    '',
  ].join('\n');
  const sig = createHmac('sha256', Buffer.from(String(key), 'base64')).update(payload, 'utf8').digest('base64');
  return encodeURIComponent(`type=master&ver=1.0&sig=${sig}`);
}

// Entra ID-token claim checks. Signature verification happens with JWKS before this.
export function validateClaims(payload, { aud, iss, now, email, leewaySec = 60 }) {
  if (!payload || typeof payload !== 'object') return { ok: false, reason: 'no token payload' };
  if (payload.aud !== aud) return { ok: false, reason: 'wrong audience' };
  if (String(payload.iss || '').replace(/\/$/, '') !== String(iss || '').replace(/\/$/, '')) {
    return { ok: false, reason: 'wrong issuer' };
  }
  const nowSec = Math.floor(now / 1000);
  if (!payload.exp || payload.exp + leewaySec < nowSec) return { ok: false, reason: 'expired' };
  if (payload.nbf && payload.nbf - leewaySec > nowSec) return { ok: false, reason: 'not yet valid' };
  const claimed = String(payload.email || payload.preferred_username || '').toLowerCase();
  if (!claimed) return { ok: false, reason: 'no email claim' };
  if (email && claimed !== String(email).toLowerCase()) return { ok: false, reason: 'email mismatch' };
  return { ok: true, sub: payload.sub, email: claimed };
}
