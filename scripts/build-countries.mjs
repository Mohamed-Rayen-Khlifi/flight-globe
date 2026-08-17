// Build country click-layer + facts:
//  - public/mapdata/countries.geojson  (slim polygons + iso2, for hit-testing)
//  - public/mapdata/countries-info.json (facts card data, keyed by iso2)
// Sources: Natural Earth 50m (geometry, GDP, population) + REST Countries
// (capital, languages, currencies). Run: node scripts/build-countries.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
mkdirSync('public/mapdata', { recursive: true });

const prop = (o, ...keys) => {
  for (const k of keys) {
    if (o[k] != null && o[k] !== -99 && o[k] !== '-99') return o[k];
    const u = k.toUpperCase();
    if (o[u] != null && o[u] !== -99 && o[u] !== '-99') return o[u];
  }
  return null;
};

const neRes = await fetch(`${NE}/ne_50m_admin_0_countries.geojson`);
if (!neRes.ok) throw new Error(`NE: ${neRes.status}`);
const ne = await neRes.json();

// mledoze/countries: static, free country facts (capital, languages, currencies)
const rcRes = await fetch(
  'https://raw.githubusercontent.com/mledoze/countries/master/countries.json',
);
if (!rcRes.ok) throw new Error(`mledoze/countries: ${rcRes.status}`);
const rc = new Map((await rcRes.json()).map((c) => [c.cca2.toLowerCase(), c]));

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

const round = (n) => Math.round(n * 100) / 100;
const roundCoords = (c) => (typeof c[0] === 'number' ? c.map(round) : c.map(roundCoords));

const features = [];
const info = {};
for (const f of ne.features) {
  const p = f.properties;
  const iso2 = (prop(p, 'iso_a2_eh', 'iso_a2') ?? '').toLowerCase();
  if (!iso2) continue;
  const name = prop(p, 'name', 'admin');
  const labelLat = prop(p, 'label_y') ?? 0;

  features.push({
    type: 'Feature',
    geometry: { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates) },
    properties: { iso2, name },
  });

  const r = rc.get(iso2);
  const gdpMd = prop(p, 'gdp_md', 'gdp_md_est');
  const pop = prop(p, 'pop_est');
  const subregion = r?.subregion ?? prop(p, 'subregion') ?? prop(p, 'continent') ?? '';
  const capital = r?.capital?.[0] ?? null;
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
    seasons: seasons(labelLat),
    blurb:
      `${name} is a country in ${subregion || 'the world'}` +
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
console.log(
  `countries.geojson: ${features.length} features; info: ${Object.keys(info).length} ` +
    `(${Object.values(info).filter((i) => i.capital).length} with restcountries data)`,
);
