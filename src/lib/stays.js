// Days spent per country, inferred from flight history: a stay opens when a
// flight lands in a country and closes when a later flight departs from that
// same country. Gaps (next departure from elsewhere) drop the open stay
// rather than guess. The final open stay counts up to `now`.
const DAY_MS = 86400000;

const time = (f, which) =>
  new Date(which === 'arr' ? (f.arrival ?? f.departure) : f.departure).getTime();

export function computeStays(flights, airports, now = new Date()) {
  const sorted = flights
    .filter((f) => airports[f.from] && airports[f.to])
    .slice()
    .sort((a, b) => time(a, 'dep') - time(b, 'dep'));

  const stays = {};
  let open = null; // { country, since }

  const add = (country, from, to) => {
    const days = Math.max(1, Math.round((to - from) / DAY_MS));
    stays[country] = (stays[country] ?? 0) + days;
  };

  for (const f of sorted) {
    const fromCountry = airports[f.from].countryCode;
    const toCountry = airports[f.to].countryCode;
    if (open) {
      if (open.country === fromCountry) {
        if (fromCountry !== toCountry) {
          add(open.country, open.since, time(f, 'dep')); // leaving the country
        } else {
          continue; // domestic hop — stay continues
        }
      }
      // departure from a different country than the open stay = data gap: drop it
    }
    open = { country: toCountry, since: time(f, 'arr') };
  }
  if (open) add(open.country, open.since, now.getTime());
  return stays;
}
