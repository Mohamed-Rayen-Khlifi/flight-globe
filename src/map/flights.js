// Flight lines + airport dots + endpoint flag pills on the MapLibre map.
// Geometry sources rebuild only when the visible flight set changes; state
// changes (hover/selection) just update paint expressions — cheap and smooth.
import * as maplibregl from 'maplibre-gl';
import { applyFilter } from '../lib/filters.js';
import { sequenceLabels } from '../lib/sequence.js';
import { greatCirclePoints, bowedGreatCirclePoints } from '../lib/geo.js';
import { routeBows } from '../lib/routeBows.js';
import { fmtDate } from '../lib/format.js';
import { setCountryPaint } from './map.js';

const DEFAULT_COLORS = ['#4285f4', '#ea4335', '#34a853', '#a142f4', '#f9ab00', '#24c1e0'];

export function tripColor(flight, trips) {
  const trip = trips.find((t) => t.id === flight.tripId);
  if (trip?.color) return trip.color;
  const key = [...(flight.from + flight.to)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return DEFAULT_COLORS[key % DEFAULT_COLORS.length];
}

let lastKey = '';
let lastFlightPaintKey = null;
let lastEndpointKey = null;
let endpointMarkers = [];
let hoverPopup = null;
// country paint inputs live at module level so hover repaints don't need the store
let paintVisited = [];
let paintSelected = null;
let hoveredCountry = null;

export function setupFlightLayers(map, getState, handlers) {
  map.addSource('flights', { type: 'geojson', data: emptyFC() });
  map.addSource('flight-labels', { type: 'geojson', data: emptyFC() });
  map.addSource('airports', { type: 'geojson', data: emptyFC() });

  map.addLayer({
    id: 'flight-casing',
    type: 'line',
    source: 'flights',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.6 },
  });
  map.addLayer({
    id: 'flight-lines',
    type: 'line',
    source: 'flights',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85 },
  });
  map.addLayer({
    id: 'flight-seq',
    type: 'symbol',
    // point source at each arc's (bowed) midpoint — line placement would
    // re-emit the label per vector tile the line crosses
    source: 'flight-labels',
    layout: {
      'text-field': ['get', 'seq'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: {
      'text-color': ['get', 'color'],
      'text-halo-color': '#ffffff',
      'text-halo-width': 2,
    },
  });
  map.addLayer({
    id: 'airport-dots',
    type: 'circle',
    source: 'airports',
    paint: {
      // dot grows with visit count
      'circle-radius': ['+', 4, ['*', 1.6, ['sqrt', ['get', 'count']]]],
      'circle-color': '#1a56c4',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });

  // One click handler, priority: airport dot → flight line → country → background.
  map.on('click', (e) => {
    const dots = map.queryRenderedFeatures(e.point, { layers: ['airport-dots'] });
    if (dots.length) return handlers.onCityClick(dots[0].properties.code);
    const lines = map.queryRenderedFeatures(e.point, { layers: ['flight-lines'] });
    if (lines.length) return handlers.onSelect(lines[0].properties.id);
    // micro-territory anchors first: their polygons are sub-pixel at country zooms
    if (map.getLayer('country-micro')) {
      const micro = map.queryRenderedFeatures(e.point, { layers: ['country-micro'] });
      if (micro.length) return handlers.onCountryClick(micro[0].properties.iso2);
    }
    if (map.getLayer('country-fill')) {
      const pad = 4; // forgiving box for coastline/border slips
      const box = [
        [e.point.x - pad, e.point.y - pad],
        [e.point.x + pad, e.point.y + pad],
      ];
      const exact = map.queryRenderedFeatures(e.point, { layers: ['country-fill'] });
      const hit = exact[0] ?? map.queryRenderedFeatures(box, { layers: ['country-fill'] })[0];
      if (hit) return handlers.onCountryClick(hit.properties.iso2);
    }
    handlers.onBackgroundClick();
  });

  // Hit-testing is expensive — process at most one mousemove per frame.
  let pendingMove = null;
  let moveRaf = null;
  let popupFlightId = null;
  const processMove = () => {
    moveRaf = null;
    const e = pendingMove;
    const hits = map.queryRenderedFeatures(e.point, { layers: ['flight-lines', 'airport-dots'] });
    map.getCanvas().style.cursor = hits.length ? 'pointer' : '';
    const line = hits.find((h) => h.layer.id === 'flight-lines');
    const id = line ? line.properties.id : null;
    handlers.onHover(id);
    // country hover glow (bypasses the store — repaint only, no re-render)
    if (map.getLayer('country-fill')) {
      const country = map.queryRenderedFeatures(e.point, { layers: ['country-fill'] })[0];
      const iso2 = country?.properties.iso2 ?? null;
      if (iso2 !== hoveredCountry) {
        hoveredCountry = iso2;
        setCountryPaint(map, paintVisited, paintSelected, hoveredCountry);
      }
    }
    if (line) {
      hoverPopup ??= new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 12,
        className: 'flight-tooltip',
      });
      hoverPopup.setLngLat(e.lngLat);
      if (popupFlightId !== id) {
        popupFlightId = id;
        hoverPopup.setHTML(line.properties.tooltip);
      }
      hoverPopup.addTo(map);
    } else {
      popupFlightId = null;
      hoverPopup?.remove();
    }
  };
  map.on('mousemove', (e) => {
    pendingMove = e;
    moveRaf ??= requestAnimationFrame(processMove);
  });
}

export function renderFlights(map, state, handlers) {
  if (!map.getSource('flights')) return; // style not loaded yet
  const { airports, trips, flights } = state.data;
  const visible = applyFilter(flights, state.filter);

  const key = visible.map((f) => f.id).join('|');
  if (key !== lastKey) {
    lastKey = key;
    const seq = sequenceLabels(visible);
    const bows = routeBows(visible);
    const labelFeatures = [];
    map.getSource('flights').setData({
      type: 'FeatureCollection',
      features: visible.map((f) => {
        const from = airports[f.from];
        const to = airports[f.to];
        const pts = bowedGreatCirclePoints(
          { lat: from.lat, lon: from.lon },
          { lat: to.lat, lon: to.lon },
          64,
          bows.get(f.id) ?? 0,
        ).map((p) => [p.lon, p.lat]);
        const props = { id: f.id, color: tripColor(f, trips), seq: seq.get(f.id) };
        labelFeatures.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: pts[32] },
          properties: props,
        });
        return {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: pts },
          properties: { ...props, tooltip: tooltipHtml(f, airports) },
        };
      }),
    });
    map.getSource('flight-labels').setData({ type: 'FeatureCollection', features: labelFeatures });
    const counts = new Map();
    for (const f of visible) {
      counts.set(f.from, (counts.get(f.from) ?? 0) + 1);
      counts.set(f.to, (counts.get(f.to) ?? 0) + 1);
    }
    map.getSource('airports').setData({
      type: 'FeatureCollection',
      features: [...counts.entries()].map(([code, count]) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [airports[code].lon, airports[code].lat] },
        properties: { code, count },
      })),
    });

  }

  // choropleth + selected-country highlight (outside the key-guard — the
  // country layer loads async and needs a later pass)
  paintVisited = [
    ...new Set(visible.flatMap((f) => [airports[f.from].countryCode, airports[f.to].countryCode])),
  ];
  paintSelected = state.countryCode;
  setCountryPaint(map, paintVisited, paintSelected, hoveredCountry);

  // Paint-only updates for hover/selection — no geometry churn, and skipped
  // entirely when neither changed.
  const sel = state.selectedId ?? '';
  const hov = state.hoveredId ?? '';
  if (`${sel}|${hov}` === lastFlightPaintKey) {
    renderEndpointLabels(map, state);
    return;
  }
  lastFlightPaintKey = `${sel}|${hov}`;
  map.setPaintProperty('flight-lines', 'line-width', [
    'case', ['==', ['get', 'id'], sel], 5, ['==', ['get', 'id'], hov], 4, 3,
  ]);
  map.setPaintProperty('flight-lines', 'line-opacity', [
    'case',
    ['==', ['get', 'id'], sel], 1,
    ['==', ['get', 'id'], hov], 0.95,
    sel ? 0.18 : 0.85,
  ]);
  map.setPaintProperty('flight-casing', 'line-opacity', [
    'case', ['any', ['==', ['get', 'id'], sel], ['==', ['get', 'id'], hov]], 0.9, sel ? 0.1 : 0.6,
  ]);
  map.setPaintProperty('flight-seq', 'text-opacity', [
    'case', ['any', ['==', ['get', 'id'], sel], ['==', ['get', 'id'], hov]], 1, sel ? 0.2 : 1,
  ]);

  renderEndpointLabels(map, state);
}

function renderEndpointLabels(map, state) {
  const key = `${state.selectedId}|${state.data.flights.length}`;
  if (key === lastEndpointKey) return; // markers are DOM nodes — don't churn them
  lastEndpointKey = key;
  endpointMarkers.forEach((m) => m.remove());
  endpointMarkers = [];
  const f = state.data.flights.find((x) => x.id === state.selectedId);
  if (!f) return;
  endpointMarkers = [f.from, f.to].map((code) => {
    const ap = state.data.airports[code];
    const el = document.createElement('div');
    el.className = 'endpoint-label';
    el.innerHTML = `<img src="/flags/${ap.countryCode}.svg" style="width:20px;border-radius:3px"
      onerror="this.replaceWith('${ap.countryCode.toUpperCase()}')"> ${esc(ap.city)}`;
    return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -10] })
      .setLngLat([ap.lon, ap.lat])
      .addTo(map);
  });
}

export function flightBounds(f, airports) {
  const from = airports[f.from];
  const to = airports[f.to];
  const pts = greatCirclePoints({ lat: from.lat, lon: from.lon }, { lat: to.lat, lon: to.lon }, 16);
  const bounds = new maplibregl.LngLatBounds();
  pts.forEach((p) => bounds.extend([p.lon, p.lat]));
  return bounds;
}

function tooltipHtml(f, airports) {
  const num = f.flightNumber ? `${esc(f.flightNumber)} · ` : '';
  return `<b>${num}${esc(airports[f.from].city)} → ${esc(airports[f.to].city)}</b><br>${fmtDate(f.date)}`;
}

const emptyFC = () => ({ type: 'FeatureCollection', features: [] });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
