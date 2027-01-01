// VoxVow Creator — Page State & Operations
// Exports App.page as a module. Buttons and forms call these methods.
// The assistant wraps the same methods via site-actions.js.
//
// State persists in the visitor's own browser (localStorage). Node has no localStorage,
// so tests run against in-memory state and behave exactly as before. No API keys,
// tokens or provider data are ever written here — only the visitor's own booking data.
//
// Calendar dates are formatted from LOCAL components. toISOString() would shift the
// day backwards for visitors ahead of UTC (e.g. IST), which is this site's audience.

import { CreatorData } from "./creator-data.js";
import { BookingRules } from "./booking-rules.js";

const STORAGE_KEY = "voxvow.creator.state.v1";
const SCHEMA = 1;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I, O, 0, 1

function isoLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyState() {
  return { version: 0, heldSlot: null, bookingForm: null, bookings: [], lastSearch: null };
}

function memoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

function resolveStorage(explicit) {
  if (explicit) return { store: explicit, mode: "provided" };
  try {
    const ls = globalThis.localStorage;
    if (ls) {
      const probe = "__voxvow_probe__";
      ls.setItem(probe, "1");
      ls.removeItem(probe);
      return { store: ls, mode: "browser" };
    }
  } catch { /* private mode / disabled storage */ }
  return { store: memoryStorage(), mode: "memory" };
}

function readPersisted(store) {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || p.schema !== SCHEMA) return null;
    return {
      version: Number.isInteger(p.version) ? p.version : 0,
      heldSlot: p.heldSlot ?? null,
      bookingForm: p.bookingForm ?? null,
      bookings: Array.isArray(p.bookings) ? p.bookings : [],
      lastSearch: p.lastSearch ?? null,
    };
  } catch {
    return null; // corrupt payload must never break the page
  }
}

/**
 * Creates the page object with state reader and operations.
 * @param {Object} opts - { storage?, now?, today?, rand? } (injected for deterministic tests)
 * @returns {Object} Page API
 */
export function createPage(opts = {}) {
  const { store, mode } = resolveStorage(opts.storage);
  const now = typeof opts.now === "function" ? opts.now : () => Date.now();
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const services = CreatorData.SERVICES;

  const todayOverride = opts.today || globalThis.__VOXVOW_TEST_TODAY__ || null;
  const today = todayOverride ? new Date(todayOverride + "T00:00:00") : new Date(now());
  today.setHours(0, 0, 0, 0);

  let storageOk = true;
  let state = readPersisted(store) || emptyState();

  // A hold from a previous visit may have expired while the tab was closed.
  if (state.heldSlot && state.heldSlot.expiresAt <= now()) state.heldSlot = null;

  function save() {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify({
        schema: SCHEMA,
        version: state.version,
        heldSlot: state.heldSlot,
        bookingForm: state.bookingForm,
        bookings: state.bookings,
        lastSearch: state.lastSearch,
      }));
      storageOk = true;
    } catch {
      storageOk = false; // quota/private mode: keep working in memory, never throw
    }
  }
  save();

  // Adopt changes made by another tab, including a deletion. Without this, a stale tab
  // would re-persist bookings the visitor deleted elsewhere.
  function reloadFromStore() {
    state = readPersisted(store) || emptyState();
    if (state.heldSlot && state.heldSlot.expiresAt <= now()) state.heldSlot = null;
  }
  if (mode === "browser" && typeof globalThis.addEventListener === "function") {
    globalThis.addEventListener("storage", (e) => {
      if (!e || e.key === STORAGE_KEY || e.key === null) reloadFromStore();
    });
  }

  function todayISO() { return isoLocal(today); }

  function tomorrowISO() {
    const t = new Date(today);
    t.setDate(t.getDate() + 1);
    return isoLocal(t);
  }

  function holdDurationMs() {
    const minutes = BookingRules.getRules().holdDurationMinutes;
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60 * 1000;
  }

  function generateCode() {
    const taken = new Set(state.bookings.map(b => b.code));
    for (let attempt = 0; attempt < 64; attempt++) {
      let body = "";
      const c = globalThis.crypto;
      if (c && typeof c.getRandomValues === "function") {
        const bytes = new Uint8Array(6);
        c.getRandomValues(bytes);
        for (const b of bytes) body += CODE_ALPHABET[b % CODE_ALPHABET.length];
      } else {
        for (let i = 0; i < 6; i++) body += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
      }
      const code = "VX-" + body;
      if (!taken.has(code)) return code;
    }
    throw new Error("Could not allocate a unique booking code.");
  }

  function findService(id) { return services.find(s => s.id === id); }

  function confirmedBookings() { return state.bookings.filter(b => b.status === "confirmed"); }

  function latestBooking() {
    return state.bookings.length ? state.bookings[state.bookings.length - 1] : null;
  }

  function findBooking(code, email) {
    return state.bookings.find(b => b.code === code && b.email === email) || null;
  }

  function feeFor(booking) {
    const rules = BookingRules.getRules();
    const when = Date.parse(booking.date + "T" + booking.startTime);
    const hoursUntil = (when - now()) / (1000 * 60 * 60);
    const cutoff = rules.freeCancellationHours;
    const late = hoursUntil < cutoff;
    const fee = late ? Math.round(booking.rate * (rules.lateCancellationFeePercent / 100)) : 0;
    return {
      fee,
      feeDisplay: `₹${fee.toLocaleString()}`,
      policy: late ? `Within ${cutoff} hours: ${rules.lateCancellationFeePercent}% fee` : "Free cancellation",
      hoursUntil: Math.round(hoursUntil * 10) / 10,
    };
  }

  function getAvailability(date, serviceId) {
    const service = findService(serviceId);
    if (!service) return [];

    const slots = [];
    const startHour = 9;
    const endHour = 18;
    const interval = 30;
    const booked = confirmedBookings();

    for (let h = startHour; h < endHour; h++) {
      for (let m = 0; m < 60; m += interval) {
        const start = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        const endHourCalc = h + Math.floor((m + service.durationMin) / 60);
        const endMin = (m + service.durationMin) % 60;
        const end = `${String(endHourCalc).padStart(2, "0")}:${String(endMin).padStart(2, "0")}`;

        const isPast = Date.parse(date + "T" + start) < now();

        const isHeld = !!(state.heldSlot &&
          state.heldSlot.serviceId === serviceId &&
          state.heldSlot.date === date &&
          state.heldSlot.startTime === start &&
          state.heldSlot.expiresAt > now());

        const isBooked = booked.some(b =>
          b.serviceId === serviceId && b.date === date && b.startTime === start);

        slots.push({ start, end, available: !isPast && !isBooked && !isHeld, held: isHeld, booked: isBooked });
      }
    }
    return slots;
  }

  function incrementVersion() { state.version++; }

  function clearHeldSlot() {
    if (state.heldSlot) {
      state.heldSlot = null;
      incrementVersion();
    }
  }

  // ---- Public API ----

  return {
    /** Re-read state written by another tab before rendering or writing. */
    refresh() {
      reloadFromStore();
      return { ok: true, version: state.version };
    },

    /** Read current page state (called by get_creator_state action). */
    readState() {
      const held = state.heldSlot ? {
        serviceId: state.heldSlot.serviceId,
        serviceName: findService(state.heldSlot.serviceId)?.name,
        date: state.heldSlot.date,
        startTime: state.heldSlot.startTime,
        rate: findService(state.heldSlot.serviceId)?.rate,
      } : null;

      return {
        ok: true,
        version: state.version,
        today: todayISO(),
        tomorrow: tomorrowISO(),
        services: services.map(s => ({
          id: s.id,
          name: s.name,
          description: s.description,
          durationMin: s.durationMin,
          rate: s.rate,
          rateDisplay: `₹${s.rate.toLocaleString()}`,
        })),
        pageFacts: {
          contact: "stjl093@gmail.com",
          phone: "+91 8095875948",
          address: "Bihar, India — sessions delivered online",
          paymentNote: "Payment collected at the session (cash, UPI, card). No online payment.",
          cancellationPolicy: "Free cancellation up to 2 hours before. Within 2 hours: 50% fee.",
          modificationPolicy: "Changes allowed up to 1 hour before (subject to availability).",
        },
        heldSlot: held,
        bookingForm: state.bookingForm ? {
          ...state.bookingForm,
          serviceName: findService(state.bookingForm.serviceId)?.name,
          rate: findService(state.bookingForm.serviceId)?.rate,
        } : null,
        latestBooking: latestBooking(),
        lastSearch: state.lastSearch,
      };
    },

    /** Full booking history for this browser (page/account UI; not an agent action). */
    listBookings() {
      return { ok: true, bookings: state.bookings.slice(), storage: mode, persisted: storageOk };
    },

    /** Where state is kept, so the UI can be honest when persistence is unavailable. */
    storageInfo() { return { mode, persisted: storageOk }; },

    /** Search availability for a date and service. */
    searchAvailability(args) {
      const { date, serviceId, durationMin } = args;
      const targetServices = serviceId ? [findService(serviceId)].filter(Boolean) : services;

      const results = targetServices.map(s => ({
        serviceId: s.id,
        serviceName: s.name,
        durationMin: s.durationMin,
        rate: s.rate,
        rateDisplay: `₹${s.rate.toLocaleString()}`,
        slots: getAvailability(date, s.id),
      }));

      state.lastSearch = { date, serviceId, durationMin };
      save();
      return { ok: true, results };
    },

    /** Hold a slot (write - undoable). */
    holdSlot(args) {
      const { serviceId, date, startTime, expectedVersion } = args;

      if (expectedVersion !== state.version) {
        return { ok: false, reason: "Page state changed. Please refresh and try again.", field: "expectedVersion" };
      }

      const service = findService(serviceId);
      if (!service) return { ok: false, reason: "Service not found.", field: "serviceId" };

      const slots = getAvailability(date, serviceId);
      const slot = slots.find(s => s.start === startTime);
      if (!slot) return { ok: false, reason: "Invalid time slot.", field: "startTime" };
      if (!slot.available) {
        if (slot.held) return { ok: false, reason: "You already hold this slot.", field: "startTime" };
        if (slot.booked) return { ok: false, reason: "This slot is already booked.", field: "startTime" };
        return { ok: false, reason: "Slot not available.", field: "startTime" };
      }
      if (Date.parse(date + "T" + startTime) < now()) {
        return { ok: false, reason: "Cannot hold a past slot.", field: "startTime" };
      }

      clearHeldSlot();

      state.heldSlot = { serviceId, date, startTime, expiresAt: now() + holdDurationMs() };
      save();

      return {
        ok: true,
        heldSlot: {
          serviceId,
          serviceName: service.name,
          date,
          startTime,
          endTime: slot.end,
          rate: service.rate,
          rateDisplay: `₹${service.rate.toLocaleString()}`,
          expiresAt: state.heldSlot.expiresAt,
        },
        version: state.version,
      };
    },

    /** Release held slot (called by page UI). */
    releaseSlot() {
      clearHeldSlot();
      save();
      return { ok: true, version: state.version };
    },

    /** Fill booking form (write - reversible draft). */
    fillBookingForm(args) {
      const { serviceId, date, startTime, name, email, phone, notes } = args;

      const service = findService(serviceId);
      if (!service) return { ok: false, reason: "Service not found.", field: "serviceId" };

      if (!state.heldSlot ||
          state.heldSlot.serviceId !== serviceId ||
          state.heldSlot.date !== date ||
          state.heldSlot.startTime !== startTime) {
        return { ok: false, reason: "No held slot matching these details. Hold the slot first.", field: "serviceId" };
      }

      if (!name || name.trim().length < 2) {
        return { ok: false, reason: "Name must be at least 2 characters.", field: "name" };
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, reason: "Valid email required.", field: "email" };
      }
      if (phone && !/^[\d\s+\-]{10,}$/.test(phone)) {
        return { ok: false, reason: "Phone number too short.", field: "phone" };
      }

      state.bookingForm = {
        serviceId, date, startTime,
        name: name.trim(),
        email: email.trim(),
        phone: phone?.trim() || "",
        notes: notes?.trim() || "",
      };
      save();

      return {
        ok: true,
        bookingForm: {
          ...state.bookingForm,
          serviceName: service.name,
          rate: service.rate,
          rateDisplay: `₹${service.rate.toLocaleString()}`,
        },
        version: state.version,
      };
    },

    /** Read-only precheck for booking (called by dialog and action). */
    precheckBooking(args) {
      const { serviceId, date, startTime, expectedVersion } = args;

      if (expectedVersion !== state.version) {
        return { ok: false, reason: "Page state changed. Please refresh and try again." };
      }
      if (!state.heldSlot ||
          state.heldSlot.serviceId !== serviceId ||
          state.heldSlot.date !== date ||
          state.heldSlot.startTime !== startTime) {
        return { ok: false, reason: "No held slot matching these details. Hold the slot first." };
      }
      if (state.heldSlot.expiresAt <= now()) {
        clearHeldSlot();
        save();
        return { ok: false, reason: "Held slot expired. Please hold again." };
      }

      const service = findService(serviceId);
      if (!service) return { ok: false, reason: "Service not found." };

      const slot = getAvailability(date, serviceId).find(s => s.start === startTime);
      if (!slot || slot.booked) return { ok: false, reason: "Slot no longer available." };

      return {
        ok: true,
        serviceId,
        serviceName: service.name,
        date,
        time: startTime,
        rate: service.rate,
        rateDisplay: `₹${service.rate.toLocaleString()}`,
        total: service.rate,
        totalDisplay: `₹${service.rate.toLocaleString()}`,
        version: state.version,
      };
    },

    /** Book the held slot (irreversible; the runtime owns the confirmation). */
    bookSlot(args) {
      const { serviceId, date, startTime, expectedVersion, name, email, phone, notes } = args;

      const precheck = this.precheckBooking({ serviceId, date, startTime, expectedVersion });
      if (!precheck.ok) return { ok: false, reason: precheck.reason };

      if (!state.bookingForm ||
          state.bookingForm.name !== name ||
          state.bookingForm.email !== email) {
        return { ok: false, reason: "Details don't match the booking form. Please fill the form first." };
      }

      const service = findService(serviceId);
      const [sh, sm] = startTime.split(":").map(Number);
      const endMin = sm + service.durationMin;
      const endHour = sh + Math.floor(endMin / 60);
      const endMinute = endMin % 60;

      const booking = {
        code: generateCode(),
        serviceId,
        serviceName: service.name,
        date,
        startTime,
        endTime: `${String(endHour).padStart(2, "0")}:${String(endMinute).padStart(2, "0")}`,
        name,
        email,
        phone: phone || "",
        notes: notes || "",
        rate: service.rate,
        total: service.rate,
        status: "confirmed",
        createdAt: new Date(now()).toISOString(),
      };

      state.heldSlot = null;
      state.bookingForm = null;
      state.bookings.push(booking);
      incrementVersion();
      save();

      return { ok: true, booking, version: state.version };
    },

    /** Look up a booking by code and email (read). Searches the whole history. */
    lookUpBooking(args) {
      const { code, email } = args;
      const booking = findBooking(code, email);
      if (booking) return { ok: true, booking };
      return { ok: false, reason: "No booking found with that code and email." };
    },

    /** Get cancellation fee for a booking (read). */
    getCancellationFee(args) {
      const lookup = this.lookUpBooking(args);
      if (!lookup.ok) return lookup;
      if (lookup.booking.status !== "confirmed") {
        return { ok: false, reason: "This booking is already cancelled." };
      }
      return { ok: true, ...feeFor(lookup.booking) };
    },

    /** Cancel a booking (page UI; the visitor confirms physically before this runs). */
    cancelBooking(args) {
      const { code, email, expectedVersion } = args;
      if (expectedVersion !== state.version) {
        return { ok: false, reason: "Page state changed. Please refresh and try again." };
      }
      const booking = findBooking(code, email);
      if (!booking) return { ok: false, reason: "No booking found with that code and email." };
      if (booking.status !== "confirmed") return { ok: false, reason: "This booking is already cancelled." };

      const fees = feeFor(booking);
      booking.status = "cancelled";
      booking.cancelledAt = new Date(now()).toISOString();
      booking.cancellationFee = fees.fee;
      incrementVersion();
      save();

      return { ok: true, booking, ...fees, version: state.version };
    },

    /** Delete every booking record held in this browser (visitor-initiated). */
    clearLocalData() {
      state = emptyState();
      try { store.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      save();
      return { ok: true, version: state.version };
    },
  };
}

// Export as singleton
export const App = {
  page: createPage(),
};
