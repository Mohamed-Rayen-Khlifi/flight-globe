import { describe, it, expect } from 'vitest';
import { exportDocument } from '../src/lib/exportFlights.js';
import { loadFlights } from '../src/lib/loadFlights.js';

const AIRPORTS = {
  CDG: { name: 'CDG', city: 'Paris', country: 'France', countryCode: 'fr', lat: 49.0097, lon: 2.5479 },
  TUN: { name: 'TUN', city: 'Tunis', country: 'Tunisia', countryCode: 'tn', lat: 36.851, lon: 10.2272 },
  ZZZ: { name: 'Unused', city: 'Nowhere', country: 'X', countryCode: 'xx', lat: 0, lon: 0 },
};

const canonical = {
  airports: AIRPORTS,
  trips: [{ id: 't1', name: 'Trip 1', color: '#f00' }],
  flights: [
    { id: 'c1', date: '2026-08-14', from: 'CDG', to: 'TUN', departure: '2026-08-14T18:35+02:00', price: { amount: 1, currency: 'EUR' } },
  ],
};

const overlay = {
  airports: { IST: { name: 'IST', city: 'Istanbul', country: 'Türkiye', countryCode: 'tr', lat: 41.26, lon: 28.73 } },
  trips: [{ id: 't2', name: 'Trip 2', color: '#0f0' }],
  flights: [
    { id: 'o1', date: '2026-01-01', from: 'TUN', to: 'IST', departure: '2026-01-01T10:00+01:00', price: { amount: 2, currency: 'EUR' } },
    { id: 'c1', date: '2026-08-14', from: 'CDG', to: 'TUN', departure: '2026-08-14T19:00+02:00', price: { amount: 9, currency: 'EUR' } },
  ],
};

describe('exportDocument', () => {
  const out = exportDocument(canonical, overlay);

  it('contains canonical + overlay flights, overlay (edit) wins, sorted by date', () => {
    expect(out.flights.map((f) => f.id)).toEqual(['o1', 'c1']);
    expect(out.flights[1].departure).toBe('2026-08-14T19:00+02:00');
  });

  it('airports union, unreferenced dropped, overlay airport kept', () => {
    expect(Object.keys(out.airports).sort()).toEqual(['CDG', 'IST', 'TUN']);
  });

  it('trips include overlay trips', () => {
    expect(out.trips.map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it('no enriched fields in output', () => {
    for (const f of out.flights) {
      expect(f).not.toHaveProperty('distanceKm');
    }
  });

  it('round-trips through loadFlights with zero errors', () => {
    expect(loadFlights(out).errors).toEqual([]);
  });

  it('deleted canonical flights excluded, their orphaned airports dropped', () => {
    // overlay without the c1 edit — tombstones only apply to canonical copies
    const ovNoEdit = { ...overlay, flights: [overlay.flights[0]] };
    const del = exportDocument(canonical, ovNoEdit, ['c1']);
    expect(del.flights.map((f) => f.id)).toEqual(['o1']);
    expect(Object.keys(del.airports).sort()).toEqual(['IST', 'TUN']);
  });

  it('tombstone ignored when an overlay edit shares the id', () => {
    const del = exportDocument(canonical, overlay, ['c1']);
    expect(del.flights.find((f) => f.id === 'c1').price.amount).toBe(9); // the edit
  });
});
