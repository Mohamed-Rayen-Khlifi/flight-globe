import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// CARTO Voyager — Google-Maps-like raster tiles, free, no API key.
const TILE_URL = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>';

export function initMap(el) {
  const map = L.map(el, {
    center: [30, 10],
    zoom: 3,
    minZoom: 2,
    maxZoom: 19,
    worldCopyJump: true, // pan across the antimeridian seamlessly
    zoomControl: true,
  });

  L.tileLayer(TILE_URL, {
    attribution: ATTRIBUTION,
    subdomains: 'abcd',
    detectRetina: true,
    maxZoom: 19,
  }).addTo(map);

  // keep the map from panning into grey void
  map.setMaxBounds([[-85, -540], [85, 540]]);

  return map;
}
