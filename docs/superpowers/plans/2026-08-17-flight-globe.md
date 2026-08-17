# Flight Globe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Personal flight-history app: realistic globe.gl globe, one clickable great-circle arc per flight, flag-labelled endpoints, detail/stats/sidebar/filter panels, simple add-flight form persisting to a localStorage overlay with JSON export.

**Architecture:** Vite + vanilla JS. Pure logic in `src/lib/` (unit-tested with Vitest); `src/globe/` and `src/ui/` are thin render layers reading a tiny pub/sub store (`state.js`). Canonical data in `src/data/flights.json`; form-added flights live in a localStorage overlay merged at load.

**Tech Stack:** Vite, globe.gl (bundles three.js), Vitest. No framework, no backend.

**Spec:** `docs/superpowers/specs/2026-08-17-flight-globe-design.md`

## Global Constraints

- Vanilla ES modules only — no React/Vue/etc.
- `src/lib/` must stay pure: no DOM, no three.js, no globe.gl imports.
- Derived values (distance, duration) are never stored in JSON.
- Required flight fields: `id`, `date`, `from`, `to`, `departure`, `price`. Everything else optional; all render code tolerates absence.
- All assets local after setup (textures, flags, airport index) — no runtime network.
- Run: `npm run dev`. Tests: `npx vitest run`.
- When unsure of globe.gl API details, check current docs via context7 (`globe.gl`) rather than guessing.

---

### Task 1: Scaffold + state store

**Files:**
- Create: `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/state.js`, `src/styles.css`, `.gitignore`, `tests/state.test.js`

**Interfaces:**
- Produces: `state.js` exporting `createStore(initial)` → `{ get(), set(patch), subscribe(fn) }`. `set` shallow-merges and notifies subscribers with the new state. Store shape used app-wide: `{ data: {airports, trips, flights}, selectedId: null, hoveredId: null, filter: { year: null, tripId: null } }`.

- [ ] Step 1: `npm create vite@latest . -- --template vanilla` equivalent by hand: write `package.json` (deps: `globe.gl`; devDeps: `vite`, `vitest`), minimal `vite.config.js`, `.gitignore` (node_modules, dist).
- [ ] Step 2: `index.html` — full-viewport `#globe` div, `#ui` overlay root, module script `src/main.js`. `styles.css` — dark background, absolute-positioned panel containers (left sidebar, right detail, bottom-left stats, top filter bar), hidden by default.
- [ ] Step 3: Write failing test `tests/state.test.js`:

```js
import { describe, it, expect, vi } from 'vitest';
import { createStore } from '../src/state.js';

describe('createStore', () => {
  it('merges patches and notifies subscribers', () => {
    const s = createStore({ a: 1, b: 2 });
    const fn = vi.fn();
    s.subscribe(fn);
    s.set({ b: 3 });
    expect(s.get()).toEqual({ a: 1, b: 3 });
    expect(fn).toHaveBeenCalledWith({ a: 1, b: 3 });
  });
});
```

- [ ] Step 4: Run `npx vitest run` — expect FAIL (module missing).
- [ ] Step 5: Implement `src/state.js` (~15 lines: closure over `state` + `Set` of listeners). `main.js` for now: `console.log('flight-globe')`.
- [ ] Step 6: `npm install && npx vitest run` — PASS. `npm run dev` serves a dark page.
- [ ] Step 7: Commit `feat: scaffold vite app with pub/sub store`.

### Task 2: Assets (textures, flags, airport index)

**Files:**
- Create: `scripts/fetch-assets.sh`, `scripts/build-airport-index.mjs`
- Output: `public/textures/{blue-marble.jpg,topology.png,night-sky.png}`, `public/flags/<cc>.svg` (~250), `src/data/airports-index.json`

**Interfaces:**
- Produces: `airports-index.json` = array of `{ iata, name, city, country, countryCode, lat, lon }` (countryCode lowercase ISO-3166 alpha-2). Flag path convention: `/flags/${countryCode}.svg`.

- [ ] Step 1: `fetch-assets.sh` — curl three textures from `https://unpkg.com/three-globe/example/img/{earth-blue-marble.jpg,earth-topology.png,night-sky.png}`; fetch `https://flagcdn.com/en/codes.json` then loop codes downloading `https://flagcdn.com/<cc>.svg` into `public/flags/` (skip codes containing `-`, i.e. subdivisions).
- [ ] Step 2: `build-airport-index.mjs` — download `https://raw.githubusercontent.com/mwgg/Airports/master/airports.json`, keep entries with non-empty `iata`, map to the interface shape (`country` field there is already ISO alpha-2 → lowercase into `countryCode`; keep a human `country` name via `Intl.DisplayNames('en', {type:'region'})`), write sorted-by-iata JSON.
- [ ] Step 3: Run both; sanity: `ls public/flags | wc -l` ≥ 200, `node -e` check TUN and CDG exist in index with plausible lat/lon.
- [ ] Step 4: Commit `feat: bundle textures, flag SVGs, airport index` (assets committed — offline from here).

### Task 3: lib/geo.js (TDD)

**Files:**
- Create: `src/lib/geo.js`, `tests/geo.test.js`

**Interfaces:**
- Produces: `haversineKm(a, b)` and `midpoint(a, b)` where a/b are `{lat, lon}`; midpoint returns `{lat, lon}` on the great circle.

- [ ] Step 1: Failing tests:

```js
import { haversineKm, midpoint } from '../src/lib/geo.js';
const JFK = { lat: 40.6413, lon: -73.7781 }, LHR = { lat: 51.47, lon: -0.4543 };
const CDG = { lat: 49.0097, lon: 2.5479 }, TUN = { lat: 36.851, lon: 10.2272 };

it('JFK–LHR ≈ 5555 km', () => expect(haversineKm(JFK, LHR)).toBeCloseTo(5555, -2));
it('CDG–TUN ≈ 1470 km', () => expect(haversineKm(CDG, TUN)).toBeCloseTo(1470, -2));
it('same point = 0', () => expect(haversineKm(JFK, JFK)).toBe(0));
it('antimeridian: NRT–LAX ≈ 8773 km', () =>
  expect(haversineKm({lat:35.7647,lon:140.386}, {lat:33.9416,lon:-118.4085})).toBeCloseTo(8773, -2));
it('midpoint of JFK–LHR is in the North Atlantic', () => {
  const m = midpoint(JFK, LHR);
  expect(m.lat).toBeGreaterThan(50); expect(m.lon).toBeGreaterThan(-45); expect(m.lon).toBeLessThan(-25);
});
```

- [ ] Step 2: Run — FAIL. Implement standard haversine (R=6371) + spherical midpoint (cartesian average, normalise, back to lat/lon). Run — PASS.
- [ ] Step 3: Commit `feat: haversine + great-circle midpoint`.

### Task 4: lib/loadFlights.js + seed data (TDD)

**Files:**
- Create: `src/lib/loadFlights.js`, `tests/loadFlights.test.js`, `src/data/flights.json` (seed: CDG/TUN airports, one trip, one sample flight per spec §3.1 example)

**Interfaces:**
- Consumes: `haversineKm` from Task 3.
- Produces: `loadFlights(doc, overlay?)` → `{ data: {airports, trips, flights}, errors: [] }`. Each returned flight is enriched with `distanceKm` (number) and `durationMin` (from timestamps if both `departure`+`arrival`, else stored `durationMin`, else `null`). Overlay `{airports, flights}` merged; duplicate flight id → canonical wins, overlay entry dropped. Invalid flights (unknown `from`/`to` airport, airport missing `countryCode`, missing required field) are excluded and reported in `errors` as `"<flightId>: <reason>"`. Also export `mergeOverlayPruned(doc, overlay)` → overlay minus flights whose id exists in doc (used to self-clear localStorage).

- [ ] Step 1: Failing tests covering: valid doc enriches distance (CDG–TUN ≈1470); duration precedence (timestamps beat stored `durationMin`; stored value used when no `arrival`); unknown airport → error names flight id, flight excluded, rest kept; airport without `countryCode` → error; optional fields absent → valid; overlay merge dedups by id with canonical winning; `mergeOverlayPruned` drops committed ids.
- [ ] Step 2: Run — FAIL. Implement (~60 lines, plain validation, no schema lib). Run — PASS.
- [ ] Step 3: Write seed `flights.json`. Commit `feat: flight loader with validation, enrichment, overlay merge`.

### Task 5: lib/filters.js + lib/stats.js (TDD)

**Files:**
- Create: `src/lib/filters.js`, `src/lib/stats.js`, `tests/filters.test.js`, `tests/stats.test.js`

**Interfaces:**
- Consumes: enriched flights from Task 4.
- Produces: `applyFilter(flights, {year, tripId})` → filtered array (null field = no constraint; year matches `date.slice(0,4)`). `computeStats(flights, airports)` → `{ flights, totalKm, hoursAirborne, countries, airports, topRoute, spendByCurrency, earthCircumnavigations }` where `topRoute` = `{ pair: 'CDG–TUN', count }` with A→B and B→A collapsed (sorted pair), `spendByCurrency` = `{ EUR: 142, ... }`, `earthCircumnavigations` = totalKm/40075 rounded to 1 decimal, `countries`/`airports` = deduped counts over used endpoints.

- [ ] Step 1: Failing tests: year filter, trip filter, combined, empty result; stats totals over 3 fixture flights incl. one reverse-direction duplicate route (collapses), two currencies, null-duration flight (excluded from hours, kept in counts).
- [ ] Step 2: Run — FAIL. Implement both (~50 lines total). Run — PASS.
- [ ] Step 3: Commit `feat: filters and stats aggregation`.

### Task 6: lib/exportFlights.js (TDD)

**Files:**
- Create: `src/lib/exportFlights.js`, `tests/exportFlights.test.js`

**Interfaces:**
- Consumes: raw doc + overlay shapes from Task 4.
- Produces: `exportDocument(doc, overlay)` → plain object in canonical `flights.json` shape: canonical flights + overlay flights (canonical wins on id clash), airports union (only airports referenced by surviving flights), trips passed through incl. overlay-created trips, flights sorted by date. **No enriched fields** (`distanceKm`, computed `durationMin`) in output.

- [ ] Step 1: Failing test: merged doc contains overlay flight + its airport; round-trips through `loadFlights` with zero errors; no `distanceKm` key in any exported flight; unreferenced airport dropped.
- [ ] Step 2: Run — FAIL. Implement. Run — PASS.
- [ ] Step 3: Commit `feat: merged flights.json exporter`.

### Task 7: Globe + arcs + selection (eye-verified)

**Files:**
- Create: `src/globe/globe.js`, `src/globe/arcs.js`
- Modify: `src/main.js`

**Interfaces:**
- Consumes: store from Task 1, enriched flights from Task 4, `midpoint` from Task 3.
- Produces: `initGlobe(el)` → globe instance (texture URLs `/textures/...`, atmosphere on, controls: damping, zoom clamp, autoRotate 0.3°/s pausing on `pointerdown` + 8 s idle resume, pixel ratio ≤ 2). `renderArcs(globe, state, handlers)` — idempotent; builds `arcsData` from filtered flights with per-state styling (spec §5 table: default 0.6 opacity / hovered brighter+thicker / selected bright+thick+fast dash / others dimmed 0.15), altitude `clamp(distanceKm/20000, 0.08, 0.5)`, colour gradient from trip colour; airport dots via `pointsData`; selected-flight endpoint labels via `htmlElementsData` — `<img src="/flags/{cc}.svg">` + city name, flag `onerror` swaps to text country code. `handlers = { onArcClick(id), onHover(id|null), onBackgroundClick() }`.
- `main.js`: fetch `flights.json` + read overlay from `localStorage['flightGlobe.pendingFlights']` (try/parse, corrupt → keep note for banner in Task 8) → `loadFlights` → store → `initGlobe` → subscribe `renderArcs`. Click arc: `set({selectedId})` + `globe.pointOfView(midpoint(...), 800)` at altitude ~1.5. Background click / Esc: `set({selectedId: null})`.

- [ ] Step 1: Implement globe.js + arcs.js + main.js wiring. Consult globe.gl docs via context7 for exact accessor names (`arcColor`, `arcStroke`, `arcDashAnimateTime`, `onArcClick`, `onArcHover`, `htmlElementsData`, `onGlobeClick`, `pointOfView`, `controls()`).
- [ ] Step 2: `npm run dev`, eye-verify: textured globe, starfield, auto-rotate; seed arc visible; hover brightens; click → glow + camera ease + two flag labels; ocean click/Esc deselects.
- [ ] Step 3: `npx vitest run` still green. Commit `feat: globe with stateful arcs, flag endpoint labels, selection`.

### Task 8: Panels (detail, sidebar, filter bar, stats, error banner)

**Files:**
- Create: `src/ui/detailPanel.js`, `src/ui/sidebar.js`, `src/ui/filterBar.js`, `src/ui/statsPanel.js`, `src/ui/errorBanner.js`
- Modify: `src/main.js`, `src/styles.css`

**Interfaces:**
- Consumes: store; `applyFilter`/`computeStats` (Task 5); flag path convention (Task 2).
- Produces: each module exports `mount(el, store)` and re-renders on subscribe. Detail panel: header `flag City (IATA) → flag City (IATA)`, rows for date, dep/arr times, duration, distance, price, then optional fields only when present; Esc/× closes (clears `selectedId`). Sidebar: date-desc grouped by year, rows show date + cities + flight number when present; row hover sets `hoveredId`, click sets `selectedId`; scoped to active filter. Filter bar: year chips (derived from data) + trip chips + All; clicking sets `filter`, re-scopes arcs/sidebar/stats. Stats panel: renders `computeStats` of the filtered set. Error banner: shows `errors` from load + corrupt-overlay warning with a "discard overlay" button (`localStorage.removeItem`) — only visible when non-empty.

- [ ] Step 1: Implement all five (plain `innerHTML` templates + event delegation; no framework).
- [ ] Step 2: Eye-verify against seed data: select via sidebar ↔ arc sync both directions; filter chip dims arcs and re-scopes stats; detail panel fields correct incl. price; add a deliberately broken flight to flights.json → banner lists id, app still renders; revert.
- [ ] Step 3: Commit `feat: detail/sidebar/filter/stats panels + error banner`.

### Task 9: Add-flight form + export button

**Files:**
- Create: `src/ui/addFlightForm.js`
- Modify: `src/ui/sidebar.js` (add "+ Add flight", "Export flights.json" buttons), `src/main.js`

**Interfaces:**
- Consumes: `airports-index.json` (lazy `import()` on first open), `loadFlights`, `exportDocument`, store.
- Produces: modal with required fields — From/To (text input + datalist-style autocomplete over index: matches iata/city/name, shows `City (IATA) — Country`), date, departure time, price amount + currency select (default EUR) — and a collapsed "More details" section: flight number, airline name, arrival time, trip (select existing or type new → slug id + next palette colour), note, seat, aircraft. On save: build flight (id per spec §3.1: `date-FLIGHTNUM-FROM-TO` or `date-FROM-TO-n`), copy both airport entries from index into overlay `airports`, write overlay to `localStorage['flightGlobe.pendingFlights']`, re-run load+merge into store, auto-select new arc. Export button: `exportDocument` → `Blob` → programmatic `<a download="flights.json">`.

- [ ] Step 1: Implement form + wire buttons.
- [ ] Step 2: Eye-verify: add TUN→IST with only required fields → arc appears + selected + flags correct; reload page → flight persists (overlay); export file, replace `src/data/flights.json` with it, clear localStorage manually → flight still there from canonical; add second flight with "More details" trip → new trip chip appears.
- [ ] Step 3: `npx vitest run` green. Commit `feat: add-flight form with airport autocomplete + JSON export`.

### Task 10: README + polish pass

**Files:**
- Create: `README.md`
- Modify: anything small found in the pass

**Interfaces:** none new.

- [ ] Step 1: README — what it is, `npm install && npm run dev`, how flights get added (chat → JSON, or form → export → replace file), asset re-fetch script, test command.
- [ ] Step 2: Polish pass in browser: DPR/perf sanity, zoom clamp feel, mobile-width check (panels stack), missing-flag fallback (temporarily rename a flag file), no-WebGL message stub.
- [ ] Step 3: Full `npx vitest run` + `npm run build` + `npx vite preview` smoke. Commit `docs: README + polish`.

---

## Self-review

- Spec coverage: §2 assets→T2; §3.1 loader/seed→T4; §3.2 overlay+export→T4/T6/T9; §4 layout→T1-9 file map; §5 globe/arcs/states→T7; §6 interaction→T7/T8; §7 panels→T8; §8 form→T9; §9 failure modes→T4 (validation), T7 (flag onerror), T8 (banner+discard), T10 (WebGL/texture); §10 tests→T1,3,4,5,6. No gaps.
- Placeholders: none — every code step has code or exact behaviour + verification.
- Type consistency: `{lat, lon}` everywhere in lib; globe.gl needs `lng` — conversion happens only inside `arcs.js`/`pointOfView` calls (noted in T7). `loadFlights(doc, overlay)` signature consistent across T4/T7/T9.
