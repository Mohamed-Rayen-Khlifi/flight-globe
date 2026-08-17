import { describe, it, expect } from 'vitest';
import { subsolarPoint, nightPolygon } from '../src/lib/solar.js';

describe('subsolarPoint', () => {
  it('March equinox noon UTC: near lat 0, lon 0', () => {
    const p = subsolarPoint(new Date('2026-03-20T12:00:00Z'));
    expect(Math.abs(p.lat)).toBeLessThan(1.5);
    expect(Math.abs(p.lon)).toBeLessThan(4);
  });
  it('June solstice: lat ≈ +23.4', () => {
    const p = subsolarPoint(new Date('2026-06-21T12:00:00Z'));
    expect(p.lat).toBeGreaterThan(22.5);
    expect(p.lat).toBeLessThan(24.5);
  });
  it('December solstice: lat ≈ -23.4', () => {
    const p = subsolarPoint(new Date('2026-12-21T12:00:00Z'));
    expect(p.lat).toBeLessThan(-22.5);
    expect(p.lat).toBeGreaterThan(-24.5);
  });
  it('midnight UTC: subsolar lon near ±180', () => {
    const p = subsolarPoint(new Date('2026-03-20T00:00:00Z'));
    expect(Math.abs(p.lon)).toBeGreaterThan(174);
  });
});

describe('nightPolygon', () => {
  it('is a closed GeoJSON polygon ring', () => {
    const poly = nightPolygon(new Date('2026-06-21T12:00:00Z'));
    expect(poly.type).toBe('Feature');
    const ring = poly.geometry.coordinates[0];
    expect(ring.length).toBeGreaterThan(90);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });
  it('antipode of subsolar point is inside the night side (by latitude band)', () => {
    // June solstice: night pole is the south — ring must dip deep south
    const poly = nightPolygon(new Date('2026-06-21T12:00:00Z'));
    const lats = poly.geometry.coordinates[0].map((c) => c[1]);
    expect(Math.min(...lats)).toBeLessThan(-85);
  });
});
