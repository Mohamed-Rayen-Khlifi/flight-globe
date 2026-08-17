// Parse + validate + merge overlay + enrich. Pure: no DOM, no fetch.
import { haversineKm } from './geo.js';

const REQUIRED = ['id', 'date', 'from', 'to', 'departure', 'price'];

// Overlay minus flights whose id already exists canonically (self-clearing localStorage).
export function mergeOverlayPruned(doc, overlay) {
  const ids = new Set((doc.flights ?? []).map((f) => f.id));
  return {
    airports: overlay?.airports ?? {},
    flights: (overlay?.flights ?? []).filter((f) => !ids.has(f.id)),
  };
}

export function loadFlights(doc, overlay = null, deletedIds = []) {
  const errors = [];
  const deleted = new Set(deletedIds);
  const airports = { ...(doc.airports ?? {}), ...(overlay?.airports ?? {}) };
  const trips = [...(doc.trips ?? []), ...(overlay?.trips ?? [])];
  const pruned = overlay ? mergeOverlayPruned(doc, overlay) : { flights: [] };
  const rawFlights = [...(doc.flights ?? []), ...pruned.flights].filter(
    (f) => !deleted.has(f.id),
  );

  const flights = [];
  for (const raw of rawFlights) {
    const id = raw.id ?? '(no id)';
    const missing = REQUIRED.filter((k) => raw[k] == null);
    if (missing.length) {
      errors.push(`${id}: missing required field(s) ${missing.join(', ')}`);
      continue;
    }
    let bad = false;
    for (const key of ['from', 'to']) {
      const ap = airports[raw[key]];
      if (!ap) {
        errors.push(`${id}: unknown airport ${raw[key]}`);
        bad = true;
      } else if (!ap.countryCode) {
        errors.push(`${id}: airport ${raw[key]} missing countryCode`);
        bad = true;
      }
    }
    if (bad) continue;

    const from = airports[raw.from];
    const to = airports[raw.to];
    flights.push({
      ...raw,
      distanceKm: haversineKm(from, to),
      durationMin: deriveDuration(raw),
    });
  }

  return { data: { airports, trips, flights }, errors };
}

function deriveDuration(raw) {
  if (raw.departure && raw.arrival) {
    const ms = new Date(raw.arrival) - new Date(raw.departure);
    if (Number.isFinite(ms) && ms > 0) return Math.round(ms / 60000);
  }
  return raw.durationMin ?? null;
}
