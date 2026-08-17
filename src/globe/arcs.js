// Arc/point/label rendering. Idempotent: renderArcs(globe, state, handlers)
// derives everything from state; safe to call on every store change.
import { applyFilter } from '../lib/filters.js';

const DEFAULT_COLORS = ['#5aa2ff', '#ff7e5a', '#7cf59b', '#e05aff', '#ffd75a', '#5affe0'];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export function tripColor(flight, trips) {
  const trip = trips.find((t) => t.id === flight.tripId);
  if (trip?.color) return trip.color;
  // stable fallback colour per route
  const key = [...(flight.from + flight.to)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return DEFAULT_COLORS[key % DEFAULT_COLORS.length];
}

let lastArcIds = '';

export function renderArcs(globe, state, handlers) {
  const { airports, trips, flights } = state.data;
  const visible = applyFilter(flights, state.filter);
  const hasSelection = state.selectedId != null;

  const styleOf = (f) => {
    if (f.id === state.selectedId) return 'selected';
    if (f.id === state.hoveredId) return 'hovered';
    return hasSelection ? 'dimmed' : 'default';
  };

  const arcs = visible.map((f) => ({
    id: f.id,
    flight: f,
    startLat: airports[f.from].lat,
    startLng: airports[f.from].lon,
    endLat: airports[f.to].lat,
    endLng: airports[f.to].lon,
    color: tripColor(f, trips),
  }));

  const colorFn = (d) => {
    const alpha = { selected: 1, hovered: 0.95, default: 0.6, dimmed: 0.15 }[styleOf(d.flight)];
    return [hexToRgba(d.color, alpha * 0.85), hexToRgba(d.color, alpha)];
  };
  const strokeFn = (d) =>
    ({ selected: 1.1, hovered: 0.8, default: 0.5, dimmed: 0.35 })[styleOf(d.flight)];
  const dashTimeFn = (d) => {
    const base = clamp((d.flight.durationMin ?? 180) * 15, 1500, 8000);
    return styleOf(d.flight) === 'selected' ? base / 3 : base;
  };

  // Only reset data when the visible set changes (avoids geometry churn on hover).
  const ids = arcs.map((a) => a.id).join('|');
  if (ids !== lastArcIds) {
    lastArcIds = ids;
    globe.arcsData(arcs);
    globe.pointsData(airportPoints(visible, airports));
  }

  globe
    .arcColor(colorFn)
    .arcStroke(strokeFn)
    .arcAltitude((d) => clamp(d.flight.distanceKm / 20000, 0.08, 0.5))
    .arcDashLength(0.45)
    .arcDashGap(0.25)
    .arcDashAnimateTime(dashTimeFn)
    .arcLabel((d) => routeLabel(d.flight, airports))
    .onArcClick((d) => handlers.onArcClick(d ? d.id : null))
    .onArcHover((d) => handlers.onHover(d ? d.id : null))
    .onGlobeClick(() => handlers.onBackgroundClick())
    .onPolygonClick(() => handlers.onBackgroundClick()); // land click = deselect too

  globe
    .pointColor(() => 'rgba(25, 60, 160, 0.85)') // dark blue — visible on light land
    .pointAltitude(0.004)
    .pointRadius(0.28)
    .pointLabel((d) => `<div style="font-size:12px"><b>${state.data.airports[d.code].city}</b> (${d.code})</div>`)
    .onPointClick((d) => handlers.onPointClick(d ? d.code : null))
    .onPointHover((d) => handlers.onHover(null, !!d));

  globe
    .htmlElementsData(hasSelection ? endpointLabels(state) : [])
    .htmlLat('lat')
    .htmlLng('lng')
    .htmlAltitude(0.02)
    .htmlElement(buildEndpointLabel);
}

function airportPoints(flights, airports) {
  const used = [...new Set(flights.flatMap((f) => [f.from, f.to]))];
  return used.map((code) => ({
    code,
    lat: airports[code].lat,
    lng: airports[code].lon,
  }));
}

function endpointLabels(state) {
  const { airports, flights } = state.data;
  const f = flights.find((x) => x.id === state.selectedId);
  if (!f) return [];
  return [f.from, f.to].map((code) => {
    const ap = airports[code];
    return { code, city: ap.city, country: ap.country, cc: ap.countryCode, lat: ap.lat, lng: ap.lon };
  });
}

function buildEndpointLabel(d) {
  const el = document.createElement('div');
  el.className = 'endpoint-label';
  const img = document.createElement('img');
  img.src = `/flags/${d.cc}.svg`;
  img.alt = d.country;
  img.onerror = () => img.replaceWith(document.createTextNode(d.cc.toUpperCase()));
  el.appendChild(img);
  el.appendChild(document.createTextNode(d.city));
  return el;
}

function routeLabel(f, airports) {
  const num = f.flightNumber ? `${f.flightNumber} · ` : '';
  return `<div style="font-size:12px"><b>${num}${airports[f.from].city} → ${airports[f.to].city}</b><br/>${f.date}</div>`;
}
