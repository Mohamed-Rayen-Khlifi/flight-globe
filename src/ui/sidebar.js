// Flight list sidebar. mount(el, store, { onAddFlight, onExport }).
import { applyFilter } from '../lib/filters.js';
import { fmtDate } from '../lib/format.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountSidebar(el, store, actions) {
  let lastListKey = null;
  let collapsed = localStorage.getItem('flightGlobe.sidebarCollapsed') === '1';

  const applyCollapsed = () => {
    el.classList.toggle('collapsed', collapsed);
    const btn = el.querySelector('.sidebar-toggle');
    if (btn) btn.textContent = collapsed ? '»' : '«';
  };

  const updateRowStates = (s) => {
    el.querySelectorAll('.flight-row').forEach((row) => {
      row.classList.toggle('selected', row.dataset.id === s.selectedId);
      row.classList.toggle('hovered', row.dataset.id === s.hoveredId);
    });
  };

  const render = (s) => {
    const flights = applyFilter(s.data.flights, s.filter)
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date));

    // Hover/selection changes only touch classes — rebuilding the DOM here
    // would destroy the row mid-click and fight the pointer.
    const listKey = flights.map((f) => f.id).join('|');
    if (listKey === lastListKey) {
      updateRowStates(s);
      return;
    }
    lastListKey = listKey;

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
            const num = f.flightNumber ? ` · ${esc(f.flightNumber)}` : '';
            return `<div class="flight-row" data-id="${esc(f.id)}">
              ${esc(A[f.from].city)} → ${esc(A[f.to].city)}
              <div class="sub">${fmtDate(f.date)}${num}</div>
            </div>`;
          })
          .join('')}
      `,
      )
      .join('');

    el.innerHTML = `
      <div class="sidebar-head">
        <span>✈ ${flights.length} flight${flights.length === 1 ? '' : 's'}</span>
        <button class="sidebar-toggle" title="Collapse"></button>
      </div>
      <div class="sidebar-actions">
        <button id="btn-add">+ Add</button>
        <button id="btn-export">Export</button>
        <button id="btn-replay" title="Replay flights">▶</button>
      </div>
      <div class="flight-list">${groups || '<div class="year-head">No flights</div>'}</div>
    `;

    el.querySelector('.sidebar-toggle').onclick = () => {
      collapsed = !collapsed;
      localStorage.setItem('flightGlobe.sidebarCollapsed', collapsed ? '1' : '0');
      applyCollapsed();
    };
    applyCollapsed();
    el.querySelector('#btn-add').onclick = actions.onAddFlight;
    el.querySelector('#btn-export').onclick = actions.onExport;
    el.querySelector('#btn-replay').onclick = actions.onReplay;
    el.querySelectorAll('.flight-row').forEach((row) => {
      row.onclick = () => actions.onSelect(row.dataset.id);
      row.onmouseenter = () => store.get().hoveredId !== row.dataset.id && store.set({ hoveredId: row.dataset.id });
      row.onmouseleave = () => store.get().hoveredId === row.dataset.id && store.set({ hoveredId: null });
    });
    updateRowStates(s);
  };
  store.subscribe(render);
  render(store.get());
}
