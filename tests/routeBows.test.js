import { describe, it, expect } from 'vitest';
import { bowedGreatCirclePoints, greatCirclePoints, haversineKm } from '../src/lib/geo.js';
import { routeBows } from '../src/lib/routeBows.js';

const TUN = { lat: 36.851, lon: 10.2272 };
const FRA = { lat: 50.0379, lon: 8.5622 };

describe('bowedGreatCirclePoints', () => {
  it('bow 0 equals the plain great circle', () => {
    const plain = greatCirclePoints(TUN, FRA, 16);
    const bowed = bowedGreatCirclePoints(TUN, FRA, 16, 0);
    bowed.forEach((p, i) => {
      expect(p.lat).toBeCloseTo(plain[i].lat, 9);
      expect(p.lon).toBeCloseTo(plain[i].lon, 9);
    });
  });

  it('keeps the endpoints pinned', () => {
    const pts = bowedGreatCirclePoints(TUN, FRA, 16, 0.2);
    expect(pts[0].lat).toBeCloseTo(TUN.lat, 6);
    expect(pts[0].lon).toBeCloseTo(TUN.lon, 6);
    expect(pts[16].lat).toBeCloseTo(FRA.lat, 6);
    expect(pts[16].lon).toBeCloseTo(FRA.lon, 6);
  });

  it('displaces the midpoint off the plain arc', () => {
    const plain = greatCirclePoints(TUN, FRA, 16);
    const bowed = bowedGreatCirclePoints(TUN, FRA, 16, 0.15);
    const km = haversineKm(plain[8], bowed[8]);
    expect(km).toBeGreaterThan(20);
  });

  it('opposite bow signs land on opposite sides', () => {
    const plus = bowedGreatCirclePoints(TUN, FRA, 16, 0.15);
    const minus = bowedGreatCirclePoints(TUN, FRA, 16, -0.15);
    const plain = greatCirclePoints(TUN, FRA, 16);
    const gap = haversineKm(plus[8], minus[8]);
    expect(gap).toBeGreaterThan(haversineKm(plain[8], plus[8]) * 1.9);
  });
});

describe('routeBows', () => {
  const f = (id, from, to, departure) => ({ id, from, to, date: departure.slice(0, 10), departure });

  it('lone route gets no bow', () => {
    const bows = routeBows([f('a', 'TUN', 'FRA', '2024-02-10T10:00Z')]);
    expect(bows.get('a')).toBe(0);
  });

  it('out and return share the route group and separate geometrically', () => {
    const bows = routeBows([
      f('out', 'TUN', 'FRA', '2024-02-10T10:00Z'),
      f('back', 'FRA', 'TUN', '2024-02-25T10:00Z'),
    ]);
    // both displaced, and the rendered arcs must not coincide: bow is
    // direction-canonicalised, so equal values here mean opposite sides
    // (the great-circle normal flips with traversal direction).
    expect(bows.get('out')).not.toBe(0);
    expect(bows.get('back')).not.toBe(0);
    const outArc = bowedGreatCirclePoints(TUN, FRA, 16, bows.get('out'));
    const backArc = bowedGreatCirclePoints(FRA, TUN, 16, bows.get('back'));
    expect(haversineKm(outArc[8], backArc[8])).toBeGreaterThan(50);
  });

  it('same-direction duplicates get distinct bows', () => {
    const bows = routeBows([
      f('one', 'TUN', 'FRA', '2024-02-10T10:00Z'),
      f('two', 'TUN', 'FRA', '2024-03-10T10:00Z'),
    ]);
    expect(bows.get('one')).not.toBe(bows.get('two'));
  });

  it('unrelated routes stay independent and unbowed', () => {
    const bows = routeBows([
      f('r1', 'TUN', 'FRA', '2024-02-10T10:00Z'),
      f('r2', 'FRA', 'TUN', '2024-02-25T10:00Z'),
      f('other', 'KIX', 'NRT', '2024-02-17T09:00Z'),
    ]);
    expect(bows.get('other')).toBe(0);
  });

  it('assignment is chronological, not input order', () => {
    const a = routeBows([
      f('early', 'TUN', 'FRA', '2024-02-10T10:00Z'),
      f('late', 'TUN', 'FRA', '2024-03-10T10:00Z'),
    ]);
    const b = routeBows([
      f('late', 'TUN', 'FRA', '2024-03-10T10:00Z'),
      f('early', 'TUN', 'FRA', '2024-02-10T10:00Z'),
    ]);
    expect(a.get('early')).toBe(b.get('early'));
    expect(a.get('late')).toBe(b.get('late'));
  });
});
