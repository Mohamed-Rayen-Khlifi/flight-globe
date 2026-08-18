// Build country click-layer + facts:
//  - public/mapdata/countries.geojson  (slim polygons + iso2, for hit-testing)
//  - public/mapdata/countries-info.json (facts card data, keyed by iso2)
// Sources: Natural Earth 50m (geometry, GDP, population) + REST Countries
// (capital, languages, currencies). Run: node scripts/build-countries.mjs
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
mkdirSync('public/mapdata', { recursive: true });
mkdirSync('.build-cache', { recursive: true });

// Static datasets: cache on disk forever (also dodges GitHub raw rate limits).
async function cachedJson(url, name) {
  const path = `.build-cache/${name}.json`;
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const data = await res.json();
  writeFileSync(path, JSON.stringify(data));
  return data;
}

const prop = (o, ...keys) => {
  for (const k of keys) {
    if (o[k] != null && o[k] !== -99 && o[k] !== '-99') return o[k];
    const u = k.toUpperCase();
    if (o[u] != null && o[u] !== -99 && o[u] !== '-99') return o[u];
  }
  return null;
};

// Visa categories for Tunisian passport holders (passport-index dataset).
async function cachedText(url, name) {
  const path = `.build-cache/${name}.txt`;
  if (existsSync(path)) return readFileSync(path, 'utf8');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  const data = await res.text();
  writeFileSync(path, data);
  return data;
}
const visaCsv = await cachedText(
  'https://cdn.jsdelivr.net/gh/ilyankou/passport-index-dataset@master/passport-index-matrix-iso2.csv',
  'passport-index-iso2',
);
const visaRows = visaCsv.trim().split('\n').map((l) => l.split(','));
const visaHeader = visaRows[0];
const tnRow = visaRows.find((r) => r[0] === 'TN');
const visaByDest = new Map();
if (tnRow) {
  for (let i = 1; i < visaHeader.length; i++) {
    visaByDest.set(visaHeader[i].toLowerCase(), tnRow[i]);
  }
}

const ne = await cachedJson(`${NE}/ne_50m_admin_0_countries.geojson`, 'ne-admin0');

// top cities per country (by population, capital excluded) for the "cities
// to visit" row — grouped by NE's ADM0_A3 code
const ppJson = await cachedJson(`${NE}/ne_50m_populated_places.geojson`, 'ne-places');
const citiesByA3 = new Map();
for (const f of ppJson.features) {
  const p = f.properties;
  const a3 = prop(p, 'adm0_a3') ?? prop(p, 'sov_a3');
  const name = prop(p, 'name_en') ?? prop(p, 'name');
  if (!a3 || !name) continue;
  if (!citiesByA3.has(a3)) citiesByA3.set(a3, []);
  citiesByA3.get(a3).push({
    name,
    pop: prop(p, 'pop_max') ?? 0,
    cap: prop(p, 'featurecla') === 'Admin-0 capital',
  });
}

// World Bank: latest population + GDP (current USD), most recent non-empty
// value per country. Overrides Natural Earth's ~2019 estimates. Cached like
// the rest — delete .build-cache/wb-*.json to pull fresher numbers.
async function worldBank(indicator, name) {
  const data = await cachedJson(
    `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&mrnev=1&per_page=500`,
    name,
  );
  const out = new Map();
  for (const row of data[1] ?? []) {
    const iso2 = row.country?.id?.toLowerCase();
    // WB mixes in regional aggregates (EU, OE, 1A…); 3-letter iso3 filters
    // most, the rest never collide with NE iso2 codes we key on
    if (iso2?.length === 2 && row.value != null) out.set(iso2, row.value);
  }
  return out;
}
const wbPop = await worldBank('SP.POP.TOTL', 'wb-pop');
const wbGdp = await worldBank('NY.GDP.MKTP.CD', 'wb-gdp');

// mledoze/countries: static, free country facts (capital, languages, currencies)
const rc = new Map(
  (
    await cachedJson(
      'https://cdn.jsdelivr.net/gh/mledoze/countries@master/countries.json',
      'mledoze-countries',
    )
  ).map((c) => [c.cca2.toLowerCase(), c]),
);

// Coarse best-season heuristic from the label point latitude.
function seasons(lat) {
  const a = Math.abs(lat);
  if (a < 15) return 'November–March (dry season, less heat and rain)';
  if (a < 30) return 'October–April (mild — summers are very hot)';
  if (a < 45)
    return lat > 0
      ? 'April–June & September–October (spring and autumn)'
      : 'October–December & March–May (southern spring and autumn)';
  return lat > 0 ? 'May–September (warm season)' : 'November–March (southern summer)';
}

const round = (n) => Math.round(n * 1000) / 1000; // ~110 m — keeps microstates alive
const roundCoords = (c) => (typeof c[0] === 'number' ? c.map(round) : c.map(roundCoords));

// area (rough) for micro-territory click anchors
function ringAreaKm2(ring) {
  let a = 0, latSum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    latSum += ring[i][1];
  }
  return Math.abs(a / 2) * 111 * 111 * Math.cos(((latSum / (ring.length - 1)) * Math.PI) / 180);
}
const geomAreaKm2 = (g) =>
  (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).reduce(
    (s, poly) => s + ringAreaKm2(poly[0]),
    0,
  );
const toMulti = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);

// Morocco including Western Sahara as ONE dissolved shape: true geometric
// union of the two adjacent polygons (shared border disappears).
const { default: pc } = await import('polygon-clipping');
const wsFeature = ne.features.find((f) => (prop(f.properties, 'iso_a2_eh') ?? '') === 'EH');

const features = [];
const info = {};
const microAnchors = [];
for (const f of ne.features) {
  const p = f.properties;
  const iso2 = (prop(p, 'iso_a2_eh', 'iso_a2') ?? '').toLowerCase();
  if (!iso2 || iso2 === 'eh') continue; // Western Sahara merged into Morocco below
  const name = prop(p, 'name', 'admin');
  const labelLat = prop(p, 'label_y') ?? 0;

  let geometry = { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates) };
  if (iso2 === 'ma' && wsFeature) {
    const union = pc.union(
      toMulti(f.geometry),
      toMulti(wsFeature.geometry),
    );
    geometry = { type: 'MultiPolygon', coordinates: roundCoords(union) };
  }
  features.push({ type: 'Feature', geometry, properties: { iso2, name } });

  if (geomAreaKm2(f.geometry) < 5000 && labelLat) {
    microAnchors.push({ iso2, lat: labelLat, lng: prop(p, 'label_x') });
  }

  const r = rc.get(iso2);
  const gdpMd = wbGdp.has(iso2)
    ? Math.round(wbGdp.get(iso2) / 1e6)
    : prop(p, 'gdp_md', 'gdp_md_est');
  const pop = wbPop.get(iso2) ?? prop(p, 'pop_est');
  const subregion = r?.subregion ?? prop(p, 'subregion') ?? prop(p, 'continent') ?? '';
  const topCitiesAll = (citiesByA3.get(prop(p, 'adm0_a3')) ?? []).sort((a, b) => b.pop - a.pop);
  // capital fallback for territories/city-states the facts dataset leaves blank
  const capital = r?.capital?.[0] ?? topCitiesAll[0]?.name ?? null;
  // "country" vs "territory" wording: mledoze independence flag first
  // (catches Macao/Hong Kong, which NE types as plain 'Country'), NE TYPE second
  const neType = (prop(p, 'type') ?? 'Country').toLowerCase();
  const kind =
    r?.independent === false || /dependency|lease|indeterminate/.test(neType)
      ? 'territory'
      : /disputed/.test(neType)
        ? 'disputed territory'
        : 'country';
  info[iso2] = {
    name,
    capital,
    pop,
    gdpMd,
    languages: r ? Object.values(r.languages ?? {}) : [],
    currencies: r
      ? Object.entries(r.currencies ?? {}).map(([code, c]) => ({
          code,
          label: `${c.name}${c.symbol ? ` (${c.symbol})` : ''} — ${code}`,
        }))
      : [],
    subregion,
    topCities: topCitiesAll
      .filter((c) => !c.cap && c.name !== capital)
      .slice(0, 4)
      .map((c) => c.name),
    visa: visaByDest.get(iso2) ?? null, // raw passport-index value for TN passport
    seasons: seasons(labelLat),
    blurb:
      `${name} is a ${kind} in ${subregion || 'the world'}` +
      (pop ? `, home to about ${fmtPop(pop)} people` : '') +
      (capital ? `, with ${capital} as its capital` : '') +
      '.',
  };
}

function fmtPop(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} billion`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} million`;
  return `${Math.round(n / 1000)} thousand`;
}

// FX snapshot: TND → all currencies (offline fallback; the app fetches live
// rates at runtime and caches them for a day).
try {
  const fxRes = await fetch('https://open.er-api.com/v6/latest/TND');
  const fx = await fxRes.json();
  if (fx.result === 'success') {
    writeFileSync(
      'public/mapdata/fx-tnd.json',
      JSON.stringify({ date: fx.time_last_update_utc, rates: fx.rates }),
    );
    console.log(`fx snapshot: ${Object.keys(fx.rates).length} currencies`);
  }
} catch (e) {
  console.warn('fx snapshot skipped:', e.message);
}

writeFileSync(
  'public/mapdata/countries.geojson',
  JSON.stringify({ type: 'FeatureCollection', features }),
);
writeFileSync('public/mapdata/countries-info.json', JSON.stringify(info));
writeFileSync('public/mapdata/micro-anchors.json', JSON.stringify(microAnchors));
console.log(
  `countries.geojson: ${features.length} features; info: ${Object.keys(info).length} ` +
    `(${Object.values(info).filter((i) => i.capital).length} with restcountries data); ` +
    `micro anchors: ${microAnchors.length}`,
);
