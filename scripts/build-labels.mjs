// Build the curated label set: per-country capital + top-5 cities by
// population, each with the local-language name when it differs from English.
// Source: Natural Earth 50m populated places (full — has NAME_xx columns).
// Output: public/mapdata/labels.json. Run: node scripts/build-labels.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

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

const res = await fetch(`${NE}/ne_50m_populated_places.geojson`);
if (!res.ok) throw new Error(`fetch failed: ${res.status}`);
const raw = await res.json();

const r3 = (n) => Math.round(n * 1000) / 1000;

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

writeFileSync('public/mapdata/labels.json', JSON.stringify({ places }));
console.log(
  `places: ${places.length} (${places.filter((p) => p.cap).length} capitals, ` +
    `${places.filter((p) => p.local).length} with local names)`,
);
