import { createStore } from './state.js';
import { loadFlights } from './lib/loadFlights.js';
import { exportDocument } from './lib/exportFlights.js';
import { openAddFlightForm } from './ui/addFlightForm.js';
import { initMap, addCuratedLabels, addCountryLayer } from './map/map.js';
import { startReplay } from './map/replay.js';
import { applyFilter } from './lib/filters.js';
import { mountCountryPanel } from './ui/countryPanel.js';
import { setupFlightLayers, renderFlights, flightBounds } from './map/flights.js';
import { mountDetailPanel } from './ui/detailPanel.js';
import { mountSidebar } from './ui/sidebar.js';
import { mountFilterBar } from './ui/filterBar.js';
import { mountStatsPanel } from './ui/statsPanel.js';
import { mountErrorBanner } from './ui/errorBanner.js';
import { mountCityPanel } from './ui/cityPanel.js';
import flightsDoc from './data/flights.json';

export const OVERLAY_KEY = 'flightGlobe.pendingFlights';
export const DELETED_KEY = 'flightGlobe.deletedIds';

export function readOverlay() {
  try {
    const raw = localStorage.getItem(OVERLAY_KEY);
    return { overlay: raw ? JSON.parse(raw) : null, corrupt: false };
  } catch {
    return { overlay: null, corrupt: true };
  }
}

export function readDeleted() {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY)) ?? [];
  } catch {
    return [];
  }
}

function boot() {
  // prune tombstones whose flight no longer exists canonically (export committed)
  const canonicalIds = new Set(flightsDoc.flights.map((f) => f.id));
  const pruned = readDeleted().filter((id) => canonicalIds.has(id));
  localStorage.setItem(DELETED_KEY, JSON.stringify(pruned));

  const { overlay, corrupt } = readOverlay();
  const { data, errors } = loadFlights(flightsDoc, overlay, readDeleted());
  if (corrupt) errors.push('Saved local flights are corrupt.');

  const store = createStore({
    data,
    errors,
    overlayCorrupt: corrupt,
    selectedId: null,
    hoveredId: null,
    cityCode: null,
    countryCode: null,
    filter: { year: null, tripId: null },
  });

  const map = initMap(document.getElementById('map'));

  // The right-hand inspector shows exactly one card: flight, city, or country.
  const handlers = {
    onSelect(id) {
      if (!id) return;
      store.set({ selectedId: id, cityCode: null, countryCode: null });
      const s = store.get();
      const f = s.data.flights.find((x) => x.id === id);
      map.fitBounds(flightBounds(f, s.data.airports), {
        padding: { top: 90, bottom: 90, left: 300, right: 340 },
        maxZoom: 7,
        duration: 900,
      });
    },
    onHover(id) {
      if (store.get().hoveredId !== id) store.set({ hoveredId: id });
    },
    onCityClick(code) {
      if (code) store.set({ cityCode: code, selectedId: null, countryCode: null });
    },
    onCountryClick(iso2) {
      if (iso2) store.set({ countryCode: iso2, selectedId: null, cityCode: null });
    },
    onBackgroundClick() {
      store.set({ selectedId: null, cityCode: null, countryCode: null });
    },
  };

  map.on('load', async () => {
    setupFlightLayers(map, () => store.get(), handlers);
    addCuratedLabels(map);
    await addCountryLayer(map);
    renderFlights(map, store.get(), handlers);
  });
  store.subscribe((s) => renderFlights(map, s, handlers));

  mountDetailPanel(document.getElementById('detail-panel'), store, {
    onDelete: (id) => deleteFlight(id),
    onEdit: (flight) => openAddFlightForm(store, { onSaved: saveToOverlay, flight }),
  });
  mountCityPanel(document.getElementById('city-panel'), store);
  mountCountryPanel(document.getElementById('country-panel'), store);
  mountFilterBar(document.getElementById('filter-bar'), store);
  mountStatsPanel(document.getElementById('stats-panel'), store);

  const reloadData = () => {
    const { data: d, errors: e } = loadFlights(flightsDoc, readOverlay().overlay, readDeleted());
    store.set({ data: d, errors: e });
  };

  const saveToOverlay = ({ flight, airports, newTrip, originalId }) => {
    const cur = readOverlay().overlay ?? { airports: {}, trips: [], flights: [] };
    cur.airports = { ...cur.airports, ...airports };
    // an edit replaces its overlay copy (if any)
    cur.flights = [...(cur.flights ?? []).filter((f) => f.id !== originalId), flight];
    if (newTrip) cur.trips = [...(cur.trips ?? []), newTrip];
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(cur));
    // editing a canonical flight under a NEW id: tombstone the old copy
    // (same-id edits need none — the overlay version wins the merge)
    if (originalId && originalId !== flight.id && canonicalIds.has(originalId)) {
      localStorage.setItem(
        DELETED_KEY,
        JSON.stringify([...new Set([...readDeleted(), originalId])]),
      );
    }
    reloadData();
    handlers.onSelect(flight.id); // auto-select the saved flight
  };

  const deleteFlight = (id) => {
    // drop any overlay copy (form-added flight or a local edit of a canonical one)
    const cur = readOverlay().overlay;
    if (cur?.flights?.some((f) => f.id === id)) {
      cur.flights = cur.flights.filter((f) => f.id !== id);
      localStorage.setItem(OVERLAY_KEY, JSON.stringify(cur));
    }
    // tombstone the canonical copy until the exported file is committed
    if (canonicalIds.has(id)) {
      localStorage.setItem(DELETED_KEY, JSON.stringify([...new Set([...readDeleted(), id])]));
    }
    store.set({ selectedId: null });
    reloadData();
  };

  const exportJson = () => {
    const doc = exportDocument(flightsDoc, readOverlay().overlay ?? {}, readDeleted());
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'flights.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  let stopReplay = null;
  mountSidebar(document.getElementById('sidebar'), store, {
    onSelect: (id) => handlers.onSelect(id),
    onAddFlight: () => openAddFlightForm(store, { onSaved: saveToOverlay }),
    onExport: exportJson,
    onReplay: () => {
      stopReplay?.();
      const s = store.get();
      const flights = applyFilter(s.data.flights, s.filter)
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date));
      store.set({ selectedId: null, cityCode: null, countryCode: null });
      stopReplay = startReplay(map, flights, s.data.airports, {
        onStep: (f) => store.set({ hoveredId: f.id }),
        onDone: () => {
          store.set({ hoveredId: null });
          stopReplay = null;
        },
      });
    },
  });
  mountErrorBanner(document.getElementById('error-banner'), store, {
    onDiscardOverlay: () => {
      localStorage.removeItem(OVERLAY_KEY);
      location.reload();
    },
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stopReplay?.();
      store.set({ selectedId: null, cityCode: null, countryCode: null });
    }
  });

  return { store, map, handlers };
}

const app = boot();
window.__app = app; // dev/testing handle
