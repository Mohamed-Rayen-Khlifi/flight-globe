// Chronological flight replay: plane glyph flies each route in date order.
import * as maplibregl from 'maplibre-gl';
import { greatCirclePoints, bearingDeg, haversineKm } from '../lib/geo.js';
import { fmtDate } from '../lib/format.js';
import { flightBounds } from './flights.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function startReplay(map, flights, airports, { onStep, onDone }) {
  let stopped = false;
  let raf = null;

  const el = document.createElement('div');
  el.className = 'replay-plane';
  el.textContent = '✈';
  const marker = new maplibregl.Marker({ element: el });

  const caption = document.createElement('div');
  caption.id = 'replay-caption';
  document.body.appendChild(caption);

  const cleanup = () => {
    stopped = true;
    if (raf) cancelAnimationFrame(raf);
    marker.remove();
    caption.remove();
    onDone?.();
  };

  (async () => {
    for (const f of flights) {
      if (stopped) return;
      const from = airports[f.from];
      const to = airports[f.to];
      const pts = greatCirclePoints(
        { lat: from.lat, lon: from.lon },
        { lat: to.lat, lon: to.lon },
        96,
      );
      onStep?.(f);
      caption.textContent = `${fmtDate(f.date)} · ${from.city} → ${to.city}${f.flightNumber ? ` · ${f.flightNumber}` : ''}`;

      map.fitBounds(flightBounds(f, airports), {
        padding: { top: 90, bottom: 160, left: 240, right: 100 },
        maxZoom: 6,
        duration: 600,
      });
      await sleep(650);
      if (stopped) return;

      marker.setLngLat([pts[0].lon, pts[0].lat]).addTo(map);
      const dur = clamp(haversineKm(from, to) / 4, 1300, 3000);
      await new Promise((resolve) => {
        const t0 = performance.now();
        const frame = (now) => {
          if (stopped) return resolve();
          // rAF timestamps are frame-start times and can precede t0 — clamp low
          const t = clamp((now - t0) / dur, 0, 1);
          const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
          const p = pts[i];
          marker.setLngLat([p.lon, p.lat]);
          el.style.transform = `rotate(${bearingDeg(p, pts[i + 1]) - 45}deg)`;
          if (t < 1) raf = requestAnimationFrame(frame);
          else resolve();
        };
        raf = requestAnimationFrame(frame);
      });
      await sleep(250);
    }
    cleanup();
  })();

  return cleanup; // caller can stop early (Esc / new replay)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
