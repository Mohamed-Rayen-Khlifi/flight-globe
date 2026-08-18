import { describe, it, expect } from 'vitest';
import { visaInfo, visaCost } from '../src/lib/visa.js';

// fx = rates per 1 TND (like open.er-api.com/v6/latest/TND)
const FX = { EUR: 0.3, USD: 0.34, GBP: 0.25, CAD: 0.47, AUD: 0.52, THB: 11, SAR: 1.28 };

describe('visaInfo', () => {
  it('maps passport-index categories', () => {
    expect(visaInfo('visa free').cat).toBe('free');
    expect(visaInfo('90')).toEqual({ label: 'Visa free · 90 days', cls: 'visa-green', cat: 'free' });
    expect(visaInfo('visa on arrival').cat).toBe('arrival');
    expect(visaInfo('e-visa').cat).toBe('evisa');
    expect(visaInfo('eta').cat).toBe('eta');
    expect(visaInfo('visa required').cat).toBe('required');
    expect(visaInfo('-1')).toBeNull();
    expect(visaInfo(null)).toBeNull();
  });
});

describe('visaCost', () => {
  it('free stays free', () => {
    expect(visaCost('jp', 'free', FX)).toBe('Free');
  });

  it('Schengen is one all-in total (fee + service + insurance)', () => {
    // (90 + 55) EUR / 0.3 = 483.33
    expect(visaCost('fr', 'required', FX)).toBe('≈ 483 TND');
  });

  it('known country totals fee + extras (Canada incl. biometrics)', () => {
    // (100 + 85) CAD / 0.47 = 393.6
    expect(visaCost('ca', 'required', FX)).toBe('≈ 394 TND');
  });

  it('known country without extras is just the fee', () => {
    expect(visaCost('au', 'required', FX)).toBe('≈ 375 TND'); // 195 AUD / 0.52
  });

  it('falls back to total in original currency when FX rate missing', () => {
    expect(visaCost('fr', 'required', {})).toBe('≈ 145 EUR');
  });

  it('unknown countries get an all-in category estimate', () => {
    for (const cat of ['evisa', 'arrival', 'eta', 'required']) {
      const s = visaCost('zz', cat, FX);
      expect(s).toContain('TND');
      expect(s).toContain('est.');
    }
  });
});
