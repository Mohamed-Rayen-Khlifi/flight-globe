import { describe, it, expect } from 'vitest';
import { computeStats } from '../src/lib/stats.js';

const AIRPORTS = {
  CDG: { city: 'Paris', country: 'France', countryCode: 'fr' },
  TUN: { city: 'Tunis', country: 'Tunisia', countryCode: 'tn' },
  IST: { city: 'Istanbul', country: 'Türkiye', countryCode: 'tr' },
};

const flights = [
  { id: '1', from: 'CDG', to: 'TUN', distanceKm: 1470, durationMin: 135, price: { amount: 142, currency: 'EUR' } },
  { id: '2', from: 'TUN', to: 'CDG', distanceKm: 1470, durationMin: 140, price: { amount: 100, currency: 'EUR' } },
  { id: '3', from: 'TUN', to: 'IST', distanceKm: 1750, durationMin: null, price: { amount: 900, currency: 'TND' } },
];

describe('computeStats', () => {
  const s = computeStats(flights, AIRPORTS);

  it('counts and totals', () => {
    expect(s.flights).toBe(3);
    expect(s.totalKm).toBe(4690);
    expect(s.hoursAirborne).toBeCloseTo(275 / 60, 1); // null-duration flight excluded
  });

  it('dedupes countries and airports', () => {
    expect(s.countries).toBe(3);
    expect(s.airports).toBe(3);
  });

  it('collapses A→B and B→A into one route', () => {
    expect(s.topRoute).toEqual({ pair: 'CDG–TUN', count: 2 });
  });

  it('groups spend by currency', () => {
    expect(s.spendByCurrency).toEqual({ EUR: 242, TND: 900 });
  });

  it('earth circumnavigations', () => {
    expect(s.earthCircumnavigations).toBeCloseTo(4690 / 40075, 1);
  });

  it('empty input', () => {
    const e = computeStats([], AIRPORTS);
    expect(e.flights).toBe(0);
    expect(e.topRoute).toBeNull();
  });
});
