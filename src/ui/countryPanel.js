// Country facts card — opens when a country polygon is clicked. mount(el, store).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let infoCache = null;
async function getInfo() {
  if (!infoCache) {
    const res = await fetch('/mapdata/countries-info.json');
    infoCache = res.ok ? await res.json() : {};
  }
  return infoCache;
}

const fmtPop = (n) =>
  n >= 1e9 ? `${(n / 1e9).toFixed(2)} B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n?.toLocaleString('en');
const fmtGdp = (md) =>
  md >= 1e6 ? `$${(md / 1e6).toFixed(2)} T` : md >= 1e3 ? `$${(md / 1e3).toFixed(1)} B` : `$${md} M`;

export function mountCountryPanel(el, store) {
  let last = null;
  const render = async (s) => {
    const iso2 = s.countryCode;
    if (iso2 === last) return;
    last = iso2;
    if (!iso2) {
      el.classList.add('hidden');
      return;
    }
    const info = (await getInfo())[iso2];
    if (!info) {
      el.classList.add('hidden');
      return;
    }

    const rows = [
      info.capital && ['Capital', info.capital],
      info.pop && ['Population', fmtPop(info.pop)],
      info.gdpMd && ['GDP', fmtGdp(info.gdpMd)],
      info.languages?.length && ['Languages', info.languages.join(', ')],
      info.currencies?.length && ['Currency', info.currencies.join(', ')],
      info.subregion && ['Region', info.subregion],
    ].filter(Boolean);

    el.innerHTML = `
      <button class="dp-close" title="Close">✕</button>
      <div class="dp-header">
        <img class="flag" src="/flags/${esc(iso2)}.svg" alt=""
             onerror="this.replaceWith('${esc(iso2.toUpperCase())}')">
        ${esc(info.name)}
      </div>
      <p class="cp-blurb">${esc(info.blurb)}</p>
      ${rows.map(([k, v]) => `<div class="dp-row"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join('')}
      <div class="cp-seasons"><span class="k">Best time to visit</span><br>${esc(info.seasons)}</div>
    `;
    el.classList.remove('hidden');
    el.querySelector('.dp-close').onclick = () => store.set({ countryCode: null });
  };
  store.subscribe(render);
  render(store.get());
}
