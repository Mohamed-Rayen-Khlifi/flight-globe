# Flight Globe

Personal flight history on a fast 2D map (Leaflet + CARTO Voyager tiles —
Google-Maps-level detail: streets, cities, labels at every zoom). Each flight
is a great-circle curve; click one and it lights up, pins flag-labelled city
markers at both ends, and opens a panel with the flight's details. Stats,
year/trip filters, and a flight-list sidebar included.

![stack](https://img.shields.io/badge/stack-vite%20%2B%20leaflet-blue)

## Run

```bash
npm install
npm run dev        # http://localhost:5173
```

Production build: `npm run build` → static `dist/`, previewable with
`npm run preview`. Deployable to any static host.

## Adding flights

Two ways:

1. **Chat (primary):** send route screenshots to Claude; it appends rows to
   `src/data/flights.json` (and any new airports to the `airports` map).
2. **In-app:** "+ Add flight" in the sidebar. Required: from, to, date,
   departure time, price. Everything else lives under "More details".
   Form-added flights persist in localStorage. Click **Export flights.json**
   and replace `src/data/flights.json` with the download to make them
   permanent — the local copy clears itself on the next load once the ids
   exist in the file.

Data rules: distance and duration are derived at load, never stored.
Required fields per flight: `id`, `date`, `from`, `to`, `departure`, `price`.

## Photos & videos

Attach media to a flight or a city (airport):

1. Drop files into `public/media/flights/<flightId>/` or
   `public/media/cities/<IATA>/`.
2. List them on the flight's / airport's `media` array in `flights.json`:

```json
"media": [
  { "file": "wing-sunset.jpg", "caption": "Sunset over the wing" },
  { "file": "landing.mp4" }
]
```

Flight media shows in the detail panel; click an airport dot on the globe for
the city's gallery. Thumbnails open a fullscreen lightbox (←/→ to browse,
Esc to close). `mp4/webm/mov/m4v` render as video, everything else as image.
Missing files are skipped silently.

## Assets & map

~250 country-flag SVGs and a 7.9k-airport IATA index are committed. To
re-fetch:

```bash
bash scripts/fetch-assets.sh          # flags
node scripts/build-airport-index.mjs  # airport autocomplete index
```

The base map is MapLibre GL with OpenFreeMap vector tiles (free, no API key) —
the one thing that needs network at runtime. Fluid fractional zoom at native
refresh rate. The style's own city labels are replaced by a curated set:
each country shows its capital plus its 5 biggest cities, with the
local-language name under the English one (Rome/Roma, Tunis/تونس). Street
names return at deep zoom. Flights render as white-cased colored great-circle
lines; hover for a route tooltip, click an airport dot for its city gallery.

Rebuild the curated labels with `node scripts/build-labels.mjs`.

**Deleting flights:** "Delete flight" in the detail panel (click twice to
confirm). Form-added flights are removed outright; flights from
`flights.json` are tombstoned in localStorage and disappear from view, stats
and exports — replace `flights.json` with a fresh export to make it
permanent.

## Tests

```bash
npx vitest run
```

Covers the pure logic in `src/lib/` (geo, loading/validation, filters, stats,
export). Globe and UI layers are verified visually.

## Known limits

- Airport "city" names come from the mwgg/Airports dataset and are sometimes
  the district rather than the city (e.g. IST → "Arnavutkoy"). Chat-added
  flights get clean names; form-added ones can be touched up in the exported
  JSON.
- No editing/deleting flights in the UI — edit `flights.json` directly.
