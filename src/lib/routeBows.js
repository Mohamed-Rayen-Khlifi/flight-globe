// Bow assignment for flights sharing a route (either direction), so their
// arcs and sequence labels don't sit on top of each other. Pure: pass the
// visible set; returns Map id -> bow for bowedGreatCirclePoints.
//
// Flights in a group are spread symmetrically around the plain arc in
// chronological order. The value is canonicalised to the unordered route
// (sign flipped when from > to): the great-circle normal flips with
// traversal direction, so this keeps "which geographic side" consistent
// no matter which way each flight goes.

const SPREAD = 0.14; // bow gap between neighbouring arcs, fraction of arc length

export function routeBows(flights) {
  const ts = (f) => new Date(f.departure ?? f.date).getTime();
  const groups = new Map();
  flights.forEach((f, i) => {
    const key = [f.from, f.to].sort().join('|');
    (groups.get(key) ?? groups.set(key, []).get(key)).push([f, ts(f), i]);
  });

  const bows = new Map();
  for (const members of groups.values()) {
    members.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    const k = members.length;
    members.forEach(([f], i) => {
      const offset = k === 1 ? 0 : (i - (k - 1) / 2) * SPREAD;
      bows.set(f.id, offset && (f.from <= f.to ? offset : -offset));
    });
  }
  return bows;
}
