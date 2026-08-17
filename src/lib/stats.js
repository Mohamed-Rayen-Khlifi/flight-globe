const EARTH_CIRCUMFERENCE_KM = 40075;

export function computeStats(flights, airports) {
  const countries = new Set();
  const airportCodes = new Set();
  const routeCounts = new Map();
  const spendByCurrency = {};
  let totalKm = 0;
  let airborneMin = 0;

  for (const f of flights) {
    totalKm += f.distanceKm ?? 0;
    if (f.durationMin != null) airborneMin += f.durationMin;
    for (const code of [f.from, f.to]) {
      airportCodes.add(code);
      const cc = airports[code]?.countryCode;
      if (cc) countries.add(cc);
    }
    const pair = [f.from, f.to].sort().join('–');
    routeCounts.set(pair, (routeCounts.get(pair) ?? 0) + 1);
    if (f.price) {
      spendByCurrency[f.price.currency] =
        (spendByCurrency[f.price.currency] ?? 0) + f.price.amount;
    }
  }

  let topRoute = null;
  for (const [pair, count] of routeCounts) {
    if (!topRoute || count > topRoute.count) topRoute = { pair, count };
  }

  return {
    flights: flights.length,
    totalKm: Math.round(totalKm),
    hoursAirborne: airborneMin / 60,
    countries: countries.size,
    airports: airportCodes.size,
    topRoute,
    spendByCurrency,
    earthCircumnavigations: totalKm / EARTH_CIRCUMFERENCE_KM,
  };
}
