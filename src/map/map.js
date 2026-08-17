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
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');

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
      /place|label_(city|town|village)/i.test(layer.id) &&
      !/country|continent|state|region|other/i.test(layer.id)
    ) {
      map.setLayoutProperty(layer.id, 'visibility', 'none');
    }
  }
}

export async function addCuratedLabels(map) {
  const res = await fetch('/mapdata/labels.json');
  if (!res.ok) return;
  const { places } = await res.json();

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
      // English name, local-language name underneath when it differs
      'text-field': [
        'case',
        ['has', 'local'],
        ['format', ['get', 'name'], {}, '\n', {}, ['get', 'local'], { 'font-scale': 0.82 }],
        ['get', 'name'],
      ],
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
