// Detail panel for the selected flight. mount(el, store).
import { renderGallery } from './gallery.js';
import { fmtDate } from '../lib/format.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function flag(cc, country) {
  return `<img class="flag" src="/flags/${cc}.svg" alt="${esc(country)}" onerror="this.replaceWith('${cc.toUpperCase()}')">`;
}

function fmtTime(iso) {
  const m = iso.match(/T(\d{2}:\d{2})/);
  return m ? m[1] : iso;
}

function fmtDuration(min) {
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
}

export function mountDetailPanel(el, store, actions = {}) {
  let lastSel = null;
  let lastData = null;
  const render = (s) => {
    // only selectedId/data changes matter — hover churn must not rebuild DOM
    if (s.selectedId === lastSel && s.data === lastData) return;
    lastSel = s.selectedId;
    lastData = s.data;
    const f = s.data.flights.find((x) => x.id === s.selectedId);
    if (!f) {
      el.classList.add('hidden');
      return;
    }
    const A = s.data.airports;
    const from = A[f.from];
    const to = A[f.to];
    const trip = s.data.trips.find((t) => t.id === f.tripId);

    const rows = [
      ['Date', fmtDate(f.date)],
      ['Departure', fmtTime(f.departure)],
      f.arrival && ['Arrival', fmtTime(f.arrival)],
      f.durationMin != null && ['Duration', fmtDuration(f.durationMin)],
      ['Distance', `${Math.round(f.distanceKm).toLocaleString('en')} km`],
      ['Price', `${f.price.amount} ${f.price.currency}`],
      f.flightNumber && ['Flight', f.flightNumber],
      f.airline && ['Airline', f.airline.name],
      f.aircraft && ['Aircraft', f.aircraft],
      f.seat && ['Seat', f.seat],
      trip && ['Trip', trip.name],
      f.note && ['Note', f.note],
    ].filter(Boolean);

    el.innerHTML = `
      <button class="dp-close" title="Close">✕</button>
      <div class="dp-header">
        ${flag(from.countryCode, from.country)} ${esc(from.city)} <span style="color:var(--text-dim)">(${f.from})</span>
        <span style="color:var(--text-dim)">→</span>
        ${flag(to.countryCode, to.country)} ${esc(to.city)} <span style="color:var(--text-dim)">(${f.to})</span>
      </div>
      ${rows.map(([k, v]) => `<div class="dp-row"><span class="k">${k}</span><span>${esc(v)}</span></div>`).join('')}
    `;
    renderGallery(el, f.media, 'flights', f.id);
    if (actions.onEdit) {
      const btn = document.createElement('button');
      btn.className = 'dp-edit';
      btn.textContent = 'Edit flight';
      btn.onclick = () => actions.onEdit(f);
      el.appendChild(btn);
    }
    if (actions.onDelete) {
      const btn = document.createElement('button');
      btn.className = 'dp-delete';
      btn.textContent = 'Delete flight';
      btn.onclick = () => {
        if (btn.dataset.armed) return actions.onDelete(f.id);
        btn.dataset.armed = '1';
        btn.textContent = 'Click again to confirm';
        setTimeout(() => {
          delete btn.dataset.armed;
          btn.textContent = 'Delete flight';
        }, 3000);
      };
      el.appendChild(btn);
    }
    el.classList.remove('hidden');
    el.querySelector('.dp-close').onclick = () => store.set({ selectedId: null });
  };
  store.subscribe(render);
  render(store.get());
}
