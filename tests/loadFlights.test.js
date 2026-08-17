import { describe, it, expect } from 'vitest';
import { loadFlights, mergeOverlayPruned } from '../src/lib/loadFlights.js';

const AIRPORTS = {
  CDG: { name: 'Charles de Gaulle', city: 'Paris', country: 'France', countryCode: 'fr', lat: 49.0097, lon: 2.5479 },
  TUN: { name: 'Tunis–Carthage', city: 'Tunis', country: 'Tunisia', countryCode: 'tn', lat: 36.851, lon: 10.2272 },
};

const BASE_FLIGHT = {
  id: '2026-08-14-TU723-CDG-TUN',
  flightNumber: 'TU 723',
  date: '2026-08-14',
  from: 'CDG',
  to: 'TUN',
  departure: '2026-08-14T18:35+02:00',
  arrival: '2026-08-14T19:50+01:00',
  durationMin: 999, // decoy: timestamps must win
  price: { amount: 142, currency: 'EUR' },
};

const doc = (flights, airports = AIRPORTS) => ({ airports, trips: [], flights });

describe('loadFlights', () => {
  it('enriches distance and derives duration from timestamps', () => {
    const { data, errors } = loadFlights(doc([BASE_FLIGHT]));
    expect(errors).toEqual([]);
    const f = data.flights[0];
    expect(f.distanceKm).toBeCloseTo(1470, -2);
    expect(f.durationMin).toBe(135); // 18:35+02:00 → 20:50+01:00
  });

  it('falls back to stored durationMin without arrival', () => {
    const { arrival, ...noArr } = BASE_FLIGHT;
    const { data } = loadFlights(doc([{ ...noArr, durationMin: 140 }]));
    expect(data.flights[0].durationMin).toBe(140);
  });

  it('null duration when neither arrival nor durationMin', () => {
    const { arrival, durationMin, ...bare } = BASE_FLIGHT;
    const { data } = loadFlights(doc([bare]));
    expect(data.flights[0].durationMin).toBeNull();
  });

  it('unknown airport excludes flight and reports id', () => {
    const bad = { ...BASE_FLIGHT, id: 'bad-1', to: 'XXX' };
    const { data, errors } = loadFlights(doc([BASE_FLIGHT, bad]));
    expect(data.flights).toHaveLength(1);
    expect(errors[0]).toContain('bad-1');
    expect(errors[0]).toContain('XXX');
  });

  it('airport without countryCode is an error', () => {
    const airports = { ...AIRPORTS, TUN: { ...AIRPORTS.TUN, countryCode: undefined } };
    const { data, errors } = loadFlights(doc([BASE_FLIGHT], airports));
    expect(data.flights).toHaveLength(0);
    expect(errors[0]).toContain(BASE_FLIGHT.id);
  });

  it('missing required field is an error', () => {
    const { price, ...noPrice } = BASE_FLIGHT;
    const { errors } = loadFlights(doc([noPrice]));
    expect(errors[0]).toContain(BASE_FLIGHT.id);
  });

  it('optional fields absent → still valid', () => {
    const { flightNumber, arrival, durationMin, ...minimal } = BASE_FLIGHT;
    const { data, errors } = loadFlights(doc([minimal]));
    expect(errors).toEqual([]);
    expect(data.flights).toHaveLength(1);
  });

  it('merges overlay; overlay wins on id clash (local edits are newer)', () => {
    const overlayFlight = { ...BASE_FLIGHT, id: 'ov-1', flightNumber: 'OV 1' };
    const edited = { ...BASE_FLIGHT, flightNumber: 'EDITED' };
    const overlay = { airports: {}, flights: [overlayFlight, edited] };
    const { data } = loadFlights(doc([BASE_FLIGHT]), overlay);
    expect(data.flights).toHaveLength(2);
    expect(data.flights.find((f) => f.id === BASE_FLIGHT.id).flightNumber).toBe('EDITED');
  });

  it('edit of a canonical flight: tombstone kills canonical copy, overlay same-id survives', () => {
    const edited = { ...BASE_FLIGHT, flightNumber: 'EDITED' };
    const overlay = { airports: {}, flights: [edited] };
    const { data } = loadFlights(doc([BASE_FLIGHT]), overlay, [BASE_FLIGHT.id]);
    expect(data.flights).toHaveLength(1);
    expect(data.flights[0].flightNumber).toBe('EDITED');
  });

  it('overlay airports are merged in', () => {
    const overlay = {
      airports: { IST: { name: 'Istanbul', city: 'Istanbul', country: 'Türkiye', countryCode: 'tr', lat: 41.26, lon: 28.73 } },
      flights: [{ ...BASE_FLIGHT, id: 'ov-2', to: 'IST' }],
    };
    const { data, errors } = loadFlights(doc([]), overlay);
    expect(errors).toEqual([]);
    expect(data.flights[0].to).toBe('IST');
  });
});

describe('deletedIds', () => {
  it('excludes deleted canonical and overlay flights', () => {
    const overlay = { airports: {}, flights: [{ ...BASE_FLIGHT, id: 'ov-1' }] };
    const { data } = loadFlights(doc([BASE_FLIGHT]), overlay, [BASE_FLIGHT.id]);
    expect(data.flights.map((f) => f.id)).toEqual(['ov-1']);
  });
  it('deleted flights produce no errors', () => {
    const broken = { ...BASE_FLIGHT, id: 'gone', to: 'XXX' };
    const { errors } = loadFlights(doc([BASE_FLIGHT, broken]), null, ['gone']);
    expect(errors).toEqual([]);
  });
});

describe('media pass-through', () => {
  it('keeps media arrays on flights and airports', () => {
    const media = [{ file: 'a.jpg', caption: 'x' }];
    const airports = { ...AIRPORTS, TUN: { ...AIRPORTS.TUN, media } };
    const { data } = loadFlights({ airports, trips: [], flights: [{ ...BASE_FLIGHT, media }] });
    expect(data.flights[0].media).toEqual(media);
    expect(data.airports.TUN.media).toEqual(media);
  });
});

describe('mergeOverlayPruned', () => {
  it('drops overlay flights only when canonical has an identical copy', () => {
    const editedSameId = { ...BASE_FLIGHT, flightNumber: 'EDITED' };
    const overlay = {
      airports: {},
      flights: [{ ...BASE_FLIGHT }, editedSameId, { ...BASE_FLIGHT, id: 'keep' }],
    };
    const pruned = mergeOverlayPruned(doc([BASE_FLIGHT]), overlay);
    // identical copy pruned (export committed); edited same-id copy kept
    expect(pruned.flights.map((f) => f.id)).toEqual([BASE_FLIGHT.id, 'keep']);
    expect(pruned.flights[0].flightNumber).toBe('EDITED');
  });
});
