# flight-globe

Personal flight-history map. Vite + vanilla JS + MapLibre GL (OpenFreeMap
vector tiles). No framework, no backend, no runtime API keys.

## Commands

```bash
npm run dev            # dev server
npx vitest run         # unit tests (lib/ only)
npm run build          # static dist/
node scripts/build-countries.mjs   # country polygons, facts, visa, FX snapshot, micro anchors
node scripts/build-labels.mjs      # curated country/city map labels
node scripts/build-airport-index.mjs  # airport autocomplete index
bash scripts/fetch-assets.sh       # flag SVGs
```

## Architecture

- `src/lib/` — **pure** functions (no DOM, no maplibre). All unit tests live
  against this layer. TDD anything that goes here.
- `src/map/` — MapLibre layers/interactions. `map.js` (base map, curated
  labels, country fill/anchors, paint), `flights.js` (flight lines, airports,
  sequence-number labels, click/hover dispatch), `replay.js` (chronological
  animation).
- Sequence labels ("1st", "2nd", …) are computed from the *filtered* visible
  set (`lib/sequence.js`) inside the geometry rebuild, so they renumber on
  every filter change. Flights sharing a route in either direction bow apart
  (`lib/routeBows.js` assigns spread, `bowedGreatCirclePoints` in
  `lib/geo.js` bends the arc; endpoints stay pinned, sign is canonicalised
  to the unordered route so out/return land on opposite sides).
- `src/ui/` — DOM panels. Each exports `mount*(el, store, actions?)`,
  subscribes to the store, re-renders itself.
- `src/state.js` — ~15-line pub/sub store. Shape:
  `{ data, errors, selectedId, hoveredId, cityCode, countryCode, filter }`.
- `src/data/flights.json` — canonical store. Claude appends flights/airports
  here when the user sends route screenshots.

## Data semantics (do not break these)

- Required flight fields: `id, date, from, to, departure, price`. Everything
  else optional; render layers tolerate absence. Distance/duration are
  derived at load, never stored.
- localStorage `flightGlobe.pendingFlights` = overlay (form-added flights +
  edits). **Overlay wins over canonical on id clash** (edits are newer).
  Overlay self-clears when the canonical copy is byte-identical.
- localStorage `flightGlobe.deletedIds` = tombstones. Apply to **canonical
  copies only**; self-clear when the id leaves flights.json.
- "Export flights.json" downloads the merged doc; the user commits it over
  `src/data/flights.json` to make local changes permanent.
- Morocco's polygon includes Western Sahara (geometric union at build time);
  no separate `eh` entry anywhere. Regional (admin 3/4) and disputed tile
  boundaries are hidden.
- Arabic-speaking countries: English-only labels (no local-language line).

## Performance rules

- Panels re-render only when *their* state changed — compare `s.data` /
  `s.filter` by object identity, never rebuild DOM on hover churn (it kills
  in-flight clicks; this bug happened twice).
- Map hover work is rAF-throttled and repaint-only (module-level vars in
  `flights.js`, bypasses the store). Paint writes are memoized by key.
- Geometry sources rebuild only when the visible flight set changes
  (`lastKey` guard); hover/selection are paint-expression updates.
- MapLibre pixelRatio capped at 2.

## Traps

- **GitHub raw rate-limits (429)**: all build-script downloads go through
  `cachedJson`/`cachedText` into `.build-cache/` (gitignored). Prefer
  jsdelivr mirrors for new sources.
- **maplibre-gl v6 is ESM-only**: needs `import * as maplibregl`, plus
  `setWorkerUrl` + `?worker&url` import (already in `map.js`) or production
  builds render nothing. `optimizeDeps.exclude` covers dev.
- **leaflet.css-era bug pattern**: third-party CSS can outspecify ours —
  prefer inline styles on elements injected into map-controlled DOM.
- **`symbol-placement: line-center` duplicates labels**: MapLibre re-emits
  the symbol once per vector tile the line crosses. Sequence numbers
  therefore render from a dedicated midpoint Point source (`flight-labels`),
  never from the line source.
- Airport "city" names from mwgg/Airports are sometimes districts
  (IST → "Arnavutkoy"). Clean names by hand when writing flights.json.
- `flights.json` airports map holds only airports actually referenced;
  `airports-index.json` is the full lookup for the form only.
- Tiles (OpenFreeMap) and FX rates (open.er-api.com) are the only runtime
  network calls; everything else is bundled. FX cached 24h in localStorage
  with a build-time snapshot fallback.
- E2E checks are throwaway Playwright scripts run against `npm run dev`
  (see git history for patterns); `window.__app` exposes store/map/handlers.

## When the user sends flight screenshots

Read the image, then append to `src/data/flights.json`: airports (with
`countryCode`, real city names) + flight rows per the schema above. Derive
nothing that's stored; store nothing that's derived.
