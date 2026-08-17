// Stats over the active filter. mount(el, store).
import { applyFilter } from '../lib/filters.js';
import { computeStats } from '../lib/stats.js';

export function mountStatsPanel(el, store) {
  let last = null;
  const render = (s) => {
    const key = `${s.filter.year}|${s.filter.tripId}|${s.data.flights.length}`;
    if (key === last) return;
    last = key;
    const flights = applyFilter(s.data.flights, s.filter);
    const st = computeStats(flights, s.data.airports);
    const spend = Object.entries(st.spendByCurrency)
      .map(([cur, amt]) => `${Math.round(amt).toLocaleString('en')} ${cur}`)
      .join(' + ');
    const stats = [
      ['Flights', st.flights],
      ['Distance', `${st.totalKm.toLocaleString('en')} km`],
      ['In the air', `${st.hoursAirborne.toFixed(1)} h`],
      ['Countries', st.countries],
      ['Airports', st.airports],
      ['Top route', st.topRoute ? `${st.topRoute.pair} ×${st.topRoute.count}` : '—'],
      ['Spent', spend || '—'],
      ['× around Earth', st.earthCircumnavigations.toFixed(2)],
    ];
    el.innerHTML = stats
      .map(([k, v]) => `<div class="stat"><div class="v">${v}</div><div class="k">${k}</div></div>`)
      .join('');
  };
  store.subscribe(render);
  render(store.get());
}
