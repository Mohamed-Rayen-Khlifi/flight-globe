import { describe, it, expect } from 'vitest';
import { fmtDate } from '../src/lib/format.js';

describe('fmtDate', () => {
  it('ISO date → dd/mm/yyyy', () => expect(fmtDate('2026-08-14')).toBe('14/08/2026'));
  it('full ISO timestamp → date part only', () =>
    expect(fmtDate('2026-08-14T18:35+02:00')).toBe('14/08/2026'));
  it('garbage passes through', () => expect(fmtDate('n/a')).toBe('n/a'));
});
