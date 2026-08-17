import { describe, it, expect } from 'vitest';
import { haversineKm, midpoint } from '../src/lib/geo.js';

const JFK = { lat: 40.6413, lon: -73.7781 };
const LHR = { lat: 51.47, lon: -0.4543 };
const CDG = { lat: 49.0097, lon: 2.5479 };
const TUN = { lat: 36.851, lon: 10.2272 };
const NRT = { lat: 35.7647, lon: 140.386 };
const LAX = { lat: 33.9416, lon: -118.4085 };

describe('haversineKm', () => {
  it('JFK–LHR ≈ 5555 km', () => expect(haversineKm(JFK, LHR)).toBeCloseTo(5555, -2));
  it('CDG–TUN ≈ 1470 km', () => expect(haversineKm(CDG, TUN)).toBeCloseTo(1470, -2));
  it('same point = 0', () => expect(haversineKm(JFK, JFK)).toBe(0));
  it('antimeridian: NRT–LAX ≈ 8773 km', () =>
    expect(haversineKm(NRT, LAX)).toBeCloseTo(8773, -2));
  it('symmetric', () =>
    expect(haversineKm(JFK, LHR)).toBeCloseTo(haversineKm(LHR, JFK), 6));
});

describe('midpoint', () => {
  it('JFK–LHR midpoint is in the North Atlantic', () => {
    const m = midpoint(JFK, LHR);
    expect(m.lat).toBeGreaterThan(50);
    expect(m.lon).toBeGreaterThan(-45);
    expect(m.lon).toBeLessThan(-25);
  });
  it('midpoint of identical points is that point', () => {
    const m = midpoint(TUN, TUN);
    expect(m.lat).toBeCloseTo(TUN.lat, 4);
    expect(m.lon).toBeCloseTo(TUN.lon, 4);
  });
});
