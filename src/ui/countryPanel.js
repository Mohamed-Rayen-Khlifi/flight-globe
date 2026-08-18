// Country facts card — opens when a country polygon is clicked. mount(el, store).
import { computeStays } from '../lib/stays.js';
import { visaInfo, visaCost } from '../lib/visa.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let infoCache = null;
async function getInfo() {
  if (!infoCache) {
    const res = await fetch('/mapdata/countries-info.json');
    infoCache = res.ok ? await res.json() : {};
  }
  return infoCache;
}

// TND exchange rates: live (cached 24h in localStorage) → bundled snapshot.
const FX_KEY = 'flightGlobe.fxTnd';
let fxCache = null;
async function getFx() {
  if (fxCache) return fxCache;
  try {
    const stored = JSON.parse(localStorage.getItem(FX_KEY));
    if (stored && Date.now() - stored.ts < 24 * 3600e3) return (fxCache = stored.rates);
  } catch {}
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/TND');
    const fx = await res.json();
    if (fx.result === 'success') {
      localStorage.setItem(FX_KEY, JSON.stringify({ ts: Date.now(), rates: fx.rates }));
      return (fxCache = fx.rates);
    }
  } catch {}
  try {
    const res = await fetch('/mapdata/fx-tnd.json'); // offline snapshot
    if (res.ok) return (fxCache = (await res.json()).rates);
  } catch {}
  return (fxCache = {});
}

function fmtFx(amount) {
  if (amount >= 1000) return Math.round(amount).toLocaleString('en');
  if (amount >= 10) return amount.toFixed(1);
  return amount.toFixed(2);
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
    const [infoAll, fx] = await Promise.all([getInfo(), getFx()]);
    if (s.countryCode !== iso2) return; // stale async render
    const info = infoAll[iso2];
    if (!info) {
      el.classList.add('hidden');
      return;
    }

    const currencyLabels = (info.currencies ?? []).map((c) => c.label ?? c);
    const fxLines = (info.currencies ?? [])
      .filter((c) => c.code && c.code !== 'TND' && fx[c.code])
      .map((c) => `10 TND ≈ ${fmtFx(fx[c.code] * 10)} ${c.code}`);

    // rough monthly income: GDP per capita / 12, in TND via the USD rate
    let salaryTnd = null;
    if (info.gdpMd && info.pop && fx.USD) {
      salaryTnd = (info.gdpMd * 1e6) / info.pop / 12 / fx.USD;
    }

    const visa = iso2 === 'tn' ? null : visaInfo(info.visa);
    // lifetime days in this country, from the full (unfiltered) flight history
    const stayDays = computeStays(s.data.flights, s.data.airports)[iso2];
    const rows = [
      ['Days stayed there', stayDays ? `${stayDays} day${stayDays === 1 ? '' : 's'}` : 'Never stayed'],
      visa && ['Visa (TN passport)', `<span class="visa-pill ${visa.cls}">${visa.label}</span>`, true],
      visa && ['Visa cost', visaCost(iso2, visa.cat, fx)],
      info.capital && ['Capital', info.capital],
      info.pop && ['Population', fmtPop(info.pop)],
      info.gdpMd && ['GDP', fmtGdp(info.gdpMd)],
      salaryTnd && ['Avg income (est.)', `≈ ${Math.round(salaryTnd).toLocaleString('en')} TND/mo`],
      info.languages?.length && ['Languages', info.languages.join(', ')],
      currencyLabels.length && ['Currency', currencyLabels.join(', ')],
      fxLines.length && ['10 TND buys', fxLines.join(' · ')],
      info.topCities?.length && ['Cities to visit', info.topCities.join(', ')],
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
      ${rows.map(([k, v, raw]) => `<div class="dp-row"><span class="k">${k}</span><span class="v">${raw ? v : esc(v)}</span></div>`).join('')}
      <div class="cp-seasons"><span class="k">Best time to visit</span><br>${esc(info.seasons)}</div>
    `;
    el.classList.remove('hidden');
    el.querySelector('.dp-close').onclick = () => store.set({ countryCode: null });
  };
  store.subscribe(render);
  render(store.get());
}
