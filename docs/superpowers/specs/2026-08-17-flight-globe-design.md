# Flight Globe — Design Spec

**Date:** 2026-08-17
**Status:** Approved pending final user review

## 1. Purpose

Personal flight-history visualiser. A realistic 3D globe renders every flight the
user has taken as a great-circle arc. Clicking an arc highlights it, pins
flag-labelled city markers at both endpoints, and opens a detail panel. Flights
are added two ways: (a) the user sends route screenshots to Claude in chat, who
writes rows into `flights.json`; (b) a simple in-app form for quick manual
entry.

Single user, runs locally (`npm run dev`) or as a static build on any static
host. No backend, no auth, no external APIs at runtime.

## 2. Stack

- **Build:** Vite, vanilla JS (ES modules), no framework.
- **Globe:** `globe.gl` (three.js wrapper). NASA Blue Marble day texture,
  topology bump map, night-sky starfield, atmosphere glow.
- **Tests:** Vitest, covering `src/lib/` (pure logic) only. Globe/UI verified
  by eye.
- **Assets (fetched once at setup, then committed / fully offline):**
  - `public/textures/` — blue-marble.jpg, topology.png, night-sky.png (~2–4 MB)
  - `public/flags/` — full ISO-3166 country flag SVG set, `<cc>.svg`,
    lowercase alpha-2 (~250 files, ~1.5 MB)
  - `src/data/airports-index.json` — compact worldwide airport index derived
    from OpenFlights: `{ iata, name, city, country, countryCode, lat, lon }`
    per row, ~7k rows (~700 KB). Used only by the add-flight autocomplete.

## 3. Data model

### 3.1 `src/data/flights.json` (canonical store, edited by Claude)

```json
{
  "airports": {
    "CDG": { "name": "Charles de Gaulle", "city": "Paris", "country": "France",
             "countryCode": "FR", "lat": 49.0097, "lon": 2.5479 }
  },
  "trips": [
    { "id": "tunisia-aug-2026", "name": "Tunisia Aug 2026", "color": "#f59e0b" }
  ],
  "flights": [
    {
      "id": "2026-08-14-TU723-CDG-TUN",
      "flightNumber": "TU 723",
      "airline": { "name": "Tunisair", "iata": "TU" },
      "date": "2026-08-14",
      "from": "CDG",
      "to": "TUN",
      "departure": "2026-08-14T18:35+02:00",
      "arrival": "2026-08-14T20:50+01:00",
      "durationMin": 135,
      "price": { "amount": 142, "currency": "EUR" },
      "tripId": "tunisia-aug-2026",
      "note": "clear over Sardinia"
    }
  ]
}
```

Rules:

- `airports` holds only airports referenced by at least one flight (two-tier
  scheme: the full worldwide index lives separately in
  `airports-index.json` and is never the source of truth for stored flights).
- **Required flight fields:** `id`, `date`, `from`, `to`, `departure` (date-time),
  `price`.
- **Optional:** `flightNumber`, `airline`, `arrival`, `durationMin`, `tripId`,
  `note`, `seat`, `aircraft`. All render layers tolerate absence.
- **Derived, never stored:** great-circle distance (haversine at load);
  duration from `departure`/`arrival` when both exist, else `durationMin`,
  else unknown.
- `id` format: `date-FLIGHTNUMBER-FROM-TO` when a flight number exists, else
  `date-FROM-TO-n` (n = collision counter).

### 3.2 localStorage overlay (form-added flights)

- Key `flightGlobe.pendingFlights`: `{ airports: {...}, flights: [...] }`,
  same shapes as above.
- At load, `loadFlights` merges overlay into the canonical set, deduping by
  flight `id`; a canonical flight with the same id wins and the overlay entry
  is pruned (this is how the overlay self-clears after the user commits an
  exported file).
- **Export:** a "Export flights.json" button downloads the fully merged
  document (canonical + overlay, airports subset included), ready to replace
  `src/data/flights.json` in the repo.

## 4. Module layout

```
flight-globe/
  index.html
  public/
    textures/  flags/
  src/
    main.js               load → build globe → mount panels → wire state
    state.js              ~20-line pub/sub store: flights, selectedId,
                          hoveredId, filter {year?, tripId?}
    data/flights.json     canonical store
    data/airports-index.json
    lib/                  PURE — no DOM, no three.js, fully unit-tested
      loadFlights.js      parse + validate + merge overlay + derive fields
      geo.js              haversine, great-circle midpoint
      stats.js            aggregations over a flight list
      filters.js          year/trip predicates
      exportFlights.js    merged-document serialiser
    globe/
      globe.js            globe construction, textures, controls, camera
      arcs.js             renderArcs(state) — idempotent, arc + label + dot layers
    ui/
      detailPanel.js  statsPanel.js  sidebar.js  filterBar.js
      addFlightForm.js    modal form + airport autocomplete
      errorBanner.js
    styles.css
  tests/
    geo.test.js  stats.test.js  filters.test.js  loadFlights.test.js
    exportFlights.test.js
  vite.config.js  package.json  README.md
  scripts/fetch-assets.sh   one-time texture/flag/airport-index download
```

Hard boundary: `lib/` is pure functions over plain data. `globe/` and `ui/`
are thin render layers that read the store and re-render on change.

## 5. Globe rendering

- Blue Marble day texture + bump map + starfield background + atmosphere glow.
- OrbitControls with damping; zoom clamped (can't enter the sphere or lose it).
- Auto-rotate ~0.3°/s; halts on `pointerdown`; resumes after 8 s idle.
- Device pixel ratio capped at 2.

### Arcs

- One arc per flight in the active filter. Altitude
  `clamp(distanceKm / 20000, 0.08, 0.5)` — short hops hug, long-hauls bow.
- Colour = trip colour (default palette colour when no trip), gradient
  departure→arrival. Dash animation speed scaled by flight duration.
- Subtle always-on airport dots at every referenced airport.

### Visual states (all derived from the store; `renderArcs(state)` idempotent)

| state    | look |
|----------|------|
| default  | trip colour, 0.6 opacity, slow dash |
| hovered  | brighter, thicker, pointer cursor |
| selected | full bright, thickest, fast dash, endpoint labels shown |
| dimmed   | 0.15 opacity — all non-selected arcs while a selection exists |

## 6. Interaction

**Click an arc (or sidebar row):**

1. Arc glows: bright, thicker, fast dash; all other arcs dim to 0.15.
2. Two labels pin to the globe at the endpoints, anchored to lat/lon so they
   track rotation: flag SVG + city name (e.g. 🇫🇷 Paris / 🇹🇳 Tunis).
3. Detail panel slides in. Header: `flag City (IATA) → flag City (IATA)`.
   Body: date, times, duration, distance, price, and whichever optional
   fields exist (flight number, airline, trip, note, seat, aircraft).
4. Camera eases to centre the arc's great-circle midpoint.

**Deselect:** click empty ocean/space or press Esc → all arcs restore, labels
and panel close.

**Hover:** arc brightens; sidebar row highlights (and vice versa).

## 7. Panels

- **Filter bar:** year chips + trip chips + "All". Filter dims/hides
  out-of-filter arcs and re-scopes stats + sidebar.
- **Sidebar:** all flights in the active filter, date-desc, grouped by year.
  Row shows date, cities, flight number when present. Hover ↔ arc hover,
  click = select. "+ Add flight" and "Export flights.json" buttons live here.
- **Stats panel:** flights, total km, hours airborne, countries visited,
  airports visited, most-flown route (A→B and B→A same route), total spend
  by currency, times around the Earth. Computed over the **active filter**
  and the **merged** flight set.
- **Detail panel:** as in §6.

## 8. Add-flight form

Modal opened from the sidebar. Saves to the localStorage overlay (§3.2).

- **Required:** From (autocomplete), To (autocomplete), date + departure time,
  price (amount + currency select, default EUR).
- **Optional, collapsed behind "More details":** flight number, airline,
  arrival time, trip (pick existing or type new name → new trip id + auto
  palette colour), note, seat, aircraft.
- Autocomplete searches `airports-index.json` by city / airport name / IATA
  code; selecting a result copies the airport entry into the saved overlay's
  `airports` map.
- On save: validate, generate id (§3.1), push to overlay, re-run
  `loadFlights` merge, globe and panels re-render; new arc is auto-selected.

## 9. Failure modes

- Invalid `flights.json` → error banner listing offending flight ids; app
  still renders the valid remainder. Unknown airport reference → validation
  error naming the flight id.
- Missing flag SVG → country code rendered as text.
- Texture fetch failure → plain sphere, app still functional.
- No WebGL → readable message, no crash.
- Corrupt localStorage overlay → warn in banner, offer "discard overlay",
  never block canonical data.

## 10. Testing (Vitest, `lib/` only)

- **geo:** haversine vs known pairs (JFK–LHR ≈ 5 555 km, CDG–TUN ≈ 1 470 km),
  antimeridian crossing, identical points → 0, midpoint.
- **loadFlights:** unknown airport throws naming flight id; missing
  `countryCode` caught; distance derived; duration precedence
  (timestamps > `durationMin` > unknown); optional fields absent → still
  valid; overlay merge dedups by id with canonical winning; corrupt overlay
  isolated.
- **filters:** year, trip, combined, empty result.
- **stats:** totals, deduped countries/airports, bidirectional route
  collapsing, spend grouped by currency, respects filter scope.
- **exportFlights:** merged doc round-trips through loadFlights unchanged.

## 11. Out of scope (v1)

In-app OCR/upload of route images; multi-device sync; backend of any kind;
editing/deleting flights in the UI (edit the JSON or ask Claude); actual vs
scheduled times / delay tracking; seat maps.
