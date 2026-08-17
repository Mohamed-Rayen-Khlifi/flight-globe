# Flight Globe

Personal flight history on a realistic 3D globe. Each flight is a great-circle
arc; click one and it lights up, pins flag-labelled city markers at both ends,
and opens a panel with the flight's details. Stats, year/trip filters, and a
flight-list sidebar included.

![stack](https://img.shields.io/badge/stack-vite%20%2B%20globe.gl-blue)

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

## Assets

Textures, ~250 country-flag SVGs, and a 7.9k-airport IATA index are committed;
the app is fully offline. To re-fetch:

```bash
bash scripts/fetch-assets.sh          # textures + flags
node scripts/build-airport-index.mjs  # airport autocomplete index
node scripts/build-map-data.mjs       # vector borders + place labels (Natural Earth 50m)
```

The globe is a clean vector style (Google-Maps-like): flat ocean, light land
polygons with country borders, and zoom-tiered labels — country names from
space, capitals as you approach, major cities up close. Label visibility and
font size scale with country area / place importance. Names are ASCII-
transliterated because globe.gl's label font lacks many non-Latin glyphs.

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
