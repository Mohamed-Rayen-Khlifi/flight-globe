import { describe, it, expect } from 'vitest';
import { computeStays } from '../src/lib/stays.js';

const AIRPORTS = {
  TUN: { countryCode: 'tn' },
  CDG: { countryCode: 'fr' },
  IST: { countryCode: 'tr' },
};

const F = (id, from, to, dep, arr) => ({ id, from, to, departure: dep, arrival: arr, date: dep.slice(0, 10) });

describe('computeStays', () => {
  it('closed stay: arrive, later depart from same country', () => {
    const flights = [
      F('1', 'TUN', 'CDG', '2026-03-01T10:00Z', '2026-03-01T13:00Z'),
      F('2', 'CDG', 'TUN', '2026-03-08T10:00Z', '2026-03-08T13:00Z'),
    ];
    const stays = computeStays(flights, AIRPORTS, new Date('2026-06-01T00:00Z'));
    expect(stays.fr).toBe(7);
    // back home since Mar 8, now = Jun 1 → open stay in tn
    expect(stays.tn).toBeGreaterThan(80);
  });

  it('day trip counts as 1 day', () => {
    const flights = [
      F('1', 'TUN', 'CDG', '2026-03-01T06:00Z', '2026-03-01T09:00Z'),
      F('2', 'CDG', 'TUN', '2026-03-01T18:00Z', '2026-03-01T21:00Z'),
    ];
    const stays = computeStays(flights, AIRPORTS, new Date('2026-03-02T00:00Z'));
    expect(stays.fr).toBe(1);
  });

  it('multiple visits accumulate', () => {
    const flights = [
      F('1', 'TUN', 'CDG', '2026-01-01T10:00Z', '2026-01-01T13:00Z'),
      F('2', 'CDG', 'TUN', '2026-01-04T10:00Z', '2026-01-04T13:00Z'),
      F('3', 'TUN', 'CDG', '2026-02-01T10:00Z', '2026-02-01T13:00Z'),
      F('4', 'CDG', 'TUN', '2026-02-06T10:00Z', '2026-02-06T13:00Z'),
    ];
    const stays = computeStays(flights, AIRPORTS, new Date('2026-03-01T00:00Z'));
    expect(stays.fr).toBe(3 + 5);
  });

  it('domestic hop does not end the stay', () => {
    const A = { ...AIRPORTS, ORY: { countryCode: 'fr' } };
    const flights = [
      F('1', 'TUN', 'CDG', '2026-03-01T10:00Z', '2026-03-01T13:00Z'),
      F('2', 'CDG', 'ORY', '2026-03-03T10:00Z', '2026-03-03T11:00Z'),
      F('3', 'ORY', 'TUN', '2026-03-08T10:00Z', '2026-03-08T13:00Z'),
    ];
    const stays = computeStays(flights, A, new Date('2026-06-01T00:00Z'));
    expect(stays.fr).toBe(7);
  });

  it('data gap (departure from a different country) drops the open stay', () => {
    const flights = [
      F('1', 'TUN', 'CDG', '2026-03-01T10:00Z', '2026-03-01T13:00Z'),
      // next flight leaves from Türkiye — we never saw how they left France
      F('2', 'IST', 'TUN', '2026-04-01T10:00Z', '2026-04-01T13:00Z'),
    ];
    const stays = computeStays(flights, AIRPORTS, new Date('2026-06-01T00:00Z'));
    expect(stays.fr).toBeUndefined();
    expect(stays.tr).toBeUndefined(); // no arrival into tr observed either
  });

  it('missing arrival falls back to departure time', () => {
    const flights = [
      { id: '1', from: 'TUN', to: 'CDG', departure: '2026-03-01T10:00Z', date: '2026-03-01' },
      { id: '2', from: 'CDG', to: 'TUN', departure: '2026-03-04T10:00Z', date: '2026-03-04' },
    ];
    const stays = computeStays(flights, AIRPORTS, new Date('2026-06-01T00:00Z'));
    expect(stays.fr).toBe(3);
  });
});
