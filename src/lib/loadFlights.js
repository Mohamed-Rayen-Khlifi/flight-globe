// Parse + validate + merge overlay + enrich. Pure: no DOM, no fetch.
import { haversineKm } from './geo.js';

const REQUIRED = ['id', 'date', 'from', 'to', 'departure', 'price'];

// Overlay minus flights whose canonical copy is identical (self-clearing
// localStorage once an exported flights.json is committed). Same-id flights
// with DIFFERENT content are local edits and must survive.
export function mergeOverlayPruned(doc, overlay) {
  const byId = new Map((doc.flights ?? []).map((f) => [f.id, JSON.stringify(f)]));
  return {
    airports: overlay?.airports ?? {},
    flights: (overlay?.flights ?? []).filter((f) => byId.get(f.id) !== JSON.stringify(f)),
  };
}

export function loadFlights(doc, overlay = null, deletedIds = []) {
  const errors = [];
  const deleted = new Set(deletedIds); // tombstones apply to canonical copies only
  const airports = { ...(doc.airports ?? {}), ...(overlay?.airports ?? {}) };
  const trips = [...(doc.trips ?? []), ...(overlay?.trips ?? [])];
  const pruned = overlay ? mergeOverlayPruned(doc, overlay) : { flights: [] };
  // overlay wins on id clash — a local edit is the newer version
  const overlayIds = new Set(pruned.flights.map((f) => f.id));
  const rawFlights = [
    ...(doc.flights ?? []).filter((f) => !deleted.has(f.id) && !overlayIds.has(f.id)),
    ...pruned.flights,
  ];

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
