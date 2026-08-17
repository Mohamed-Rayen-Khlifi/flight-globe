// City media panel — opens when an airport dot is clicked. mount(el, store).
import { renderGallery } from './gallery.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function mountCityPanel(el, store) {
  let lastCity = null;
  let lastData = null;
  const render = (s) => {
    if (s.cityCode === lastCity && s.data === lastData) return;
    lastCity = s.cityCode;
    lastData = s.data;
    const code = s.cityCode;
    const ap = code && s.data.airports[code];
    if (!ap) {
      el.classList.add('hidden');
      return;
    }
    el.innerHTML = `
      <button class="dp-close" title="Close">✕</button>
      <div class="dp-header">
        <img class="flag" src="/flags/${ap.countryCode}.svg" alt="${esc(ap.country)}"
             onerror="this.replaceWith('${ap.countryCode.toUpperCase()}')">
        ${esc(ap.city)} <span style="color:var(--text-dim)">(${esc(code)})</span>
      </div>
      ${ap.media?.length ? '' : '<div style="color:var(--text-dim);font-size:13px">No photos or videos yet — drop files in <code>public/media/cities/' + esc(code) + '/</code> and list them on the airport\'s <code>media</code> array.</div>'}
    `;
    renderGallery(el, ap.media, 'cities', code);
    el.classList.remove('hidden');
    el.querySelector('.dp-close').onclick = () => store.set({ cityCode: null });
  };
  store.subscribe(render);
  render(store.get());
}
