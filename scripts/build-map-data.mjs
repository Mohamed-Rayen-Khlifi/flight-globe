// One-time build of vector map data from Natural Earth (50m scale).
// Outputs public/mapdata/countries.json (borders + label anchors)
// and public/mapdata/places.json (capitals + major cities).
// Run from repo root: node scripts/build-map-data.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';

mkdirSync('public/mapdata', { recursive: true });

const get = async (name) => {
  const res = await fetch(`${NE}/${name}.geojson`);
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return res.json();
};

// globe.gl renders labels with a typeface font that lacks many non-ASCII
// glyphs (they show as "?"), so transliterate names to plain ASCII.
const CHAR_MAP = { ø: 'o', Ø: 'O', æ: 'ae', Æ: 'Ae', å: 'a', Å: 'A', ß: 'ss', đ: 'd', Đ: 'D', ł: 'l', Ł: 'L', þ: 'th', Þ: 'Th', ð: 'd', Ð: 'D', ı: 'i', œ: 'oe', Œ: 'Oe' };
const ascii = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\x20-\x7E]/g, (c) => CHAR_MAP[c.normalize('NFC')] ?? CHAR_MAP[c] ?? '?')
    .replace(/\?/g, '');

const prop = (obj, ...keys) => {
  for (const k of keys) {
    if (obj[k] != null) return obj[k];
    if (obj[k.toUpperCase()] != null) return obj[k.toUpperCase()];
  }
  return null;
};

// --- countries: geometry (3-decimal precision) + name + label point ---
const countriesRaw = await get('ne_50m_admin_0_countries');
const round = (n) => Math.round(n * 1000) / 1000;
const roundCoords = (c) => (typeof c[0] === 'number' ? c.map(round) : c.map(roundCoords));

// Rough area in km² (planar shoelace per ring, latitude-corrected) — used
// to decide at which zoom a country's label appears and how big it renders.
function ringAreaKm2(ring) {
  let a = 0;
  let latSum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    latSum += ring[i][1];
  }
  const meanLat = (latSum / (ring.length - 1)) * (Math.PI / 180);
  return Math.abs(a / 2) * 111 * 111 * Math.cos(meanLat);
}
function areaKm2(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.reduce((s, p) => s + ringAreaKm2(p[0]), 0); // outer rings only
}

const countries = {
  type: 'FeatureCollection',
  features: countriesRaw.features.map((f) => ({
    type: 'Feature',
    geometry: { type: f.geometry.type, coordinates: roundCoords(f.geometry.coordinates) },
    properties: {
      name: ascii(prop(f.properties, 'name', 'admin')),
      labelLat: prop(f.properties, 'label_y'),
      labelLng: prop(f.properties, 'label_x'),
      area: Math.round(areaKm2(f.geometry)),
    },
  })),
};
writeFileSync('public/mapdata/countries.json', JSON.stringify(countries));
console.log(`countries: ${countries.features.length}`);

// --- places: capitals + cities, ranked ---
const placesRaw = await get('ne_50m_populated_places_simple');
const places = placesRaw.features
  .map((f) => {
    const p = f.properties;
    return {
      name: ascii(prop(p, 'name') ?? ''),
      lat: round(prop(p, 'latitude') ?? f.geometry.coordinates[1]),
      lng: round(prop(p, 'longitude') ?? f.geometry.coordinates[0]),
      cap: /admin-0 capital/i.test(prop(p, 'featurecla') ?? '') ? 1 : 0,
      rank: prop(p, 'scalerank') ?? 10,
      pop: prop(p, 'pop_max') ?? 0,
    };
  })
  .filter((p) => p.name);
writeFileSync('public/mapdata/places.json', JSON.stringify(places));
console.log(`places: ${places.length} (${places.filter((p) => p.cap).length} capitals)`);
