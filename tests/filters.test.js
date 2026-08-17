import { describe, it, expect } from 'vitest';
import { applyFilter } from '../src/lib/filters.js';

const F = (id, date, tripId = null) => ({ id, date, tripId });
const flights = [
  F('a', '2025-03-01', 'italy'),
  F('b', '2026-08-14', 'tunisia'),
  F('c', '2026-01-02', 'tunisia'),
  F('d', '2026-05-05'),
];

describe('applyFilter', () => {
  it('no constraints returns all', () =>
    expect(applyFilter(flights, { year: null, tripId: null })).toHaveLength(4));
  it('year filter', () =>
    expect(applyFilter(flights, { year: '2026', tripId: null }).map((f) => f.id)).toEqual(['b', 'c', 'd']));
  it('trip filter', () =>
    expect(applyFilter(flights, { year: null, tripId: 'tunisia' }).map((f) => f.id)).toEqual(['b', 'c']));
  it('combined', () =>
    expect(applyFilter(flights, { year: '2025', tripId: 'tunisia' })).toHaveLength(0));
});
