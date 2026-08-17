// Flight polylines + airport markers on the Leaflet map.
// renderFlights(map, state, handlers) is idempotent: layers are rebuilt only
// when the visible flight set changes; hover/selection just restyles in place.
import L from 'leaflet';
import { applyFilter } from '../lib/filters.js';
import { greatCirclePoints } from '../lib/geo.js';

const DEFAULT_COLORS = ['#4285f4', '#ea4335', '#34a853', '#a142f4', '#f9ab00', '#24c1e0'];

export function tripColor(flight, trips) {
  const trip = trips.find((t) => t.id === flight.tripId);
  if (trip?.color) return trip.color;
  const key = [...(flight.from + flight.to)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return DEFAULT_COLORS[key % DEFAULT_COLORS.length];
}

const styleFor = (state, id, color) => {
  const selected = state.selectedId === id;
  const hovered = state.hoveredId === id;
  const dimmed = state.selectedId != null && !selected;
  return {
    color,
    weight: selected ? 5 : hovered ? 4 : 2.5,
    opacity: dimmed ? 0.2 : selected ? 1 : hovered ? 0.95 : 0.75,
  };
};

const flightLayers = new Map(); // flight id → { line, casing, color }
let airportLayer = null;
let labelLayer = null;
let lastKey = '';

export function renderFlights(map, state, handlers) {
  const { airports, trips, flights } = state.data;
  const visible = applyFilter(flights, state.filter);

  // Rebuild layers only when the visible set changes.
  const key = visible.map((f) => f.id).join('|');
  if (key !== lastKey) {
    lastKey = key;
    for (const { line, casing } of flightLayers.values()) {
      line.remove();
      casing.remove();
    }
    flightLayers.clear();
    airportLayer?.remove();

    for (const f of visible) {
      const from = airports[f.from];
      const to = airports[f.to];
      const pts = greatCirclePoints(
        { lat: from.lat, lon: from.lon },
        { lat: to.lat, lon: to.lon },
        64,
      ).map((p) => [p.lat, p.lon]);
      const color = tripColor(f, trips);

      // white casing under the colored line — Google-style legibility on any tile
      const casing = L.polyline(pts, { color: '#ffffff', weight: 6, opacity: 0.55, interactive: false });
      const line = L.polyline(pts, styleFor(state, f.id, color));
      line.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        handlers.onSelect(f.id);
      });
      line.on('mouseover', () => handlers.onHover(f.id));
      line.on('mouseout', () => handlers.onHover(null));
      line.bindTooltip(tooltipHtml(f, airports), { sticky: true, opacity: 0.95 });
      casing.addTo(map);
      line.addTo(map);
      flightLayers.set(f.id, { line, casing, color });
    }

    airportLayer = L.layerGroup(
      [...new Set(visible.flatMap((f) => [f.from, f.to]))].map((code) => {
        const ap = airports[code];
        const dot = L.circleMarker([ap.lat, ap.lon], {
          radius: 5,
          color: '#ffffff',
          weight: 2,
          fillColor: '#1a56c4',
          fillOpacity: 1,
        });
        dot.bindTooltip(`<b>${esc(ap.city)}</b> (${esc(code)})`);
        dot.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          handlers.onCityClick(code);
        });
        return dot;
      }),
    ).addTo(map);
  }

  // Restyle in place (cheap) — runs on every state change.
  for (const [id, { line, color }] of flightLayers) {
    line.setStyle(styleFor(state, id, color));
    if (state.selectedId === id) line.bringToFront();
  }

  renderEndpointLabels(map, state);
}

// Flag + city pills pinned at the selected flight's endpoints.
function renderEndpointLabels(map, state) {
  labelLayer?.remove();
  labelLayer = null;
  const f = state.data.flights.find((x) => x.id === state.selectedId);
  if (!f) return;
  labelLayer = L.layerGroup(
    [f.from, f.to].map((code) => {
      const ap = state.data.airports[code];
      // inline width: leaflet.css forces marker-pane img { width: auto } with
      // higher specificity than our stylesheet
      const html = `<div class="endpoint-label"><img src="/flags/${ap.countryCode}.svg"
        style="width:20px;border-radius:3px"
        onerror="this.replaceWith('${ap.countryCode.toUpperCase()}')"> ${esc(ap.city)}</div>`;
      return L.marker([ap.lat, ap.lon], {
        icon: L.divIcon({ className: 'endpoint-anchor', html, iconSize: null }),
        interactive: false,
      });
    }),
  ).addTo(map);
}

export function flightBounds(f, airports) {
  const from = airports[f.from];
  const to = airports[f.to];
  const pts = greatCirclePoints({ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon }, 16);
  return L.latLngBounds(pts.map((p) => [p.lat, p.lon]));
}

function tooltipHtml(f, airports) {
  const num = f.flightNumber ? `${esc(f.flightNumber)} · ` : '';
  return `<b>${num}${esc(airports[f.from].city)} → ${esc(airports[f.to].city)}</b><br>${f.date}`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
