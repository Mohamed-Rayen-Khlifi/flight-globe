// Chronological sequence labels ("1st", "2nd", …) for a set of flights.
// Pure: pass the already-filtered visible set; numbering always restarts at 1.

export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`;
}

export function sequenceLabels(flights) {
  const ts = (f) => new Date(f.departure ?? f.date).getTime();
  return new Map(
    flights
      .map((f, i) => [f.id, ts(f), i])
      .sort((a, b) => a[1] - b[1] || a[2] - b[2])
      .map(([id], i) => [id, ordinal(i + 1)]),
  );
}
