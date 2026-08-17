// Add-flight modal. Required: from, to, date, departure time, price.
// Optional behind <details>: flight number, airline, arrival, trip, note, seat, aircraft.
// Saves to the localStorage overlay and returns the new flight via onSaved(flight).
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CURRENCIES = ['EUR', 'USD', 'GBP', 'TND', 'CHF', 'TRY', 'AED'];
const TRIP_PALETTE = ['#f59e0b', '#5aa2ff', '#7cf59b', '#e05aff', '#ff7e5a', '#5affe0'];

let airportIndex = null;
async function getIndex() {
  if (!airportIndex) {
    airportIndex = (await import('../data/airports-index.json')).default;
  }
  return airportIndex;
}

// Pass `flight` to edit an existing one — the form prefills and onSaved
// receives originalId so the caller can replace instead of append.
export async function openAddFlightForm(store, { onSaved, flight = null }) {
  const index = await getIndex();
  const trips = store.get().data.trips;

  const backdrop = document.createElement('div');
  backdrop.id = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal">
      <h2>${flight ? 'Edit flight' : 'Add flight'}</h2>
      <div class="row2">
        <div><label>From *</label><div class="ac-wrap"><input id="af-from" placeholder="City or IATA" autocomplete="off"></div></div>
        <div><label>To *</label><div class="ac-wrap"><input id="af-to" placeholder="City or IATA" autocomplete="off"></div></div>
      </div>
      <div class="row2">
        <div><label>Date *</label><input id="af-date" type="date"></div>
        <div><label>Departure time *</label><input id="af-time" type="time"></div>
      </div>
      <div class="row2">
        <div><label>Price *</label><input id="af-price" type="number" min="0" step="0.01" placeholder="0.00"></div>
        <div><label>Currency</label><select id="af-currency">${CURRENCIES.map((c) => `<option>${c}</option>`).join('')}</select></div>
      </div>
      <div class="row2">
        <div><label>Flight number</label><input id="af-num" placeholder="TU 723"></div>
        <div><label>Airline</label><input id="af-airline" placeholder="Tunisair"></div>
      </div>
      <button type="button" id="af-more" class="more-toggle">More details ▾</button>
      <div id="af-moresec" class="hidden">
        <label>Arrival time</label><input id="af-arrtime" type="time">
        <label>Trip</label>
        <select id="af-trip">
          <option value="">— none —</option>
          ${trips.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}
          <option value="__new__">+ New trip…</option>
        </select>
        <input id="af-newtrip" class="hidden" placeholder="Trip name" style="margin-top:6px">
        <div class="row2">
          <div><label>Seat</label><input id="af-seat" placeholder="14A"></div>
          <div><label>Aircraft</label><input id="af-aircraft" placeholder="A320"></div>
        </div>
        <label>Note</label><input id="af-note">
      </div>
      <div class="form-error hidden" id="af-error"></div>
      <div class="modal-actions">
        <button class="btn-cancel" id="af-cancel">Cancel</button>
        <button class="btn-save" id="af-save">${flight ? 'Save changes' : 'Save flight'}</button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);

  const $ = (id) => backdrop.querySelector('#' + id);
  const picked = { from: null, to: null };
  attachAutocomplete($('af-from'), index, (ap) => (picked.from = ap));
  attachAutocomplete($('af-to'), index, (ap) => (picked.to = ap));

  if (flight) prefill(flight);

  function prefill(f) {
    const A = store.get().data.airports;
    const toEntry = (code) => ({ iata: code, ...A[code] });
    for (const [side, code] of [['from', f.from], ['to', f.to]]) {
      picked[side] = toEntry(code);
      $(`af-${side}`).value = `${A[code].city} (${code})`;
    }
    $('af-date').value = f.date;
    $('af-time').value = f.departure?.match(/T(\d{2}:\d{2})/)?.[1] ?? '';
    $('af-price').value = f.price.amount;
    $('af-currency').value = f.price.currency;
    $('af-num').value = f.flightNumber ?? '';
    $('af-airline').value = f.airline?.name ?? '';
    $('af-arrtime').value = f.arrival?.match(/T(\d{2}:\d{2})/)?.[1] ?? '';
    if (f.tripId) $('af-trip').value = f.tripId;
    $('af-seat').value = f.seat ?? '';
    $('af-aircraft').value = f.aircraft ?? '';
    $('af-note').value = f.note ?? '';
    if (f.arrival || f.tripId || f.seat || f.aircraft || f.note) {
      $('af-moresec').classList.remove('hidden');
      $('af-more').textContent = 'Less details ▴';
    }
  }

  $('af-more').onclick = () => {
    const sec = $('af-moresec');
    const open = sec.classList.toggle('hidden');
    $('af-more').textContent = open ? 'More details ▾' : 'Less details ▴';
  };
  $('af-trip').onchange = () =>
    $('af-newtrip').classList.toggle('hidden', $('af-trip').value !== '__new__');

  const close = () => backdrop.remove();
  $('af-cancel').onclick = close;
  backdrop.onclick = (e) => e.target === backdrop && close();

  $('af-save').onclick = () => {
    const fail = (msg) => {
      const el = $('af-error');
      el.textContent = msg;
      el.classList.remove('hidden');
    };
    if (!picked.from || !picked.to) return fail('Pick both airports from the suggestions.');
    if (picked.from.iata === picked.to.iata) return fail('From and To must differ.');
    const date = $('af-date').value;
    const time = $('af-time').value;
    const price = parseFloat($('af-price').value);
    if (!date || !time) return fail('Date and departure time are required.');
    if (!Number.isFinite(price) || price < 0) return fail('Price is required.');

    // Trip handling
    let tripId = $('af-trip').value || null;
    let newTrip = null;
    if (tripId === '__new__') {
      const name = $('af-newtrip').value.trim();
      if (!name) return fail('Name the new trip (or set trip to none).');
      tripId = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      newTrip = { id: tripId, name, color: TRIP_PALETTE[(trips.length + 1) % TRIP_PALETTE.length] };
    }

    const num = $('af-num').value.trim();
    const saved = {
      id: makeId(store, date, num, picked.from.iata, picked.to.iata, flight?.id),
      date,
      from: picked.from.iata,
      to: picked.to.iata,
      departure: `${date}T${time}`,
      price: { amount: price, currency: $('af-currency').value },
    };
    if (num) saved.flightNumber = num;
    if ($('af-airline').value.trim()) saved.airline = { name: $('af-airline').value.trim() };
    if ($('af-arrtime').value) saved.arrival = `${date}T${$('af-arrtime').value}`;
    if (tripId) saved.tripId = tripId;
    for (const [key, id] of [['note', 'af-note'], ['seat', 'af-seat'], ['aircraft', 'af-aircraft']]) {
      if ($(id).value.trim()) saved[key] = $(id).value.trim();
    }
    // fields the form doesn't manage survive an edit
    if (flight?.media) saved.media = flight.media;
    if (flight?.durationMin != null && !saved.arrival) saved.durationMin = flight.durationMin;

    onSaved({ flight: saved, airports: airportEntries(picked), newTrip, originalId: flight?.id ?? null });
    close();
  };
}

function airportEntries({ from, to }) {
  const toEntry = (ap) => ({
    name: ap.name,
    city: ap.city,
    country: ap.country,
    countryCode: ap.countryCode,
    lat: ap.lat,
    lon: ap.lon,
  });
  return { [from.iata]: toEntry(from), [to.iata]: toEntry(to) };
}

function makeId(store, date, num, from, to, keepId = null) {
  const existing = new Set(store.get().data.flights.map((f) => f.id));
  existing.delete(keepId); // an edit may keep its own id
  if (num) {
    const id = `${date}-${num.replace(/\s+/g, '')}-${from}-${to}`;
    if (!existing.has(id)) return id;
  }
  let n = 1;
  let id = `${date}-${from}-${to}-${n}`;
  while (existing.has(id)) id = `${date}-${from}-${to}-${++n}`;
  return id;
}

function attachAutocomplete(input, index, onPick) {
  const wrap = input.parentElement;
  let list = null;
  const closeList = () => {
    list?.remove();
    list = null;
  };

  input.addEventListener('input', () => {
    onPick(null);
    const q = input.value.trim().toLowerCase();
    closeList();
    if (q.length < 2) return;
    const rank = (a) => {
      const iata = a.iata.toLowerCase();
      const city = a.city.toLowerCase();
      if (iata === q) return 0;
      if (iata.startsWith(q)) return 1;
      if (city.startsWith(q)) return 2;
      if (city.includes(q) || a.name.toLowerCase().includes(q)) return 3;
      return 9;
    };
    const matches = index
      .map((a) => [rank(a), a])
      .filter(([r]) => r < 9)
      .sort((x, y) => x[0] - y[0])
      .slice(0, 8)
      .map(([, a]) => a);
    if (!matches.length) return;
    list = document.createElement('div');
    list.className = 'ac-list';
    for (const ap of matches) {
      const item = document.createElement('div');
      item.className = 'ac-item';
      item.textContent = `${ap.city} (${ap.iata}) — ${ap.country}`;
      item.onmousedown = (e) => {
        e.preventDefault();
        input.value = `${ap.city} (${ap.iata})`;
        onPick(ap);
        closeList();
      };
      list.appendChild(item);
    }
    wrap.appendChild(list);
  });
  input.addEventListener('blur', () => setTimeout(closeList, 150));
}
