// Flight list sidebar. mount(el, store, { onAddFlight, onExport }).
import { applyFilter } from '../lib/filters.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountSidebar(el, store, actions) {
  const render = (s) => {
    const flights = applyFilter(s.data.flights, s.filter)
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));

    const byYear = new Map();
    for (const f of flights) {
      const y = f.date.slice(0, 4);
      if (!byYear.has(y)) byYear.set(y, []);
      byYear.get(y).push(f);
    }

    const A = s.data.airports;
    const groups = [...byYear.entries()]
      .map(
        ([year, fs]) => `
        <div class="year-head">${year}</div>
        ${fs
          .map((f) => {
            const cls = [
              'flight-row',
              f.id === s.selectedId && 'selected',
              f.id === s.hoveredId && 'hovered',
            ]
              .filter(Boolean)
              .join(' ');
            const num = f.flightNumber ? ` · ${esc(f.flightNumber)}` : '';
            return `<div class="${cls}" data-id="${esc(f.id)}">
              ${esc(A[f.from].city)} → ${esc(A[f.to].city)}
              <div class="sub">${f.date}${num}</div>
            </div>`;
          })
          .join('')}
      `,
      )
      .join('');

    el.innerHTML = `
      <div class="sidebar-actions">
        <button id="btn-add">+ Add flight</button>
        <button id="btn-export">Export flights.json</button>
      </div>
      <div class="flight-list">${groups || '<div class="year-head">No flights</div>'}</div>
    `;

    el.querySelector('#btn-add').onclick = actions.onAddFlight;
    el.querySelector('#btn-export').onclick = actions.onExport;
    el.querySelectorAll('.flight-row').forEach((row) => {
      row.onclick = () => actions.onSelect(row.dataset.id);
      row.onmouseenter = () => store.get().hoveredId !== row.dataset.id && store.set({ hoveredId: row.dataset.id });
      row.onmouseleave = () => store.get().hoveredId === row.dataset.id && store.set({ hoveredId: null });
    });
  };
  store.subscribe(render);
  render(store.get());
}
