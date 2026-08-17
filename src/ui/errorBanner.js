// Load-error + corrupt-overlay banner. mount(el, store, { onDiscardOverlay }).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountErrorBanner(el, store, actions) {
  const render = (s) => {
    if (!s.errors?.length) {
      el.classList.add('hidden');
      return;
    }
    el.innerHTML = `
      ${s.errors.map((e) => `<div>⚠ ${esc(e)}</div>`).join('')}
      ${s.overlayCorrupt ? '<button id="btn-discard">Discard local flights</button>' : ''}
    `;
    el.classList.remove('hidden');
    const btn = el.querySelector('#btn-discard');
    if (btn) btn.onclick = actions.onDiscardOverlay;
  };
  store.subscribe(render);
  render(store.get());
}
