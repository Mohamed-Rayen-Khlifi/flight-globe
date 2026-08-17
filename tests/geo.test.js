import { describe, it, expect } from 'vitest';
import { haversineKm, midpoint, greatCirclePoints, bearingDeg } from '../src/lib/geo.js';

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

describe('greatCirclePoints', () => {
  it('starts and ends at the endpoints', () => {
    const pts = greatCirclePoints(JFK, LHR, 32);
    expect(pts).toHaveLength(33);
    expect(pts[0].lat).toBeCloseTo(JFK.lat, 4);
    expect(pts[0].lon).toBeCloseTo(JFK.lon, 4);
    expect(pts[32].lat).toBeCloseTo(LHR.lat, 4);
    expect(pts[32].lon).toBeCloseTo(LHR.lon, 4);
  });

  it('middle sample matches midpoint', () => {
    const pts = greatCirclePoints(JFK, LHR, 2);
    const m = midpoint(JFK, LHR);
    expect(pts[1].lat).toBeCloseTo(m.lat, 3);
    expect(pts[1].lon).toBeCloseTo(m.lon, 3);
  });

  it('unwraps longitude across the antimeridian (no 360° jumps)', () => {
    const pts = greatCirclePoints(NRT, LAX, 64);
    for (let i = 1; i < pts.length; i++) {
      expect(Math.abs(pts[i].lon - pts[i - 1].lon)).toBeLessThan(90);
    }
  });

  it('handles identical points', () => {
    const pts = greatCirclePoints(TUN, TUN, 8);
    expect(pts.every((p) => Math.abs(p.lat - TUN.lat) < 1e-6)).toBe(true);
  });
});

describe('bearingDeg', () => {
  it('due east along the equator ≈ 90°', () =>
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 0, lon: 10 })).toBeCloseTo(90, 0));
  it('due north ≈ 0°', () =>
    expect(bearingDeg({ lat: 0, lon: 0 }, { lat: 10, lon: 0 })).toBeCloseTo(0, 0));
  it('JFK→LHR initial bearing ≈ 51°', () =>
    expect(bearingDeg(JFK, LHR)).toBeCloseTo(51, 0));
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
