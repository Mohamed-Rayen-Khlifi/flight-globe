// One-time build of src/data/airports-index.json from the mwgg/Airports dataset.
// Run from repo root: node scripts/build-airport-index.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('src/data', { recursive: true });

const SRC = 'https://raw.githubusercontent.com/mwgg/Airports/master/airports.json';

const res = await fetch(SRC);
if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
const all = await res.json();

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

const index = Object.values(all)
  .filter((a) => a.iata && a.iata.length === 3 && a.country && Number.isFinite(a.lat))
  .map((a) => ({
    iata: a.iata.toUpperCase(),
    name: a.name,
    city: a.city || a.name,
    country: safeRegion(a.country) ?? a.country,
    countryCode: a.country.toLowerCase(),
    lat: a.lat,
    lon: a.lon,
  }))
  .sort((x, y) => x.iata.localeCompare(y.iata));

function safeRegion(cc) {
  try {
    return regionNames.of(cc.toUpperCase());
  } catch {
    return null;
  }
}

writeFileSync('src/data/airports-index.json', JSON.stringify(index));
console.log(`wrote ${index.length} airports`);
