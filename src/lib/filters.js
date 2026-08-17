// filter = { year: '2026'|null, tripId: string|null }. Null field = no constraint.
export function applyFilter(flights, filter) {
  return flights.filter(
    (f) =>
      (!filter.year || f.date.slice(0, 4) === filter.year) &&
      (!filter.tripId || f.tripId === filter.tripId),
  );
}
