import { createStore } from './state.js';
import { loadFlights } from './lib/loadFlights.js';
import { exportDocument } from './lib/exportFlights.js';
import { midpoint } from './lib/geo.js';
import { openAddFlightForm } from './ui/addFlightForm.js';
import { initGlobe } from './globe/globe.js';
import { renderArcs } from './globe/arcs.js';
import { mountDetailPanel } from './ui/detailPanel.js';
import { mountSidebar } from './ui/sidebar.js';
import { mountFilterBar } from './ui/filterBar.js';
import { mountStatsPanel } from './ui/statsPanel.js';
import { mountErrorBanner } from './ui/errorBanner.js';
import { mountCityPanel } from './ui/cityPanel.js';
import flightsDoc from './data/flights.json';

export const OVERLAY_KEY = 'flightGlobe.pendingFlights';

export function readOverlay() {
  try {
    const raw = localStorage.getItem(OVERLAY_KEY);
    return { overlay: raw ? JSON.parse(raw) : null, corrupt: false };
  } catch {
    return { overlay: null, corrupt: true };
  }
}

async function fetchMapData() {
  try {
    const [countries, places] = await Promise.all([
      fetch('/mapdata/countries.json').then((r) => r.json()),
      fetch('/mapdata/places.json').then((r) => r.json()),
    ]);
    return { countries, places };
  } catch {
    return null; // degrade to a plain globe
  }
}

async function boot() {
  if (!window.WebGLRenderingContext) {
    document.getElementById('globe').innerHTML =
      '<p style="text-align:center;margin-top:40vh">This app needs WebGL, which your browser does not support.</p>';
    return;
  }

  const { overlay, corrupt } = readOverlay();
  const { data, errors } = loadFlights(flightsDoc, overlay);
  if (corrupt) errors.push('Saved local flights are corrupt.');

  const store = createStore({
    data,
    errors,
    overlayCorrupt: corrupt,
    selectedId: null,
    hoveredId: null,
    cityCode: null,
    filter: { year: null, tripId: null },
  });

  const mapData = await fetchMapData();
  const globe = initGlobe(document.getElementById('globe'), mapData);

  const handlers = {
    onArcClick(id) {
      if (!id) return;
      store.set({ selectedId: id });
      const f = store.get().data.flights.find((x) => x.id === id);
      const a = store.get().data.airports;
      const m = midpoint(
        { lat: a[f.from].lat, lon: a[f.from].lon },
        { lat: a[f.to].lat, lon: a[f.to].lon },
      );
      globe.pointOfView({ lat: m.lat, lng: m.lon, altitude: 1.6 }, 800);
    },
    onHover(id, forceCursor = false) {
      if (store.get().hoveredId !== id) store.set({ hoveredId: id });
      document.getElementById('globe').style.cursor = id || forceCursor ? 'pointer' : 'grab';
    },
    onPointClick(code) {
      if (code) store.set({ cityCode: code });
    },
    onBackgroundClick() {
      store.set({ selectedId: null, cityCode: null });
    },
  };

  store.subscribe((s) => renderArcs(globe, s, handlers));
  renderArcs(globe, store.get(), handlers);

  mountDetailPanel(document.getElementById('detail-panel'), store);
  mountCityPanel(document.getElementById('city-panel'), store);
  mountFilterBar(document.getElementById('filter-bar'), store);
  mountStatsPanel(document.getElementById('stats-panel'), store);
  const saveToOverlay = ({ flight, airports, newTrip }) => {
    const cur = readOverlay().overlay ?? { airports: {}, trips: [], flights: [] };
    cur.airports = { ...cur.airports, ...airports };
    cur.flights = [...(cur.flights ?? []), flight];
    if (newTrip) cur.trips = [...(cur.trips ?? []), newTrip];
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(cur));
    const { data: newData, errors: newErrors } = loadFlights(flightsDoc, cur);
    store.set({ data: newData, errors: newErrors });
    handlers.onArcClick(flight.id); // auto-select the new arc
  };

  const exportJson = () => {
    const doc = exportDocument(flightsDoc, readOverlay().overlay ?? {});
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flights.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  mountSidebar(document.getElementById('sidebar'), store, {
    onSelect: (id) => handlers.onArcClick(id),
    onAddFlight: () => openAddFlightForm(store, { onSaved: saveToOverlay }),
    onExport: exportJson,
  });
  mountErrorBanner(document.getElementById('error-banner'), store, {
    onDiscardOverlay: () => {
      localStorage.removeItem(OVERLAY_KEY);
      location.reload();
    },
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') store.set({ selectedId: null, cityCode: null });
  });

  return { store, globe, handlers };
}

boot().then((app) => {
  window.__app = app; // dev/testing handle
});
