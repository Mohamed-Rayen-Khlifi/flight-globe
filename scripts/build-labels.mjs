// Build the curated label set: per-country capital + top-5 cities by
// population, each with the local-language name when it differs from English.
// Source: Natural Earth 50m populated places (full — has NAME_xx columns).
// Output: public/mapdata/labels.json. Run: node scripts/build-labels.mjs
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

// Static datasets: cache on disk forever (also dodges GitHub raw rate limits).
async function cachedJson(url, name) {
  mkdirSync('.build-cache', { recursive: true });
  const path = `.build-cache/${name}.json`;
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const data = await res.json();
  writeFileSync(path, JSON.stringify(data));
  return data;
}

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
const CITIES_PER_COUNTRY = 5;

// country (ADM0NAME) → NE language column suffix for the local name.
// Countries not listed fall back to NAMEPAR (NE's "parallel name", which is
// usually the local form, e.g. Vienna → Wien, Copenhagen → København).
const LANG = {
  Austria: 'DE', Germany: 'DE', Switzerland: 'DE', Liechtenstein: 'DE',
  France: 'FR', Monaco: 'FR', Belgium: 'FR', Luxembourg: 'FR',
  Netherlands: 'NL',
  Spain: 'ES', Mexico: 'ES', Argentina: 'ES', Colombia: 'ES', Chile: 'ES',
  Peru: 'ES', Venezuela: 'ES', Ecuador: 'ES', Bolivia: 'ES', Uruguay: 'ES',
  Paraguay: 'ES', Cuba: 'ES', 'Dominican Republic': 'ES', Guatemala: 'ES',
  Honduras: 'ES', Nicaragua: 'ES', 'El Salvador': 'ES', 'Costa Rica': 'ES', Panama: 'ES',
  Portugal: 'PT', Brazil: 'PT', Angola: 'PT', Mozambique: 'PT',
  Italy: 'IT', 'San Marino': 'IT',
  Russia: 'RU', Belarus: 'RU', Kazakhstan: 'RU', Kyrgyzstan: 'RU',
  Ukraine: 'UK',
  Poland: 'PL', Sweden: 'SV', Hungary: 'HU', Greece: 'EL', Cyprus: 'EL',
  Turkey: 'TR', 'Türkiye': 'TR',
  China: 'ZH', Taiwan: 'ZHT', Japan: 'JA', 'South Korea': 'KO', 'North Korea': 'KO',
  Vietnam: 'VI', Indonesia: 'ID', India: 'HI', Bangladesh: 'BN',
  Pakistan: 'UR', Iran: 'FA', Israel: 'HE',
};

// Arabic-speaking countries: English name only, no local line.
const ENGLISH_ONLY = new Set([
  'Egypt', 'Saudi Arabia', 'Tunisia', 'Algeria', 'Morocco', 'Libya', 'Iraq',
  'Syria', 'Jordan', 'Lebanon', 'Yemen', 'Oman', 'United Arab Emirates',
  'Qatar', 'Kuwait', 'Bahrain', 'Sudan', 'Mauritania', 'Palestine',
  'Western Sahara', 'Somalia', 'Djibouti', 'Comoros',
]);

mkdirSync('public/mapdata', { recursive: true });

const raw = await cachedJson(`${NE}/ne_50m_populated_places.geojson`, 'ne-places');

const r3 = (n) => Math.round(n * 1000) / 1000;

// --- country name labels (replace the tile style's own, so the
// English-only-for-Arabic rule applies to countries too) ---
function ringAreaKm2(ring) {
  let a = 0, latSum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    latSum += ring[i][1];
  }
  return Math.abs(a / 2) * 111 * 111 * Math.cos(((latSum / (ring.length - 1)) * Math.PI) / 180);
}
const admin = await cachedJson(`${NE}/ne_50m_admin_0_countries.geojson`, 'ne-admin0');
const countries = [];
for (const f of admin.features) {
  const p = f.properties;
  const name = p.NAME_EN || p.NAME || p.ADMIN;
  const lat = p.LABEL_Y;
  const lng = p.LABEL_X;
  if (!name || lat == null) continue;
  if ((p.ISO_A2_EH ?? p.ISO_A2) === 'EH') continue; // Western Sahara → part of Morocco
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const area = polys.reduce((s, poly) => s + ringAreaKm2(poly[0]), 0);
  const langCol = LANG[p.ADM0NAME ?? name] ?? LANG[name];
  let local = ENGLISH_ONLY.has(p.ADM0NAME ?? name) || ENGLISH_ONLY.has(name)
    ? null
    : (langCol && p[`NAME_${langCol}`]) || null;
  if (local === name) local = null;
  countries.push({
    name,
    ...(local ? { local } : {}),
    lat: r3(lat),
    lng: r3(lng),
    tier: area > 1.5e6 ? 0 : area > 2e5 ? 1 : 2,
  });
}

const byCountry = new Map();
for (const f of raw.features) {
  const p = f.properties;
  const name = p.NAME_EN || p.NAME; // English-first (NAME itself is sometimes local)
  if (!name) continue;
  const country = p.ADM0NAME ?? 'unknown';
  const langCol = LANG[country];
  let local = ENGLISH_ONLY.has(country)
    ? null
    : (langCol && p[`NAME_${langCol}`]) ||
      (p.NAME !== name ? p.NAME : null) ||
      p.NAMEPAR ||
      null;
  if (local === name) local = null; // only keep when it adds something
  const entry = {
    name,
    ...(local ? { local } : {}),
    lat: r3(p.LATITUDE ?? f.geometry.coordinates[1]),
    lng: r3(p.LONGITUDE ?? f.geometry.coordinates[0]),
    cap: p.FEATURECLA === 'Admin-0 capital' ? 1 : 0,
    pop: p.POP_MAX ?? 0,
  };
  if (!byCountry.has(country)) byCountry.set(country, []);
  byCountry.get(country).push(entry);
}

const places = [];
for (const list of byCountry.values()) {
  const capitals = list.filter((p) => p.cap);
  const cities = list
    .filter((p) => !p.cap)
    .sort((a, b) => b.pop - a.pop)
    .slice(0, CITIES_PER_COUNTRY);
  places.push(...capitals, ...cities);
}

writeFileSync('public/mapdata/labels.json', JSON.stringify({ countries, places }));
console.log(
  `countries: ${countries.length} (${countries.filter((c) => c.local).length} with local names); ` +
    `places: ${places.length} (${places.filter((p) => p.cap).length} capitals, ` +
    `${places.filter((p) => p.local).length} with local names)`,
);
