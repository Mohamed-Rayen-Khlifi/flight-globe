// Year + trip filter chips. mount(el, store).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountFilterBar(el, store) {
  let lastFilter = null;
  let lastData = null;
  const render = (s) => {
    if (s.filter === lastFilter && s.data === lastData) return;
    lastFilter = s.filter;
    lastData = s.data;
    const years = [...new Set(s.data.flights.map((f) => f.date.slice(0, 4)))].sort().reverse();
    const chips = [
      { label: 'All', active: !s.filter.year && !s.filter.tripId, patch: { year: null, tripId: null } },
      ...years.map((y) => ({ label: y, active: s.filter.year === y, patch: { year: s.filter.year === y ? null : y } })),
      ...s.data.trips.map((t) => ({
        label: t.name,
        active: s.filter.tripId === t.id,
        patch: { tripId: s.filter.tripId === t.id ? null : t.id },
      })),
    ];
    el.innerHTML = chips
      .map((c, i) => `<button class="chip ${c.active ? 'active' : ''}" data-i="${i}">${esc(c.label)}</button>`)
      .join('');
    el.querySelectorAll('.chip').forEach((btn) => {
      btn.onclick = () => {
        const c = chips[Number(btn.dataset.i)];
        store.set({ filter: { ...store.get().filter, ...c.patch }, selectedId: null });
      };
    });
  };
  store.subscribe(render);
  render(store.get());
}
