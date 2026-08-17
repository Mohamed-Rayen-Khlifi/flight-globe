import { createStore } from './state.js';
import { loadFlights } from './lib/loadFlights.js';
import { exportDocument } from './lib/exportFlights.js';
import { openAddFlightForm } from './ui/addFlightForm.js';
import { initMap } from './map/map.js';
import { renderFlights, flightBounds } from './map/flights.js';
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

function boot() {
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

  const map = initMap(document.getElementById('map'));

  const handlers = {
    onSelect(id) {
      if (!id) return;
      store.set({ selectedId: id });
      const s = store.get();
      const f = s.data.flights.find((x) => x.id === id);
      map.flyToBounds(flightBounds(f, s.data.airports), {
        padding: [80, 80],
        maxZoom: 7,
        duration: 0.8,
      });
    },
    onHover(id) {
      if (store.get().hoveredId !== id) store.set({ hoveredId: id });
    },
    onCityClick(code) {
      if (code) store.set({ cityCode: code });
    },
  };

  map.on('click', () => store.set({ selectedId: null, cityCode: null }));

  store.subscribe((s) => renderFlights(map, s, handlers));
  renderFlights(map, store.get(), handlers);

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
    handlers.onSelect(flight.id); // auto-select the new flight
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
    onSelect: (id) => handlers.onSelect(id),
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

  return { store, map, handlers };
}

const app = boot();
window.__app = app; // dev/testing handle
