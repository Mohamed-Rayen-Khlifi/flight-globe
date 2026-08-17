import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// v6 is ESM-only: bundlers can't resolve the worker from import.meta.url,
// so route it through Vite's worker pipeline explicitly.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

maplibregl.setWorkerUrl(workerUrl);

// OpenFreeMap Liberty — free vector tiles, no API key, Google-Maps-like style.
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

export function initMap(el) {
  const map = new maplibregl.Map({
    container: el,
    style: STYLE_URL,
    center: [10, 30],
    zoom: 2.4,
    minZoom: 1.5,
    maxZoom: 18,
    pixelRatio: Math.min(window.devicePixelRatio, 2), // cap GPU load on hi-DPI
    fadeDuration: 150, // snappier label cross-fades
    attributionControl: { compact: true },
  });

  map.on('style.load', () => curateLabels(map));
  return map;
}

// Hide the style's own city/town/village labels — our curated layer (capital
// + top-5 cities per country) replaces them. Country/state names and
// deep-zoom street names stay untouched.
function curateLabels(map) {
  for (const layer of map.getStyle().layers) {
    if (
      layer.type === 'symbol' &&
      /place|label_(city|town|village)|country/i.test(layer.id) &&
      !/continent|state|region|other/i.test(layer.id)
    ) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
    // hide disputed dashes and regional (admin 3/4) boundaries — the
    // Morocco/W. Sahara line is a "region" border in OpenMapTiles
    if (
      layer.type === 'line' &&
      /boundary/i.test(layer.id) &&
      /disputed|_3/i.test(layer.id)
    ) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
}

// Country fill: hit-testing for clicks + "visited" choropleth + selection
// highlight. Micro-territories (Macau, Monaco…) are sub-pixel at country
// zooms, so they also get invisible 8px click anchors at their label points.
export async function addCountryLayer(map) {
  const [gjRes, microRes] = await Promise.all([
    fetch('/mapdata/countries.geojson'),
    fetch('/mapdata/micro-anchors.json'),
  ]);
  if (!gjRes.ok) return;
  map.addSource('countries', { type: 'geojson', data: await gjRes.json() });
  const before = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addLayer(
    {
      id: 'country-fill',
      type: 'fill',
      source: 'countries',
      paint: { 'fill-color': '#5aa2ff', 'fill-opacity': 0.008 },
    },
    before, // under all labels/roads so it never obscures anything
  );

  if (microRes.ok) {
    const anchors = await microRes.json();
    map.addSource('country-micro', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: anchors.map((a) => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [a.lng, a.lat] },
          properties: { iso2: a.iso2 },
        })),
      },
    });
    map.addLayer({
      id: 'country-micro',
      type: 'circle',
      source: 'country-micro',
      paint: { 'circle-radius': 8, 'circle-opacity': 0, 'circle-stroke-width': 0 },
    });
  }
}

// Visited tint + hover + clicked-country highlight in one paint pass, with
// paint transitions so state changes fade instead of snapping.
let lastPaintKey = null;
let transitionsSet = false;
export function setCountryPaint(map, visitedIso2, selectedIso2, hoveredIso2 = null) {
  if (!map.getLayer('country-fill')) return;
  const key = `${visitedIso2.join()}|${selectedIso2}|${hoveredIso2}`;
  if (key === lastPaintKey) return; // nothing changed — skip the style write
  lastPaintKey = key;
  if (!transitionsSet) {
    transitionsSet = true;
    map.setPaintProperty('country-fill', 'fill-opacity-transition', { duration: 250 });
    map.setPaintProperty('country-fill', 'fill-color-transition', { duration: 250 });
  }
  map.setPaintProperty('country-fill', 'fill-opacity', [
    'case',
    ['==', ['get', 'iso2'], selectedIso2 ?? ''],
    0.3,
    ['==', ['get', 'iso2'], hoveredIso2 ?? ''],
    0.12,
    ['in', ['get', 'iso2'], ['literal', visitedIso2]],
    0.14,
    0.008,
  ]);
  map.setPaintProperty('country-fill', 'fill-color', [
    'case',
    ['==', ['get', 'iso2'], selectedIso2 ?? ''],
    '#2f7ae5',
    ['==', ['get', 'iso2'], hoveredIso2 ?? ''],
    '#3f8cf0',
    '#5aa2ff',
  ]);
}


// English name with local-language second line when the data provides one.
const BILINGUAL_TEXT = [
  'case',
  ['has', 'local'],
  ['format', ['get', 'name'], {}, '\n', {}, ['get', 'local'], { 'font-scale': 0.82 }],
  ['get', 'name'],
];

export async function addCuratedLabels(map) {
  const res = await fetch('/mapdata/labels.json');
  if (!res.ok) return;
  const { countries, places } = await res.json();

  // Country names: replace the style's own (hidden in curateLabels) so the
  // bilingual rule is consistent. Three tiers by area — big names from space,
  // small ones only when closer.
  map.addSource('curated-countries', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: countries.map((c) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
        properties: { name: c.name, local: c.local, tier: c.tier },
      })),
    },
  });
  for (const [tier, minzoom, size] of [[0, 1.5, 13], [1, 3, 11.5], [2, 4.5, 10]]) {
    map.addLayer({
      id: `curated-country-labels-${tier}`,
      type: 'symbol',
      source: 'curated-countries',
      filter: ['==', ['get', 'tier'], tier],
      minzoom,
      maxzoom: 9,
      layout: {
        'text-field': BILINGUAL_TEXT,
        'text-font': ['Noto Sans Bold'],
        'text-size': size,
        'text-letter-spacing': 0.08,
        'text-transform': 'none',
      },
      paint: {
        'text-color': '#57574f',
        'text-halo-color': 'rgba(255,255,255,0.85)',
        'text-halo-width': 1.6,
      },
    });
  }

  map.addSource('curated-places', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: places.map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: { name: p.name, local: p.local, cap: p.cap, pop: p.pop },
      })),
    },
  });

  map.addLayer({
    id: 'curated-place-dots',
    type: 'circle',
    source: 'curated-places',
    minzoom: 3.5,
    paint: {
      'circle-radius': ['case', ['==', ['get', 'cap'], 1], 3, 2.2],
      'circle-color': '#5d5d57',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1,
    },
  });

  map.addLayer({
    id: 'curated-place-labels',
    type: 'symbol',
    source: 'curated-places',
    minzoom: 3.5,
    maxzoom: 11, // deeper than this the style's street/POI names take over
    layout: {
      'text-field': BILINGUAL_TEXT,
      'text-font': ['Noto Sans Regular'],
      'text-size': ['case', ['==', ['get', 'cap'], 1], 13, 11.5],
      'text-offset': [0, 0.7],
      'text-anchor': 'top',
      'text-optional': false,
      // capitals win collisions over plain cities
      'symbol-sort-key': ['case', ['==', ['get', 'cap'], 1], 0, ['-', 5e7, ['get', 'pop']]],
    },
    paint: {
      'text-color': ['case', ['==', ['get', 'cap'], 1], '#2b2b28', '#565650'],
      'text-halo-color': 'rgba(255,255,255,0.9)',
      'text-halo-width': 1.4,
    },
  });
}
