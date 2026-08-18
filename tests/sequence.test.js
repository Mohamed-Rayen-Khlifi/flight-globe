import { describe, it, expect } from 'vitest';
import { ordinal, sequenceLabels } from '../src/lib/sequence.js';

const f = (id, departure) => ({ id, date: departure.slice(0, 10), departure });

describe('ordinal', () => {
  it('handles the st/nd/rd/th endings', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
    expect(ordinal(10)).toBe('10th');
    expect(ordinal(21)).toBe('21st');
    expect(ordinal(22)).toBe('22nd');
    expect(ordinal(23)).toBe('23rd');
  });

  it('teens are always th', () => {
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(13)).toBe('13th');
    expect(ordinal(111)).toBe('111th');
    expect(ordinal(112)).toBe('112th');
  });
});

describe('sequenceLabels', () => {
  it('numbers flights chronologically by departure, not input order', () => {
    const labels = sequenceLabels([
      f('b', '2026-11-06T02:15+03:00'),
      f('a', '2026-11-05T15:30+01:00'),
      f('c', '2026-11-12T10:00+07:00'),
    ]);
    expect(labels.get('a')).toBe('1st');
    expect(labels.get('b')).toBe('2nd');
    expect(labels.get('c')).toBe('3rd');
  });

  it('respects timezone offsets when ordering', () => {
    // 10:00+08:00 is 02:00Z, earlier than 09:00+01:00 (08:00Z) same day
    const labels = sequenceLabels([
      f('later', '2026-11-05T09:00+01:00'),
      f('earlier', '2026-11-05T10:00+08:00'),
    ]);
    expect(labels.get('earlier')).toBe('1st');
    expect(labels.get('later')).toBe('2nd');
  });

  it('falls back to date when departure missing', () => {
    const labels = sequenceLabels([
      { id: 'y', date: '2026-11-20' },
      { id: 'x', date: '2026-11-10' },
    ]);
    expect(labels.get('x')).toBe('1st');
    expect(labels.get('y')).toBe('2nd');
  });

  it('is stable for identical timestamps (keeps input order)', () => {
    const labels = sequenceLabels([
      f('p', '2026-11-05T10:00+01:00'),
      f('q', '2026-11-05T10:00+01:00'),
    ]);
    expect(labels.get('p')).toBe('1st');
    expect(labels.get('q')).toBe('2nd');
  });

  it('numbers only the flights it is given (filtered subsets restart at 1st)', () => {
    const all = [
      f('feb', '2024-02-10T15:50+01:00'),
      f('nov1', '2026-11-05T15:30+01:00'),
      f('nov2', '2026-11-06T02:15+03:00'),
    ];
    const nov = sequenceLabels(all.filter((x) => x.date.startsWith('2026-11')));
    expect(nov.get('nov1')).toBe('1st');
    expect(nov.get('nov2')).toBe('2nd');
    expect(nov.has('feb')).toBe(false);
  });

  it('handles empty input', () => {
    expect(sequenceLabels([]).size).toBe(0);
  });
});
