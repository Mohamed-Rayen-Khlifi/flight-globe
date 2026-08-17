// Build a canonical flights.json document from canonical doc + overlay.
// Raw fields only — never enriched values (distanceKm, derived durationMin).
export function exportDocument(doc, overlay, deletedIds = []) {
  const deleted = new Set(deletedIds); // applies to canonical copies only
  const overlayIds = new Set((overlay?.flights ?? []).map((f) => f.id));
  const byId = new Map();
  for (const f of doc.flights ?? []) {
    if (!deleted.has(f.id) || overlayIds.has(f.id)) byId.set(f.id, f);
  }
  for (const f of overlay?.flights ?? []) byId.set(f.id, f); // overlay (edits) wins

  const flights = [...byId.values()].sort((a, b) =>
    a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date),
  );

  const allAirports = { ...(doc.airports ?? {}), ...(overlay?.airports ?? {}) };
  const used = new Set(flights.flatMap((f) => [f.from, f.to]));
  const airports = Object.fromEntries(
    Object.entries(allAirports).filter(([code]) => used.has(code)),
  );

  const tripIds = new Set((doc.trips ?? []).map((t) => t.id));
  const trips = [
    ...(doc.trips ?? []),
    ...(overlay?.trips ?? []).filter((t) => !tripIds.has(t.id)),
  ];

  return { airports, trips, flights };
}
